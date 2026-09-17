import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { TimelineStore } from "../src/timeline-store.mjs";
import { AttachmentStore } from "../src/attachment-store.mjs";
import { ChatService } from "../src/chat-service.mjs";

class FakeTransport extends EventEmitter {
  constructor() {
    super();
    this.sessionId = "fake-session";
    this.ready = false;
    this.turnRequests = [];
  }
  async start() { this.ready = true; }
  async request(method, params) {
    if (method === "thread/start") return { thread: { id: "thread-1" } };
    if (method === "turn/start") {
      this.turnRequests.push(params);
      return { turn: { id: "turn-1" } };
    }
    if (method === "thread/resume") return { thread: { id: params.threadId } };
    if (method === "thread/read") return { thread: { id: params.threadId, turns: [] } };
    throw new Error(`unexpected method ${method}`);
  }
  close() {
    this.ready = false;
    this.emit("disconnect", new Error("intentional fake close"));
  }
}

function waitForEvent(emitter, predicate, timeoutMs = 2_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      emitter.off("event", onEvent);
      reject(new Error("timed out waiting for event"));
    }, timeoutMs);
    const onEvent = (event) => {
      if (!predicate(event)) return;
      clearTimeout(timer);
      emitter.off("event", onEvent);
      resolve(event);
    };
    emitter.on("event", onEvent);
  });
}

async function waitFor(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for state transition");
}

test("client message ids are idempotent and streamed events persist", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-chat-test-"));
  try {
    const store = await new TimelineStore(path.join(root, "state")).init();
    const attachments = await new AttachmentStore(path.join(root, "attachments")).init();
    const fake = new FakeTransport();
    const chat = await new ChatService({
      store,
      attachmentStore: attachments,
      workspaceDir: root,
      transportFactory: () => fake,
    }).init();

    const first = await chat.sendMessage({ text: "hello", clientMessageId: "client-1" });
    assert.equal(first.duplicate, false);
    const duplicate = await chat.sendMessage({ text: "hello", clientMessageId: "client-1" }).catch((error) => error);
    assert.equal(duplicate.duplicate, true);
    assert.equal(fake.turnRequests.length, 1);
    assert.equal(fake.turnRequests[0].clientUserMessageId, "client-1");

    fake.emit("notification", {
      method: "item/agentMessage/delta",
      params: { threadId: "thread-1", turnId: "turn-1", itemId: "item-1", delta: "hi" },
    });
    const completedEvent = waitForEvent(chat, (event) => event.type === "turn.completed");
    fake.emit("notification", {
      method: "turn/completed",
      params: { threadId: "thread-1", turn: { id: "turn-1", status: "completed" } },
    });
    await completedEvent;
    await waitFor(() => store.state.activeTurnId === null);
    assert.equal(store.events.filter((event) => event.type === "user.message").length, 1);
    assert.equal(store.events.find((event) => event.type === "assistant.delta").delta, "hi");
    assert.equal(store.state.activeTurnId, null);
    const errorsBeforeClose = store.events.filter((event) => event.type === "error").length;
    await chat.close();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(
      store.events.filter((event) => event.type === "error").length,
      errorsBeforeClose,
      "intentional shutdown must not become a visible failure",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
