export function applySavedTheme() {
  const saved = localStorage.getItem("nightg:theme");
  document.body.dataset.theme = saved ?? "dark";
}

export function bindThemeButton(button) {
  applySavedTheme();
  button?.addEventListener("click", () => {
    const next = document.body.dataset.theme === "light" ? "dark" : "light";
    document.body.dataset.theme = next;
    localStorage.setItem("nightg:theme", next);
  });
}
