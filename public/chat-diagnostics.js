// Temporary, content-free diagnostics for the disappearing-chat investigation.
(() => {
  const rawFetch = window.fetch.bind(window);
  const pageId = crypto.randomUUID();
  const queue = [];
  let timer;
  let requestId = 0;
  let lastTimelineState;
  let lastHasRows;
  let phase = "bootstrap-start";
  const base = () => ({ pageId, at: new Date().toISOString(), hidden: document.hidden, online: navigator.onLine });
  function flush(beacon = false) {
    clearTimeout(timer);
    timer = null;
    if (!queue.length) return;
    const body = JSON.stringify({ entries: queue.splice(0, 20) });
    if (beacon && navigator.sendBeacon?.("/api/client-diagnostics", new Blob([body], { type: "application/json" }))) return;
    rawFetch("/api/client-diagnostics", {
      method: "POST", headers: { "content-type": "application/json" }, body,
      keepalive: true, signal: AbortSignal.timeout(5000),
    }).catch(() => {});
    if (queue.length) timer = setTimeout(flush, 750);
  }
  function record(kind, data = {}) {
    queue.push({ ...base(), kind, ...data });
    if (queue.length > 40) queue.shift();
    if (!timer) timer = setTimeout(flush, 750);
  }
  window.nightgDiagnostics = {
    mark(value) { phase = value; record("phase", { phase }); },
    record(kind) { record(kind); },
  };
  window.fetch = function(input, init) {
    // Only time the three read endpoints. Never examine bodies or message sends.
    const request = typeof input === "string"
      ? ({ "/api/lines": "lines", "/api/snapshot": "snapshot", "/api/quota": "quota" })[input.split("?")[0]]
      : undefined;
    if (!request || (init?.method && init.method !== "GET")) return rawFetch(input, init);
    const id = ++requestId;
    const start = performance.now();
    const details = () => ({ request, requestId: id, elapsedMs: performance.now() - start });
    record("request-start", details());
    const slow = setTimeout(() => record("request-slow", details()), 5000);
    return rawFetch(input, init).then(response => {
      record("request-end", { ...details(), status: response.status });
      return response;
    }, error => {
      record("request-error", details());
      throw error;
    }).finally(() => clearTimeout(slow));
  };
  function sampleTimeline() {
    if (document.hidden) return;
    const timeline = document.querySelector("#timeline");
    if (!timeline) return;
    const rect = timeline.getBoundingClientRect();
    const style = getComputedStyle(timeline);
    const hasRows = timeline.children.length > 0;
    lastHasRows = hasRows;
    const timelineHidden = style.display === "none" || style.visibility === "hidden" || rect.height <= 0;
    const rowInViewport = [...timeline.children].some(row => {
      const box = row.getBoundingClientRect();
      return box.bottom > rect.top && box.top < rect.bottom;
    });
    const state = JSON.stringify([hasRows, timelineHidden, rowInViewport]);
    if (state === lastTimelineState) return;
    lastTimelineState = state;
    record("timeline-state", {
      phase, hasRows, timelineHidden, rowInViewport, rows: timeline.children.length,
      width: rect.width, height: rect.height, scrollTop: timeline.scrollTop,
      scrollHeight: timeline.scrollHeight, clientHeight: timeline.clientHeight,
      mainSelected: document.querySelector("#main-line")?.getAttribute("aria-current") === "true",
    });
  }
  record("page-start");
  window.addEventListener("pageshow", event => { record("pageshow", { persisted: event.persisted }); sampleTimeline(); });
  window.addEventListener("pagehide", event => { record("pagehide", { persisted: event.persisted }); flush(true); });
  document.addEventListener("visibilitychange", () => { record("visibility"); sampleTimeline(); flush(); });
  for (const kind of ["online", "offline"]) window.addEventListener(kind, () => record(kind));
  window.addEventListener("error", () => record("js-error"), true);
  window.addEventListener("unhandledrejection", () => record("promise-error"));
  const timeline = document.querySelector("#timeline");
  // Streaming replaces rows frequently; do not measure layout on each token.
  if (timeline) new MutationObserver(() => {
    if ((timeline.children.length > 0) !== lastHasRows) sampleTimeline();
  }).observe(timeline, { childList: true });
  setInterval(sampleTimeline, 5000);
  sampleTimeline();
})();
