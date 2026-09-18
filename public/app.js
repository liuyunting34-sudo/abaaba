import {
  createClientMessageId,
  preparePendingSubmission,
  restorePendingSubmission,
  submissionFingerprint,
  submissionWasAccepted,
} from "/outbox.js";

const timeline = document.querySelector("#timeline");
const status = document.querySelector("#status");
const composer = document.querySelector("#composer");
const message = document.querySelector("#message");
const send = document.querySelector("#send");
const file = document.querySelector("#file");
const attachmentsView = document.querySelector("#attachments");
const errorView = document.querySelector("#error");
const linesView = document.querySelector("#lines");
const handoff = document.querySelector("#handoff");
const fork = document.querySelector("#fork");
const archiveBranch = document.querySelector("#archive-branch");
const loadOlder = document.querySelector("#load-older");
const openArchives = document.querySelector("#open-archives");
const archivesDialog = document.querySelector("#archives-dialog");
const archiveSearch = document.querySelector("#archive-search");
const archiveQuery = document.querySelector("#archive-query");
const archiveList = document.querySelector("#archive-list");
const archiveDetail = document.querySelector("#archive-detail");
const moreArchives = document.querySelector("#more-archives");
const compactionStatus = document.querySelector("#compaction-status");
const themeButton = document.querySelector("#theme");
const logoutButton = document.querySelector("#logout");

let events = [];
let attachmentIds = [];
let attachmentDrafts = [];
let pendingSubmission = null;
let lines = [];
let currentLineId = "main";
let nextBefore = null;
let archiveCursor = null;
let logicalConversationId = "pending";
let lastCursor = 0;
let sharedRefresh = Promise.resolve();
let sharedActiveTurnId = null;
let sharedTransition = null;

async function apiFetch(input, init) {
  const response = await window.fetch(input, init);
  if (response.status === 401) {
    location.replace("/login.html");
    throw new Error("登录已失效，请重新输入访问码");
  }
  return response;
}

function deviceStateKey(lineId = currentLineId) {
  return `nightg:device:${logicalConversationId}:${lineId}`;
}

function readDeviceState(lineId = currentLineId) {
  try {
    return JSON.parse(localStorage.getItem(deviceStateKey(lineId)) ?? "{}");
  } catch {
    return {};
  }
}

function saveDeviceState(lineId = currentLineId) {
  if (logicalConversationId === "pending") return;
  localStorage.setItem(deviceStateKey(lineId), JSON.stringify({
    draft: message.value,
    attachments: attachmentDrafts,
    scrollTop: timeline.scrollTop,
    pendingSubmission,
  }));
}

function renderAttachmentDrafts() {
  attachmentsView.replaceChildren();
  for (const entry of attachmentDrafts) {
    const chip = document.createElement("span");
    chip.className = "attachment";
    chip.textContent = `📎 ${entry.name}`;
    attachmentsView.append(chip);
  }
  attachmentsView.hidden = attachmentDrafts.length === 0;
}

function restoreDeviceState(lineId = currentLineId) {
  const state = readDeviceState(lineId);
  message.value = state.draft ?? "";
  attachmentDrafts = Array.isArray(state.attachments) ? state.attachments : [];
  attachmentIds = attachmentDrafts.map((entry) => entry.id);
  pendingSubmission = restorePendingSubmission(state.pendingSubmission);
  renderAttachmentDrafts();
  if (pendingSubmission) {
    errorView.textContent = "上一条消息是否送达尚未确认；恢复连接后会自动核对，也可以保持原文重试。";
  }
  requestAnimationFrame(() => {
    timeline.scrollTop = Number.isFinite(state.scrollTop) ? state.scrollTop : timeline.scrollHeight;
  });
}

function reconcilePendingSubmission() {
  if (!pendingSubmission || !submissionWasAccepted(pendingSubmission, events)) return false;
  const currentFingerprint = submissionFingerprint({
    text: message.value,
    attachmentIds,
  });
  const clearVisibleDraft = currentFingerprint === pendingSubmission.fingerprint;
  pendingSubmission = null;
  if (clearVisibleDraft) {
    message.value = "";
    attachmentIds = [];
    attachmentDrafts = [];
    renderAttachmentDrafts();
  }
  errorView.textContent = "";
  saveDeviceState();
  return true;
}

const savedTheme = localStorage.getItem("nightg:theme");
document.body.dataset.theme = savedTheme ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");

function escapeText(value) {
  const node = document.createElement("span");
  node.textContent = value ?? "";
  return node.innerHTML;
}

