import { createHash } from "node:crypto";
import { integrityHash, normalizeVisibleMainlineRecord } from "./contracts.mjs";

const CHAT_MANIFEST_SCHEMA = "nightg-chat-era-manifest-v2";
const CHAT_RECORD_SCHEMA = "nightg-chat-visible-v2";
const CHAT_SOURCE_OBJECT_ID = "nightg-chat-era-visible-v2";
const ATTACHMENT_KINDS = new Set(["image", "video", "audio", "file", "unknown"]);
const ERAS = new Set(["chat", "codex", "web"]);

function fail(message) { throw new Error(message); }
function object(value, label) { return value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`); }
function text(value, label) { return typeof value === "string" && value.length ? value : fail(`${label} is required`); }
function integer(value, label) { return Number.isInteger(value) && value > 0 ? value : fail(`${label} must be a positive integer`); }
function sha256(value) { return createHash("sha256").update(value, "utf8").digest("hex"); }
function unicodeChars(value) { return [...value].length; }
function normalizedKindCounts(value, label) {
  const source = object(value, label);
  const counts = {};
  for (const kind of ATTACHMENT_KINDS) counts[kind] = Number.isInteger(source[kind]) && source[kind] >= 0 ? source[kind] : fail(`${label}.${kind} must be a non-negative integer`);
  return counts;
}

export function canonicalArchiveMessageId(sourceEra, sourceContainerId, sourceMessageId) {
  if (!ERAS.has(sourceEra)) fail("invalid source era");
  return `${sourceEra}:${encodeURIComponent(text(sourceContainerId, "source container ID"))}:${encodeURIComponent(text(sourceMessageId, "source message ID"))}`;
}

function normalizeOriginal(record, index, sourceEra) {
  const sourceContainerId = text(record.source_container_id, `record ${index} source container ID`);
  const sourceMessageId = text(record.source_message_id, `record ${index} source message ID`);
  const canonicalId = record.canonical_message_id || canonicalArchiveMessageId(sourceEra, sourceContainerId, sourceMessageId);
  const normalized = normalizeVisibleMainlineRecord({ ...record, source_era: sourceEra });
  return {
    id: canonicalId,
    ...normalized,
    source_message_id: sourceMessageId,
    source_container_id: sourceContainerId,
    source_frame: typeof record.source_frame === "string" && record.source_frame ? record.source_frame : sourceContainerId,
    source_order: integer(record.source_order, `record ${index} source order`),
    timestamp: typeof record.timestamp === "string" ? record.timestamp : null,
    source_record_fingerprint: record.source_record_fingerprint || integrityHash(record),
  };
}

export function normalizeArchiveIngress({ source_era: sourceEra, records }) {
  if (!ERAS.has(sourceEra)) fail("invalid source era");
  if (!Array.isArray(records)) fail("records must be an array");
  const messages = [], replayEvents = [], byId = new Map(), replayIds = new Set();
  let previousOrder = 0;
  for (let index = 0; index < records.length; index++) {
    const record = object(records[index], `record ${index + 1}`);
    const sourceOrder = integer(record.source_order, `record ${index + 1} source order`);
    if (sourceOrder <= previousOrder) fail(`source order is duplicated or reordered at record ${index + 1}`);
    previousOrder = sourceOrder;
    const kind = record.record_kind ?? "original_visible_message";
    if (kind === "original_visible_message") {
      const message = normalizeOriginal(record, index + 1, sourceEra);
      if (byId.has(message.id)) fail(`duplicate canonical message ID: ${message.id}`);
      byId.set(message.id, message); messages.push(message); continue;
    }
    if (kind !== "context_replay") fail(`unsupported ingress record kind: ${kind}`);
    const canonicalId = text(record.canonical_message_id, `replay ${index + 1} canonical message ID`);
    const original = byId.get(canonicalId);
    if (!original) fail(`context replay references unknown canonical message ID: ${canonicalId}`);
    if (typeof record.text === "string" && record.text !== original.text) fail(`context replay content mismatch for ${canonicalId}`);
    if (typeof record.content_fingerprint === "string" && record.content_fingerprint !== integrityHash({ text: original.text, visible_multimodal_text: original.visible_multimodal_text, attachments: original.attachments, attachment_kinds: original.attachment_kinds })) fail(`context replay content fingerprint mismatch for ${canonicalId}`);
    if (Array.isArray(record.visible_multimodal_text) && JSON.stringify(record.visible_multimodal_text) !== JSON.stringify(original.visible_multimodal_text)) fail(`context replay content mismatch for ${canonicalId}`);
    if (Array.isArray(record.attachments) && integrityHash(record.attachments) !== integrityHash(original.attachments)) fail(`context replay content mismatch for ${canonicalId}`);
    if (Array.isArray(record.attachment_kinds) && integrityHash(record.attachment_kinds) !== integrityHash(original.attachment_kinds)) fail(`context replay content mismatch for ${canonicalId}`);
    const replayId = text(record.replay_id, `replay ${index + 1} ID`);
    if (replayIds.has(replayId)) fail(`duplicate context replay ID: ${replayId}`);
    replayIds.add(replayId);
    replayEvents.push({
      replay_id: replayId, canonical_message_id: canonicalId,
      source_container_id: text(record.source_container_id, `replay ${index + 1} source container ID`),
      source_order: integer(record.source_order, `replay ${index + 1} source order`),
      source_record_fingerprint: record.source_record_fingerprint || integrityHash(record),
    });
  }
  return { messages, replay_events: replayEvents };
}

function parseManifest(input) {
  const value = typeof input === "string" ? JSON.parse(input) : input;
  const manifest = object(value, "Chat manifest");
  if (manifest.schema_version !== CHAT_MANIFEST_SCHEMA) fail(`unsupported Chat manifest schema: ${manifest.schema_version}`);
  if (manifest.source_era !== "chat") fail("Chat manifest source_era must be chat");
  if (!Array.isArray(manifest.conversations) || !manifest.conversations.length) fail("Chat manifest requires conversations");
  return manifest;
}

function parseJsonl(content, filename) {
  const lines = content.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  if (!lines.length) fail(`${filename} is empty`);
  return lines.map((line, index) => {
    if (!line.trim()) fail(`${filename} contains a blank JSONL record at line ${index + 1}`);
    try { return JSON.parse(line); } catch { fail(`${filename} contains invalid JSON at line ${index + 1}`); }
  });
}

export function buildChatCorpus({ manifest: manifestInput, files }) {
  const manifest = parseManifest(manifestInput);
  if (!Array.isArray(files)) fail("Chat files must be an array");
  const entries = manifest.conversations;
  if (files.length !== entries.length) fail(`Chat import requires exactly ${entries.length} JSONL files`);
  const names = files.map((file) => text(file?.name, "Chat filename"));
  if (new Set(names).size !== names.length) fail("Chat import contains duplicate filenames");
  const expectedNames = entries.map((entry, index) => {
    integer(entry.conversation_order, `manifest conversation ${index + 1} order`);
    if (entry.conversation_order !== index + 1) fail("manifest conversation order is not contiguous");
    return text(entry.output_file, `manifest conversation ${index + 1} output file`);
  });
  if (JSON.stringify(names) !== JSON.stringify(expectedNames)) fail(`Chat files must follow manifest order: ${expectedNames.join(" -> ")}`);

  const ingressRecords = [], frames = [];
  let expectedGlobalSeq = 1, totalTextChars = 0, totalAttachments = 0;
  const attachmentKindCounts = { image: 0, video: 0, audio: 0, file: 0, unknown: 0 };
  for (let frameIndex = 0; frameIndex < entries.length; frameIndex++) {
    const entry = object(entries[frameIndex], `manifest conversation ${frameIndex + 1}`);
    const file = object(files[frameIndex], `Chat file ${frameIndex + 1}`);
    const content = text(file.content, `${file.name} content`);
    const fileHash = sha256(content);
    if (fileHash !== entry.output_sha256) fail(`${file.name} SHA-256 does not match manifest`);
    const records = parseJsonl(content, file.name);
    if (records.length !== entry.exported_visible_record_count) fail(`${file.name} record count does not match manifest`);
    let frameChars = 0, frameAttachments = 0;
    const frameKindCounts = { image: 0, video: 0, audio: 0, file: 0, unknown: 0 };
    for (let index = 0; index < records.length; index++) {
      const source = object(records[index], `${file.name} record ${index + 1}`);
      if (source.schema_version !== CHAT_RECORD_SCHEMA || source.source_system !== "chatgpt" || source.source_era !== "chat") fail(`${file.name} record ${index + 1} has an invalid Chat record contract`);
      if (source.conversation_order !== frameIndex + 1 || source.conversation_id !== entry.conversation_id || source.conversation_title !== entry.title) fail(`${file.name} record ${index + 1} conversation provenance does not match manifest`);
      if (source.seq !== expectedGlobalSeq) fail(`${file.name} source sequence is missing, duplicated, or reordered at ${expectedGlobalSeq}`);
      if (source.conversation_seq !== index + 1) fail(`${file.name} conversation sequence is missing, duplicated, or reordered at ${index + 1}`);
      if (!new Set(["text", "attachment_placeholder", "text_with_attachment_placeholders"]).has(source.source_content_type)) fail(`${file.name} record ${index + 1} is not visible Chat text or an attachment placeholder record`);
      if (source.attachments !== undefined) fail(`${file.name} record ${index + 1} contains legacy attachment metadata; v2 accepts attachment_kinds only`);
      if (!Array.isArray(source.attachment_kinds)) fail(`${file.name} record ${index + 1} requires ordered attachment_kinds`);
      const attachmentKinds = source.attachment_kinds.map((kind) => {
        if (!ATTACHMENT_KINDS.has(kind)) fail(`${file.name} record ${index + 1} has unsupported attachment kind: ${kind}`);
        attachmentKindCounts[kind]++; frameKindCounts[kind]++;
        return kind;
      });
      ingressRecords.push({
        record_kind: "original_visible_message", source_container_id: source.conversation_id,
        source_message_id: source.source_message_id, source_frame: source.conversation_title,
        source_order: source.seq, timestamp: source.timestamp_utc, role: source.role,
        visible: true, mainline: true, text: source.text, visible_multimodal_text: [], attachments: [], attachment_kinds: attachmentKinds,
        source_record_fingerprint: integrityHash(source),
      });
      frameChars += unicodeChars(source.text); frameAttachments += attachmentKinds.length; expectedGlobalSeq++;
    }
    if (frameChars !== entry.exported_text_char_count) fail(`${file.name} text character count does not match manifest`);
    if (frameAttachments !== entry.attachment_reference_count) fail(`${file.name} attachment count does not match manifest`);
    if (integrityHash(frameKindCounts) !== integrityHash(normalizedKindCounts(entry.attachment_kind_counts, `${file.name} attachment kind counts`))) fail(`${file.name} attachment kind distribution does not match manifest`);
    totalTextChars += frameChars; totalAttachments += frameAttachments;
    frames.push({
      conversation_order: frameIndex + 1, source_frame: entry.title, source_container_id: entry.conversation_id,
      filename: file.name, message_count: records.length, text_char_count: frameChars,
      first_message_id: canonicalArchiveMessageId("chat", entry.conversation_id, records[0].source_message_id),
      last_message_id: canonicalArchiveMessageId("chat", entry.conversation_id, records.at(-1).source_message_id),
      fingerprint: fileHash,
    });
  }
  if (manifest.totals?.exported_visible_record_count !== ingressRecords.length || manifest.totals?.exported_text_char_count !== totalTextChars || manifest.totals?.attachment_reference_count !== totalAttachments) fail("Chat corpus totals do not match manifest");
  if (integrityHash(attachmentKindCounts) !== integrityHash(normalizedKindCounts(manifest.totals?.attachment_kind_counts, "Chat corpus attachment kind counts"))) fail("Chat corpus attachment kind distribution does not match manifest");
  const normalized = normalizeArchiveIngress({ source_era: "chat", records: ingressRecords });
  const manifestFingerprint = integrityHash(manifest);
  const originalInputFingerprint = integrityHash({ manifest: manifestFingerprint, files: frames.map(({ filename, fingerprint }) => ({ filename, fingerprint })) });
  return {
    copy_kind: "isolated_history_copy", source_object_id: CHAT_SOURCE_OBJECT_ID,
    source_date: String(entries[0].create_time_utc).slice(0, 10), source_era: "chat", closed_copy: true,
    packing_mode: "closed_message_manual",
    original_input_fingerprint: originalInputFingerprint, messages: normalized.messages,
    ingress_summary: { adapter: "chat-manifest-v2", frame_count: frames.length, message_count: normalized.messages.length, text_char_count: totalTextChars, attachment_reference_count: totalAttachments, attachment_kind_counts: attachmentKindCounts, input_fingerprint: originalInputFingerprint, frames },
  };
}

export const CHAT_INGRESS_CONTRACT = Object.freeze({ manifest_schema: CHAT_MANIFEST_SCHEMA, record_schema: CHAT_RECORD_SCHEMA, source_object_id: CHAT_SOURCE_OBJECT_ID });
