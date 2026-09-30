import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2", packageId = "PKG-0031";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const decisionPath = "docs/memory/Sol_CHAT_SOL_02_PKG0031_continuation最终裁决_20260930.md";
const reason = `sol-chat-sol-02-pkg0031-continuation-ruling-20260930 | ${decisionPath}`;
const mergeAfterId = "chat:6a085a48-3600-83ec-9f86-146428d5c352:21e244ff-60fb-4e3e-b376-043305c26183";
const keepAfterId = "chat:6a085a48-3600-83ec-9f86-146428d5c352:c2310ff1-68d4-4dd9-9627-2af7b15392aa";
const manifestPath = path.join(repo, "docs", "memory", "Chat_SOL_02_final_resolution_manifest_20260930.json");
function fail(message) { throw new Error(message); }

const queue = await M2ProvisionalQueue.open(queueRoot);
let pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
if (!pkg?.candidate || !pkg.review || pkg.review.boundary_review !== "FLAGGED") fail("PKG-0031 current evidence mismatch");
const coreIds = pkg.block.core.message_ids, positions = new Map(coreIds.map((id, index) => [id, index]));
const candidateBoundaries = new Set(pkg.candidate.segments.slice(0, -1).map((segment) => segment.end_id));
if (!candidateBoundaries.has(mergeAfterId) || !candidateBoundaries.has(keepAfterId)) fail("Sol continuation boundaries are not current candidate boundaries");
candidateBoundaries.delete(mergeAfterId);
const ordered = [...candidateBoundaries].sort((a, b) => positions.get(a) - positions.get(b));
if (!ordered.includes(keepAfterId)) fail("CONT-002 boundary was not preserved");
const segments = [], labels = [];
let start = 0;
for (const end of [...ordered.map((id) => positions.get(id)), coreIds.length - 1]) {
  if (end === undefined || end < start) fail("invalid final boundary order");
  const parentIndex = pkg.candidate.segments.findIndex((segment) => positions.get(segment.start_id) <= start && start <= positions.get(segment.end_id));
  const label = pkg.review.labels[parentIndex]?.label;
  if (parentIndex < 0 || !label) fail("leftmost parent label is missing");
  const segment = { start_id: coreIds[start], end_id: coreIds[end], reason: "sol-approved-pkg0031-continuation-ruling-20260930" };
  segments.push(segment); labels.push({ start_id: segment.start_id, end_id: segment.end_id, label }); start = end + 1;
}
if (start !== coreIds.length || segments.length !== 7) fail(`expected 7 segments, got ${segments.length}`);
const input = { reviewer: "Sol", reason, decision: "REPLACE_SEGMENTS", segments, labels };
if (!pkg.resolutions.boundary) pkg = await queue.resolve(packageId, input);
const resolution = pkg.resolutions.boundary;
if (resolution.reason !== reason || resolution.decision !== "REPLACE_SEGMENTS" || JSON.stringify(resolution.segments) !== JSON.stringify(segments) || JSON.stringify(resolution.labels) !== JSON.stringify(labels)) fail("stored PKG-0031 resolution differs from mechanical result");
if (pkg.status !== "provisional-complete") fail("PKG-0031 did not close");
let next = 0;
for (const segment of resolution.segments) {
  const segmentStart = positions.get(segment.start_id), segmentEnd = positions.get(segment.end_id);
  if (segmentStart !== next || segmentEnd === undefined || segmentEnd < segmentStart) fail("PKG-0031 resolution has omission, overlap or unknown ID");
  next = segmentEnd + 1;
}
if (next !== coreIds.length) fail("PKG-0031 resolution does not cover CORE");
const state = await queue.state();
const chatSol02Ids = ["PKG-0030", "PKG-0031", "PKG-0032", "PKG-0033", "PKG-0034", "PKG-0035"];
const expectedCounts = new Map([["PKG-0030", 14], ["PKG-0031", 7], ["PKG-0032", 4], ["PKG-0033", 11], ["PKG-0034", 11], ["PKG-0035", 8]]);
const packages = chatSol02Ids.map((id) => {
  const item = state.packages.find((candidate) => candidate.package_id === id);
  if (item?.status !== "provisional-complete" || item.resolutions.boundary?.segments.length !== expectedCounts.get(id)) fail(`${id} is not closed at its expected segment count`);
  return { package_id: id, candidate_revision_id: item.candidate.revision_id, review_id: item.review.review_id, boundary_resolution_id: item.resolutions.boundary.resolution_id, resolved_segment_count: item.resolutions.boundary.segments.length, status: item.status };
});
const manifest = { format: "nightg-chat-sol-02-final-resolution-manifest-v1", generated_on: "2026-09-30", source_object_id: sourceId, decision_path: decisionPath, batch_status: "CLOSED", packages, pkg0031_continuation_decisions: [{ entry_id: "CONT-001", after_id: mergeAfterId, decision: "MERGE_ADJACENT_SLICES" }, { entry_id: "CONT-002", after_id: keepAfterId, decision: "KEEP_SEPARATE" }], sanity: { package_count: packages.length, continuous_coverage: true, omissions: 0, overlaps: 0, unknown_ids: 0 }, model_calls_performed: 0, packages_rerun: 0, raw_outputs_preserved: true, supplement_evidence_preserved: true, private_text_omitted: true };
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "CHAT_SOL_02_CLOSED", manifest_path: manifestPath, packages, sanity: manifest.sanity }, null, 2)}\n`);
