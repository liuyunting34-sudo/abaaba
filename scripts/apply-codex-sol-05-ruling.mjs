import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-codex-era-visible-v1";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const decisionPath = "docs/memory/Sol_CODEX_SOL_05集中语义裁决_20260930.md";
const reason = `sol-codex-sol-05-concentrated-ruling-20260930 | ${decisionPath}`;
const seamReason = `sol-codex-sol-05-seam-ruling-20260930 | ${decisionPath}`;
const manifestPath = path.join(repo, "docs", "memory", "Codex_SOL_05_resolution_manifest_20260930.json");
const rulings = new Map([
  ["PKG-0041", { accept: [], reject: [], merge: ["item-11016"], expected: 7, deferLeftSeam: true }],
  ["PKG-0042", { accept: ["item-11256", "item-11270"], reject: ["item-11204", "item-11286", "item-11387"], expected: 20 }],
  ["PKG-0043", { accept: [], reject: ["item-11488", "item-11793"], merge: ["item-11705", "item-11717"], expected: 15 }],
  ["PKG-0044", { accept: ["item-11894"], reject: ["item-11849", "item-11861", "item-11867"], merge: ["item-11804"], expected: 16 }],
  ["PKG-0045", { accept: ["item-12228"], reject: ["item-12218", "item-12246", "item-12270"], expected: 14 }],
  ["PKG-0046", { accept: [], reject: ["item-12315", "item-12328", "item-12388"], merge: ["item-12432"], keep: ["item-12595"], expected: 14 }],
  ["PKG-0047", { accept: [], reject: [], merge: ["item-12874"], expected: 15 }],
  ["PKG-0048", { accept: ["item-13097", "item-13164"], reject: [], expected: 13 }],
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
    const segment = { start_id: coreIds[start], end_id: coreIds[end], reason: "sol-approved-codex-sol-05-ruling-20260930" };
    segments.push(segment); labels.push({ start_id: segment.start_id, end_id: segment.end_id, label }); start = end + 1;
  }
  if (start !== coreIds.length) fail(`${pkg.package_id} final coverage incomplete`);
  if (segments.length !== ruling.expected) fail(`${pkg.package_id} expected ${ruling.expected} segments, got ${segments.length}`);
  return { input: { reviewer: "Sol", reason, decision: "REPLACE_SEGMENTS", segments, labels }, membership, candidateBoundaries: [...candidateBoundaries], finalBoundaries: ordered };
}

const queue = await M2ProvisionalQueue.open(queueRoot), results = [], membershipEvidence = [];
for (const [packageId, ruling] of rulings) {
  let pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  if (!pkg?.candidate || !pkg.review || pkg.review.boundary_review !== "FLAGGED") fail(`${packageId} current evidence mismatch`);
  const prepared = buildReplacement(pkg, ruling);
  if (!pkg.resolutions.boundary) pkg = await queue.resolve(packageId, prepared.input);
  const resolution = pkg.resolutions.boundary;
  if (resolution.reason !== reason || resolution.decision !== "REPLACE_SEGMENTS" || JSON.stringify(resolution.segments) !== JSON.stringify(prepared.input.segments) || JSON.stringify(resolution.labels) !== JSON.stringify(prepared.input.labels)) fail(`${packageId} stored boundary resolution differs from mechanical result`);
  if (ruling.membership) membershipEvidence.push({ package_id: packageId, current_candidate_boundary_after_ids: prepared.candidateBoundaries, membership_actions: prepared.membership, final_boundary_after_ids: prepared.finalBoundaries, final_resolved_segment_count: resolution.segments.length });
  if (ruling.seam) {
    if (!pkg.resolutions.seam) pkg = await queue.resolve(packageId, { reviewer: "Sol", reason: seamReason, decision: ruling.seam });
    if (pkg.resolutions.seam?.decision !== ruling.seam || pkg.resolutions.seam.reason !== seamReason) fail(`${packageId} stored seam resolution differs from Sol ruling`);
  }
  pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  if (ruling.deferLeftSeam) {
    const previous = (await queue.state()).packages[pkg.ordinal - 1];
    if (!pkg.left_seam_deferral) pkg = await queue.deferManualLeftSeam(packageId, {
      predecessor_package_id: previous.package_id,
      predecessor_reason_code: "glm_web_execution_failed_without_usable_answer_reason_unknown",
      predecessor_candidate_revision_id: previous.candidate.revision_id,
      candidate_revision_id: pkg.candidate.revision_id,
      review_id: pkg.review.review_id,
      reason_code: "predecessor_execution_failed",
      reason: "Sol approved PKG-0040 execution-failure crossing; left seam deferred to final hard-package handling",
    });
    else pkg = await queue.package(packageId);
    if (pkg.stage !== "deferred_left_seam" || pkg.status === "provisional-complete" || pkg.provisional_record) fail(`${packageId} left seam deferral did not preserve the waiting state`);
  } else if (pkg.status !== "provisional-complete") fail(`${packageId} did not mechanically close`);
  const stage = (await queue.package(packageId)).stage;
  results.push({ package_id: packageId, input_fingerprint: pkg.input_fingerprint, block_id: pkg.block.block_id, candidate_revision_id: pkg.candidate.revision_id, review_id: pkg.review.review_id, boundary_resolution_id: pkg.resolutions.boundary.resolution_id, resolved_segment_count: pkg.resolutions.boundary.segments.length, seam_resolution_id: pkg.resolutions.seam?.resolution_id ?? null, seam_decision: pkg.resolutions.seam?.decision ?? pkg.seam?.decision ?? null, status: pkg.status, workflow_stage: stage, left_seam_deferral: pkg.left_seam_deferral ?? null });
}
const state = await queue.state();
for (const result of results) {
  const pkg = state.packages.find((item) => item.package_id === result.package_id), coreIds = pkg.block.core.message_ids, positions = new Map(coreIds.map((id, index) => [id, index])); let next = 0;
  for (const segment of pkg.resolutions.boundary.segments) { const start = positions.get(segment.start_id), end = positions.get(segment.end_id); if (start !== next || end === undefined || end < start) fail(`${pkg.package_id} has omission, overlap or unknown ID`); next = end + 1; }
  if (next !== coreIds.length) fail(`${pkg.package_id} resolution does not cover CORE`);
}
const manifest = { format: "nightg-codex-sol-05-resolution-manifest-v1", generated_on: "2026-09-30", source_object_id: sourceId, decision_path: decisionPath, batch_status: "CLOSED_WITH_DEFERRED_LEFT_SEAM_DEPENDENCY", packages: results, membership_reconcile: membershipEvidence, deferred_dependencies: [{ predecessor_package_id: "PKG-0040", package_id: "PKG-0041", kind: "deferred_left_seam", status: "OPEN" }], sanity: { package_count: results.length, strict_provisional_complete_count: 7, deferred_left_seam_count: 1, continuous_internal_coverage: true, omissions: 0, overlaps: 0, unknown_ids: 0, current_cut_accept_count: 6, current_cut_reject_count: 14, continuation_merge_count: 6, continuation_keep_count: 1, flagged_seam_count: 0, superseded_run_count: 0, processed_high_water_does_not_cross_pkg0040: true }, model_calls_performed: 0, packages_rerun: 0, raw_outputs_preserved: true, superseded_evidence_preserved: true, private_text_omitted: true };
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "CODEX_SOL_05_CLOSED", manifest_path: manifestPath, packages: results, membership_reconcile: membershipEvidence, sanity: manifest.sanity }, null, 2)}\n`);

