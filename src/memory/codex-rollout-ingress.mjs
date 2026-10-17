import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { integrityHash } from "./contracts.mjs";
import { canonicalArchiveMessageId, normalizeArchiveIngress } from "./archive-source-ingress.mjs";

const STATE_SCHEMA = "nightg-codex-rollout-ingress-v1";
const SOURCE_OBJECT_ID = "nightg-codex-era-visible-v1";
const VISIBLE_ITEM_TYPES = new Map([["UserMessage", "user"], ["AgentMessage", "assistant"]]);
const VISIBLE_AGENT_PHASES = new Set([null, undefined, "commentary", "final_answer"]);

function fail(message) { throw new Error(message); }
function nonEmpty(value, label) { return typeof value === "string" && value.length ? value : fail(`${label} is required`); }
function sha256() { return createHash("sha256"); }
function slash(value) { return value.split(path.sep).join("/"); }

async function atomicJson(file, value) {
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, file);
}

async function loadJson(file) {
  try { return JSON.parse(await readFile(file, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

async function walkJsonl(root) {
  const found = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(target);
      else if (entry.isFile() && entry.name.endsWith(".jsonl")) found.push(target);
    }
  }
  await visit(root);
  return found;
}

export async function discoverCodexRollouts(sessionsRoot, threadId) {
  nonEmpty(threadId, "Codex thread ID");
  const marker = threadId.toLowerCase();
  return (await walkJsonl(sessionsRoot))
    .filter((file) => path.basename(file).toLowerCase().includes(marker))
    .sort((left, right) => slash(path.relative(sessionsRoot, left)).localeCompare(slash(path.relative(sessionsRoot, right)), "en"));
}

function attachmentKind(part) {
  const type = String(part?.type ?? "").toLowerCase();
  if (type.includes("image") || part?.image_url) return "image";
  if (type.includes("video")) return "video";
  if (type.includes("audio")) return "audio";
  if (type.includes("file") || type.includes("document")) return "file";
  return "unknown";
}

function visibleContent(parts) {
  const texts = [], attachmentKinds = [];
  for (const part of Array.isArray(parts) ? parts : []) {
    const type = String(part?.type ?? "").toLowerCase();
    if (["text", "input_text", "output_text"].includes(type) && typeof part.text === "string") texts.push(part.text);
    else attachmentKinds.push(attachmentKind(part));
  }
  return { text: texts.join("\n"), attachment_kinds: attachmentKinds };
}

function parseVisibleEvent(line, expectedThreadId, sourceFrame) {
  if (!line.includes('"type":"event_msg"') || !line.includes('"item_completed"')) return null;
  const row = JSON.parse(line);
  const payload = row?.type === "event_msg" ? row.payload : null;
  const item = payload?.type === "item_completed" ? payload.item : null;
  const role = VISIBLE_ITEM_TYPES.get(item?.type);
  if (!role || payload.thread_id !== expectedThreadId) return null;
  if (role === "assistant" && !VISIBLE_AGENT_PHASES.has(item.phase)) return null;
  const sourceMessageId = nonEmpty(item.id, "Codex visible item ID");
  const content = visibleContent(item.content);
  return {
    record_kind: "original_visible_message",
    source_container_id: expectedThreadId,
    source_message_id: sourceMessageId,
    source_frame: sourceFrame,
    timestamp: typeof row.timestamp === "string" ? row.timestamp : null,
    role, visible: true, mainline: true,
    text: content.text, visible_multimodal_text: [], attachments: [], attachment_kinds: content.attachment_kinds,
    codex_turn_id: typeof payload.turn_id === "string" ? payload.turn_id : null,
    codex_phase: role === "assistant" ? item.phase ?? null : null,
  };
}

async function scanRolloutFile(file, { previous = null, threadId, sourceFrame }) {
  const snapshot = await stat(file);
  if (previous && snapshot.size < previous.verified_bytes) fail(`Codex source was truncated: ${previous.relative_path}`);
  const fullHash = sha256(), oldPrefixHash = previous ? sha256() : null;
  const records = [];
  let buffer = Buffer.alloc(0), verifiedBytes = 0, firstRow = true;
  const stream = createReadStream(file, { start: 0, end: Math.max(0, snapshot.size - 1), highWaterMark: 1024 * 1024 });
  for await (const chunk of stream) {
    buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
    let newline;
    while ((newline = buffer.indexOf(0x0a)) >= 0) {
      const encoded = buffer.subarray(0, newline + 1);
      buffer = buffer.subarray(newline + 1);
      const lineStart = verifiedBytes;
      verifiedBytes += encoded.length;
      fullHash.update(encoded);
      if (previous && verifiedBytes <= previous.verified_bytes) oldPrefixHash.update(encoded);
      const line = encoded.subarray(0, encoded.length - 1).toString("utf8").replace(/\r$/, "");
      if (firstRow) {
        firstRow = false;
        const meta = JSON.parse(line);
        if (meta?.type !== "session_meta" || meta?.payload?.id !== threadId) fail(`Codex rollout identity mismatch: ${file}`);
      }
      if (!previous || lineStart >= previous.verified_bytes) {
        const record = parseVisibleEvent(line, threadId, sourceFrame);
        if (record) records.push(record);
      }
    }
  }
  if (previous) {
    if (previous.verified_bytes > verifiedBytes) fail(`Codex verified prefix disappeared: ${previous.relative_path}`);
    if (oldPrefixHash.digest("hex") !== previous.sha256) fail(`Codex verified prefix changed: ${previous.relative_path}`);
  }
  return { records, verified_bytes: verifiedBytes, sha256: fullHash.digest("hex"), size: snapshot.size, mtime_ms: snapshot.mtimeMs, incomplete_tail_bytes: buffer.length };
}

async function readVisible(file, expectedHash = null) {
  try {
    const content = await readFile(file, "utf8");
    if (expectedHash && sha256().update(content, "utf8").digest("hex") !== expectedHash) fail("Codex cleaned visible history fingerprint changed");
    return content.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  } catch (error) { if (error.code === "ENOENT") return []; throw error; }
}

function recordFingerprint(record) {
  return integrityHash({
    source_container_id: record.source_container_id, source_message_id: record.source_message_id,
    timestamp: record.timestamp, role: record.role, text: record.text,
    attachment_kinds: record.attachment_kinds, codex_turn_id: record.codex_turn_id, codex_phase: record.codex_phase,
  });
}

export async function syncCodexRolloutIngress({ sessionsRoot, threadId, stateRoot, sourceFrame = "土匪熊低配运行-001", sourceObjectId = SOURCE_OBJECT_ID }) {
  if (!path.isAbsolute(sessionsRoot) || !path.isAbsolute(stateRoot)) fail("Codex ingress roots must be absolute");
  await mkdir(stateRoot, { recursive: true });
  const stateFile = path.join(stateRoot, "state.json"), visibleFile = path.join(stateRoot, "visible.jsonl"), manifestFile = path.join(stateRoot, "manifest.json");
  const prior = await loadJson(stateFile);
  if (prior && (prior.schema_version !== STATE_SCHEMA || prior.thread_id !== threadId || prior.source_object_id !== sourceObjectId)) fail("Codex ingress state identity changed");
  const files = await discoverCodexRollouts(sessionsRoot, threadId);
  if (!files.length) fail(`no Codex rollout files found for thread ${threadId}`);
  const relativePaths = files.map((file) => slash(path.relative(sessionsRoot, file)));
  const priorPaths = (prior?.containers ?? []).map((item) => item.relative_path);
  const survivingPriorPaths = priorPaths.filter((name) => relativePaths.includes(name));
  const absentHistoricalCount = priorPaths.length - survivingPriorPaths.length;
  // Previously extracted history is kept in visible.jsonl. Missing old prefix
  // files need not be recovered while the last verified rollout still anchors
  // the append. An absent active anchor, interior gap or reordered input fails.
  if (priorPaths.length && (!survivingPriorPaths.length
    || JSON.stringify(survivingPriorPaths) !== JSON.stringify(priorPaths.slice(absentHistoricalCount))
    || JSON.stringify(relativePaths.slice(0, survivingPriorPaths.length)) !== JSON.stringify(survivingPriorPaths))) {
    fail("Codex active rollout anchor is missing, or containers were deleted or reordered beyond historical prefix");
  }

  const priorManifest = prior ? await loadJson(manifestFile) : null;
  if (prior && (!priorManifest?.visible_sha256 || priorManifest.thread_id !== threadId
    || priorManifest.source_object_id !== sourceObjectId || priorManifest.message_count !== prior.message_count
    || priorManifest.extracted_head !== prior.extracted_head)) fail("Codex cleaned history manifest does not match ingress state");
  const messages = await readVisible(visibleFile, priorManifest?.visible_sha256);
  const byId = new Map(messages.map((message, index) => [message.source_message_id, { message, index }]));
  if (prior && messages.length !== prior.message_count) fail("Codex cleaned visible record count does not match ingress state");
  const priorByPath = new Map((prior?.containers ?? []).map((item) => [item.relative_path, item]));
  // Retain the original provenance of cached history, including absent files.
  const containers = (prior?.containers ?? []).slice(0, absentHistoricalCount), delta = [];
  for (let index = 0; index < files.length; index++) {
    const file = files[index], previous = priorByPath.get(relativePaths[index]) ?? null, info = await stat(file);
    if (previous && !absentHistoricalCount && info.size === previous.size && info.mtimeMs === previous.mtime_ms) { containers.push(previous); continue; }
    const scanned = await scanRolloutFile(file, { previous, threadId, sourceFrame });
    const relativePath = relativePaths[index];
    containers.push({ relative_path: relativePath, verified_bytes: scanned.verified_bytes, sha256: scanned.sha256, size: scanned.size, mtime_ms: scanned.mtime_ms, incomplete_tail_bytes: scanned.incomplete_tail_bytes });
    for (const record of scanned.records) {
      const fingerprint = recordFingerprint(record), existing = byId.get(record.source_message_id);
      if (existing) {
        if (existing.message.source_record_fingerprint !== fingerprint) fail(`Codex visible item changed: ${record.source_message_id}`);
        continue;
      }
      const message = { ...record, source_order: messages.length + 1, source_record_fingerprint: fingerprint };
      messages.push(message); delta.push(message); byId.set(record.source_message_id, { message, index: messages.length - 1 });
    }
  }

  const ingress = normalizeArchiveIngress({ source_era: "codex", records: messages });
  const firstDate = messages.find((message) => typeof message.timestamp === "string")?.timestamp?.slice(0, 10) ?? "2026-05-24";
  const canonicalHead = ingress.messages.at(-1)?.id ?? null;
  const nextState = {
    schema_version: STATE_SCHEMA, source_object_id: sourceObjectId, thread_id: threadId, source_frame: sourceFrame,
    sessions_root: sessionsRoot, containers, message_count: messages.length,
    cached_historical_container_count: absentHistoricalCount,
    canonical_head: canonicalHead, extracted_head: canonicalHead, processed_head: prior?.processed_head ?? null,
    synced_at: new Date().toISOString(), delta_message_count: delta.length,
  };
  const visibleText = messages.map((message) => JSON.stringify(message)).join("\n") + "\n";
  await writeFile(`${visibleFile}.tmp`, visibleText, "utf8");
  await rename(`${visibleFile}.tmp`, visibleFile);
  const manifest = {
    schema_version: STATE_SCHEMA, source_object_id: sourceObjectId, source_era: "codex", thread_id: threadId,
    source_frame: sourceFrame, message_count: messages.length, canonical_head: canonicalHead, extracted_head: canonicalHead,
    containers: containers.map(({ relative_path, verified_bytes, sha256 }) => ({ relative_path, verified_bytes, sha256 })),
    visible_sha256: createHash("sha256").update(visibleText, "utf8").digest("hex"),
  };
  await atomicJson(manifestFile, manifest);
  await atomicJson(stateFile, nextState);
  return {
    copy: {
      copy_kind: "isolated_history_copy", source_object_id: sourceObjectId, source_date: firstDate, source_era: "codex",
      closed_copy: false, packing_mode: "complete_exchange_multi_user_manual", messages: ingress.messages,
      original_input_fingerprint: integrityHash({ adapter: STATE_SCHEMA, thread_id: threadId }),
      ingress_summary: { adapter: STATE_SCHEMA, thread_id: threadId, source_frame: sourceFrame },
    },
    state: nextState, manifest, delta_message_count: delta.length,
  };
}

export const CODEX_ROLLOUT_INGRESS = Object.freeze({ schema: STATE_SCHEMA, source_object_id: SOURCE_OBJECT_ID });
