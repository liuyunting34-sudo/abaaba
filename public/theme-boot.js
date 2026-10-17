// Paint the saved appearance before body markup; never touch chat state.
(() => {
  let theme = "dark";
  try {
    const saved = localStorage.getItem("nightg:theme");
    if (["dark", "light", "lite"].includes(saved)) theme = saved;
  } catch {}
  document.documentElement.dataset.theme = theme;
})();
