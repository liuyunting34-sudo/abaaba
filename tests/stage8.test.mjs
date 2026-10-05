import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { AttachmentStore } from "../src/attachment-store.mjs";
import { ChatService } from "../src/chat-service.mjs";
import { createDefaultToolRegistry } from "../src/default-tool-registry.mjs";
import { HandoffBoxStore, SandboxMemoryProvider, SandboxRecallProvider } from "../src/w7-sandbox.mjs";
import { backupW8Runtime, restoreW8Runtime } from "../src/w8-snapshot.mjs";
import { createApplication } from "../src/server.mjs";
import { TimelineStore } from "../src/timeline-store.mjs";

const TOKEN = "stage8-test-access-token-123456789";

class W8Remote {
  constructor() {
    this.threadId = "w8-long-running-main";
    this.threadStarts = 0;
    this.threadResumes = 0;
    this.turns = [];
    this.injections = [];
  }
}

class W8Transport extends EventEmitter {
  constructor(remote) {
    super();
    this.remote = remote;
    this.ready = false;
    this.sessionId = `w8-${Math.random()}`;
  }
  async start() { this.ready = true; }
  close() { this.ready = false; }
  async request(method, params) {
    if (method === "thread/start") {
      this.remote.threadStarts += 1;
      return { thread: { id: this.remote.threadId } };
    }
    if (method === "thread/resume") {
      this.remote.threadResumes += 1;
      return { thread: { id: params.threadId } };
    }
    if (method === "thread/read") return { thread: { id: params.threadId, turns: structuredClone(this.remote.turns) } };
    if (method === "thread/inject_items") {
      this.remote.injections.push({ threadId: params.threadId, items: structuredClone(params.items) });
      return {};
    }
    if (method === "turn/start") {
      const turn = {
        id: `w8-turn-${this.remote.turns.length + 1}`,
        status: "inProgress",
        items: [{ type: "userMessage", clientId: params.clientUserMessageId, content: params.input }],
      };
      this.remote.turns.push(turn);
      return { turn: { id: turn.id } };
    }
    if (method === "turn/interrupt") {
      const turn = this.remote.turns.find((entry) => entry.id === params.turnId);
      if (turn) turn.status = "interrupted";
      return {};
    }
    if (method === "thread/archive") return {};
    throw new Error(`unexpected W8 transport method ${method}`);
  }
  complete(turnId) {
    const turn = this.remote.turns.find((entry) => entry.id === turnId);
    turn.status = "completed";
    this.emit("notification", { method: "turn/completed", params: { threadId: this.remote.threadId, turn: structuredClone(turn) } });
  }
}

class IdleTransport extends EventEmitter {
  constructor() { super(); this.ready = false; this.sessionId = "w8-idle"; }
  async start() { this.ready = true; }
  close() { this.ready = false; }
}

async function waitFor(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for W8 condition");
}

async function makeChat(runtime, remote) {
  const memory = await new SandboxMemoryProvider(path.join(runtime, "w7-sandbox", "memory-provider"), {
    initialForeground: {
      current: { version: "w8-current", updatedAt: "2026-10-05T00:00:00Z", source: "NightG 自写的当前眼前页", visibility: "public", content: "W8 合成眼前页" },
      history: [],
    },
  }).init();
  const attachmentStore = await new AttachmentStore(path.join(runtime, "attachments")).init();
  const transport = new W8Transport(remote);
  const chat = await new ChatService({
    store: await new TimelineStore(runtime).init(),
    attachmentStore,
    memoryProvider: memory,
    workspaceDir: path.dirname(runtime),
    transportFactory: () => transport,
  }).init();
  return { chat, transport, memory, attachmentStore };
}

async function listen(app) {
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${app.server.address().port}`;
}

async function login(base) {
  const response = await fetch(`${base}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: TOKEN }),
  });
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie").split(";", 1)[0];
}

