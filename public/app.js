import {
  createClientMessageId,
  preparePendingSubmission,
  restorePendingSubmission,
  submissionFingerprint,
  submissionWasAccepted,
} from "/outbox.js";
import { buildTimelineBlocks, processEventText } from "/chat-view-model.mjs";
import { bindThemeButton } from "/theme.js";

const timeline = document.querySelector("#timeline");
const status = document.querySelector("#status");
const composer = document.querySelector("#composer");
const message = document.querySelector("#message");
const send = document.querySelector("#send");
const file = document.querySelector("#file");
const handoffFile = document.querySelector("#handoff-file");
const attachmentsView = document.querySelector("#attachments");
const errorView = document.querySelector("#error");
const linesView = document.querySelector("#lines");
const fork = document.querySelector("#fork");
const archiveBranch = document.querySelector("#archive-branch");
const loadOlder = document.querySelector("#load-older");
const compactionStatus = document.querySelector("#compaction-status");
const themeButton = document.querySelector("#theme");
const mainLineButton = document.querySelector("#main-line");
const branchMenuToggle = document.querySelector("#branch-menu-toggle");
const branchMenu = document.querySelector("#branch-menu");
const addMenuToggle = document.querySelector("#add-menu-toggle");
const addMenu = document.querySelector("#add-menu");

let events = [];
let attachmentIds = [];
let attachmentDrafts = [];
let pendingSubmission = null;
let lines = [];
let currentLineId = "main";
let nextBefore = null;
let logicalConversationId = "pending";
let lastCursor = 0;
let sharedRefresh = Promise.resolve();
let sharedActiveTurnId = null;
let sharedTransition = null;

function resizeMessageInput() {
  message.style.height = "auto";
  const maxHeight = Number.parseFloat(getComputedStyle(message).maxHeight);
  const nextHeight = Number.isFinite(maxHeight) ? Math.min(message.scrollHeight, maxHeight) : message.scrollHeight;
  message.style.height = `${nextHeight}px`;
  message.style.overflowY = Number.isFinite(maxHeight) && message.scrollHeight > maxHeight ? "auto" : "hidden";
}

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
    resizeMessageInput();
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
    resizeMessageInput();
    attachmentIds = [];
    attachmentDrafts = [];
    renderAttachmentDrafts();
  }
  errorView.textContent = "";
  saveDeviceState();
  return true;
}

bindThemeButton(themeButton);

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}年${pad(date.getMonth() + 1)}月${pad(date.getDate())}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function render({ preserveScroll = false } = {}) {
  const previousHeight = timeline.scrollHeight;
  const previousTop = timeline.scrollTop;
  const wasNearBottom = previousHeight - previousTop - timeline.clientHeight < 80;
  const resolvedApprovals = new Map(
    events
      .filter((event) => event.type === "approval.resolved" && event.approvalId)
      .map((event) => [event.approvalId, event]),
  );
  const requestedApprovalIds = new Set(
    events.filter((event) => event.type === "approval.requested").map((event) => event.approvalId),
  );
  const nodes = buildTimelineBlocks(events).map((block) => {
    if (block.kind === "user") {
      const row = document.createElement("section");
      row.className = "message-row user-message";
      const meta = document.createElement("div");
      meta.className = "message-meta";
      meta.textContent = `QL${formatTime(block.at) ? ` · ${formatTime(block.at)}` : ""}`;
      const bubble = document.createElement("article");
      bubble.className = "bubble user";
      const body = document.createElement("div");
      body.className = "message-text clamped";
      for (const attachment of block.attachments) {
        const label = document.createElement("span");
        label.className = "message-attachment";
        label.textContent = `📎 ${attachment.name}`;
        body.append(label);
      }
      const copy = document.createElement("span");
      copy.className = "message-copy";
      copy.textContent = block.text;
      body.append(copy);
      const toggle = document.createElement("button");
      toggle.className = "message-toggle";
      toggle.type = "button";
      toggle.textContent = "展开";
      toggle.hidden = true;
      toggle.addEventListener("click", () => {
        const collapsed = body.classList.toggle("clamped");
        toggle.textContent = collapsed ? "展开" : "收起";
      });
      bubble.append(body, toggle);
      row.append(meta, bubble);
      requestAnimationFrame(() => { toggle.hidden = copy.scrollHeight <= copy.clientHeight + 1; });
      return row;
    }

    const row = document.createElement("section");
    row.className = block.kind === "turn" ? "message-row assistant-turn" : "message-row standalone-process";
    if (block.kind === "turn") {
      const meta = document.createElement("div");
      meta.className = "message-meta";
      meta.textContent = `NightG${formatTime(block.at) ? ` · ${formatTime(block.at)}` : ""}`;
      row.append(meta);
    }
    const visibleProcess = block.process.filter((event) => event.type !== "approval.resolved" || !requestedApprovalIds.has(event.approvalId));
    if (visibleProcess.length) {
      const details = document.createElement("details");
      details.className = "process-card";
      details.open = !block.completed;
      const summary = document.createElement("summary");
      summary.textContent = "过程";
      const processBody = document.createElement("div");
      processBody.className = "process-body";
      for (const processEvent of visibleProcess) {
        const item = document.createElement("div");
        item.className = `event${processEvent.type === "error" || processEvent.type === "tool.failed" ? " error" : ""}`;
        item.textContent = processEventText(processEvent, resolvedApprovals);
        if (processEvent.type === "approval.requested" && !resolvedApprovals.has(processEvent.approvalId)) {
          item.dataset.approval = processEvent.approvalId;
          const actions = document.createElement("div");
          actions.className = "approval-actions";
          for (const [decision, label] of [["accept", "允许一次"], ["decline", "拒绝"]]) {
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.decision = decision;
            button.textContent = label;
            actions.append(button);
          }
          item.append(actions);
        }
        processBody.append(item);
      }
      details.append(summary, processBody);
      row.append(details);
    }
    if (block.response) {
      const reply = document.createElement("article");
      reply.className = "bubble assistant";
      for (const paragraph of block.response.split(/\n{2,}/)) {
        const content = document.createElement("span");
        content.className = "response-paragraph";
        content.textContent = paragraph;
        reply.append(content);
      }
      row.append(reply);
    }
    return row;
  });
  timeline.replaceChildren(...nodes);
  timeline.scrollTop = preserveScroll
    ? timeline.scrollHeight - previousHeight + previousTop
    : wasNearBottom ? timeline.scrollHeight : previousTop;
  const lastStarted = events.findLastIndex((event) => event.type === "compaction.started");
  const lastCompleted = events.findLastIndex((event) => event.type === "compaction.completed");
  compactionStatus.hidden = lastStarted <= lastCompleted;
}

