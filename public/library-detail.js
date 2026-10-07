import { foregroundVersionOptions } from "/library-view-model.mjs";
import { bindThemeButton } from "/theme.js";

const content = document.querySelector("#detail-content");
const errorView = document.querySelector("#detail-error");
const view = new URLSearchParams(location.search).get("view") ?? "agents";
bindThemeButton(document.querySelector("#detail-theme"));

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

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function pageHeading(title, eyebrow = "只读") {
  const heading = element("header", "detail-heading");
  heading.append(element("p", "eyebrow", eyebrow), element("h1", "", title));
  content.append(heading);
  document.title = `NightG · ${title}`;
}

async function documentPage(kind, title) {
  pageHeading(title, kind === "agents" ? "规则资料" : "某一时间点的自述");
  const index = await apiJson(`/api/library/documents/${kind}`);
  const body = element("section", "reading-block");
  const meta = element("p", "muted");
  const text = element("pre", "document-content");
  const historyHeading = element("h2", "history-title", "历史版本");
  const select = element("select", "version-select");
  const diff = kind === "agents" ? element("pre", "diff-view") : null;
  for (const entry of index.versions) {
    const option = element("option", "", `${entry.id} · ${entry.updatedAt ? new Date(entry.updatedAt).toLocaleString() : "时间未知"}`);
    option.value = entry.id;
    option.selected = entry.id === index.currentVersion;
    select.append(option);
  }
  const show = async () => {
    const entry = await apiJson(`/api/library/documents/${kind}/${encodeURIComponent(select.value)}`);
    meta.textContent = `修改来源：${entry.source || "未知 / 无可靠记录"}；当前对话实际加载版本：${index.loadedVersion || "未知"}`;
    text.textContent = entry.content;
    if (diff) {
      const position = index.versions.findIndex((item) => item.id === entry.id);
      if (position > 0) {
        const before = index.versions[position - 1].id;
        const result = await apiJson(`/api/library/documents/agents/diff?from=${encodeURIComponent(before)}&to=${encodeURIComponent(entry.id)}`);
        diff.textContent = `与相邻版本 ${before} 的差异：\n${result.content}`;
      } else {
        diff.textContent = "这是最早保存版本，没有更早相邻版本可比较。";
      }
    }
  };
  select.addEventListener("change", () => run(show));
  body.append(meta, text, historyHeading, select);
  if (diff) body.append(diff);
  content.append(body);
  await show();
}

async function foregroundPage() {
  pageHeading("眼前页", "NightG 自己维护 · 青翎只读");
  const index = await apiJson("/api/library/foreground");
  const body = element("section", "reading-block");
  const meta = element("p", "muted");
  const text = element("pre", "document-content");
  const historyHeading = element("h2", "history-title", "历史版本");
  const select = element("select", "version-select");
  for (const entry of foregroundVersionOptions(index)) {
    const label = entry.state === "empty" ? "当前 · 空" : `${entry.state === "current" ? "当前" : "历史"} · ${entry.version} · ${new Date(entry.updatedAt).toLocaleString()}`;
    const option = element("option", "", label);
    option.value = entry.version;
    select.append(option);
  }
  const show = async () => {
    if (!select.value) {
      meta.textContent = "当前眼前页为空。";
      text.textContent = "";
      return;
    }
    const entry = await apiJson(`/api/library/foreground/${encodeURIComponent(select.value)}`);
    meta.textContent = `${entry.source || "来源未知"}；约 ${[...entry.content].length} 字；软上限 ${index.softLimit} 字。`;
    text.textContent = entry.content;
  };
  select.addEventListener("change", () => run(show));
  body.append(meta, text, historyHeading, select);
  content.append(body);
  await show();
}

