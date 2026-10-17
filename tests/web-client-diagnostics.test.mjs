import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { randomUUID } from "node:crypto";
import { createClientDiagnosticSink, sanitizeClientDiagnostic } from "../src/web-client-diagnostics.mjs";

test("diagnostics allow only content-free metadata, never arbitrary strings", () => {
  const result = sanitizeClientDiagnostic({ kind: "request-end", pageId: "abcd-1234", at: "2026-10-17T01:00:00+08:00", request: "snapshot", requestId: 3, status: 200, elapsedMs: 6.7, rows: 4, hidden: false,
    body: "PRIVATE", message: "PRIVATE", stack: "PRIVATE", token: "PRIVATE", cookie: "PRIVATE", url: "PRIVATE", userAgent: "PRIVATE", phase: "PRIVATE" });
  assert.deepEqual(result, { kind: "request-end", pageId: "abcd-1234", at: "2026-10-16T17:00:00.000Z", request: "snapshot", requestId: 3, status: 200, elapsedMs: 7, rows: 4, hidden: false });
  assert.equal(sanitizeClientDiagnostic({ kind: "PRIVATE" }), null);
  assert.deepEqual(sanitizeClientDiagnostic({ kind: "js-error", rows: "PRIVATE", request: "PRIVATE", pageId: "PRIVATE" }), { kind: "js-error" });
});

test("diagnostic log keeps only current and previous bounded files", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-client-diagnostic-"));
  try {
    const sink = createClientDiagnosticSink(root, { maxBytes: 200 });
    for (let requestId = 0; requestId < 4; requestId++) await sink.record([{ kind: "request-end", requestId, request: "lines", message: "PRIVATE" }]);
    await sink.flush();
    const files = await readdir(root);
    assert.deepEqual(files.sort(), ["web-client-diagnostics.jsonl", "web-client-diagnostics.jsonl.previous"]);
    for (const file of files) {
      assert.ok((await stat(path.join(root, file))).size <= 200);
      assert.doesNotMatch(await readFile(path.join(root, file), "utf8"), /PRIVATE/);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("browser timing preserves fetch results/errors and records blank transitions without chat text", async () => {
  const source = await readFile(new URL("../public/chat-diagnostics.js", import.meta.url), "utf8");
  const timers = new Map(), listeners = new Map(), posts = [];
  let serial = 0, observeMutation, layoutReads = 0, fail = false;
  const response = { status: 200, privateBody: "PRIVATE" };
  const failure = new Error("PRIVATE");
  const timeline = { children: [], scrollTop: 0, scrollHeight: 100, clientHeight: 100,
    getBoundingClientRect() { layoutReads++; return { top: 0, bottom: 100, width: 300, height: 100 }; } };
  const window = { addEventListener(name, callback) { listeners.set(name, callback); },
    async fetch(input, init) {
      if (input === "/api/client-diagnostics") { posts.push(JSON.parse(init.body)); return { status: 204 }; }
      if (fail) throw failure;
      return response;
    } };
  const document = { hidden: false, addEventListener() {}, querySelector(selector) { return selector === "#timeline" ? timeline : { getAttribute: () => "true" }; } };
  vm.runInNewContext(source, { window, document, navigator: { onLine: true }, crypto: { randomUUID }, performance, Date, JSON, Blob, AbortSignal,
    setTimeout(callback, delay) { const id = ++serial; timers.set(id, { callback, delay }); return id; }, clearTimeout(id) { timers.delete(id); }, setInterval() {},
    getComputedStyle: () => ({ display: "flex", visibility: "visible" }),
    MutationObserver: class { constructor(callback) { observeMutation = callback; } observe() {} },
  });
  assert.equal(await window.fetch("/api/snapshot?lineId=PRIVATE"), response);
  fail = true;
  await assert.rejects(window.fetch("/api/lines"), error => error === failure);
  fail = false;
  const row = { textContent: "PRIVATE", getBoundingClientRect: () => ({ top: 10, bottom: 30 }) };
  timeline.children = [row]; observeMutation();
  const measured = layoutReads;
  for (let i = 0; i < 100; i++) observeMutation();
  assert.equal(layoutReads, measured, "no layout work for streaming row replacements while still nonempty");
  timeline.children = []; observeMutation();
  listeners.get("error")({ message: "PRIVATE", error: failure });
  window.nightgDiagnostics.record("sse-error");
  for (const [id, entry] of [...timers]) if (entry.delay === 750) { timers.delete(id); entry.callback(); }
  const entries = posts.flatMap(post => post.entries);
  assert.ok(entries.some(e => e.kind === "request-end" && e.request === "snapshot" && e.status === 200));
  assert.ok(entries.some(e => e.kind === "request-error"));
  assert.ok(entries.some(e => e.kind === "timeline-state" && e.hasRows));
  assert.ok(entries.some(e => e.kind === "timeline-state" && !e.hasRows));
  assert.ok(entries.some(e => e.kind === "sse-error"));
  assert.doesNotMatch(JSON.stringify(posts), /PRIVATE/);
});
