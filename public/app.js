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
const autoHandoff = document.querySelector("#auto-handoff");
const compactionStatus = document.querySelector("#compaction-status");

let events = [];
let attachmentIds = [];
let pendingSubmission = null;
let lines = [];
let currentLineId = "main";
let nextBefore = null;
let archiveCursor = null;

function escapeText(value) {
  const node = document.createElement("span");
  node.textContent = value ?? "";
  return node.innerHTML;
}

function render({ preserveScroll = false } = {}) {
  const previousHeight = timeline.scrollHeight;
  const previousTop = timeline.scrollTop;
  const parts = [];
  const assistant = new Map();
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
      parts.push(`<div class="event" data-approval="${escapeText(event.approvalId)}">等待审核：${escapeText(event.command ?? event.method)}<div class="approval-actions"><button data-decision="accept">允许一次</button><button data-decision="decline">拒绝</button></div></div>`);
    } else if (event.type === "approval.resolved") {
      parts.push(`<div class="event">审核已处理：${escapeText(event.decision)}</div>`);
    } else if (event.type === "compaction.started") {
      parts.push(`<div class="event">正在压缩…</div>`);
    } else if (event.type === "compaction.completed") {
      parts.push(`<div class="event">压缩已完成</div>`);
    } else if (event.type === "handoff.completed" && event.trigger?.type === "first_compaction") {
      parts.push(`<div class="event">已在回复落盘后自动承接</div>`);
    } else if (event.type === "auto_handoff.failed") {
      parts.push(`<div class="event error">自动换框未执行：${escapeText(event.message)}</div>`);
    } else if (event.type === "error") {
      parts.push(`<div class="event error">错误：${escapeText(event.message)}</div>`);
    }
  }
  timeline.innerHTML = parts
    .map((part) => (typeof part === "string" ? part : `<article class="bubble assistant">${escapeText(part.text)}</article>`))
    .join("");
  timeline.scrollTop = preserveScroll
    ? timeline.scrollHeight - previousHeight + previousTop
    : timeline.scrollHeight;
  const lastStarted = events.findLastIndex((event) => event.type === "compaction.started");
  const lastCompleted = events.findLastIndex((event) => event.type === "compaction.completed");
  compactionStatus.hidden = lastStarted <= lastCompleted;
}

async function loadSnapshot({ older = false } = {}) {
  const before = older && nextBefore ? `&before=${encodeURIComponent(nextBefore)}` : "";
  const response = await fetch(`/api/snapshot?lineId=${encodeURIComponent(currentLineId)}&limit=250${before}`);
  if (!response.ok) throw new Error("无法读取本地时间线");
  const liveEvents = older ? [] : events;
  const snapshot = await response.json();
  currentLineId = snapshot.state.currentLineId ?? currentLineId;
  autoHandoff.checked = Boolean(snapshot.state.automation?.autoHandoffAfterCompaction);
  events = older ? [...snapshot.events, ...events] : snapshot.events;
  nextBefore = snapshot.nextBefore;
  loadOlder.hidden = !nextBefore;
  for (const event of liveEvents) {
    if (!events.some((existing) => existing.id === event.id)) events.push(event);
  }
  render({ preserveScroll: older });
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
  const response = await fetch("/api/lines");
  if (!response.ok) throw new Error("无法读取线路状态");
  const result = await response.json();
  lines = result.lines;
  currentLineId = result.currentLineId ?? "main";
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
  handoff.hidden = !current;
  fork.hidden = current?.kind !== "main";
  archiveBranch.hidden = current?.kind !== "branch";
  document.body.dataset.lineKind = current?.kind ?? "main";
}

autoHandoff.addEventListener("change", async () => {
  errorView.textContent = "";
  autoHandoff.disabled = true;
  try {
    const response = await fetch("/api/automation/auto-handoff", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled: autoHandoff.checked }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    autoHandoff.checked = result.autoHandoffAfterCompaction;
  } catch (error) {
    errorView.textContent = error.message;
    autoHandoff.checked = !autoHandoff.checked;
  } finally {
    autoHandoff.disabled = false;
  }
});

function connectEvents() {
  const source = new EventSource("/api/events");
  source.addEventListener("ready", () => {
    status.textContent = "已连接";
    status.classList.add("online");
  });
  source.addEventListener("timeline", (entry) => {
    const event = JSON.parse(entry.data);
    if ((event.lineId ?? "main") !== currentLineId) return;
    if (!events.some((existing) => existing.id === event.id)) events.push(event);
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
      const response = await fetch("/api/attachments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: entry.name, mimeType: entry.type || "application/octet-stream", dataBase64: await fileAsBase64(entry) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      attachmentIds.push(result.id);
      const chip = document.createElement("span");
      chip.className = "attachment";
      chip.textContent = `📎 ${result.name}`;
      attachmentsView.append(chip);
      attachmentsView.hidden = false;
    }
  } catch (error) {
    errorView.textContent = error.message;
  } finally {
    file.value = "";
  }
});

linesView.addEventListener("change", async () => {
  errorView.textContent = "";
  try {
    const response = await fetch(`/api/lines/${encodeURIComponent(linesView.value)}/switch`, {
      method: "POST",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    currentLineId = result.id;
    events = [];
    nextBefore = null;
    await loadLines();
    await loadSnapshot();
  } catch (error) {
    errorView.textContent = error.message;
    await loadLines();
  }
});

handoff.addEventListener("click", async () => {
  errorView.textContent = "";
  handoff.disabled = true;
  try {
    const response = await fetch("/api/handoff", {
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
    const response = await fetch("/api/branches", {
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
  try {
    const response = await fetch(`/api/branches/${encodeURIComponent(currentLineId)}/archive`, {
      method: "POST",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    currentLineId = "main";
    events = [];
    nextBefore = null;
    await loadLines();
    await loadSnapshot();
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
  const response = await fetch(`/api/archives?limit=30&query=${encodeURIComponent(archiveQuery.value)}${cursor}`);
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
  const response = await fetch(`/api/archives/${encodeURIComponent(archiveId)}`);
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
    const fingerprint = JSON.stringify(draft);
    if (!pendingSubmission || pendingSubmission.fingerprint !== fingerprint) {
      pendingSubmission = {
        fingerprint,
        clientMessageId: crypto.randomUUID(),
        ...draft,
      };
    }
    const response = await fetch("/api/messages", {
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
    pendingSubmission = null;
    attachmentsView.replaceChildren();
    attachmentsView.hidden = true;
  } catch (error) {
    errorView.textContent = error.message;
  } finally {
    send.disabled = false;
    message.disabled = false;
    message.focus();
  }
});

timeline.addEventListener("click", async (event) => {
  const decision = event.target.dataset.decision;
  const container = event.target.closest("[data-approval]");
  if (!decision || !container) return;
  try {
    const response = await fetch(`/api/approvals/${encodeURIComponent(container.dataset.approval)}`, {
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

connectEvents();
await loadLines();
await loadSnapshot();
