import { bindThemeButton } from "/theme.js";

const calendar = document.querySelector("#calendar");
const calendarTitle = document.querySelector("#calendar-title");
const errorView = document.querySelector("#library-error");
let visibleMonth = new Date();
visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
bindThemeButton(document.querySelector("#library-theme"));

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
      button.addEventListener("click", () => location.assign(`/library-detail.html?view=diary&date=${encodeURIComponent(date)}`));
    }
    calendar.append(button);
  }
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

await run(renderCalendar);
