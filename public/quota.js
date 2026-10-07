export function quotaLabel(window, fallback) {
  const minutes = window?.windowDurationMins;
  const label = minutes === 10080 ? "本周" : minutes === 300 ? "5小时"
    : minutes > 0 ? (minutes % 60 === 0 ? `${minutes / 60}小时` : `${minutes}分钟`) : fallback;
  const percent = window?.remainingPercent;
  return `${label}剩余：${typeof percent === "number" && Number.isFinite(percent) ? `${Math.round(percent)}%` : "—"}`;
}

export function renderQuota(view, quota) {
  const spans = view.querySelectorAll("span");
  [quota?.primary, quota?.secondary].forEach((window, index) => {
    if (!spans[index]) return;
    spans[index].textContent = quotaLabel(window, index === 0 ? "5小时" : "本周");
    spans[index].title = window?.resetsAt
      ? `账号共享剩余额度；重置时间：${new Date(window.resetsAt * 1000).toLocaleString()}`
      : "账号共享剩余额度；暂无重置时间";
  });
  view.setAttribute("aria-label", "账号共享的剩余额度");
}

if (typeof document !== "undefined") {
  const view = document.querySelector(".quota");
  if (view) {
    let refreshing = false;
    const refresh = async () => {
      if (document.hidden || refreshing) return;
      refreshing = true;
      try {
        const response = await fetch("/api/quota", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error("quota unavailable");
        renderQuota(view, await response.json());
      } catch { renderQuota(view, null); }
      finally { refreshing = false; }
    };
    renderQuota(view, null);
    refresh();
    setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
  }
}
