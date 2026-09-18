import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { AppServerTransport, RpcError, appServerArgs } from "../src/app-server-transport.mjs";
import { TimelineStore } from "../src/timeline-store.mjs";
import { AttachmentStore } from "../src/attachment-store.mjs";
import { ChatService } from "../src/chat-service.mjs";

class FakeRemote {
  constructor() {
    this.threadId = "reliable-thread";
    this.turns = [];
    this.turnStartCalls = 0;
  }
}

class ReliabilityTransport extends EventEmitter {
  constructor(remote) {
    super();
    this.remote = remote;
    this.sessionId = `fake-${Math.random()}`;
    this.ready = false;
    this.failNextTurnStart = false;
    this.hangNextTurnStart = false;
    this.completeBeforeTurnStartReturns = false;
    this.interruptLeavesInProgress = false;
    this.pendingRejects = new Set();
  }
  async start() { this.ready = true; }
  async request(method, params) {
    if (method === "thread/start") return { thread: { id: this.remote.threadId } };
    if (method === "thread/resume") return { thread: { id: params.threadId } };
    if (method === "thread/read") {
      return { thread: { id: params.threadId, turns: structuredClone(this.remote.turns) } };
    }
    if (method === "turn/start") {
      this.remote.turnStartCalls += 1;
      if (this.failNextTurnStart) {
        this.failNextTurnStart = false;
        throw new RpcError("explicit synthetic rejection", { code: -32000 });
      }
      if (this.hangNextTurnStart) {
        this.hangNextTurnStart = false;
        return new Promise((_, reject) => this.pendingRejects.add(reject));
      }
      const id = `reliable-turn-${this.remote.turnStartCalls}`;
      this.remote.turns.push({
        id,
        status: "inProgress",
        error: null,
        items: [{ type: "userMessage", id: `user-${id}`, clientId: params.clientUserMessageId, content: params.input }],
      });
      if (this.completeBeforeTurnStartReturns) {
        const turn = this.remote.turns.at(-1);
        turn.status = "completed";
        this.emit("notification", {
          method: "turn/completed",
          params: { threadId: this.remote.threadId, turn: structuredClone(turn) },
        });
      }
      return { turn: { id } };
    }
    if (method === "turn/interrupt") {
      const turn = this.remote.turns.find((entry) => entry.id === params.turnId);
      if (turn && !this.interruptLeavesInProgress) turn.status = "interrupted";
      return {};
    }
    throw new Error(`unexpected method ${method}`);
  }
  complete(turnId) {
    const turn = this.remote.turns.find((entry) => entry.id === turnId);
    turn.status = "completed";
    this.emit("notification", {
      method: "turn/completed",
      params: { threadId: this.remote.threadId, turn: structuredClone(turn) },
    });
  }
  close() {
    this.ready = false;
    for (const reject of this.pendingRejects) reject(new Error("synthetic transport closed"));
    this.pendingRejects.clear();
  }
}

async function makeService(root, remote, options = {}) {
  const store = await new TimelineStore(path.join(root, "state")).init();
  const attachmentStore = await new AttachmentStore(path.join(root, "attachments")).init();
  let transport;
  const chat = await new ChatService({
    store,
    attachmentStore,
    workspaceDir: root,
    transportFactory: () => (transport = new ReliabilityTransport(remote)),
    faultInjector: options.faultInjector,
  }).init();
  return { store, chat, transport };
}

async function waitFor(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for injected state");
}