test("W8 retires the daily handoff UI while retaining the maintenance backend and branch boundary", async () => {
  const root = path.resolve(import.meta.dirname, "..");
  const [html, script, server] = await Promise.all([
    readFile(path.join(root, "public", "index.html"), "utf8"),
    readFile(path.join(root, "public", "app.js"), "utf8"),
    readFile(path.join(root, "src", "server.mjs"), "utf8"),
  ]);
  assert.doesNotMatch(html, /手动换框|id="handoff"/);
  assert.doesNotMatch(script, /\/api\/handoff|querySelector\("#handoff"\)/);
  assert.match(server, /url\.pathname === "\/api\/handoff"/);

  const temp = await mkdtemp(path.join(os.tmpdir(), "nightg-w8-registry-"));
  try {
    const attachments = await new AttachmentStore(path.join(temp, "attachments")).init();
    const recall = new SandboxRecallProvider();
    const registry = createDefaultToolRegistry({ attachmentStore: attachments, recallProvider: recall });
    assert.deepEqual(registry.names({ branch: true }), ["stage2_fixed_marker", "read_local_attachment"]);
    assert.equal(registry.names().includes("recall_sandbox_memory"), true);
    assert.equal(registry.names().some((name) => /m5|incidental/i.test(name)), false);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("W8 deterministic recall exposes only explicit R0/R1/R2/R3 fixture boundaries and fails closed", async () => {
  const provider = new SandboxRecallProvider();
  assert.equal((await provider.recall({ route: "R0" })).status, "not_searched");
  const r1 = await provider.recall({ route: "R1", query: "明确合成查询" });
  assert.equal(r1.candidates.length, 2);
  assert.equal(r1.candidates.some((entry) => Object.hasOwn(entry, "content")), false);
  assert.deepEqual(new Set(r1.candidates.map((entry) => entry.id)), new Set(["r2_diary_rain", "r3_archive_window"]));
  const r2 = await provider.recall({ route: "R2", candidateId: "r2_diary_rain" });
  const r3 = await provider.recall({ route: "R3", candidateId: "r3_archive_window" });
  assert.equal(r2.historical_read_only, true);
  assert.equal(r3.provenance.source, "synthetic_archive");
  assert.equal(provider.calls.length, 4, "no implicit or keyword-triggered recall occurs");
  assert.equal(provider.status().automaticM5, false);

  await assert.rejects(() => new SandboxRecallProvider({ mode: "unavailable" }).recall({ route: "R1" }), /unavailable/);
  await assert.rejects(
    () => new SandboxRecallProvider({ responseFactory: async () => ({ route: "R1", candidates: [] }) }).recall({ route: "R1" }),
    /provenance|historical_read_only/,
  );
});

test("W8 long-running main survives compaction pending restart with one recovery injection and no remap", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-w8-main-"));
  const runtime = path.join(root, "runtime");
  const remote = new W8Remote();
  try {
    const first = await makeChat(runtime, remote);
    const initial = await first.chat.sendMessage({ text: "建立长期主框", clientMessageId: "w8-initial" });
    first.transport.complete(initial.turnId);
    await waitFor(() => first.chat.store.state.activeTurnId === null);
    assert.equal(remote.injections.length, 1, "new-thread foreground injects once");

    const compacted = await first.chat.sendMessage({ text: "合成压缩轮次", clientMessageId: "w8-compaction" });
    first.transport.emit("notification", {
      method: "item/completed",
      params: { threadId: remote.threadId, turnId: compacted.turnId, item: { id: "w8-compaction-1", type: "contextCompaction" } },
    });
    await waitFor(() => first.chat.store.events.some((event) => event.type === "foreground.hook.pending"));
    const mappedBefore = first.chat.store.state.currentThreadId;
    first.chat.closing = true;
    first.transport.close();
    await first.chat.store.flush();
    remote.turns.find((entry) => entry.id === compacted.turnId).status = "completed";

    const second = await makeChat(runtime, remote);
    assert.equal(second.chat.store.state.currentThreadId, mappedBefore);
    assert.equal(second.chat.store.state.lines.main.currentThreadId, mappedBefore);
    assert.equal(remote.threadStarts, 1, "restart and compaction do not create a replacement main");
    assert.equal(remote.injections.length, 2, "post-compaction foreground recovers exactly once");
    assert.equal(second.chat.store.events.filter((event) => event.type === "foreground.hook.injected" && event.reason === "post-compaction").length, 1);
    await second.chat.close();

    const third = await makeChat(runtime, remote);
    assert.equal(remote.injections.length, 2, "a second restart does not repeat foreground recovery");
    assert.equal(third.chat.store.events.some((event) => event.type === "handoff.completed"), false);
    await third.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("W8 test-only snapshot restores one isolated fake runtime and rebuilds omitted derived cache", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-w8-snapshot-"));
  const runtime = path.join(root, "runtime-source");
  const backup = path.join(root, "backup-one");
  const restored = path.join(root, "runtime-restored");
  const remote = new W8Remote();
  try {
    const service = await makeChat(runtime, remote);
    const sent = await service.chat.sendMessage({ text: "写入快照前状态", clientMessageId: "w8-backup-message" });
    service.transport.complete(sent.turnId);
    await waitFor(() => service.chat.store.state.activeTurnId === null);
    const box = await new HandoffBoxStore(path.join(runtime, "w7-sandbox", "handoff-box")).init();
    await box.put({ actor: "qingling", name: "synthetic.txt", mimeType: "text/plain", dataBase64: Buffer.from("fixture").toString("base64") });
    await mkdir(path.join(runtime, "w7-sandbox", "derived-cache"), { recursive: true });
    await writeFile(path.join(runtime, "w7-sandbox", "derived-cache", "stale.txt"), "derived", "utf8");
    await service.chat.close();

    const manifest = await backupW8Runtime({
      isolationRoot: root,
      runtimeRoot: runtime,
      sandboxRoot: path.join(runtime, "w7-sandbox"),
      backupRoot: backup,
      runtimeActive: false,
    });
    assert.deepEqual(manifest.omittedDerivedCaches, ["w7-sandbox/derived-cache"]);
    await assert.rejects(() => restoreW8Runtime({
      isolationRoot: root,
      backupRoot: backup,
      targetRuntimeRoot: restored,
      targetSandboxRoot: path.join(restored, "w7-sandbox"),
      targetRuntimeActive: true,
    }), /stopped target/);
    const result = await restoreW8Runtime({
      isolationRoot: root,
      backupRoot: backup,
      targetRuntimeRoot: restored,
      targetSandboxRoot: path.join(restored, "w7-sandbox"),
      targetRuntimeActive: false,
    });
    assert.deepEqual(result.rebuiltDerivedCaches, ["w7-sandbox/derived-cache"]);
    assert.deepEqual(await readdir(path.join(restored, "w7-sandbox", "derived-cache")), []);
    const restoredStore = await new TimelineStore(restored).init();
    assert.equal(restoredStore.state.currentThreadId, remote.threadId);
    assert.equal(restoredStore.state.lines.main.currentThreadId, remote.threadId);
    assert.equal(restoredStore.events.filter((event) => event.type === "user.message").length, 1);
    const restoredMemory = await new SandboxMemoryProvider(path.join(restored, "w7-sandbox", "memory-provider")).init();
    assert.equal(restoredMemory.foregroundIndex().current.content, "W8 合成眼前页");
    assert.equal((await new HandoffBoxStore(path.join(restored, "w7-sandbox", "handoff-box")).init()).list().length, 1);

    const startsBeforeResume = remote.threadStarts;
    const resumed = await makeChat(restored, remote);
    assert.equal(resumed.chat.store.state.currentThreadId, remote.threadId);
    assert.equal(resumed.chat.store.state.lines.main.currentThreadId, remote.threadId);
    assert.equal(remote.threadResumes, 1, "restored ChatService resumes the original synthetic main");
    assert.equal(remote.threadStarts, startsBeforeResume, "restore must not create a second main thread");
    const continued = await resumed.chat.sendMessage({ text: "恢复后继续一轮", clientMessageId: "w8-restored-message" });
    assert.equal(continued.threadId, remote.threadId);
    resumed.transport.complete(continued.turnId);
    await waitFor(() => resumed.chat.store.state.activeTurnId === null);
    const restoredMessages = resumed.chat.store.events.filter((event) => event.type === "user.message");
    assert.equal(restoredMessages.filter((event) => event.clientMessageId === "w8-backup-message").length, 1);
    assert.equal(restoredMessages.filter((event) => event.clientMessageId === "w8-restored-message").length, 1);
    assert.equal(restoredMessages.length, 2, "old canonical timeline stays singular while the new turn appends once");
    assert.equal(remote.threadStarts, startsBeforeResume);
    await resumed.chat.close();

    await assert.rejects(() => backupW8Runtime({
      isolationRoot: root,
      runtimeRoot: runtime,
      sandboxRoot: path.join(runtime, "w7-sandbox"),
      backupRoot: path.join(path.dirname(root), "outside-backup"),
      runtimeActive: false,
    }), /isolation root/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("W8 capability surface reports provider failure without claiming success", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-w8-capability-"));
  let app;
  try {
    const brokenRecall = {
      async recall() { throw new Error("synthetic recall unavailable"); },
      status() { throw new Error("synthetic status failure"); },
    };
    app = await createApplication({
      customRuntimeDir: path.join(root, "runtime"),
      customWorkspaceDir: root,
      customAccessToken: TOKEN,
      customRecallProvider: brokenRecall,
      transportFactory: () => new IdleTransport(),
    });
    const base = await listen(app);
    const cookie = await login(base);
    const capabilities = await (await fetch(`${base}/api/w8/capabilities`, { headers: { cookie } })).json();
    assert.equal(capabilities.stage, "W8");
    assert.equal(capabilities.recall.available, false);
    assert.match(capabilities.recall.error, /synthetic status failure/);
    assert.equal(capabilities.compactionMovesThread, false);
    assert.equal(capabilities.maintenanceHandoffUi, false);
    assert.equal(capabilities.m5Route, false);
    assert.equal(capabilities.canonicalNightGConnected, false);
    assert.equal(capabilities.m7Connected, false);
  } finally {
    if (app) await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
