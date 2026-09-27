import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export const CHAT_V2_TARGETS = Object.freeze(["闲聊03", "大熊猫-001", "大熊猫-002", "土匪熊-001"]);
export const CHAT_V2_MANIFEST_SCHEMA = "nightg-chat-era-manifest-v2";
export const CHAT_V2_RECORD_SCHEMA = "nightg-chat-visible-v2";
const VISIBLE_ROLES = new Set(["user", "assistant"]);
const VISIBLE_CONTENT_TYPES = new Set(["text", "multimodal_text"]);
const KINDS = ["image", "video", "audio", "file", "unknown"];
const EXTENSIONS = Object.freeze({
  image: new Set([".apng", ".avif", ".bmp", ".gif", ".heic", ".heif", ".jpeg", ".jpg", ".png", ".svg", ".tif", ".tiff", ".webp"]),
  video: new Set([".avi", ".m4v", ".mkv", ".mov", ".mp4", ".mpeg", ".mpg", ".webm"]),
  audio: new Set([".aac", ".flac", ".m4a", ".mp3", ".ogg", ".opus", ".wav", ".wma"]),
});

function fail(message) { throw new Error(message); }
function sha256(value) { return createHash("sha256").update(value).digest("hex"); }
function chars(value) { return [...value].length; }
function emptyKindCounts() { return { image: 0, video: 0, audio: 0, file: 0, unknown: 0 }; }
function addCounts(target, source) { for (const kind of KINDS) target[kind] += source[kind]; }
function normalizeAssetId(value) { return typeof value === "string" ? value.replace(/^[a-z-]+:\/\//i, "") : null; }

function utc(seconds) {
  if (!Number.isFinite(seconds)) return null;
  const micros = Math.round(seconds * 1_000_000);
  const whole = Math.floor(micros / 1_000_000), fraction = String(micros - whole * 1_000_000).padStart(6, "0");
  return `${new Date(whole * 1000).toISOString().slice(0, 19)}.${fraction}Z`;
}

function mainPath(conversation) {
  const reversed = [], seen = new Set();
  let id = conversation.current_node;
  if (typeof id !== "string" || !id) fail(`conversation ${conversation.title} has no current_node`);
  while (id) {
    if (seen.has(id)) fail(`conversation ${conversation.title} current path contains a cycle`);
    seen.add(id);
    const node = conversation.mapping?.[id];
    if (!node) fail(`conversation ${conversation.title} current path references missing node ${id}`);
    reversed.push(node);
    id = node.parent;
  }
  return reversed.reverse();
}

function kindFromFacts({ contentType, mimeType, name, fileTokenSize }) {
  const type = String(contentType ?? "").toLowerCase(), mime = String(mimeType ?? "").toLowerCase();
  if (type.includes("image") || mime.startsWith("image/")) return "image";
  if (type.includes("video") || mime.startsWith("video/")) return "video";
  if (type.includes("audio") || mime.startsWith("audio/")) return "audio";
  const extension = path.extname(typeof name === "string" ? name : "").toLowerCase();
  for (const kind of ["image", "video", "audio"]) if (EXTENSIONS[kind].has(extension)) return kind;
  if (type.includes("file") || mime || extension || Number.isFinite(fileTokenSize)) return "file";
  return "unknown";
}

function visibleRecord(message, context) {
  if (!message || !VISIBLE_ROLES.has(message.author?.role) || !VISIBLE_CONTENT_TYPES.has(message.content?.content_type)) return null;
  const parts = Array.isArray(message.content?.parts) ? message.content.parts : [];
  const strings = parts.filter((part) => typeof part === "string");
  if (strings.length > 1) fail(`message ${message.id} has multiple visible text parts; cleaner will not guess joining semantics`);
  const text = strings[0] ?? "";
  const metadataAttachments = Array.isArray(message.metadata?.attachments) ? message.metadata.attachments : [];
  const metadataById = new Map(metadataAttachments.map((attachment) => [normalizeAssetId(attachment?.id), attachment]));
  const referenced = new Set(), attachmentKinds = [];
  for (const part of parts) {
    if (!part || typeof part !== "object" || Array.isArray(part)) continue;
    const assetId = normalizeAssetId(part.asset_pointer), metadata = metadataById.get(assetId) ?? {};
    if (assetId) referenced.add(assetId);
    attachmentKinds.push(kindFromFacts({ contentType: part.content_type, mimeType: metadata.mime_type, name: metadata.name }));
  }
  for (const attachment of metadataAttachments) {
    const assetId = normalizeAssetId(attachment?.id);
    if (assetId && referenced.has(assetId)) continue;
    attachmentKinds.push(kindFromFacts({ mimeType: attachment?.mime_type, name: attachment?.name, fileTokenSize: attachment?.file_token_size }));
  }
  if (!text.length && !attachmentKinds.length) return null;
  const contentType = text.length && attachmentKinds.length ? "text_with_attachment_placeholders" : attachmentKinds.length ? "attachment_placeholder" : "text";
  return {
    schema_version: CHAT_V2_RECORD_SCHEMA,
    seq: context.globalSeq,
    conversation_seq: context.conversationSeq,
    source_system: "chatgpt",
    source_era: "chat",
    conversation_order: context.conversationOrder,
    conversation_id: context.conversationId,
    conversation_title: context.title,
    source_message_id: message.id,
    timestamp_unix: Number.isFinite(message.create_time) ? message.create_time : null,
    timestamp_utc: utc(message.create_time),
    role: message.author.role,
    source_content_type: contentType,
    text,
    attachment_kinds: attachmentKinds,
  };
}

async function fileInfo(filename) {
  const body = await readFile(filename);
  return { sha256: sha256(body), size_bytes: body.length };
}

export async function cleanChatExport({ inputRoot, outputRoot, targets = CHAT_V2_TARGETS }) {
  if (!path.isAbsolute(inputRoot) || !path.isAbsolute(outputRoot)) fail("inputRoot and outputRoot must be absolute paths");
  const conversationsPath = path.join(inputRoot, "conversations.json"), assetNamesPath = path.join(inputRoot, "conversation_asset_file_names.json");
  const [conversationsRaw, assetNamesRaw] = await Promise.all([readFile(conversationsPath, "utf8"), readFile(assetNamesPath, "utf8")]);
  const conversations = JSON.parse(conversationsRaw), assetNames = JSON.parse(assetNamesRaw);
  if (!Array.isArray(conversations) || !assetNames || typeof assetNames !== "object" || Array.isArray(assetNames)) fail("Chat export files have an unsupported shape");
  if (new Set(targets).size !== targets.length) fail("target conversation titles must be unique");
  const selected = targets.map((title) => {
    const matches = conversations.filter((conversation) => conversation.title === title);
    if (matches.length !== 1) fail(`expected exactly one conversation titled ${title}; found ${matches.length}`);
    return matches[0];
  });

  try { await stat(outputRoot); fail(`output directory already exists: ${outputRoot}`); } catch (error) { if (error.code !== "ENOENT") throw error; }
  const staging = `${outputRoot}.staging-${process.pid}`;
  await mkdir(staging, { recursive: false });
  let globalSeq = 1;
  const manifestEntries = [], totalKinds = emptyKindCounts();
  let totalMessages = 0, totalChars = 0, totalAttachments = 0, totalOffPath = 0;
  for (let conversationIndex = 0; conversationIndex < selected.length; conversationIndex++) {
    const conversation = selected[conversationIndex], nodes = mainPath(conversation), records = [], excluded = {};
    const frameKinds = emptyKindCounts();
    let conversationSeq = 1, frameChars = 0, frameAttachments = 0;
    for (const node of nodes) {
      const record = visibleRecord(node.message, {
        globalSeq, conversationSeq, conversationOrder: conversationIndex + 1,
        conversationId: conversation.id ?? conversation.conversation_id, title: conversation.title,
      });
      if (!record) {
        const reason = !node.message ? "no_message_node" : !VISIBLE_ROLES.has(node.message.author?.role) ? `role:${node.message.author?.role ?? "missing"}` : !VISIBLE_CONTENT_TYPES.has(node.message.content?.content_type) ? `content_type:${node.message.content?.content_type ?? "missing"}` : "empty_visible_payload";
        excluded[reason] = (excluded[reason] ?? 0) + 1;
        continue;
      }
      for (const kind of record.attachment_kinds) frameKinds[kind]++;
      frameChars += chars(record.text); frameAttachments += record.attachment_kinds.length;
      records.push(record); globalSeq++; conversationSeq++;
    }
    const filename = `${String(conversationIndex + 1).padStart(2, "0")}_${conversation.title}.jsonl`;
    const content = `${records.map((record) => JSON.stringify(record)).join("\n")}\n`;
    await writeFile(path.join(staging, filename), content, "utf8");
    const offPath = Object.keys(conversation.mapping ?? {}).length - nodes.length;
    const entry = {
      conversation_order: conversationIndex + 1, title: conversation.title,
      conversation_id: conversation.id ?? conversation.conversation_id,
      create_time_unix: conversation.create_time, create_time_utc: utc(conversation.create_time),
      update_time_unix: conversation.update_time, update_time_utc: utc(conversation.update_time),
      current_node: conversation.current_node,
      mapping_node_count: Object.keys(conversation.mapping ?? {}).length, main_path_node_count: nodes.length, off_main_path_node_count: offPath,
      exported_visible_record_count: records.length, exported_text_char_count: frameChars,
      attachment_reference_count: frameAttachments, attachment_kind_counts: frameKinds,
      excluded_main_path_nodes: excluded,
      first_source_message_id: records[0]?.source_message_id ?? null,
      last_source_message_id: records.at(-1)?.source_message_id ?? null,
      output_file: filename, output_sha256: sha256(Buffer.from(content, "utf8")),
    };
    manifestEntries.push(entry); totalMessages += records.length; totalChars += frameChars; totalAttachments += frameAttachments; totalOffPath += offPath; addCounts(totalKinds, frameKinds);
  }
  const manifest = {
    schema_version: CHAT_V2_MANIFEST_SCHEMA,
    corpus: "NightG Chat-era visible conversation archive",
    source_era: "chat",
    conversation_order_basis: `user-confirmed continuity: ${targets.join(" → ")}`,
    source_files: {
      "conversations.json": await fileInfo(conversationsPath),
      "conversation_asset_file_names.json": await fileInfo(assetNamesPath),
    },
    extraction_rules: [
      "Follow each conversation current_node ancestry via parent links; do not flatten mapping branches.",
      "Keep only user/assistant text or multimodal_text records with visible text or mechanically present attachments.",
      "Preserve visible text and stable source message order exactly; do not summarize, infer, OCR, ASR, or caption.",
      "Persist ordered attachment kinds only; omit filename, size, dimensions, path, URL, and asset identity.",
      "Classify from exported content_type, MIME, extension, or explicit file-token fields; otherwise use unknown.",
    ],
    totals: {
      conversation_count: selected.length,
      exported_visible_record_count: totalMessages,
      exported_text_char_count: totalChars,
      attachment_reference_count: totalAttachments,
      attachment_kind_counts: totalKinds,
      off_main_path_node_count: totalOffPath,
      asset_filename_map_entry_count: Object.keys(assetNames).length,
    },
    conversations: manifestEntries,
  };
  await writeFile(path.join(staging, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  await rename(staging, outputRoot);
  return manifest;
}
