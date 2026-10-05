import { foregroundVersionOptions } from "/library-view-model.mjs";

const calendar = document.querySelector("#calendar");
const calendarTitle = document.querySelector("#calendar-title");
const diaryTitle = document.querySelector("#diary-title");
const diaryContent = document.querySelector("#diary-content");
const errorView = document.querySelector("#library-error");
let visibleMonth = new Date();
visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
let activeGame = null;

const savedTheme = localStorage.getItem("nightg:theme");
document.body.dataset.theme = savedTheme ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");

async function apiJson(input, init) {
  const response = await window.fetch(input, init);
  if (response.status === 401) {
    location.replace("/login.html");
    throw new Error("登录已失效，请重新输入访问码");
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function dateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

async function loadDiary(date) {
  const result = await apiJson(`/api/library/diaries/${encodeURIComponent(date)}`);
  diaryTitle.textContent = `${result.date} · 公开日记`;
  diaryContent.textContent = result.content;
}

async function renderCalendar() {
  const month = monthKey(visibleMonth);
  const result = await apiJson(`/api/library/diaries?month=${encodeURIComponent(month)}`);
  const marked = new Set(result.dates);
  calendarTitle.textContent = `${visibleMonth.getFullYear()} 年 ${visibleMonth.getMonth() + 1} 月`;
  calendar.replaceChildren();
  const firstWeekday = (visibleMonth.getDay() + 6) % 7;
  const days = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  for (let index = 0; index < firstWeekday; index += 1) {
    const blank = document.createElement("span");
    blank.className = "calendar-day blank";
    calendar.append(blank);
  }
  for (let day = 1; day <= days; day += 1) {
    const date = dateKey(visibleMonth.getFullYear(), visibleMonth.getMonth(), day);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "calendar-day";
    button.textContent = String(day);
    button.disabled = !marked.has(date);
    if (marked.has(date)) {
      button.classList.add("has-diary");
      button.setAttribute("aria-label", `${date}，有公开日记`);
      button.addEventListener("click", () => run(() => loadDiary(date)));
    }
    calendar.append(button);
  }
}

async function loadDocument(kind) {
  const index = await apiJson(`/api/library/documents/${kind}`);
  const select = document.querySelector(`#${kind}-version`);
  const meta = document.querySelector(`#${kind}-meta`);
  const content = document.querySelector(`#${kind}-content`);
  select.replaceChildren(...index.versions.map((entry) => {
    const option = document.createElement("option");
    option.value = entry.id;
    option.textContent = `${entry.id} · ${entry.updatedAt ? new Date(entry.updatedAt).toLocaleString() : "时间未知"}`;
    option.selected = entry.id === index.currentVersion;
    return option;
  }));
  const show = async () => {
    const entry = await apiJson(`/api/library/documents/${kind}/${encodeURIComponent(select.value)}`);
    meta.textContent = `修改来源：${entry.source || "未知 / 无可靠记录"}；当前对话实际加载版本：${index.loadedVersion || "未知"}`;
    content.textContent = entry.content;
    if (kind === "agents") {
      const diff = document.querySelector("#agents-diff");
      const position = index.versions.findIndex((item) => item.id === entry.id);
      if (position > 0) {
        const before = index.versions[position - 1].id;
        const result = await apiJson(`/api/library/documents/agents/diff?from=${encodeURIComponent(before)}&to=${encodeURIComponent(entry.id)}`);
        diff.textContent = `与相邻版本 ${before} 的差异：\n${result.content}`;
      } else diff.textContent = "这是最早保存版本，没有更早相邻版本可比较。";
    }
  };
  select.addEventListener("change", () => run(show));
  await show();
}

async function loadForeground() {
  const index = await apiJson("/api/library/foreground");
  const select = document.querySelector("#foreground-version");
  const versions = foregroundVersionOptions(index);
  select.replaceChildren(...versions.map((entry) => {
    const option = document.createElement("option");
    option.value = entry.version;
    option.textContent = entry.state === "empty"
      ? "当前 · 空"
      : `${entry.state === "current" ? "当前" : "历史"} · ${entry.version} · ${new Date(entry.updatedAt).toLocaleString()}`;
    return option;
  }));
  const show = async () => {
    if (!select.value) {
      document.querySelector("#foreground-meta").textContent = "当前眼前页为空。";
      document.querySelector("#foreground-content").textContent = "";
      return;
    }
    const entry = await apiJson(`/api/library/foreground/${encodeURIComponent(select.value)}`);
    document.querySelector("#foreground-meta").textContent = `${entry.source || "来源未知"}；约 ${[...entry.content].length} 字；软上限 ${index.softLimit} 字。`;
    document.querySelector("#foreground-content").textContent = entry.content;
  };
  select.addEventListener("change", () => run(show));
  await show();
}

function fileBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.readAsDataURL(file);
  });
}

async function loadHandoffBox() {
  const result = await apiJson("/api/w7/handoff-box");
  const list = document.querySelector("#handoff-box-items");
  list.replaceChildren(...result.items.map((entry) => {
    const item = document.createElement("li");
    item.textContent = `${entry.name} · ${entry.mimeType} · ${entry.size} B · ${entry.placedBy}`;
    return item;
  }));
  if (!result.items.length) {
    const empty = document.createElement("li");
    empty.textContent = "递物箱目前为空。";
    list.append(empty);
  }
}