test("an explicitly failed turn start can retry the same client id without duplicating the user message", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-delivery-failed-"));
  try {
    const remote = new FakeRemote();
    const { store, chat, transport } = await makeService(root, remote);
    transport.failNextTurnStart = true;
    await assert.rejects(
      chat.sendMessage({ text: "retry me", clientMessageId: "retry-client" }),
      /explicit synthetic rejection/,
    );
    assert.equal(store.deliveryFor("retry-client").state, "failed");

    const retried = await chat.sendMessage({ text: "retry me", clientMessageId: "retry-client" });
    assert.equal(retried.deliveryState, "bound");
    assert.equal(store.events.filter((event) => event.type === "user.message").length, 1);
    assert.equal(remote.turnStartCalls, 2);
    await chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a turn accepted before local binding is recovered by client id after restart", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-delivery-reconcile-"));
  try {
    const remote = new FakeRemote();
    let inject = true;
    const first = await makeService(root, remote, {
      faultInjector(name) {
        if (name === "afterTurnStartAccepted" && inject) {
          inject = false;
          throw new Error("simulated crash before local turn binding");
        }
      },
    });
    await assert.rejects(
      first.chat.sendMessage({ text: "recover me", clientMessageId: "accepted-client" }),
      /simulated crash/,
    );
    assert.equal(first.store.deliveryFor("accepted-client").state, "starting");
    await first.chat.close();

    const second = await makeService(root, remote);
    assert.equal(second.store.deliveryFor("accepted-client").state, "bound");
    assert.equal(second.store.state.activeTurnId, remote.turns[0].id);
    const duplicate = await second.chat.sendMessage({
      text: "recover me",
      clientMessageId: "accepted-client",
    });
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.turnId, remote.turns[0].id);
    assert.equal(remote.turnStartCalls, 1);
    assert.equal(second.store.events.filter((event) => event.type === "user.message").length, 1);
    await second.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("terminal event committed before active-state clear is reconciled exactly once", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-terminal-reconcile-"));
  try {
    const remote = new FakeRemote();
    let inject = true;
    const first = await makeService(root, remote, {
      faultInjector(name) {
        if (name === "afterTerminalCommitted" && inject) {
          inject = false;
          throw new Error("simulated crash after terminal commit");
        }
      },
    });
    const sent = await first.chat.sendMessage({ text: "finish me", clientMessageId: "terminal-client" });
    first.transport.complete(sent.turnId);
    await waitFor(() => first.store.hasTerminalEvent(sent.turnId));
    await waitFor(() => first.chat.pendingTasks.size === 0);
    assert.equal(first.store.state.activeTurnId, sent.turnId);
    first.chat.closing = true;
    first.transport.close();
    await first.store.flush();

    const second = await makeService(root, remote);
    assert.equal(second.store.state.activeTurnId, null);
    assert.equal(
      second.store.events.filter(
        (event) => event.type === "turn.completed" && event.turnId === sent.turnId,
      ).length,
      1,
    );
    assert.equal(second.store.deliveryFor("terminal-client").state, "completed");
    await second.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("an interrupt acknowledgement without a terminal turn preserves active state", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-interrupt-uncertain-"));
  try {
    const remote = new FakeRemote();
    const { store, chat, transport } = await makeService(root, remote);
    const sent = await chat.sendMessage({ text: "still running", clientMessageId: "uncertain-interrupt" });
    transport.interruptLeavesInProgress = true;

    await chat.close();

    assert.equal(store.hasTerminalEvent(sent.turnId), false);
    assert.equal(store.state.activeTurnId, sent.turnId);
    assert.equal(
      store.events.some(
        (event) => event.id === `shutdown-interrupt-uncertain:${sent.turnId}` && event.recoverable,
      ),
      true,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a terminal turn confirmed after interrupt is committed once and clears active state", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-interrupt-confirmed-"));
  try {
    const remote = new FakeRemote();
    const { store, chat } = await makeService(root, remote);
    const sent = await chat.sendMessage({ text: "stop cleanly", clientMessageId: "confirmed-interrupt" });

    await chat.close();

    assert.equal(store.state.activeTurnId, null);
    assert.equal(store.deliveryFor("confirmed-interrupt").state, "completed");
    assert.equal(
      store.events.filter(
        (event) => event.type === "turn.completed" && event.turnId === sent.turnId,
      ).length,
      1,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a terminal notification that beats local binding converges without restart", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-terminal-before-binding-"));
  try {
    const remote = new FakeRemote();
    let store;
    const service = await makeService(root, remote, {
      async faultInjector(name) {
        if (name === "afterTurnStartAccepted") {
          await waitFor(() => store.hasTerminalEvent("reliable-turn-1"));
        }
      },
    });
    store = service.store;
    service.transport.completeBeforeTurnStartReturns = true;

    const first = await service.chat.sendMessage({
      text: "finish immediately",
      clientMessageId: "early-terminal",
    });

    assert.equal(first.deliveryState, "completed");
    assert.equal(store.deliveryFor("early-terminal").state, "completed");
    assert.equal(store.state.activeTurnId, null);
    assert.equal(
      store.events.filter(
        (event) => event.type === "turn.completed" && event.turnId === first.turnId,
      ).length,
      1,
    );

    service.transport.completeBeforeTurnStartReturns = false;
    const second = await service.chat.sendMessage({
      text: "next message",
      clientMessageId: "after-early-terminal",
    });
    assert.equal(second.deliveryState, "bound");
    await service.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("closing rejects a pending RPC and finishes without waiting for the request timeout", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-close-pending-"));
  try {
    const remote = new FakeRemote();
    const { store, chat, transport } = await makeService(root, remote);
    transport.hangNextTurnStart = true;
    const sending = chat
      .sendMessage({ text: "pending", clientMessageId: "pending-client" })
      .catch((error) => error);
    await waitFor(() => store.deliveryFor("pending-client")?.state === "starting");
    const startedAt = Date.now();
    await chat.close();
    const elapsedMs = Date.now() - startedAt;
    const error = await sending;
    assert.match(error.message, /synthetic transport closed/);
    assert.ok(elapsedMs < 1_000, `close took ${elapsedMs}ms`);
    assert.equal(store.deliveryFor("pending-client").state, "uncertain");
    assert.equal(
      store.events.some(
        (event) => event.type === "error" && event.message === "synthetic transport closed",
      ),
      true,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("the real transport rejects pending RPC promises immediately on intentional close", async () => {
  const transport = new AppServerTransport({ cwd: process.cwd(), requestTimeoutMs: 120_000 });
  transport.child = {
    stdin: { write() {}, end() {} },
    kill() {},
  };
  const pending = transport.request("synthetic/pending");
  transport.close();
  await assert.rejects(pending, { name: "AppServerClosedError" });
  assert.equal(transport.pending.size, 0);
});

test("the local web app disables global hooks for its app-server process", () => {
  assert.deepEqual(appServerArgs(), ["app-server", "--stdio", "--disable", "hooks"]);
  assert.deepEqual(appServerArgs({ disableHooks: false }), ["app-server", "--stdio"]);
});
