const timeline = document.querySelector("#timeline");
const status = document.querySelector("#status");
const composer = document.querySelector("#composer");
const message = document.querySelector("#message");
const send = document.querySelector("#send");
const file = document.querySelector("#file");
const attachmentsView = document.querySelector("#attachments");
const errorView = document.querySelector("#error");

let events = [];
let attachmentIds = [];
let pendingSubmission = null;

function escapeText(value) {
  const node = document.createElement("span");
  node.textContent = value ?? "";
  return node.innerHTML;
}

function render() {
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
    } else if (event.type === "error") {
      parts.push(`<div class="event error">错误：${escapeText(event.message)}</div>`);
    }
  }
  timeline.innerHTML = parts
    .map((part) => (typeof part === "string" ? part : `<article class="bubble assistant">${escapeText(part.text)}</article>`))
    .join("");
  timeline.scrollTop = timeline.scrollHeight;
}

async function loadSnapshot() {
  const response = await fetch("/api/snapshot");
  if (!response.ok) throw new Error("无法读取本地时间线");
  const liveEvents = events;
  events = (await response.json()).events;
  for (const event of liveEvents) {
    if (!events.some((existing) => existing.id === event.id)) events.push(event);
  }
  render();
}

function connectEvents() {
  const source = new EventSource("/api/events");
  source.addEventListener("ready", () => {
    status.textContent = "已连接";
    status.classList.add("online");
  });
  source.addEventListener("timeline", (entry) => {
    const event = JSON.parse(entry.data);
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
await loadSnapshot();
