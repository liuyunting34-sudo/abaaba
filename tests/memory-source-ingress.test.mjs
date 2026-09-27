import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { buildChatCorpus, canonicalArchiveMessageId, normalizeArchiveIngress } from "../src/memory/archive-source-ingress.mjs";
import { integrityHash } from "../src/memory/contracts.mjs";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";
import { packArchiveMessages } from "../src/memory/m2-archive.mjs";

const sha256 = (value) => createHash("sha256").update(value, "utf8").digest("hex");

function chatFixture() {
  const conversations = [], files = [];
  let globalSeq = 1;
  for (let index = 0; index < 4; index++) {
    const order = index + 1, title = `frame-${order}`, conversationId = `conversation-${order}`, filename = `0${order}_${title}.jsonl`;
    const record = {
      schema_version: "nightg-chat-visible-v2", seq: globalSeq++, conversation_seq: 1,
      source_system: "chatgpt", source_era: "chat", conversation_order: order,
      conversation_id: conversationId, conversation_title: title, source_message_id: `source-message-${order}`,
      timestamp_unix: 1_778_000_000 + order, timestamp_utc: `2026-05-0${order}T00:00:00.000Z`,
      role: order % 2 ? "user" : "assistant", source_content_type: "text", text: "熊熊熊熊熊", attachment_kinds: order === 1 ? ["image", "file"] : [],
    };
    const content = `${JSON.stringify(record)}\n`;
    files.push({ name: filename, content });
    conversations.push({
      conversation_order: order, title, conversation_id: conversationId, create_time_utc: `2026-05-0${order}T00:00:00.000Z`,
      output_file: filename, output_sha256: sha256(content), exported_visible_record_count: 1,
      exported_text_char_count: 5, attachment_reference_count: order === 1 ? 2 : 0,
      attachment_kind_counts: { image: order === 1 ? 1 : 0, video: 0, audio: 0, file: order === 1 ? 1 : 0, unknown: 0 },
    });
  }
  const manifest = {
    schema_version: "nightg-chat-era-manifest-v2", source_era: "chat", conversations,
    totals: { exported_visible_record_count: 4, exported_text_char_count: 20, attachment_reference_count: 2, attachment_kind_counts: { image: 1, video: 0, audio: 0, file: 1, unknown: 0 } },
  };
  return { manifest, files };
}

async function rules(parent) {
  const agentsPath = path.join(parent, "AGENTS.md"), skillPath = path.join(parent, "SKILL.md");
  await writeFile(agentsPath, "synthetic agents rule\n", "utf8");
  await writeFile(skillPath, "synthetic archive skill\n", "utf8");
  return { agents_path: agentsPath, skill_path: skillPath, agents_sha256: sha256("synthetic agents rule\n"), skill_sha256: sha256("synthetic archive skill\n") };
}