function render({ preserveScroll = false } = {}) {
  const previousHeight = timeline.scrollHeight;
  const previousTop = timeline.scrollTop;
  const wasNearBottom = previousHeight - previousTop - timeline.clientHeight < 80;
  const parts = [];
  const assistant = new Map();
  const resolvedApprovals = new Map(
    events
      .filter((event) => event.type === "approval.resolved" && event.approvalId)
      .map((event) => [event.approvalId, event]),
  );
  const requestedApprovalIds = new Set(
    events.filter((event) => event.type === "approval.requested").map((event) => event.approvalId),
  );
  for (const event of events) {
    if (event.type === "user.message") {
      const labels = (event.attachments ?? []).map((item) => `\n📎 ${item.name}`).join("");
      parts.push(`<article class="bubble user">${escapeText(event.text + labels)}</article>`);
    } else if (event.type === "assistant.delta") {
      const key = event.itemId ?? event.turnId;
      if (!assistant.has(key)) {
        const holder = { kind: "assistant", text: "" };
        assistant.set(key, holder);
        parts.push(holder);
      }
      assistant.get(key).text += event.delta;
    } else if (event.type === "tool.requested") {
      parts.push(`<div class="event">工具调用：${escapeText(event.tool)} · 正在运行</div>`);
    } else if (event.type === "tool.resolved") {
      parts.push(`<div class="event">工具调用：${escapeText(event.tool)} · 已完成</div>`);
    } else if (event.type === "approval.requested") {
      const resolved = resolvedApprovals.get(event.approvalId);
      parts.push(resolved
        ? `<div class="event">审核已处理：${escapeText(resolved.decision)}</div>`
        : `<div class="event" data-approval="${escapeText(event.approvalId)}">等待审核：${escapeText(event.command ?? event.method)}<div class="approval-actions"><button data-decision="accept">允许一次</button><button data-decision="decline">拒绝</button></div></div>`);
    } else if (event.type === "approval.resolved") {
      if (!requestedApprovalIds.has(event.approvalId)) parts.push(`<div class="event">审核已处理：${escapeText(event.decision)}</div>`);
    } else if (event.type === "compaction.started") {
      parts.push(`<div class="event">正在压缩…</div>`);
    } else if (event.type === "compaction.completed") {
      parts.push(`<div class="event">压缩已完成</div>`);
    } else if (event.type === "error") {
      parts.push(`<div class="event error">错误：${escapeText(event.message)}</div>`);
    }
  }
  timeline.innerHTML = parts
    .map((part) => (typeof part === "string" ? part : `<article class="bubble assistant">${escapeText(part.text)}</article>`))
    .join("");
  timeline.scrollTop = preserveScroll
    ? timeline.scrollHeight - previousHeight + previousTop
    : wasNearBottom ? timeline.scrollHeight : previousTop;
  const lastStarted = events.findLastIndex((event) => event.type === "compaction.started");
  const lastCompleted = events.findLastIndex((event) => event.type === "compaction.completed");
  compactionStatus.hidden = lastStarted <= lastCompleted;
}

async function loadSnapshot({ older = false } = {}) {
  const before = older && nextBefore ? `&before=${encodeURIComponent(nextBefore)}` : "";
  const response = await apiFetch(`/api/snapshot?lineId=${encodeURIComponent(currentLineId)}&limit=250${before}`);
  if (!response.ok) throw new Error("无法读取本地时间线");
  const liveEvents = older ? [] : events;
  const snapshot = await response.json();
  logicalConversationId = snapshot.state.logicalConversationId ?? logicalConversationId;
  lastCursor = Math.max(lastCursor, snapshot.cursor ?? 0);
  currentLineId = snapshot.state.currentLineId ?? currentLineId;
  events = older ? [...snapshot.events, ...events] : snapshot.events;
  nextBefore = snapshot.nextBefore;
  loadOlder.hidden = !nextBefore;
  for (const event of liveEvents) {
    if (!events.some((existing) => existing.id === event.id)) events.push(event);
  }
  reconcilePendingSubmission();
  render({ preserveScroll: older });
  return snapshot;
}

loadOlder.addEventListener("click", async () => {
  loadOlder.disabled = true;
  try {
    await loadSnapshot({ older: true });
  } catch (error) {
    errorView.textContent = error.message;
  } finally {
    loadOlder.disabled = false;
  }
});

