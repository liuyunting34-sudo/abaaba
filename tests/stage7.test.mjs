import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, readFile, rm, symlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { AttachmentStore } from "../src/attachment-store.mjs";
import { ChatService } from "../src/chat-service.mjs";
import { createDefaultToolRegistry } from "../src/default-tool-registry.mjs";
import { GameHouse, SyntheticPebbleGame } from "../src/game-house.mjs";
import { HeartbeatBridge } from "../src/heartbeat-bridge.mjs";
import { createApplication } from "../src/server.mjs";
import { TimelineStore } from "../src/timeline-store.mjs";
import {
  DeterministicMultimodalProvider,
  HandoffBoxStore,
  SandboxMemoryProvider,
  initW7SandboxRoot,
  resolveW7SandboxRoot,
} from "../src/w7-sandbox.mjs";

const TOKEN = "stage7-test-access-token-123456789";

class W7Transport extends EventEmitter {
  constructor() {
    super();
    this.ready = false;
    this.sessionId = "stage7-transport";
    this.threadCount = 0;
    this.turnCount = 0;
    this.calls = [];
    this.injected = new Map();
  }
  async start() { this.ready = true; }
  close() { this.ready = false; }
  async request(method, params) {
    this.calls.push({ method, params: structuredClone(params) });
    if (method === "thread/start") return { thread: { id: `thread-w7-${++this.threadCount}` } };
    if (method === "thread/inject_items") {
      const items = this.injected.get(params.threadId) ?? [];
      items.push(...structuredClone(params.items));
      this.injected.set(params.threadId, items);
      return {};
    }
    if (method === "turn/start") return { turn: { id: `turn-w7-${++this.turnCount}` } };
    if (method === "thread/read") return { thread: { id: params.threadId, turns: [] } };
    if (method === "thread/archive") return {};
    if (method === "thread/fork") return this.#attested(`thread-w7-${++this.threadCount}`, params);
    if (method === "thread/resume") return this.#attested(params.threadId, params);
    throw new Error(`unexpected method ${method}`);
  }
  #attested(id, params) {
    return {
      thread: { id },
      activePermissionProfile: { id: params.permissions ?? ":read-only" },
      approvalPolicy: params.approvalPolicy,
      cwd: params.cwd,
      sandbox: { type: "readOnly", networkAccess: false },
      runtimeWorkspaceRoots: params.runtimeWorkspaceRoots,
    };
  }
}

class IdleTransport extends EventEmitter {
  constructor() { super(); this.ready = false; this.sessionId = "stage7-idle"; }
  async start() { this.ready = true; }
  close() { this.ready = false; }
}

async function waitFor(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for W7 test condition");
}

