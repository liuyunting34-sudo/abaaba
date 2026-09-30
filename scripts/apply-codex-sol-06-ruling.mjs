import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-codex-era-visible-v1";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const decisionPath = "docs/memory/Sol_CODEX_SOL_06集中语义裁决_20260930.md";
const reason = `sol-codex-sol-06-concentrated-ruling-20260930 | ${decisionPath}`;
const seamReason = `sol-codex-sol-06-seam-ruling-20260930 | ${decisionPath}`;
const manifestPath = path.join(repo, "docs", "memory", "Codex_SOL_06_resolution_manifest_20260930.json");
const rulings = new Map([
  ["PKG-0049", { accept: ["item-13368"], reject: [], merge: ["item-13305", "item-13461"], expected: 11, seam: "MERGE_ACROSS_BLOCK" }],
  ["PKG-0050", { accept: ["item-13514", "item-13568"], reject: ["item-13485"], expected: undefined, membership: true, passSupersession: true }],
  ["PKG-0051", { accept: ["item-13579", "item-13679", "item-13701", "item-13736"], reject: [], expected: 11 }],
  ["PKG-0052", { accept: [], reject: [], merge: ["item-13900"], keep: ["item-14030"], expected: 8 }],
  ["PKG-0053", { accept: ["item-14248"], reject: [], expected: 11 }],
  ["PKG-0054", { accept: [], reject: ["item-14374"], expected: 11, seam: "MERGE_ACROSS_BLOCK" }],
  ["PKG-0055", { accept: ["item-14834"], reject: [], expected: 11 }],
  ["PKG-0056", { accept: ["msg_03a041cb0138bc16016aa17f63c3388191bbbf2cc798044892", "msg_03a041cb0138bc16016aa1811e2eac8191b15cdbc96f960330", "msg_03a041cb0138bc16016aa1855e359481918d72ab43c81034b7"], reject: ["msg_03a041cb0138bc16016aa1a8d1f108819189c649ebe095242b", "msg_03a041cb0138bc16016aa1b51679548191ba214e9c5a394ae7"], expected: 16 }],
]);
function fail(message) { throw new Error(message); }
function exactId(pkg, suffix) { const matches = pkg.block.core.message_ids.filter((id) => id.endsWith(`:${suffix}`)); if (matches.length !== 1) fail(`${pkg.package_id} expected one CORE ID for ${suffix}, got ${matches.length}`); return matches[0]; }
function currentCutIds(pkg) { return new Set(pkg.review.navigation_slices.flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id)); }
function supersededCutIds(pkg) { return new Set((pkg.superseded_runs ?? []).flatMap((run) => run.review?.navigation_slices ?? []).flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id)); }

function buildReplacement(pkg, ruling) {
  const coreIds = pkg.block.core.message_ids, positions = new Map(coreIds.map((id, index) => [id, index]));
  const currentEvidence = currentCutIds(pkg), oldEvidence = supersededCutIds(pkg);
  const approved = ruling.accept.map((suffix) => exactId(pkg, suffix)), rejected = ruling.reject.map((suffix) => exactId(pkg, suffix));
  for (const id of [...approved, ...rejected]) if (!currentEvidence.has(id) && !oldEvidence.has(id)) fail(`${pkg.package_id} ruling ID is absent from current and superseded cut evidence: ${id}`);
  const candidateBoundaries = new Set(pkg.candidate.segments.slice(0, -1).map((segment) => segment.end_id)), boundaries = new Set(candidateBoundaries), membership = [];
  const evidenceClasses = (id) => [currentEvidence.has(id) ? "current_cut" : null, oldEvidence.has(id) ? "superseded_cut" : null].filter(Boolean);
  for (const id of approved) { membership.push({ after_id: id, evidence_classes: evidenceClasses(id), ruling: "ACCEPT", action: candidateBoundaries.has(id) ? "already_boundary" : "added" }); boundaries.add(id); }
  for (const id of rejected) { membership.push({ after_id: id, evidence_classes: evidenceClasses(id), ruling: "REJECT", action: candidateBoundaries.has(id) ? "removed" : "absent_noop" }); boundaries.delete(id); }
  for (const suffix of ruling.merge ?? []) { const id = exactId(pkg, suffix); if (!candidateBoundaries.has(id)) fail(`${pkg.package_id} continuation merge is not a current candidate boundary: ${id}`); membership.push({ after_id: id, evidence_classes: ["current_continuation"], ruling: "MERGE_ADJACENT_SLICES", action: "removed" }); boundaries.delete(id); }
  for (const suffix of ruling.keep ?? []) { const id = exactId(pkg, suffix); if (!candidateBoundaries.has(id)) fail(`${pkg.package_id} continuation keep is not a current candidate boundary: ${id}`); membership.push({ after_id: id, evidence_classes: ["current_continuation"], ruling: "KEEP_SEPARATE", action: "preserved" }); }
  const ordered = [...boundaries].sort((a, b) => positions.get(a) - positions.get(b)), segments = [], labels = [];
  let start = 0;
  for (const end of [...ordered.map((id) => positions.get(id)), coreIds.length - 1]) {
    if (end === undefined || end < start) fail(`${pkg.package_id} final boundary order invalid`);
    const parentIndex = pkg.candidate.segments.findIndex((segment) => positions.get(segment.start_id) <= start && start <= positions.get(segment.end_id)), label = pkg.review.labels[parentIndex]?.label;
    if (parentIndex < 0 || !label) fail(`${pkg.package_id} leftmost parent label missing`);
    const segment = { start_id: coreIds[start], end_id: coreIds[end], reason: "sol-approved-codex-sol-06-ruling-20260930" };
    segments.push(segment); labels.push({ start_id: segment.start_id, end_id: segment.end_id, label }); start = end + 1;
  }
  if (start !== coreIds.length) fail(`${pkg.package_id} final coverage incomplete`);
  if (ruling.expected !== undefined && segments.length !== ruling.expected) fail(`${pkg.package_id} expected ${ruling.expected} segments, got ${segments.length}`);
  return { input: { reviewer: "Sol", reason, decision: "REPLACE_SEGMENTS", segments, labels }, membership, candidateBoundaries: [...candidateBoundaries], finalBoundaries: ordered };
}

