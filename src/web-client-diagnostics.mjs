import { appendFile, mkdir, rename, stat } from "node:fs/promises";
import path from "node:path";

const KINDS = new Set(["page-start", "pageshow", "pagehide", "visibility", "online", "offline", "js-error", "promise-error", "request-start", "request-end", "request-error", "request-slow", "sse-ready", "sse-error", "phase", "timeline-state"]);
const PHASES = new Set(["bootstrap-start", "bootstrap-ready", "lines-start", "lines-parsed", "snapshot-start", "snapshot-parsed", "snapshot-rendered"]);
const REQUESTS = new Set(["lines", "snapshot", "quota"]);

// Temporary blank-chat investigation: never retain request bodies, URLs, error
// messages/stacks, cookies, user-agent strings or conversation text.
export function sanitizeClientDiagnostic(value) {
  if (!value || !KINDS.has(value.kind)) return null;
  const result = { kind: value.kind };
  if (typeof value.pageId === "string" && /^[a-f0-9-]{8,40}$/i.test(value.pageId)) result.pageId = value.pageId;
  const at = typeof value.at === "string" ? Date.parse(value.at) : NaN;
  if (Number.isFinite(at)) result.at = new Date(at).toISOString();
  if (PHASES.has(value.phase)) result.phase = value.phase;
  if (REQUESTS.has(value.request)) result.request = value.request;
  for (const key of ["requestId", "status", "elapsedMs", "rows", "width", "height", "scrollTop", "scrollHeight", "clientHeight"]) {
    if (typeof value[key] === "number" && Number.isFinite(value[key])) result[key] = Math.max(0, Math.min(1e9, Math.round(value[key])));
  }
  for (const key of ["hidden", "online", "persisted", "hasRows", "mainSelected", "timelineHidden", "rowInViewport"]) {
    if (typeof value[key] === "boolean") result[key] = value[key];
  }
  return result;
}

export function createClientDiagnosticSink(runtimeDir, { maxBytes = 256 * 1024 } = {}) {
  const file = path.join(runtimeDir, "web-client-diagnostics.jsonl");
  let pending = Promise.resolve();
  return {
    file,
    record(entries) {
      const clean = (Array.isArray(entries) ? entries.slice(0, 20) : []).map(sanitizeClientDiagnostic).filter(Boolean);
      if (!clean.length) return Promise.resolve();
      const body = clean.map(entry => JSON.stringify({ receivedAt: new Date().toISOString(), ...entry }) + "\n").join("");
      const next = pending.then(async () => {
        await mkdir(runtimeDir, { recursive: true });
        let size = 0;
        try { size = (await stat(file)).size; } catch (error) { if (error.code !== "ENOENT") throw error; }
        if (size && size + Buffer.byteLength(body) > maxBytes) await rename(file, `${file}.previous`);
        await appendFile(file, body, "utf8");
      });
      pending = next.catch(() => {});
      return next;
    },
    flush: () => pending,
  };
}
