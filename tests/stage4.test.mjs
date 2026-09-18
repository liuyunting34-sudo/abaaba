import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { TimelineStore } from "../src/timeline-store.mjs";
import { AttachmentStore } from "../src/attachment-store.mjs";
import { ChatService } from "../src/chat-service.mjs";

class Stage4Remote {
  constructor() {
    this.nextThread = 1;
    this.nextTurn = 1;
    this.threads = new Map();
  }
}

class Stage4Transport extends EventEmitter {
  constructor(remote) {
    super();
    this.remote = remote;
    this.sessionId = `stage4-${Math.random()}`;
    this.ready = false;
  }

  async start() { this.ready = true; }

  #attestation(params) {
    if (!params.permissions) return {};
    return {
      activePermissionProfile: { id: params.permissions },
      approvalPolicy: params.approvalPolicy,
      cwd: params.cwd,
      sandbox: { type: "readOnly", networkAccess: false },
      runtimeWorkspaceRoots: structuredClone(params.runtimeWorkspaceRoots),
    };
  }

  async request(method, params) {
    if (method === "thread/start") {
      const id = `stage4-thread-${this.remote.nextThread++}`;
      const thread = { id, turns: [], injectedItems: [], archived: false };
      this.remote.threads.set(id, thread);
      return { thread: { id }, ...this.#attestation(params) };
    }
    if (method === "thread/resume") {
      const thread = this.remote.threads.get(params.threadId);
      if (!thread) throw new Error("thread not found");
      return { thread: structuredClone(thread), ...this.#attestation(params) };
    }
    if (method === "thread/read") {
      return { thread: structuredClone(this.remote.threads.get(params.threadId)) };
    }
    if (method === "thread/inject_items") {
      this.remote.threads.get(params.threadId).injectedItems.push(...structuredClone(params.items));
      return {};
    }
    if (method === "thread/archive") {
      const thread = this.remote.threads.get(params.threadId);
      if (thread) thread.archived = true;
      return {};
    }
    if (method === "thread/fork") {
      const source = this.remote.threads.get(params.threadId);
      const id = `stage4-thread-${this.remote.nextThread++}`;
      this.remote.threads.set(id, {
        id,
        turns: structuredClone(source.turns),
        injectedItems: structuredClone(source.injectedItems),
        archived: false,
      });
      return { thread: { id }, ...this.#attestation(params) };
    }
    if (method === "turn/start") {
      const thread = this.remote.threads.get(params.threadId);
      const id = `stage4-turn-${this.remote.nextTurn++}`;
      thread.turns.push({
        id,
        status: "inProgress",
        items: [{ type: "userMessage", clientId: params.clientUserMessageId }],
      });
      return { turn: { id } };
    }
    if (method === "turn/interrupt") {
      const turn = this.remote.threads.get(params.threadId)?.turns.find(
        (entry) => entry.id === params.turnId,
      );
      if (turn) turn.status = "interrupted";
      return {};
    }
    throw new Error(`unexpected method ${method}`);
  }

  compaction(threadId, turnId, itemId = `compact-${turnId}`) {
    this.emit("notification", {
      method: "item/started",
      params: { threadId, turnId, item: { id: itemId, type: "contextCompaction" } },
    });
    this.emit("notification", {
      method: "item/completed",
      params: { threadId, turnId, item: { id: itemId, type: "contextCompaction" } },
    });
  }

  complete(threadId, turnId, text = "synthetic stage 4 answer") {
    const turn = this.remote.threads.get(threadId).turns.find((entry) => entry.id === turnId);
    this.emit("notification", {
      method: "item/agentMessage/delta",
      params: { threadId, turnId, itemId: `assistant-${turnId}`, delta: text },
    });
    turn.status = "completed";
    this.emit("notification", {
      method: "turn/completed",
      params: { threadId, turn: structuredClone(turn) },
    });
  }

  close() { this.ready = false; }
}

async function waitFor(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for stage 4 state");
}

async function makeService(root, remote) {
  const store = await new TimelineStore(path.join(root, "state")).init();
  const attachmentStore = await new AttachmentStore(path.join(root, "attachments")).init();
  let transport;
  const chat = await new ChatService({
    store,
    attachmentStore,
    workspaceDir: path.join(root, "workspace"),
    transportFactory: () => (transport = new Stage4Transport(remote)),
  }).init();
  return { store, attachmentStore, chat, transport };
}

async function send(service, text, clientMessageId) {
  return service.chat.sendMessage({ text, clientMessageId });
}

async function complete(service, text, clientMessageId) {
  const turn = await send(service, text, clientMessageId);
  service.transport.complete(turn.threadId, turn.turnId);
  await waitFor(() => service.store.state.activeTurnId === null);
  return turn;
}

test("first real compaction waits for the active turn checkpoint and then hands off once", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage4-auto-"));
  try {
    const remote = new Stage4Remote();
    const service = await makeService(root, remote);
    await service.chat.setAutoHandoffAfterCompaction(true);
    const turn = await send(service, "compaction during this answer", "stage4-auto-1");
    const sourceThreadId = turn.threadId;

    service.transport.compaction(turn.threadId, turn.turnId);
    await waitFor(() => service.store.state.automation.pendingAutoHandoff !== null);
    assert.equal(service.store.state.currentThreadId, sourceThreadId);
    assert.equal(service.store.events.some((event) => event.type === "compaction.started"), true);
    assert.equal(service.store.events.some((event) => event.type === "compaction.completed"), true);

    service.transport.complete(turn.threadId, turn.turnId);
    await waitFor(
      () => service.store.state.currentThreadId !== sourceThreadId && !service.store.state.transition,
    );
    const destinationThreadId = service.store.state.currentThreadId;
    assert.equal(remote.threads.get(sourceThreadId).archived, true);
    assert.equal(service.store.state.automation.pendingAutoHandoff, null);
    assert.equal(
      service.store.events.filter(
        (event) => event.type === "handoff.completed" && event.trigger?.type === "first_compaction",
      ).length,
      1,
    );
    const checkpoint = service.store.events.find(
      (event) => event.type === "task.checkpoint" && event.threadId === sourceThreadId,
    );
    const prepared = service.store.events.find(
      (event) => event.type === "handoff.prepared" && event.threadId === sourceThreadId,
    );
    assert.ok(checkpoint.sequence < prepared.sequence);

    service.transport.emit("notification", {
      method: "thread/compacted",
      params: { threadId: sourceThreadId, turnId: turn.turnId },
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(service.store.state.currentThreadId, destinationThreadId);
    assert.equal(remote.threads.size, 2);
    await service.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("disabled automation records the first compaction but never uses a later one from that task", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage4-disabled-"));
  try {
    const remote = new Stage4Remote();
    const service = await makeService(root, remote);
    const turn = await complete(service, "manual fallback remains available", "stage4-disabled-1");
    service.transport.compaction(turn.threadId, turn.turnId);
    await waitFor(() => service.store.events.some((event) => event.type === "compaction.completed"));
    assert.equal(service.store.state.currentThreadId, turn.threadId);
    assert.equal(service.store.state.automation.pendingAutoHandoff, null);

    await service.chat.setAutoHandoffAfterCompaction(true);
    service.transport.compaction(turn.threadId, "later-compaction", "compact-later");
    await waitFor(
      () => service.store.events.filter((event) => event.type === "compaction.completed").length === 2,
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(service.store.state.currentThreadId, turn.threadId);
    assert.equal(remote.threads.size, 1);
    await service.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("turning automation off during compaction wins over a queued completion handler", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage4-toggle-race-"));
  try {
    const remote = new Stage4Remote();
    const service = await makeService(root, remote);
    await service.chat.setAutoHandoffAfterCompaction(true);
    const turn = await send(service, "disable while compaction settles", "stage4-toggle-race");
    service.transport.compaction(turn.threadId, turn.turnId);
    await service.chat.setAutoHandoffAfterCompaction(false);
    service.transport.complete(turn.threadId, turn.turnId);
    await waitFor(() => service.store.state.activeTurnId === null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(service.chat.automation().autoHandoffAfterCompaction, false);
    assert.equal(service.store.state.automation.pendingAutoHandoff, null);
    assert.equal(service.store.state.currentThreadId, turn.threadId);
    assert.equal(remote.threads.size, 1);
    await service.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a branch compaction hands off inside the branch with read-only attestation", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage4-branch-"));
  try {
    const remote = new Stage4Remote();
    const service = await makeService(root, remote);
    await complete(service, "main context inherited by branch", "stage4-main-before-fork");
    const branch = await service.chat.createBranch({ name: "Stage 4 branch", model: "synthetic" });
    await service.chat.switchLine(branch.id);
    await service.chat.setAutoHandoffAfterCompaction(true);
    const turn = await send(service, "branch context before compaction", "stage4-branch-message");
    const sourceThreadId = turn.threadId;
    service.transport.compaction(turn.threadId, turn.turnId);
    await waitFor(() => service.store.state.automation.pendingAutoHandoff !== null);
    service.transport.complete(turn.threadId, turn.turnId);

    await waitFor(
      () => service.store.state.currentThreadId !== sourceThreadId && !service.store.state.transition,
    );
    assert.equal(service.store.state.currentLineId, branch.id);
    assert.equal(service.store.state.lines[branch.id].currentThreadId, service.store.state.currentThreadId);
    assert.equal(remote.threads.get(sourceThreadId).archived, true);
    const injected = remote.threads.get(service.store.state.currentThreadId).injectedItems;
    assert.equal(
      injected.some(
        (item) => item.role === "user" && item.content.some(
          (part) => part.text === "main context inherited by branch",
        ),
      ),
      true,
    );
    assert.equal(
      injected.some(
        (item) => item.role === "user" && item.content.some(
          (part) => part.text === "branch context before compaction",
        ),
      ),
      true,
    );
    await service.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