async function loadLines() {
  const response = await apiFetch("/api/lines");
  if (!response.ok) throw new Error("无法读取线路状态");
  const result = await response.json();
  lines = result.lines;
  sharedActiveTurnId = result.activeTurnId ?? null;
  sharedTransition = result.transition ?? null;
  const nextLineId = result.currentLineId ?? "main";
  const changed = nextLineId !== currentLineId;
  if (changed) saveDeviceState(currentLineId);
  currentLineId = nextLineId;
  linesView.replaceChildren(
    ...lines
      .filter((line) => line.status === "active")
      .map((line) => {
        const option = document.createElement("option");
        option.value = line.id;
        option.textContent = line.kind === "main" ? "主线" : line.name;
        option.selected = line.id === currentLineId;
        return option;
      }),
  );
  const current = lines.find((line) => line.id === currentLineId);
  const sharedBusy = Boolean(sharedActiveTurnId || sharedTransition);
  handoff.hidden = !current;
  handoff.disabled = sharedBusy;
  send.disabled = sharedBusy;
  linesView.disabled = Boolean(sharedTransition);
  fork.disabled = sharedBusy;
  archiveBranch.disabled = sharedBusy;
  fork.hidden = current?.kind !== "main";
  archiveBranch.hidden = current?.kind !== "branch";
  document.body.dataset.lineKind = current?.kind ?? "main";
  return changed;
}

function refreshSharedState({ forceSnapshot = false } = {}) {
  sharedRefresh = sharedRefresh.then(async () => {
    const changed = await loadLines();
    if (changed || forceSnapshot) {
      events = [];
      nextBefore = null;
      await loadSnapshot();
      restoreDeviceState();
    }
  }).catch((error) => {
    errorView.textContent = error.message;
  });
  return sharedRefresh;
}

function connectEvents(after = lastCursor) {
  const source = new EventSource(`/api/events?after=${encodeURIComponent(after)}`);
  source.addEventListener("ready", () => {
    status.textContent = "已连接";
    status.classList.add("online");
    refreshSharedState();
  });
  source.addEventListener("timeline", (entry) => {
    const event = JSON.parse(entry.data);
    lastCursor = Math.max(lastCursor, Number(entry.lastEventId) || event.sequence || 0);
    if (event.kind === "context_replay") return;
    if ([
      "line.switched",
      "branch.created",
      "branch.archived",
      "handoff.prepared",
      "handoff.completed",
      "handoff.settled",
      "turn.accepted",
      "turn.completed",
      "task.checkpoint",
    ].includes(event.type)) {
      refreshSharedState({ forceSnapshot: event.type === "line.switched" });
    }
    if ((event.lineId ?? "main") !== currentLineId) return;
    if (!events.some((existing) => existing.id === event.id)) events.push(event);
    reconcilePendingSubmission();
    render();
  });
  source.onerror = () => {
    status.textContent = "正在重连";
    status.classList.remove("online");
  };
}

async function fileAsBase64(entry) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(entry);
  });
}