test("Chat ingress validates manifest order and hashes, then preserves frames across CORE packing", async () => {
  const fixture = chatFixture(), copy = buildChatCorpus(fixture);
  assert.equal(copy.messages.length, 4);
  assert.equal(copy.ingress_summary.frame_count, 4);
  assert.deepEqual(copy.messages.map((message) => message.source_frame), ["frame-1", "frame-2", "frame-3", "frame-4"]);
  assert.equal(copy.messages[0].id, canonicalArchiveMessageId("chat", "conversation-1", "source-message-1"));
  const parent = await mkdtemp(path.join(os.tmpdir(), "archive-chat-ingress-"));
  try {
    const queue = await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { targetBodyChars: 20, haloBodyChars: 5, antigravityRules: await rules(parent) });
    await queue.scan(copy);
    const state = await queue.syncIncremental();
    const snapshot = await queue.snapshot();
    for (const key of ["source_message_id", "source_container_id", "source_order", "timestamp", "source_record_fingerprint", "source_frame"]) {
      assert.equal(snapshot.messages[0][key], copy.messages[0][key], `${key} must survive Chat ingress -> provisional snapshot`);
    }
    assert.deepEqual(state.packages[0].source_frames, ["frame-1", "frame-2"]);
    assert.deepEqual(state.packages.flatMap((pkg) => pkg.source_range.message_ids), copy.messages.map((message) => message.id));
    const first = await queue.package("PKG-0001"), second = await queue.package("PKG-0002");
    const original = await queue.file("PKG-0001", "original");
    assert.match(original.content, /\[图片\]\[文件\]\n熊熊熊熊熊/);
    assert.deepEqual(first.block.right_halo.message_ids, [copy.messages[2].id]);
    assert.deepEqual(second.block.left_halo.message_ids, [copy.messages[1].id]);
    assert.equal(state.source.ingress_summary.input_fingerprint, copy.original_input_fingerprint);
    assert.deepEqual(copy.messages[0].attachment_kinds, ["image", "file"]);
    assert.deepEqual(copy.messages[0].attachments, []);
    assert.deepEqual(copy.ingress_summary.attachment_kind_counts, { image: 1, video: 0, audio: 0, file: 1, unknown: 0 });
    const changedProvenance = structuredClone(copy);
    changedProvenance.messages[0].source_message_id = "changed-source-message-id";
    await assert.rejects(() => queue.scan(changedProvenance), /source changed at stable message ID/);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("Chat ingress rejects a changed hash, a missing file, and caller file reordering", () => {
  const fixture = chatFixture();
  assert.throws(() => buildChatCorpus({ ...fixture, files: fixture.files.map((file, index) => index ? file : { ...file, content: `${file.content} ` }) }), /SHA-256/);
  assert.throws(() => buildChatCorpus({ ...fixture, files: fixture.files.slice(0, 3) }), /exactly 4/);
  assert.throws(() => buildChatCorpus({ ...fixture, files: [fixture.files[1], fixture.files[0], ...fixture.files.slice(2)] }), /manifest order/);
});

test("Chat ingress rejects v1 manifests and legacy attachment metadata", () => {
  const fixture = chatFixture();
  assert.throws(() => buildChatCorpus({ ...fixture, manifest: { ...fixture.manifest, schema_version: "nightg-chat-era-manifest-v1" } }), /unsupported Chat manifest schema/);
  const record = JSON.parse(fixture.files[0].content);
  record.attachments = [{ asset_id: "legacy-secret" }];
  const content = `${JSON.stringify(record)}\n`;
  const manifest = structuredClone(fixture.manifest);
  manifest.conversations[0].output_sha256 = sha256(content);
  assert.throws(() => buildChatCorpus({ manifest, files: [{ ...fixture.files[0], content }, ...fixture.files.slice(1)] }), /legacy attachment metadata/);
});

test("Chat ingress keeps identical text with distinct source identities and rescans deterministically", () => {
  const fixture = chatFixture();
  const first = buildChatCorpus(fixture), second = buildChatCorpus(fixture);
  assert.equal(new Set(first.messages.map((message) => message.id)).size, 4);
  assert.equal(new Set(first.messages.map((message) => message.text)).size, 1);
  assert.deepEqual(second.messages, first.messages);
  assert.equal(second.original_input_fingerprint, first.original_input_fingerprint);
});

test("Web replay remains auditable while canonical messages appear only once", () => {
  const originalId = canonicalArchiveMessageId("web", "frame-a", "message-a");
  const contentFingerprint = integrityHash({ text: "same words", visible_multimodal_text: [], attachments: [], attachment_kinds: [] });
  const result = normalizeArchiveIngress({ source_era: "web", records: [
    { record_kind: "original_visible_message", source_container_id: "frame-a", source_message_id: "message-a", source_order: 1, role: "user", visible: true, mainline: true, text: "same words" },
    { record_kind: "context_replay", replay_id: "replay-b", canonical_message_id: originalId, source_container_id: "frame-b", source_order: 2, text: "same words", content_fingerprint: contentFingerprint },
    { record_kind: "context_replay", replay_id: "replay-c", canonical_message_id: originalId, source_container_id: "frame-c", source_order: 3 },
    { record_kind: "original_visible_message", source_container_id: "frame-c", source_message_id: "message-c", source_order: 4, role: "assistant", visible: true, mainline: true, text: "new words" },
  ] });
  assert.deepEqual(result.messages.map((message) => message.id), [originalId, canonicalArchiveMessageId("web", "frame-c", "message-c")]);
  assert.deepEqual(result.replay_events.map((event) => event.replay_id), ["replay-b", "replay-c"]);
  const blocks = packArchiveMessages({ object_id: "web-source", revision: 1, provenance: { source_range: "web-source" }, messages: result.messages }, { target_body_chars: 10, halo_body_chars: 5, packing_version: "synthetic" });
  assert.deepEqual(blocks.flatMap((block) => block.core.message_ids), result.messages.map((message) => message.id));
  assert.deepEqual(blocks[0].right_halo.message_ids, [result.messages[1].id]);
  assert.deepEqual(blocks[1].left_halo.message_ids, [result.messages[0].id]);
});

test("Web replay fails closed for unknown identity or changed content", () => {
  const original = { record_kind: "original_visible_message", source_container_id: "frame-a", source_message_id: "message-a", source_order: 1, role: "user", visible: true, mainline: true, text: "original" };
  assert.throws(() => normalizeArchiveIngress({ source_era: "web", records: [{ record_kind: "context_replay", replay_id: "replay-x", canonical_message_id: "web:missing:missing", source_container_id: "frame-b", source_order: 1 }] }), /unknown canonical/);
  assert.throws(() => normalizeArchiveIngress({ source_era: "web", records: [original, { record_kind: "context_replay", replay_id: "replay-x", canonical_message_id: canonicalArchiveMessageId("web", "frame-a", "message-a"), source_container_id: "frame-b", source_order: 2, text: "changed" }] }), /content mismatch/);
});
