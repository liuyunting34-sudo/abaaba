import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const decisionPath = "docs/memory/Sol_CHAT_SOL_02集中语义裁决与PKG0031补证请求_20260930.md";
const manifestPath = path.join(repo, "docs", "memory", "Chat_SOL_02_partial_resolution_manifest_20260930.json");
const reason = `sol-chat-sol-02-concentrated-ruling-20260930 | ${decisionPath}`;
const rulings = new Map([
  ["PKG-0030", { accept: ["bbb21cb3-6dfc-4b99-bc19-9a0ab927b907", "75a20644-7b0c-47c0-9b3f-a6a105ecd142"], reject: ["d81c27a1-596c-4575-b79b-d89cee4b4b13"], expected: 14, evidence: "current" }],
  ["PKG-0032", { accept: ["da24e3f7-5dc5-47e0-9558-716019a1bf59", "6ce8ecde-8076-43b3-9a5d-dae191e80880"], reject: ["d220742e-de2e-4dc9-b678-2fe8a489ce8d"], expected: 4, evidence: "superseded" }],
  ["PKG-0033", { accept: ["1869d9d7-5f19-484e-8b22-490f7d978303", "01067015-062e-471a-a7c2-32a2abdfd17f", "ce070e1d-cc21-4795-89b5-073d823fdd60"], reject: ["d3692960-b24a-4a84-90c1-333cfbbce3af"], expected: 11, evidence: "current" }],
  ["PKG-0034", { accept: ["9ae48ecb-4660-4765-8bf2-a991ed723c84"], reject: ["b89bf204-a088-4726-b560-8d5ea673e0e5", "26951e05-64b2-4584-bdf7-d944a998b0f5"], expected: 11, evidence: "current" }],
  ["PKG-0035", { accept: ["b12fd7da-0c7a-45f7-a00e-1722812e5496", "d6b008b7-16dc-4bad-bb3b-717b2fa7d1d4"], reject: [], expected: 8, evidence: "current" }],
]);

function fail(message) { throw new Error(message); }
function exactId(pkg, suffix) {
  const matches = pkg.block.core.message_ids.filter((id) => id.endsWith(`:${suffix}`));
  if (matches.length !== 1) fail(`${pkg.package_id} expected one CORE ID for ${suffix}, got ${matches.length}`);
  return matches[0];
}
function cutIds(review) {
  return new Set((review?.navigation_slices ?? []).flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id));
}
function buildReplacement(pkg, ruling) {
  const coreIds = pkg.block.core.message_ids;
  const positions = new Map(coreIds.map((id, index) => [id, index]));
  const evidence = ruling.evidence === "superseded"
    ? new Set((pkg.superseded_runs ?? []).flatMap((run) => [...cutIds(run.review)]))
    : cutIds(pkg.review);
  const approved = ruling.accept.map((suffix) => exactId(pkg, suffix));
  const rejected = ruling.reject.map((suffix) => exactId(pkg, suffix));
  for (const id of [...approved, ...rejected]) if (!evidence.has(id)) fail(`${pkg.package_id} ruling ID is absent from ${ruling.evidence} evidence: ${id}`);
  const boundaries = new Set(pkg.candidate.segments.slice(0, -1).map((segment) => segment.end_id));
  approved.forEach((id) => boundaries.add(id));
  rejected.forEach((id) => boundaries.delete(id));
  const ordered = [...boundaries].sort((a, b) => positions.get(a) - positions.get(b));
  const segments = [], labels = [];
  let start = 0;
  for (const end of [...ordered.map((id) => positions.get(id)), coreIds.length - 1]) {
    if (end === undefined || end < start) fail(`${pkg.package_id} final boundary is invalid`);
    const parentIndex = pkg.candidate.segments.findIndex((segment) => positions.get(segment.start_id) <= start && start <= positions.get(segment.end_id));
    const label = pkg.review.labels[parentIndex]?.label;
    if (parentIndex < 0 || !label) fail(`${pkg.package_id} leftmost parent label is missing`);
    const segment = { start_id: coreIds[start], end_id: coreIds[end], reason: "sol-approved-chat-sol-02-ruling-20260930" };
    segments.push(segment); labels.push({ start_id: segment.start_id, end_id: segment.end_id, label }); start = end + 1;
  }
  if (start !== coreIds.length || segments.length !== ruling.expected) fail(`${pkg.package_id} expected ${ruling.expected} segments, got ${segments.length}`);
  return { reviewer: "Sol", reason, decision: "REPLACE_SEGMENTS", segments, labels };
}

const queue = await M2ProvisionalQueue.open(queueRoot);
const results = [];
for (const [packageId, ruling] of rulings) {
  let pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  if (!pkg?.candidate || !pkg.review) fail(`${packageId} current evidence is missing`);
  const input = buildReplacement(pkg, ruling);
  if (!pkg.resolutions.boundary) {
    pkg = packageId === "PKG-0032"
      ? await queue.supersedeBoundaryResolution(packageId, input)
      : await queue.resolve(packageId, input);
  }
  const resolution = pkg.resolutions.boundary;
  if (resolution.decision !== "REPLACE_SEGMENTS" || resolution.reason !== reason || resolution.segments.length !== ruling.expected) fail(`${packageId} stored resolution differs from Sol ruling`);
  if (JSON.stringify(resolution.segments) !== JSON.stringify(input.segments) || JSON.stringify(resolution.labels) !== JSON.stringify(input.labels)) fail(`${packageId} stored replacement differs from mechanical result`);
  if (pkg.status !== "provisional-complete") fail(`${packageId} did not mechanically close`);
  results.push({ package_id: packageId, input_fingerprint: pkg.input_fingerprint, block_id: pkg.block.block_id, candidate_revision_id: pkg.candidate.revision_id, review_id: pkg.review.review_id, evidence_class: ruling.evidence, boundary_resolution_id: resolution.resolution_id, boundary_decision: resolution.decision, resolved_segment_count: resolution.segments.length, status: pkg.status });
}

const state = await queue.state();
for (const result of results) {
  const pkg = state.packages.find((item) => item.package_id === result.package_id);
  const positions = new Map(pkg.block.core.message_ids.map((id, index) => [id, index]));
  let next = 0;
  for (const segment of pkg.resolutions.boundary.segments) {
    const start = positions.get(segment.start_id), end = positions.get(segment.end_id);
    if (start !== next || end === undefined || end < start) fail(`${pkg.package_id} has omission, overlap or unknown ID`);
    next = end + 1;
  }
  if (next !== pkg.block.core.message_ids.length) fail(`${pkg.package_id} resolution does not cover CORE`);
}
const pkg31 = state.packages.find((item) => item.package_id === "PKG-0031");
if (pkg31.status !== "in-progress" || pkg31.resolutions.boundary) fail("PKG-0031 must remain unresolved");
const manifest = { format: "nightg-chat-sol-02-partial-resolution-manifest-v1", generated_on: "2026-09-30", source_object_id: sourceId, decision_path: decisionPath, packages: results, unresolved_package: { package_id: "PKG-0031", status: pkg31.status, boundary_resolution_id: null }, sanity: { resolved_package_count: results.length, continuous_coverage: true, omissions: 0, overlaps: 0, unknown_ids: 0 }, model_calls_performed: 0, packages_rerun: 0, raw_outputs_preserved: true, superseded_evidence_preserved: true, private_text_omitted: true };
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "CHAT_SOL_02_PARTIAL_RESOLVED", manifest_path: manifestPath, packages: results, unresolved_package: manifest.unresolved_package, sanity: manifest.sanity }, null, 2)}\n`);