async function toolCall(transport, tool, args, id = tool) {
  return new Promise((resolve, reject) => {
    transport.emit("serverRequest", {
      id,
      method: "item/tool/call",
      params: { tool, callId: id, threadId: "thread-w7-1", turnId: "turn-tool", arguments: args },
    }, { resolve, reject });
  });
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

test("W7 root, handoff box and memory provider stay inside one explicit sandbox", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-w7-isolation-"));
  try {
    const runtime = path.join(root, "runtime");
    await mkdir(runtime, { recursive: true });
    const sandbox = resolveW7SandboxRoot(runtime, path.join(runtime, "w7-sandbox"));
    assert.throws(() => resolveW7SandboxRoot(runtime, "relative-w7"), /explicit absolute/);
    assert.throws(() => resolveW7SandboxRoot(runtime, path.join(root, "m7-test-store")), /inside the W7 sandbox root/);
    const outside = path.join(root, "outside-runtime");
    const linked = path.join(runtime, "linked-w7");
    await mkdir(outside, { recursive: true });
    try {
      await symlink(outside, linked, "junction");
      await assert.rejects(() => initW7SandboxRoot(runtime, linked), /physically escapes/);
    } catch (error) {
      if (!new Set(["EPERM", "EACCES", "ENOTSUP"]).has(error.code)) throw error;
    }

    const ordinary = await new AttachmentStore(path.join(runtime, "attachments")).init();
    const ordinaryItem = await ordinary.save({ name: "ordinary.txt", mimeType: "text/plain", dataBase64: Buffer.from("ordinary").toString("base64") });
    const box = await new HandoffBoxStore(path.join(sandbox, "handoff-box"), { now: () => new Date("2026-10-05T01:00:00Z") }).init();
    const boxItem = await box.put({ actor: "qingling", name: "gift.txt", mimeType: "text/plain", dataBase64: Buffer.from("synthetic gift").toString("base64") });
    assert.match(boxItem.id, /^box_/);
    assert.doesNotMatch(ordinaryItem.id, /^box_/);
    assert.notEqual(path.dirname(box.get(boxItem.id).path), path.dirname(ordinaryItem.path));
    assert.equal((await box.readText(boxItem.id)).content, "synthetic gift");
    const returned = await box.put({ actor: "nightg", name: "reply.txt", mimeType: "text/plain", generatedContent: "synthetic reply" });
    assert.equal(returned.placedBy, "nightg");
    assert.equal(typeof box.delete, "undefined");

    const multimodal = new DeterministicMultimodalProvider();
    const { entry, bytes } = await box.bytes(boxItem.id);
    const analysis = await multimodal.analyze(entry, bytes);
    assert.equal(analysis.provider, "deterministic_fake");
    assert.equal(multimodal.status().networkCalled, false);

    const memory = await new SandboxMemoryProvider(path.join(sandbox, "memory-provider"), {
      now: () => new Date("2026-10-05T02:00:00Z"),
      initialForeground: { current: null, history: [] },
    }).init();
    await assert.rejects(() => memory.writeForeground({ actor: "qingling", content: "不允许" }), /only NightG/);
    await assert.rejects(() => memory.writeForeground({ actor: "nightg", content: "内容", chatSummary: true }), /authored text only/);
    await assert.rejects(() => memory.writeForeground({ actor: "nightg", content: "内容", inputMode: "chat_auto_extract" }), /auto-extract/);
    const long = "字".repeat(801);
    const written = await memory.writeForeground({ actor: "nightg", content: long, inputMode: "authored_text" });
    assert.equal(written.current.content, long);
    assert.match(written.warning, /未裁剪/);
    assert.equal(memory.hookPayload("new-thread").payload.historyIncluded, false);
    await memory.writeForeground({ actor: "nightg", content: "", inputMode: "authored_text" });
    assert.equal(memory.hookPayload("post-compaction").inject, false);
    assert.match(await readFile(path.join(sandbox, "memory-provider", "foreground.json"), "utf8"), /w7_deterministic_sandbox/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("W7 synthetic game persists only game state and provider failure stays local", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-w7-game-"));
  try {
    const broken = { id: "broken", name: "broken", start: async () => { throw new Error("synthetic game failure"); } };
    const games = await new GameHouse(path.join(root, "game-house"), { providers: [new SyntheticPebbleGame(), broken] }).init();
    await assert.rejects(() => games.start("broken"), /synthetic game failure/);
    const started = await games.start("synthetic-pebble-v1");
    const saved = await games.save(started.id, { note: "把一颗石子放到窗边" });
    assert.equal(saved.state.step, 1);
    const ended = await games.end(started.id);
    assert.equal(ended.status, "ended");
    assert.equal(games.status().writesMemory, false);
    assert.equal(games.status().writesForeground, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("W7 registry, foreground hooks and heartbeat reuse the current chat runtime without branch expansion", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-w7-runtime-"));
  let chat;
  try {
    const runtime = path.join(root, "runtime");
    const attachmentStore = await new AttachmentStore(path.join(runtime, "attachments")).init();
    const box = await new HandoffBoxStore(path.join(runtime, "w7-sandbox", "handoff-box")).init();
    const item = await box.put({ actor: "qingling", name: "image.bin", mimeType: "image/png", dataBase64: Buffer.from("fake-image").toString("base64") });
    const multimodal = new DeterministicMultimodalProvider();
    const memory = await new SandboxMemoryProvider(path.join(runtime, "w7-sandbox", "memory-provider"), {
      initialForeground: {
        current: { version: "w7-current", updatedAt: "2026-10-05T00:00:00Z", source: "NightG 自写的当前眼前页", visibility: "public", content: "合成当前内容" },
        history: [{ version: "w7-history", updatedAt: "2026-10-04T00:00:00Z", source: "历史", visibility: "public", content: "不得注入的历史内容" }],
      },
    }).init();
    const games = await new GameHouse(path.join(runtime, "w7-sandbox", "game-house")).init();
    const registry = createDefaultToolRegistry({ attachmentStore, handoffBox: box, multimodalProvider: multimodal, memoryProvider: memory, gameHouse: games });
    const transport = new W7Transport();
    chat = await new ChatService({
      store: await new TimelineStore(runtime).init(),
      attachmentStore,
      memoryProvider: memory,
      toolRegistry: registry,
      workspaceDir: root,
      transportFactory: () => transport,
    }).init();

    const sent = await chat.sendMessage({ text: "普通消息", clientMessageId: "stage7-message-1" });
    const startup = transport.injected.get(sent.threadId);
    assert.equal(startup.length, 1);
    assert.match(startup[0].content[0].text, /合成当前内容/);
    assert.doesNotMatch(startup[0].content[0].text, /不得注入的历史内容/);
    transport.emit("notification", { method: "turn/completed", params: { threadId: sent.threadId, turn: { id: sent.turnId, status: "completed" } } });
    await waitFor(() => chat.store.state.activeTurnId === null);
    assert.equal(transport.injected.get(sent.threadId).length, 1, "ordinary message completion must not run a foreground hook");

    const compacted = await chat.sendMessage({ text: "触发合成压缩的普通轮次", clientMessageId: "stage7-message-2" });
    transport.emit("notification", { method: "item/completed", params: { threadId: compacted.threadId, turnId: compacted.turnId, item: { id: "compaction-1", type: "contextCompaction" } } });
    await waitFor(() => chat.store.events.some((event) => event.type === "foreground.hook.pending"));
    assert.equal(transport.injected.get(sent.threadId).length, 1, "post-compaction injection waits until the active turn is terminal");
    transport.emit("notification", { method: "turn/completed", params: { threadId: compacted.threadId, turn: { id: compacted.turnId, status: "completed" } } });
    await waitFor(() => transport.injected.get(sent.threadId).length === 2);
    assert.match(transport.injected.get(sent.threadId)[1].content[0].text, /post-compaction recovery/);
    transport.emit("notification", { method: "item/completed", params: { threadId: compacted.threadId, turnId: compacted.turnId, item: { id: "compaction-1", type: "contextCompaction" } } });
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(transport.injected.get(sent.threadId).length, 2);

    const analyzed = JSON.parse((await toolCall(transport, "analyze_handoff_box_item", { item_id: item.id })).contentItems[0].text);
    assert.equal(analyzed.provider, "deterministic_fake");
    const returned = JSON.parse((await toolCall(transport, "put_handoff_box_content", { name: "nightg.txt", mime_type: "text/plain", content: "NightG 合成回件" })).contentItems[0].text);
    assert.equal(returned.placedBy, "nightg");

    const heartbeat = await new HeartbeatBridge(path.join(runtime, "w7-sandbox", "heartbeat"), {
      now: () => new Date("2026-10-05T03:00:00Z"),
      trigger: (payload) => chat.triggerHeartbeat(payload),
    }).init();
    await heartbeat.setTestConfig({ enabled: true, dueAt: "2026-10-05T02:59:00Z", prompt: "合成自由活动" });
    const threadStartsBefore = transport.calls.filter((entry) => entry.method === "thread/start").length;
    const heartbeatResult = await heartbeat.triggerDue();
    assert.equal(heartbeatResult.triggered, true);
    assert.equal(heartbeatResult.threadId, sent.threadId);
    assert.equal(transport.calls.filter((entry) => entry.method === "thread/start").length, threadStartsBefore);
    transport.emit("notification", { method: "turn/completed", params: { threadId: sent.threadId, turn: { id: heartbeatResult.turnId, status: "completed" } } });
    await waitFor(() => chat.store.state.activeTurnId === null);

    const branch = await chat.createBranch({ name: "W7 branch" });
    assert.deepEqual(branch.permissions.dynamicToolAllowlist, ["stage2_fixed_marker", "read_local_attachment"]);
    await chat.switchLine(branch.id);
    assert.deepEqual(await chat.triggerHeartbeat({ prompt: "不得落入 branch" }), { triggered: false, reason: "current-line-is-not-main" });
    await assert.rejects(() => toolCall(transport, "list_handoff_box_items", {}, "branch-w7-tool"), /not available in a read-only test branch/);
    const marker = await toolCall(transport, "stage2_fixed_marker", {}, "branch-marker");
    assert.equal(marker.contentItems[0].text, "STAGE2_DYNAMIC_TOOL_RESULT");
  } finally {
    if (chat) await chat.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("W7 HTTP surface keeps handoff box, games and capability state separate from chat attachments", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-w7-http-"));
  let app;
  try {
    const runtime = path.join(root, "runtime");
    app = await createApplication({
      customRuntimeDir: runtime,
      customW7SandboxDir: path.join(runtime, "explicit-w7-sandbox"),
      customWorkspaceDir: root,
      customAccessToken: TOKEN,
      transportFactory: () => new IdleTransport(),
    });
    const base = await listen(app);
    const cookie = await login(base);
    const headers = { cookie, origin: base, "content-type": "application/json" };

    const ordinary = await (await fetch(`${base}/api/attachments`, {
      method: "POST", headers, body: JSON.stringify({ name: "ordinary.txt", mimeType: "text/plain", dataBase64: Buffer.from("ordinary").toString("base64") }),
    })).json();
    const boxResponse = await fetch(`${base}/api/w7/handoff-box`, {
      method: "POST", headers, body: JSON.stringify({ name: "gift.txt", mimeType: "text/plain", dataBase64: Buffer.from("gift").toString("base64") }),
    });
    assert.equal(boxResponse.status, 201);
    const box = await boxResponse.json();
    assert.match(box.id, /^box_/);
    assert.notEqual(box.id, ordinary.id);
    assert.equal(app.store.events.some((event) => event.type === "user.message"), false);

    const moduleList = await (await fetch(`${base}/api/w7/games`, { headers: { cookie } })).json();
    const started = await (await fetch(`${base}/api/w7/games`, { method: "POST", headers, body: JSON.stringify({ moduleId: moduleList.modules[0].id }) })).json();
    const saved = await (await fetch(`${base}/api/w7/games/${started.id}/save`, { method: "POST", headers, body: JSON.stringify({ note: "合成一步" }) })).json();
    assert.equal(saved.state.step, 1);
    const ended = await (await fetch(`${base}/api/w7/games/${started.id}/end`, { method: "POST", headers: { cookie, origin: base } })).json();
    assert.equal(ended.status, "ended");

    const capabilities = await (await fetch(`${base}/api/w7/capabilities`, { headers: { cookie } })).json();
    assert.equal(capabilities.canonicalNightGConnected, false);
    assert.equal(capabilities.m7Connected, false);
    assert.equal(capabilities.multimodal.networkCalled, false);
    assert.equal(capabilities.tools.some((entry) => entry.name === "write_sandbox_foreground_page"), true);
    const page = await (await fetch(`${base}/library.html`, { headers: { cookie } })).text();
    const chatPage = await (await fetch(`${base}/`, { headers: { cookie } })).text();
    const chatScript = await (await fetch(`${base}/app.js`, { headers: { cookie } })).text();
    assert.match(page, /游戏小屋/);
    assert.doesNotMatch(page, /能力与 provider/);
    assert.match(chatPage, /普通附件/);
    assert.match(chatPage, /递物箱/);
    assert.match(chatScript, /\/api\/attachments/);
    assert.match(chatScript, /\/api\/w7\/handoff-box/);
    const foregroundWrite = await fetch(`${base}/api/library/foreground`, { method: "POST", headers, body: "{}" });
    assert.equal(foregroundWrite.status, 404, "Qingling UI remains read-only for foreground");
    const heartbeat = await (await fetch(`${base}/api/w7/heartbeat/trigger`, { method: "POST", headers: { cookie, origin: base } })).json();
    assert.equal(heartbeat.triggered, false);
    assert.equal(heartbeat.reason, "disabled");
  } finally {
    if (app) await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
