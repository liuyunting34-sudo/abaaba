import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CHAT_V2_TARGETS, cleanChatExport } from "../src/memory/chat-export-cleaner.mjs";
import { buildChatCorpus } from "../src/memory/archive-source-ingress.mjs";

function conversation(title, index) {
  const root = `root-${index}`, user = `user-${index}`, thought = `thought-${index}`, assistant = `assistant-${index}`, branch = `branch-${index}`;
  const imageId = `secret-image-${index}`;
  const metadata = [{ id: imageId, name: `private-${index}.png`, mime_type: "image/png", size: 123 }];
  if (index === 2) metadata.push({ id: "secret-doc", name: "private.docx", file_token_size: 10, size: 20, source: "local", is_big_paste: false });
  return {
    id: `conversation-${index}`, conversation_id: `conversation-${index}`, title,
    create_time: 1_778_000_000 + index, update_time: 1_778_100_000 + index, current_node: assistant,
    mapping: {
      [root]: { id: root, parent: null, children: [user], message: null },
      [user]: { id: user, parent: root, children: [thought, branch], message: { id: `source-user-${index}`, create_time: 1_778_000_000 + index, author: { role: "user" }, content: { content_type: "multimodal_text", parts: [{ content_type: "image_asset_pointer", asset_pointer: `sediment://${imageId}` }, `原文${index}`] }, metadata: { attachments: metadata } } },
      [thought]: { id: thought, parent: user, children: [assistant], message: { id: `hidden-${index}`, create_time: 1_778_000_001 + index, author: { role: "assistant" }, content: { content_type: "thoughts", parts: ["hidden"] }, metadata: {} } },
      [assistant]: { id: assistant, parent: thought, children: [], message: { id: `source-assistant-${index}`, create_time: 1_778_000_002 + index, author: { role: "assistant" }, content: { content_type: "text", parts: [`回复${index}`] }, metadata: {} } },
      [branch]: { id: branch, parent: user, children: [], message: { id: `abandoned-${index}`, create_time: 1_778_000_003 + index, author: { role: "assistant" }, content: { content_type: "text", parts: ["abandoned"] }, metadata: {} } },
    },
  };
}

test("Chat v2 cleaner follows current paths, preserves raw text, and emits only ordered attachment kinds", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "chat-cleaner-v2-"));
  try {
    const input = path.join(parent, "input"), output = path.join(parent, "output");
    await mkdir(input);
    await writeFile(path.join(input, "conversations.json"), JSON.stringify(CHAT_V2_TARGETS.map(conversation)), "utf8");
    await writeFile(path.join(input, "conversation_asset_file_names.json"), JSON.stringify({ "secret-image-1.dat": "private.png" }), "utf8");
    const manifest = await cleanChatExport({ inputRoot: input, outputRoot: output });
    assert.deepEqual(manifest.totals.attachment_kind_counts, { image: 4, video: 0, audio: 0, file: 1, unknown: 0 });
    assert.equal(manifest.totals.exported_visible_record_count, 8);
    assert.equal(manifest.totals.off_main_path_node_count, 4);
    const files = [];
    for (const entry of manifest.conversations) files.push({ name: entry.output_file, content: await readFile(path.join(output, entry.output_file), "utf8") });
    const first = JSON.parse(files[0].content.split("\n")[0]);
    assert.equal(first.text, "原文0");
    assert.deepEqual(first.attachment_kinds, ["image"]);
    assert.equal(first.attachments, undefined);
    assert.doesNotMatch(files.map((file) => file.content).join(""), /secret-image|secret-doc|private\.docx|abandoned|hidden/);
    const corpus = buildChatCorpus({ manifest, files });
    assert.equal(corpus.messages.length, 8);
    assert.deepEqual(corpus.messages[4].attachment_kinds, ["image", "file"]);
  } finally { await rm(parent, { recursive: true, force: true }); }
});
