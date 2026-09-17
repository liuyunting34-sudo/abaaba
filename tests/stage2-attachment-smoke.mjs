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
const runtimeDir = await mkdtemp(path.join(os.tmpdir(), "nightg-stage2-attachment-"));
const store = await new TimelineStore(runtimeDir).init();
const attachments = await new AttachmentStore(path.join(runtimeDir, "attachments")).init();
const chat = await new ChatService({ store, attachmentStore: attachments, workspaceDir }).init();

function waitForCompletion(timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out waiting for attachment turn")), timeoutMs);
    const onEvent = (event) => {
      if (event.type !== "turn.completed") return;
      clearTimeout(timer);
      chat.off("event", onEvent);
      resolve(event);
    };
    chat.on("event", onEvent);
  });
}

try {
  const image = await attachments.save({
    name: "one-pixel.png",
    mimeType: "image/png",
    dataBase64:
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  });
  const completed = waitForCompletion();
  await chat.sendMessage({
    clientMessageId: "stage2-attachment-message",
    text: "A synthetic image is attached. Reply with exactly STAGE2_ATTACHMENT_OK. Do not use tools.",
    attachmentIds: [image.id],
  });
  const completion = await completed;
  const answer = store.events
    .filter((event) => event.type === "assistant.delta")
    .map((event) => event.delta)
    .join("")
    .trim();
  const report = {
    exactReply: answer === "STAGE2_ATTACHMENT_OK",
    turnCompleted: completion.status === "completed",
    persistedAttachmentReference: store.events.some(
      (event) => event.type === "user.message" && event.attachments?.[0]?.name === "one-pixel.png",
    ),
    activeTurnCleared: store.state.activeTurnId === null,
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  assert.ok(Object.values(report).every(Boolean), JSON.stringify(report));
} finally {
  await chat.close();
  await rm(runtimeDir, { recursive: true, force: true });
}