const queue = await M2ProvisionalQueue.open(queueRoot), results = [], membershipEvidence = [];
for (const [packageId, ruling] of rulings) {
  let pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  if (!pkg?.candidate || !pkg.review || (ruling.passSupersession ? pkg.review.boundary_review !== "PASS" : pkg.review.boundary_review !== "FLAGGED")) fail(`${packageId} current evidence mismatch`);
  const prepared = buildReplacement(pkg, ruling);
  if (!pkg.resolutions.boundary) pkg = ruling.passSupersession ? await queue.supersedeBoundaryResolution(packageId, prepared.input) : await queue.resolve(packageId, prepared.input);
  const resolution = pkg.resolutions.boundary;
  if (resolution.reason !== reason || resolution.decision !== "REPLACE_SEGMENTS" || JSON.stringify(resolution.segments) !== JSON.stringify(prepared.input.segments) || JSON.stringify(resolution.labels) !== JSON.stringify(prepared.input.labels)) fail(`${packageId} stored boundary resolution differs from mechanical result`);
  if (ruling.membership) membershipEvidence.push({ package_id: packageId, current_candidate_boundary_after_ids: prepared.candidateBoundaries, membership_actions: prepared.membership, final_boundary_after_ids: prepared.finalBoundaries, final_resolved_segment_count: resolution.segments.length });
  if (ruling.seam) {
    if (!pkg.resolutions.seam) pkg = await queue.resolve(packageId, { reviewer: "Sol", reason: seamReason, decision: ruling.seam });
    if (pkg.resolutions.seam?.decision !== ruling.seam || pkg.resolutions.seam.reason !== seamReason) fail(`${packageId} stored seam resolution differs from Sol ruling`);
  }
  pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  if (pkg.status !== "provisional-complete") fail(`${packageId} did not mechanically close`);
  results.push({ package_id: packageId, input_fingerprint: pkg.input_fingerprint, block_id: pkg.block.block_id, candidate_revision_id: pkg.candidate.revision_id, review_id: pkg.review.review_id, boundary_resolution_id: pkg.resolutions.boundary.resolution_id, resolved_segment_count: pkg.resolutions.boundary.segments.length, seam_resolution_id: pkg.resolutions.seam?.resolution_id ?? null, seam_decision: pkg.resolutions.seam?.decision ?? pkg.seam?.decision ?? null, status: pkg.status });
}
const state = await queue.state();
for (const result of results) {
  const pkg = state.packages.find((item) => item.package_id === result.package_id), coreIds = pkg.block.core.message_ids, positions = new Map(coreIds.map((id, index) => [id, index])); let next = 0;
  for (const segment of pkg.resolutions.boundary.segments) { const start = positions.get(segment.start_id), end = positions.get(segment.end_id); if (start !== next || end === undefined || end < start) fail(`${pkg.package_id} has omission, overlap or unknown ID`); next = end + 1; }
  if (next !== coreIds.length) fail(`${pkg.package_id} resolution does not cover CORE`);
}
const manifest = { format: "nightg-codex-sol-06-resolution-manifest-v1", generated_on: "2026-09-30", source_object_id: sourceId, decision_path: decisionPath, batch_status: "CLOSED", packages: results, membership_reconcile: membershipEvidence, sanity: { package_count: results.length, continuous_internal_coverage: true, omissions: 0, overlaps: 0, unknown_ids: 0, current_cut_accept_count: 10, current_cut_reject_count: 3, continuation_merge_count: 3, continuation_keep_count: 1, flagged_seam_merge_count: 2, flagged_seam_keep_split_count: 0, superseded_cut_accept_count: 2, superseded_cut_reject_count: 1, prior_deferred_left_seam_remains_open: true }, model_calls_performed: 0, packages_rerun: 0, raw_outputs_preserved: true, superseded_evidence_preserved: true, private_text_omitted: true };
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "CODEX_SOL_06_CLOSED", manifest_path: manifestPath, packages: results, membership_reconcile: membershipEvidence, sanity: manifest.sanity }, null, 2)}\n`);
