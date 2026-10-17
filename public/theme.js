const THEMES = ["dark", "light", "lite"];
const LABELS = { dark: "插画深色", light: "原浅色", lite: "Lite 轻量" };

function savedTheme() {
  let saved;
  try { saved = localStorage.getItem("nightg:theme"); } catch {}
  return THEMES.includes(saved ?? "dark") ? saved ?? "dark" : "dark";
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.body.dataset.theme = theme;
  if (theme !== "lite") {
    for (const image of document.querySelectorAll("img[data-theme-src]")) {
      image.src = image.dataset.themeSrc;
      image.removeAttribute("data-theme-src");
    }
  }
}

export function applySavedTheme() { applyTheme(savedTheme()); }

// Only decorative images opt into this. User attachments keep their own src.
export function setThemeImage(image, source) {
  image.dataset.themeSrc = source;
  if (document.documentElement.dataset.theme !== "lite") {
    image.src = source;
    image.removeAttribute("data-theme-src");
  }
}

export function bindThemeButton(button) {
  applySavedTheme();
  const describe = () => {
    if (!button) return;
    const current = document.body.dataset.theme;
    const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
    button.title = `当前：${LABELS[current]}；点击切换到${LABELS[next]}`;
    button.setAttribute("aria-label", button.title);
  };
  describe();
  button?.addEventListener("click", () => {
    const next = THEMES[(THEMES.indexOf(document.body.dataset.theme) + 1) % THEMES.length];
    applyTheme(next);
    try { localStorage.setItem("nightg:theme", next); } catch {}
    describe();
  });
}
