import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildChatCorpus } from "../src/memory/archive-source-ingress.mjs";

function arg(name, required = true) {
  const prefix = `--${name}=`, value = process.argv.find((item) => item.startsWith(prefix))?.slice(prefix.length);
  if (required && !value) throw new Error(`missing --${name}`);
  return value ? path.resolve(value) : null;
}
const input = arg("input"), output = arg("output"), legacy = arg("legacy", false);
const names = ["闲聊03", "大熊猫-001", "大熊猫-002", "土匪熊-001"];
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const cleanId = (value) => String(value).replace(/^[a-z-]+:\/\//i, "");
const readJson = async (filename) => JSON.parse(await readFile(filename, "utf8"));
const readJsonl = async (filename) => (await readFile(filename, "utf8")).trimEnd().split(/\r?\n/).map((line) => JSON.parse(line));
function rawPath(conversation) {
  const nodes = [], seen = new Set(); let id = conversation.current_node;
  while (id) {
    if (seen.has(id) || !conversation.mapping[id]) throw new Error(`invalid main path in ${conversation.title}`);
    seen.add(id); nodes.push(conversation.mapping[id]); id = conversation.mapping[id].parent;
  }
  return nodes.reverse();
}
function attachmentKinds(message) {
  const metadata = message.metadata?.attachments ?? [], byId = new Map(metadata.map((item) => [cleanId(item.id), item]));
  const used = new Set(), kinds = [];
  for (const part of message.content?.parts ?? []) if (part && typeof part === "object" && !Array.isArray(part)) {
    const id = cleanId(part.asset_pointer), item = byId.get(id);
    if (id) used.add(id);
    const type = String(part.content_type ?? item?.mime_type ?? "").toLowerCase();
    kinds.push(type.includes("image") ? "image" : type.includes("video") ? "video" : type.includes("audio") ? "audio" : type.includes("file") ? "file" : "unknown");
  }
  for (const item of metadata) if (!used.has(cleanId(item.id))) {
    const mime = String(item.mime_type ?? "").toLowerCase(), extension = path.extname(item.name ?? "").toLowerCase();
    kinds.push(mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : (mime || extension || item.file_token_size !== undefined) ? "file" : "unknown");
  }
  return kinds;
}

const manifest = await readJson(path.join(output, "manifest.json"));
const files = await Promise.all(manifest.conversations.map(async (entry) => ({ name: entry.output_file, content: await readFile(path.join(output, entry.output_file), "utf8") })));
const corpus = buildChatCorpus({ manifest, files });
const raw = await readJson(path.join(input, "conversations.json"));
const rawByTitle = new Map(raw.map((conversation) => [conversation.title, conversation]));
let rawAttachmentCount = 0, comparedMessages = 0;
const kinds = { image: 0, video: 0, audio: 0, file: 0, unknown: 0 };
for (let frame = 0; frame < names.length; frame++) {
  const conversation = rawByTitle.get(names[frame]);
  if (!conversation) throw new Error(`raw export is missing ${names[frame]}`);
  const v2 = await readJsonl(path.join(output, manifest.conversations[frame].output_file));
  const eligible = rawPath(conversation).map((node) => node.message).filter((message) => message && ["user", "assistant"].includes(message.author?.role) && ["text", "multimodal_text"].includes(message.content?.content_type)).filter((message) => (message.content?.parts ?? []).some((part) => typeof part === "string" && part.length) || attachmentKinds(message).length);
  if (eligible.length !== v2.length) throw new Error(`${names[frame]} raw/v2 message count mismatch`);
  for (let index = 0; index < eligible.length; index++) {
    const message = eligible[index], record = v2[index], strings = (message.content?.parts ?? []).filter((part) => typeof part === "string"), expectedKinds = attachmentKinds(message);
    if (record.source_message_id !== message.id || record.role !== message.author.role || record.text !== (strings[0] ?? "") || JSON.stringify(record.attachment_kinds) !== JSON.stringify(expectedKinds)) throw new Error(`${names[frame]} raw/v2 mismatch at visible record ${index + 1}`);
    for (const kind of expectedKinds) kinds[kind]++;
    rawAttachmentCount += expectedKinds.length; comparedMessages++;
  }
  if (legacy) {
    const oldEntry = (await readJson(path.join(legacy, "manifest.json"))).conversations[frame];
    const oldRecords = await readJsonl(path.join(legacy, oldEntry.output_file));
    if (oldRecords.length !== v2.length) throw new Error(`${names[frame]} v1/v2 message count mismatch`);
    for (let index = 0; index < v2.length; index++) for (const key of ["seq", "conversation_seq", "conversation_id", "source_message_id", "timestamp_unix", "timestamp_utc", "role", "text"]) if (v2[index][key] !== oldRecords[index][key]) throw new Error(`${names[frame]} v1/v2 ${key} mismatch at record ${index + 1}`);
  }
}
if (rawAttachmentCount !== manifest.totals.attachment_reference_count || JSON.stringify(kinds) !== JSON.stringify(manifest.totals.attachment_kind_counts)) throw new Error("raw/v2 attachment totals mismatch");
const sourceHashes = {};
for (const filename of ["conversations.json", "conversation_asset_file_names.json"]) {
  const body = await readFile(path.join(input, filename)); sourceHashes[filename] = sha256(body);
  if (sourceHashes[filename] !== manifest.source_files[filename].sha256) throw new Error(`${filename} source hash mismatch`);
}
process.stdout.write(`${JSON.stringify({ status: "CHAT_V2_AUDIT_PASS", compared_messages: comparedMessages, normalized_messages: corpus.messages.length, text_char_count: manifest.totals.exported_text_char_count, attachment_reference_count: rawAttachmentCount, attachment_kind_counts: kinds, legacy_text_identity_checked: Boolean(legacy), source_hashes: sourceHashes, input_fingerprint: corpus.original_input_fingerprint }, null, 2)}\n`);
