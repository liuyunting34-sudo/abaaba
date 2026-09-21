import { foregroundVersionOptions } from "/library-view-model.mjs";

const calendar = document.querySelector("#calendar");
const calendarTitle = document.querySelector("#calendar-title");
const diaryTitle = document.querySelector("#diary-title");
const diaryContent = document.querySelector("#diary-content");
const errorView = document.querySelector("#library-error");
let visibleMonth = new Date();
visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);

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

await run(() => Promise.all([
  renderCalendar(), loadDocument("agents"), loadDocument("personality"), loadForeground(), loadLedger(),
]));
