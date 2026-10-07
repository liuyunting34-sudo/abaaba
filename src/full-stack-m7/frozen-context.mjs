import { open, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

export const FROZEN_CUTOFF = "codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_005aa97512d0b233016ac0af70f37887d0b87bdf78148b85c5";
const file = "C:/Users/86130/.codex/sessions/2026/09/25/rollout-2026-09-25T00-53-48-019e58e5-58f1-7622-896c-8aebfa63f2d2_01a0d456-6992-7ed1-8495-dc957eac044b.jsonl";
const cutoffId = FROZEN_CUTOFF.split(":").at(-1);
const hash = (value) => createHash("sha256").update(value).digest("hex");
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}
// Same raw-newline repair used by the accepted old M7 extractor.
function repair(value) {
  let result = "", inString = false, escaped = false;
  for (const character of value) {
    if (inString) {
      if (escaped) { result += character; escaped = false; }
      else if (character === "\\") { result += character; escaped = true; }
      else if (character === '"') { result += character; inString = false; }
      else if (character === "\n") result += "\\n";
      else if (character !== "\r") result += character;
    } else { result += character; if (character === '"') inString = true; }
  }
  return result;
}
export async function extractFrozenContext() {
  const artifact = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.local/m7-context-smoke/frozen-payload-20261004.json");
  const saved = await readFile(artifact, "utf8").catch((error) => { if (error.code === "ENOENT") return null; throw error; });
  if (saved !== null) {
    const items = JSON.parse(saved), payloadHash = hash(canonicalJson(items)), idsHash = hash(canonicalJson(items.map((item) => item.id)));
    if (items.length !== 736 || payloadHash !== "3268200c20fd55ccec67f86e2d076955d274a114e86419821d8b94c242be194c" || idsHash !== "5bc5db9b4c3114ff6502fba6ca8751ab87005c807dacc86f6dab81fb7cfa6ce3") throw Error("persisted frozen payload identity mismatch");
    return { items, payloadHash, idsHash };
  }
  // The old runner persisted only reports, not a payload artifact. Read a bounded
  // prefix, stop at the exact accepted point; never read/parse the current tail.
  const handle = await open(file, "r"), records = [], decoder = new TextDecoder();
  let pending = "", found = false;
  const accept = (raw) => {
    if (!raw.trim()) return;
    let record;
    try { record = JSON.parse(raw); }
    catch { try { record = JSON.parse(repair(raw)); } catch { throw Error("invalid frozen-prefix record"); } }
    records.push(record);
    found = record.type === "response_item" && record.payload?.id === cutoffId;
  };
  try {
    const buffer = Buffer.alloc(65536);
    while (!found) {
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (!bytesRead) { accept(pending + decoder.decode()); break; }
      pending += decoder.decode(buffer.subarray(0, bytesRead), { stream: true });
      let boundary;
      while (!found && (boundary = pending.search(/\r?\n(?=\{"timestamp":)/u)) >= 0) {
        accept(pending.slice(0, boundary)); pending = pending.slice(boundary).replace(/^\r?\n/u, "");
      }
    }
  } finally { await handle.close(); }
  if (!found) throw Error("approved frozen cutoff missing; do not catch up");
  const index = records.findLastIndex((record) => record.payload?.type === "compaction" || record.type === "compacted");
  const replacement = records[index]?.payload?.replacement_history;
  if (!Array.isArray(replacement)) throw Error("approved native replacement history missing");
  const eligible = (item) => item?.type === "compaction" || (item?.type === "message" && ["user", "assistant"].includes(item.role));
  const items = [...replacement.filter(eligible), ...records.slice(index + 1).filter((record) => record.type === "response_item").map((record) => record.payload).filter((item) => item?.type === "message" && ["user", "assistant"].includes(item.role))];
  const payloadHash = hash(canonicalJson(items)), idsHash = hash(canonicalJson(items.map((item) => item.id)));
  if (items.length !== 736 || payloadHash !== "3268200c20fd55ccec67f86e2d076955d274a114e86419821d8b94c242be194c" || idsHash !== "5bc5db9b4c3114ff6502fba6ca8751ab87005c807dacc86f6dab81fb7cfa6ce3") throw Error("frozen payload differs from accepted identity");
  return { items, payloadHash, idsHash };
}
