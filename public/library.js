const calendar = document.querySelector("#calendar");
const calendarTitle = document.querySelector("#calendar-title");
const diaryTitle = document.querySelector("#diary-title");
const diaryContent = document.querySelector("#diary-content");
const errorView = document.querySelector("#library-error");
const archiveSearch = document.querySelector("#library-archive-search");
const archiveQuery = document.querySelector("#library-archive-query");
const archiveList = document.querySelector("#library-archive-list");
const archiveDetail = document.querySelector("#library-archive-detail");
const moreArchives = document.querySelector("#library-more-archives");
let visibleMonth = new Date();
visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
let archiveCursor = null;

const savedTheme = localStorage.getItem("nightg:theme");
document.body.dataset.theme = savedTheme ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");

async function apiFetch(input, init) {
  const response = await window.fetch(input, init);
  if (response.status === 401) {
    location.replace("/login.html");
    throw new Error("登录已失效，请重新输入访问码");
  }
  return response;
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function dateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

async function loadDiary(date) {
  errorView.textContent = "";
  const response = await apiFetch(`/api/library/diaries/${encodeURIComponent(date)}`);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  diaryTitle.textContent = `${result.date} · 公开日记`;
  diaryContent.textContent = result.content;
}

async function renderCalendar() {
  errorView.textContent = "";
  const month = monthKey(visibleMonth);
  const response = await apiFetch(`/api/library/diaries?month=${encodeURIComponent(month)}`);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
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
      button.addEventListener("click", () => loadDiary(date).catch((error) => {
        errorView.textContent = error.message;
      }));
    }
    calendar.append(button);
  }
}

function archiveTitle(entry) {
  const kind = entry.archiveKind === "branch" ? `测试分支 · ${entry.name ?? "未命名"}` : "主线 task";
  return `${kind} · ${new Date(entry.at).toLocaleString()}`;
}

async function showArchive(archiveId) {
  const response = await apiFetch(`/api/archives/${encodeURIComponent(archiveId)}`);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  const fragments = [];
  const assistant = new Map();
  for (const event of result.events) {
    if (event.type === "user.message") fragments.push(`青翎：${event.text ?? ""}`);
    else if (event.type === "assistant.delta") {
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

async function loadArchives({ append = false } = {}) {
  const cursor = append && archiveCursor !== null ? `&cursor=${archiveCursor}` : "";
  const response = await apiFetch(`/api/archives?limit=30&query=${encodeURIComponent(archiveQuery.value)}${cursor}`);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  if (!append) archiveList.replaceChildren();
  for (const entry of result.archives) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = archiveTitle(entry);
    button.addEventListener("click", () => showArchive(entry.archiveId).catch((error) => {
      archiveDetail.textContent = error.message;
    }));
    archiveList.append(button);
  }
  if (!archiveList.children.length) archiveList.textContent = "还没有小网页 task 档案。";
  archiveCursor = result.nextCursor;
  moreArchives.hidden = archiveCursor === null;
}

document.querySelector("#previous-month").addEventListener("click", () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
  renderCalendar().catch((error) => { errorView.textContent = error.message; });
});
document.querySelector("#next-month").addEventListener("click", () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
  renderCalendar().catch((error) => { errorView.textContent = error.message; });
});
document.querySelector("#library-theme").addEventListener("click", () => {
  const next = document.body.dataset.theme === "light" ? "dark" : "light";
  document.body.dataset.theme = next;
  localStorage.setItem("nightg:theme", next);
});
archiveSearch.addEventListener("submit", (event) => {
  event.preventDefault();
  loadArchives().catch((error) => { archiveDetail.textContent = error.message; });
});
moreArchives.addEventListener("click", () => {
  loadArchives({ append: true }).catch((error) => { archiveDetail.textContent = error.message; });
});

await Promise.all([renderCalendar(), loadArchives()]);