async function uploadHandoffBox(file) {
  await apiJson("/api/w7/handoff-box", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: file.name, mimeType: file.type || "application/octet-stream", dataBase64: await fileBase64(file) }),
  });
  await loadHandoffBox();
}

function renderGame() {
  document.querySelector("#game-state").textContent = activeGame ? JSON.stringify(activeGame, null, 2) : "尚未开始。";
  document.querySelector("#game-save").disabled = !activeGame || activeGame.status !== "active";
  document.querySelector("#game-end").disabled = !activeGame || activeGame.status !== "active";
}

async function loadGames() {
  const result = await apiJson("/api/w7/games");
  const module = result.modules[0];
  document.querySelector("#game-module").textContent = module ? `${module.name} · ${module.id}` : "没有可用游戏模块。";
  document.querySelector("#game-start").dataset.moduleId = module?.id ?? "";
}

async function startGame() {
  const moduleId = document.querySelector("#game-start").dataset.moduleId;
  if (!moduleId) throw new Error("没有可用游戏模块");
  activeGame = await apiJson("/api/w7/games", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ moduleId }),
  });
  renderGame();
}

async function saveGame() {
  activeGame = await apiJson(`/api/w7/games/${encodeURIComponent(activeGame.id)}/save`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ note: `合成步骤 ${activeGame.state.step + 1}` }),
  });
  renderGame();
}

async function endGame() {
  activeGame = await apiJson(`/api/w7/games/${encodeURIComponent(activeGame.id)}/end`, { method: "POST" });
  renderGame();
}

async function loadCapabilities() {
  const result = await apiJson("/api/w8/capabilities");
  const moduleFact = (label, status, readyText) => status?.available === false
    ? `${label}：不可用（${status.error ?? "unknown"}）`
    : `${label}：${readyText(status)}`;
  const facts = [
    `数据边界：${result.sandboxOnly ? "W8 sandbox only" : "异常"}`,
    `长期主框：${result.compactionMovesThread === false ? "compaction 不搬 thread" : "异常"}`,
    moduleFact("fake recall", result.recall, (status) => status.routes.join(" / ")),
    moduleFact("记忆 provider", result.memory, (status) => status.kind),
    moduleFact("heartbeat", result.heartbeat, (status) => status.targetPolicy),
    moduleFact("多模态", result.multimodal, (status) => `${status.active}（未联网）`),
    moduleFact("游戏", result.gameHouse, (status) => `${status.modules.length} 个 sandbox module`),
    `递物箱：${result.handoffBox?.available ? "可用；不进入普通附件或聊天" : `不可用（${result.handoffBox?.error ?? "unknown"}）`}`,
    `canonical NightG：${result.canonicalNightGConnected ? "已连接" : "未连接"}`,
    `M7 runtime：${result.m7Connected ? "已连接" : "未连接"}`,
  ];
  document.querySelector("#capability-status").replaceChildren(...facts.map((fact) => {
    const item = document.createElement("li");
    item.textContent = fact;
    return item;
  }));
  document.querySelector("#tool-registry").textContent = result.tools
    .map((entry) => `${entry.name} · ${entry.category} · branch=${entry.branchAllowed}`)
    .join("\n");
}

async function loadLedger(reconcile = false) {
  const result = await apiJson("/api/library/ledger" + (reconcile ? "/reconcile" : ""), reconcile ? { method: "POST" } : undefined);
  document.querySelector("#ledger-balance").textContent = `当前余额：${result.balance} ${result.currency}`;
  const list = document.querySelector("#ledger-transactions");
  list.replaceChildren(...result.transactions.map((entry) => {
    const item = document.createElement("li");
    item.textContent = `${entry.at.slice(0, 10)} · ${entry.type === "expense" ? "−" : "+"}${entry.amount} · ${entry.label}`;
    return item;
  }));
  document.querySelector("#ledger-note").textContent = result.added.length
    ? `这次补入 ${result.added.length} 期已到期收入。`
    : "没有漏记的到期收入。";
}

async function run(action) {
  errorView.textContent = "";
  try { await action(); } catch (error) { errorView.textContent = error.message; }
}

document.querySelector("#previous-month").addEventListener("click", () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
  run(renderCalendar);
});
document.querySelector("#next-month").addEventListener("click", () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
  run(renderCalendar);
});
document.querySelector("#library-theme").addEventListener("click", () => {
  const next = document.body.dataset.theme === "light" ? "dark" : "light";
  document.body.dataset.theme = next;
  localStorage.setItem("nightg:theme", next);
});
document.querySelector("#reconcile-ledger").addEventListener("click", () => run(() => loadLedger(true)));
document.querySelector("#handoff-box-file").addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (file) run(() => uploadHandoffBox(file));
  event.target.value = "";
});
document.querySelector("#game-start").addEventListener("click", () => run(startGame));
document.querySelector("#game-save").addEventListener("click", () => run(saveGame));
document.querySelector("#game-end").addEventListener("click", () => run(endGame));

await run(() => Promise.all([
  renderCalendar(), loadDocument("agents"), loadDocument("personality"), loadForeground(), loadLedger(),
  loadHandoffBox(), loadGames(), loadCapabilities(),
]));
