import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TimelineStore } from "../../src/timeline-store.mjs";
import { AttachmentStore } from "../../src/attachment-store.mjs";
import { ChatService } from "../../src/chat-service.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceDir = path.resolve(scriptDir, "..", "stage1", "fixtures");
const runtimeDir = await mkdtemp(path.join(os.tmpdir(), "nightg-stage3-document-probe-"));
const store = await new TimelineStore(runtimeDir).init();
const attachments = await new AttachmentStore(path.join(runtimeDir, "attachments")).init();
const chat = await new ChatService({ store, attachmentStore: attachments, workspaceDir }).init();

function waitForIdle(timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    const check = () => {
      if (store.events.some((event) => event.type === "turn.completed") && store.state.activeTurnId === null) {
        resolve();
      } else if (Date.now() >= deadline) {
        reject(new Error("timed out waiting for document probe"));
      } else {
        setTimeout(check, 20);
      }
    };
    check();
  });
}

try {
  const document = await attachments.save({
    name: "stage3-history-probe.txt",
    mimeType: "text/plain",
    dataBase64: Buffer.from("STAGE3_DOCUMENT_HISTORY_MARKER", "utf8").toString("base64"),
  });
  const sent = await chat.sendMessage({
    clientMessageId: "stage3-document-tool-history-probe",
    text:
      "Read the attached synthetic document, call stage2_fixed_marker exactly once, then reply exactly " +
      "STAGE3_DOCUMENT_TOOL_ACK. Do not use any other tool.",
    attachmentIds: [document.id],
  });
  await waitForIdle();
  const read = await chat.transport.request("thread/read", {
    threadId: sent.threadId,
    includeTurns: true,
  });
  const rolloutPath = read?.thread?.path ?? read?.thread?.rolloutPath;
  assert.ok(rolloutPath, "thread/read did not expose a rollout path");
  const file = await chat.transport.request("fs/readFile", { path: rolloutPath });
  const lines = Buffer.from(file.dataBase64, "base64").toString("utf8").split(/\r?\n/).filter(Boolean);
  const responseItems = lines
    .map((line) => JSON.parse(line))
    .filter((entry) => entry.type === "response_item")
    .map((entry) => entry.payload);
  const user = responseItems.find(
    (item) => item.type === "message" && item.role === "user" &&
      item.content?.some(
        (part) => part.type === "input_text" && part.text.includes("Read the attached synthetic document"),
      ),
  );
  const functionCalls = responseItems.filter((item) => item.type === "function_call");
  const functionOutputs = responseItems.filter((item) => item.type === "function_call_output");
  const report = {
    probe: "stage3-document-and-tool-history",
    modelCalls: 1,
    userHistoryItem: user,
    toolHistoryItems: [...functionCalls, ...functionOutputs],
    localAttachmentReferencePersisted: user?.content?.some(
      (part) => part.type === "input_text" && part.text.includes("<local_attachment>"),
    ) ?? false,
    documentMarkerPersisted: lines.some((line) => line.includes("STAGE3_DOCUMENT_HISTORY_MARKER")),
    attachmentReadPersisted: functionCalls.some((item) => item.name === "read_local_attachment") &&
      functionOutputs.some((item) => item.output?.includes("STAGE3_DOCUMENT_HISTORY_MARKER")),
    fixedToolOutputPersisted: functionOutputs.some(
      (item) => item.output === "STAGE2_DYNAMIC_TOOL_RESULT",
    ),
    exactAssistantReply: store.events
      .filter((event) => event.type === "assistant.delta")
      .map((event) => event.delta)
      .join("")
      .trim() === "STAGE3_DOCUMENT_TOOL_ACK",
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  assert.equal(report.fixedToolOutputPersisted, true);
  assert.equal(report.attachmentReadPersisted, true);
  assert.equal(report.localAttachmentReferencePersisted, true);
  assert.equal(report.exactAssistantReply, true);
} finally {
  await chat.close();
  await rm(runtimeDir, { recursive: true, force: true });
}