async function ledgerPage() {
  pageHeading("小账本", "余额与流水 · 点击补账才记入固定收入");
  const body = element("section", "reading-block ledger-block");
  const purpose = element("p", "ledger-purpose");
  const rules = element("section", "ledger-rules");
  const rulesText = element("pre", "document-content");
  rules.append(element("h2", "history-title", "原账本规则"), rulesText,
    element("p", "muted", "当前网页补账方式：打开只查看；点击“一键补账”才记入已到期的固定收入，不重复入账。原文关于当场手工记账的说明保留作历史记录。"));
  const summary = element("div", "ledger-summary");
  const balance = element("strong", "ledger-balance");
  const reconcile = element("button", "warm-button", "一键补账");
  summary.append(balance, reconcile);
  const note = element("p", "muted");
  const original = element("pre", "document-content");
  original.hidden = true;
  const tableWrap = element("div", "ledger-table-wrap");
  const table = element("table", "ledger-table");
  const head = element("thead");
  const headRow = element("tr");
  for (const label of ["日期", "收入", "支出", "事由", "备注"]) headRow.append(element("th", "", label));
  head.append(headRow);
  const rows = element("tbody");
  let canReconcile = true;
  table.append(head, rows);
  tableWrap.append(table);
  body.append(purpose, summary, note, rules, tableWrap, original);
  content.append(body);
  const load = async (doReconcile = false) => {
    const result = await apiJson(`/api/library/ledger${doReconcile ? "/reconcile" : ""}`, doReconcile ? { method: "POST" } : undefined);
    const readable = result.balance !== null && result.balance !== undefined;
    canReconcile = readable;
    balance.textContent = readable ? `当前余额：${result.balance} ${result.currency}` : "余额暂未识别";
    reconcile.disabled = !readable;
    tableWrap.hidden = !readable;
    original.hidden = readable;
    original.textContent = readable ? "" : result.content ?? "";
    purpose.textContent = result.description ?? "";
    purpose.hidden = !purpose.textContent;
    rulesText.textContent = result.rulesText ?? "";
    rules.hidden = !rulesText.textContent;
    rows.replaceChildren(...result.transactions.map((entry) => {
      const row = element("tr");
      for (const [className, value] of [
        ["", entry.at.slice(0, 10)],
        ["amount income", entry.type === "income" ? String(entry.amount) : "—"],
        ["amount expense", entry.type === "expense" ? String(entry.amount) : "—"],
        ["", entry.label],
        ["muted", entry.note || (entry.fixtureOnly ? "sandbox" : "—")],
      ]) {
        const cell = element("td", className);
        cell.append(element("span", "ledger-value", value));
        row.append(cell);
      }
      return row;
    }));
    note.hidden = readable;
    note.textContent = readable ? "" : `保留账本原文；${result.parseError || "尚未接入流水"}`;
  };
  reconcile.addEventListener("click", () => run(async () => {
    reconcile.disabled = true;
    try { await load(true); } finally { reconcile.disabled = !canReconcile; }
  }));
  await load();
}

async function diaryPage() {
  const date = new URLSearchParams(location.search).get("date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) throw new Error("缺少有效的公开日记日期");
  const result = await apiJson(`/api/library/diaries/${encodeURIComponent(date)}`);
  pageHeading(`${result.date} · 公开日记`, "公开日记 · 只读");
  const body = element("section", "reading-block diary-detail");
  body.textContent = result.content;
  content.append(body);
}

function gamesPage() {
  pageHeading("游戏小屋", "通用入口");
  const body = element("section", "reading-block game-entry-page");
  const icon = element("img", "game-entry-icon");
  icon.src = "/assets/w9/data-games.webp";
  icon.alt = "";
  body.append(icon);
  content.append(body);
}

async function run(action) {
  errorView.textContent = "";
  try { await action(); } catch (error) { errorView.textContent = error.message; }
}

const routes = {
  agents: () => documentPage("agents", "AGENTS"),
  personality: () => documentPage("personality", "人格自述"),
  foreground: foregroundPage,
  ledger: ledgerPage,
  diary: diaryPage,
  games: gamesPage,
};

if (!routes[view]) {
  errorView.textContent = "没有这个资料页面。";
} else {
  await run(routes[view]);
}