file.addEventListener("change", async () => {
  errorView.textContent = "";
  try {
    for (const entry of file.files) {
      const response = await apiFetch("/api/attachments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: entry.name, mimeType: entry.type || "application/octet-stream", dataBase64: await fileAsBase64(entry) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      attachmentIds.push(result.id);
      attachmentDrafts.push({ id: result.id, name: result.name });
      renderAttachmentDrafts();
      saveDeviceState();
    }
  } catch (error) {
    errorView.textContent = error.message;
  } finally {
    file.value = "";
  }
});

linesView.addEventListener("change", async () => {
  errorView.textContent = "";
  saveDeviceState();
  try {
    const response = await apiFetch(`/api/lines/${encodeURIComponent(linesView.value)}/switch`, {
      method: "POST",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    currentLineId = result.id;
    events = [];
    nextBefore = null;
    await loadLines();
    await loadSnapshot();
    restoreDeviceState();
    reconcilePendingSubmission();
  } catch (error) {
    errorView.textContent = error.message;
    await loadLines();
  }
});

handoff.addEventListener("click", async () => {
  errorView.textContent = "";
  handoff.disabled = true;
  try {
    const response = await apiFetch("/api/handoff", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ maxRounds: 20 }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    await loadLines();
    await loadSnapshot();
  } catch (error) {
    errorView.textContent = error.message;
  } finally {
    handoff.disabled = false;
  }
});

fork.addEventListener("click", async () => {
  errorView.textContent = "";
  const name = window.prompt("测试分支名称", "模型测试");
  if (name === null) return;
  const model = window.prompt("模型名称（留空使用当前默认模型）", "");
  if (model === null) return;
  fork.disabled = true;
  try {
    const payload = { name };
    if (model.trim()) payload.model = model.trim();
    const response = await apiFetch("/api/branches", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    await loadLines();
  } catch (error) {
    errorView.textContent = error.message;
  } finally {
    fork.disabled = false;
  }
});

archiveBranch.addEventListener("click", async () => {
  if (!window.confirm("归档这个测试分支？内容会保留，但不会并入主线。")) return;
  errorView.textContent = "";
  saveDeviceState();
  try {
    const response = await apiFetch(`/api/branches/${encodeURIComponent(currentLineId)}/archive`, {
      method: "POST",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    currentLineId = "main";
    events = [];
    nextBefore = null;
    await loadLines();
    await loadSnapshot();
    restoreDeviceState();
    reconcilePendingSubmission();
  } catch (error) {
    errorView.textContent = error.message;
  }
});

function archiveTitle(archive) {
  const kind = archive.archiveKind === "branch" ? `测试分支 · ${archive.name ?? "未命名"}` : "主线 task";
  return `${kind} · ${new Date(archive.at).toLocaleString()}`;
}

async function loadArchives({ append = false } = {}) {
  const cursor = append && archiveCursor !== null ? `&cursor=${archiveCursor}` : "";
  const response = await apiFetch(`/api/archives?limit=30&query=${encodeURIComponent(archiveQuery.value)}${cursor}`);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  if (!append) archiveList.replaceChildren();
  for (const archive of result.archives) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = archiveTitle(archive);
    button.addEventListener("click", () => showArchive(archive.archiveId));
    archiveList.append(button);
  }
  if (!archiveList.children.length) archiveList.textContent = "没有匹配的档案。";
  archiveCursor = result.nextCursor;
  moreArchives.hidden = archiveCursor === null;
}

async function showArchive(archiveId) {
  const response = await apiFetch(`/api/archives/${encodeURIComponent(archiveId)}`);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  const fragments = [];
  const assistant = new Map();
  for (const event of result.events) {
    if (event.type === "user.message") {
      fragments.push(`青翎：${event.text ?? ""}`);
    } else if (event.type === "assistant.delta") {
      const key = event.itemId ?? event.turnId;
      if (!assistant.has(key)) {
        const holder = { text: "" };
        assistant.set(key, holder);
        fragments.push(holder);
      }
      assistant.get(key).text += event.delta ?? "";
    }
  }
  archiveDetail.textContent = fragments
    .map((entry) => typeof entry === "string" ? entry : `NightG：${entry.text}`)
    .join("\n\n") || "这份档案没有可读对话正文。";
}

openArchives.addEventListener("click", async () => {
  errorView.textContent = "";
  archiveQuery.value = "";
  archiveDetail.textContent = "选择一份档案查看。";
  archivesDialog.showModal();
  try {
    await loadArchives();
  } catch (error) {
    archiveDetail.textContent = error.message;
  }
});

archiveSearch.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await loadArchives();
  } catch (error) {
    archiveDetail.textContent = error.message;
  }
});

moreArchives.addEventListener("click", async () => {
  try {
    await loadArchives({ append: true });
  } catch (error) {
    archiveDetail.textContent = error.message;
  }
});

composer.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorView.textContent = "";
  send.disabled = true;
  message.disabled = true;
  try {
    const draft = { text: message.value, attachmentIds: [...attachmentIds] };
    pendingSubmission = preparePendingSubmission(
      pendingSubmission,
      draft,
      () => createClientMessageId(),
    );
    saveDeviceState();
    const response = await apiFetch("/api/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: pendingSubmission.text,
        attachmentIds: pendingSubmission.attachmentIds,
        clientMessageId: pendingSubmission.clientMessageId,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    message.value = "";
    attachmentIds = [];
    attachmentDrafts = [];
    pendingSubmission = null;
    renderAttachmentDrafts();
    saveDeviceState();
  } catch (error) {
    errorView.textContent = error.message;
  } finally {
    send.disabled = Boolean(sharedActiveTurnId || sharedTransition);
    message.disabled = false;
    message.focus();
  }
});

timeline.addEventListener("click", async (event) => {
  const decision = event.target.dataset.decision;
  const container = event.target.closest("[data-approval]");
  if (!decision || !container) return;
  try {
    const response = await apiFetch(`/api/approvals/${encodeURIComponent(container.dataset.approval)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
  } catch (error) {
    errorView.textContent = error.message;
  }
});

message.addEventListener("input", () => saveDeviceState());
timeline.addEventListener("scroll", () => saveDeviceState(), { passive: true });
window.addEventListener("pagehide", () => saveDeviceState());

themeButton.addEventListener("click", () => {
  const next = document.body.dataset.theme === "light" ? "dark" : "light";
  document.body.dataset.theme = next;
  localStorage.setItem("nightg:theme", next);
});

logoutButton.addEventListener("click", async () => {
  saveDeviceState();
  await apiFetch("/api/session", { method: "DELETE" });
  location.replace("/login.html");
});

await loadLines();
const initialSnapshot = await loadSnapshot();
restoreDeviceState();
reconcilePendingSubmission();
connectEvents(initialSnapshot.cursor ?? lastCursor);
