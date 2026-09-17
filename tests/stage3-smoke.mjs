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
const runtimeDir = await mkdtemp(path.join(os.tmpdir(), "nightg-stage3-smoke-"));
const store = await new TimelineStore(runtimeDir).init();
const attachments = await new AttachmentStore(path.join(runtimeDir, "attachments")).init();
const chat = await new ChatService({ store, attachmentStore: attachments, workspaceDir }).init();

function waitForCompletion(afterSequence, timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chat.off("event", onEvent);
      reject(new Error("timed out waiting for Stage 3 completion"));
    }, timeoutMs);
    const onEvent = (event) => {
      if (event.type !== "turn.completed") return;
      if (store.events.find((entry) => entry.id === event.id)?.sequence <= afterSequence) return;
      clearTimeout(timer);
      chat.off("event", onEvent);
      resolve(event);
    };
    chat.on("event", onEvent);
  });
}

async function waitForIdle(timeoutMs = 5_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (store.state.activeTurnId === null) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("turn completed but active state did not clear");
}

async function sendAndWait(payload) {
  const afterSequence = store.nextSequence - 1;
  const completed = waitForCompletion(afterSequence);
  const sent = await chat.sendMessage(payload);
  await completed;
  await waitForIdle();
  return sent;
}

function answerForTurn(turnId) {
  return store.events
    .filter((event) => event.type === "assistant.delta" && event.turnId === turnId)
    .map((event) => event.delta)
    .join("")
    .trim();
}

try {
  const image = await attachments.save({
    name: "one-pixel.png",
    mimeType: "image/png",
    dataBase64:
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  });
  const first = await sendAndWait({
    clientMessageId: "stage3-smoke-before-handoff",
    text: "A synthetic image is attached. Remember marker STAGE3_HANDOFF_OWL and reply exactly ACK.",
    attachmentIds: [image.id],
  });
  assert.equal(answerForTurn(first.turnId), "ACK");

  const handoff = await chat.manualHandoff({ maxRounds: 5 });
  assert.notEqual(handoff.sourceThreadId, handoff.destinationThreadId);

  const second = await sendAndWait({
    clientMessageId: "stage3-smoke-after-handoff",
    text: "Reply with only the exact marker I asked you to remember before this task handoff.",
  });
  const secondAnswer = answerForTurn(second.turnId);
  const report = {
    firstReplyExact: answerForTurn(first.turnId) === "ACK",
    taskChanged: handoff.sourceThreadId !== handoff.destinationThreadId,
    markerRecovered: secondAnswer === "STAGE3_HANDOFF_OWL",
    attachmentReplayed: store.events.some(
      (event) => event.type === "context.replay" && event.sourceEventId.includes("stage3-smoke-before-handoff"),
    ),
    sourceArchived: chat.archives().archives.some(
      (archive) => archive.threadId === handoff.sourceThreadId && archive.status === "archived",
    ),
    transitionCleared: store.state.transition === null,
    activeTurnCleared: store.state.activeTurnId === null,
    secondAnswer,
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  assert.ok(
    Object.entries(report)
      .filter(([key]) => key !== "secondAnswer")
      .every(([, value]) => value === true),
    JSON.stringify(report),
  );
} finally {
  await chat.close();
  await rm(runtimeDir, { recursive: true, force: true });
}