async function loadSnapshot({ older = false } = {}) {
  window.nightgDiagnostics?.mark("snapshot-start");
  const before = older && nextBefore ? `&before=${encodeURIComponent(nextBefore)}` : "";
  const response = await apiFetch(`/api/snapshot?lineId=${encodeURIComponent(currentLineId)}&limit=250${before}`);
  if (!response.ok) throw new Error("无法读取本地时间线");
  const liveEvents = older ? [] : events;
  const snapshot = await response.json();
  window.nightgDiagnostics?.mark("snapshot-parsed");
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
  window.nightgDiagnostics?.mark("snapshot-rendered");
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
  window.nightgDiagnostics?.mark("lines-start");
  const response = await apiFetch("/api/lines");
  if (!response.ok) throw new Error("无法读取线路状态");
  const result = await response.json();
  window.nightgDiagnostics?.mark("lines-parsed");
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
  send.disabled = sharedBusy;
  linesView.disabled = Boolean(sharedTransition);
  fork.disabled = sharedBusy;
  archiveBranch.disabled = sharedBusy;
  fork.hidden = current?.kind !== "main";
  archiveBranch.hidden = current?.kind !== "branch";
  document.body.dataset.lineKind = current?.kind ?? "main";
  mainLineButton.setAttribute("aria-current", current?.kind === "main" ? "true" : "false");
  branchMenuToggle.setAttribute("aria-current", current?.kind === "branch" ? "true" : "false");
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
    window.nightgDiagnostics?.record?.("sse-ready");
    status.textContent = "";
    status.hidden = true;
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
    window.nightgDiagnostics?.record?.("sse-error");
    status.textContent = "正在重连…";
    status.hidden = false;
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
    addMenu.hidden = true;
    addMenuToggle.setAttribute("aria-expanded", "false");
  }
});

handoffFile.addEventListener("change", async () => {
  errorView.textContent = "";
  const entry = handoffFile.files?.[0];
  try {
    if (!entry) return;
    const response = await apiFetch("/api/w7/handoff-box", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: entry.name, mimeType: entry.type || "application/octet-stream", dataBase64: await fileAsBase64(entry) }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    errorView.textContent = `${result.name} 已放入递物箱；不会作为聊天附件发送。`;
  } catch (error) {
    errorView.textContent = error.message;
  } finally {
    handoffFile.value = "";
    addMenu.hidden = true;
    addMenuToggle.setAttribute("aria-expanded", "false");
  }
});

async function switchLine(lineId) {
  errorView.textContent = "";
  saveDeviceState();
  const response = await apiFetch(`/api/lines/${encodeURIComponent(lineId)}/switch`, { method: "POST" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  currentLineId = result.id;
  events = [];
  nextBefore = null;
  await loadLines();
  await loadSnapshot();
  restoreDeviceState();
  reconcilePendingSubmission();
}

linesView.addEventListener("change", async () => {
  try {
    await switchLine(linesView.value);
  } catch (error) {
    errorView.textContent = error.message;
    await loadLines();
  }
});

mainLineButton.addEventListener("click", async () => {
  if (currentLineId === "main") return;
  try { await switchLine("main"); } catch (error) { errorView.textContent = error.message; await loadLines(); }
});

branchMenuToggle.addEventListener("click", () => {
  branchMenu.hidden = !branchMenu.hidden;
  branchMenuToggle.setAttribute("aria-expanded", String(!branchMenu.hidden));
});

addMenuToggle.addEventListener("click", () => {
  addMenu.hidden = !addMenu.hidden;
  addMenuToggle.setAttribute("aria-expanded", String(!addMenu.hidden));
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
    resizeMessageInput();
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

message.addEventListener("input", () => {
  resizeMessageInput();
  saveDeviceState();
});
window.addEventListener("resize", resizeMessageInput);
timeline.addEventListener("scroll", () => saveDeviceState(), { passive: true });
window.addEventListener("pagehide", () => saveDeviceState());

window.nightgDiagnostics?.mark("bootstrap-start");
await loadLines();
const initialSnapshot = await loadSnapshot();
restoreDeviceState();
reconcilePendingSubmission();
connectEvents(initialSnapshot.cursor ?? lastCursor);
window.nightgDiagnostics?.mark("bootstrap-ready");
