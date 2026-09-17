import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TimelineStore } from "../src/timeline-store.mjs";
import { AttachmentStore } from "../src/attachment-store.mjs";
import { ChatService } from "../src/chat-service.mjs";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceDir = path.resolve(testDir, "..", "fixtures", "stage2");
const runtimeDir = await mkdtemp(path.join(os.tmpdir(), "nightg-stage2-smoke-"));
const store = await new TimelineStore(runtimeDir).init();
const attachments = await new AttachmentStore(path.join(runtimeDir, "attachments")).init();
const chat = await new ChatService({ store, attachmentStore: attachments, workspaceDir }).init();
const diagnostics = [];
chat.on("diagnostic", (entry) => diagnostics.push(entry));

function waitForEvent(predicate, timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chat.off("event", onEvent);
      reject(new Error("timed out waiting for Stage 2 completion"));
    }, timeoutMs);
    const onEvent = (event) => {
      if (!predicate(event)) return;
      clearTimeout(timer);
      chat.off("event", onEvent);
      resolve(event);
    };
    chat.on("event", onEvent);
  });
}

try {
  const completed = waitForEvent((event) => event.type === "turn.completed");
  await chat.sendMessage({
    clientMessageId: "stage2-smoke-message",
    text:
      "Call stage2_fixed_marker exactly once. After receiving STAGE2_DYNAMIC_TOOL_RESULT, " +
      "reply with exactly STAGE2_VERTICAL_SLICE_OK. Do not use any other tool.",
  });
  await completed;
  await new Promise((resolve) => setTimeout(resolve, 50));
  const answer = store.events
    .filter((event) => event.type === "assistant.delta")
    .map((event) => event.delta)
    .join("")
    .trim();
  const report = {
    exactReply: answer === "STAGE2_VERTICAL_SLICE_OK",
    toolRequested: store.events.some((event) => event.type === "tool.requested"),
    toolResolved: store.events.some((event) => event.type === "tool.resolved"),
    turnCompleted: store.events.some((event) => event.type === "turn.completed"),
    persistedUserMessage: store.events.some((event) => event.type === "user.message"),
    currentThreadMapped: Boolean(store.state.currentThreadId),
    activeTurnCleared: store.state.activeTurnId === null,
    turnResults: store.events
      .filter((event) => event.type === "turn.completed")
      .map(({ status, error }) => ({ status, error })),
    visibleErrors: store.events
      .filter((event) => event.type === "error")
      .map(({ message, willRetry, recoverable }) => ({ message, willRetry, recoverable })),
    eventTypes: store.events.map((event) => event.type),
    diagnostics,
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  assert.ok(Object.values(report).every(Boolean), JSON.stringify(report));
} finally {
  await chat.close();
  await rm(runtimeDir, { recursive: true, force: true });
}
