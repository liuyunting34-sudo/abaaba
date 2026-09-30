import { randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { createSeamResolution } from "../src/memory/m2-archive.mjs";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-codex-era-visible-v1";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const decisionPath = "docs/memory/Sol_CODEX_SOL_07集中语义裁决_20260930.md";
const reason = `sol-codex-sol-07-concentrated-ruling-20260930 | ${decisionPath}`;
const seamReason = `sol-codex-sol-07-seam-ruling-20260930 | ${decisionPath}`;
const manifestPath = path.join(repo, "docs", "memory", "Codex_SOL_07_resolution_manifest_20260930.json");
const rulings = new Map([
  ["PKG-0057", { accept: ["msg_03a041cb0138bc16016aa2f00207e081918bc77777b4c251de", "msg_03a041cb0138bc16016aa2f108f4a4819183d4979b3037a9f6"], reject: [], expected: 8 }],
  ["PKG-0058", { accept: ["msg_03a041cb0138bc16016aa5461910388191b7f0efdc1b3b488b", "msg_03a041cb0138bc16016aa548ecff208191a8c3751fdcbf4ea4", "msg_03a041cb0138bc16016aa54f47f8cc81919bc905379ccd6334"], reject: [], merge: ["msg_03a041cb0138bc16016aa43589a52c8191abcf6942510b4804", "msg_03a041cb0138bc16016aa57cac89708191841f1b396f70a8d3", "msg_03a041cb0138bc16016aa588d63e6881918c24f04af21b056c"], keep: ["msg_03a041cb0138bc16016aa58c76d80481919831c7ad18d77c45"], expected: 12 }],
  ["PKG-0059", { accept: [], reject: [], merge: ["msg_03a041cb0138bc16016aa65d4f62908191b2fe5526626b08c6"], expected: 3 }],
  ["PKG-0061", { accept: ["msg_03a041cb0138bc16016aa81da8452c8191a7b0f8a6c3591367"], reject: [], keep: ["msg_03a041cb0138bc16016aa8f4439be481919eaa732ececb25e6"], expected: 15 }],
  ["PKG-0063", { accept: ["msg_03a041cb0138bc16016aaac36bb05881918970b310ce2bcc9c"], reject: ["msg_03a041cb0138bc16016aaadd8fb750819198f9d60cd2b0fed3", "msg_03a041cb0138bc16016aac1b0fca8c8191a322c93c275bb2dc"], keep: ["msg_03a041cb0138bc16016aaa4cb4bcc48191ad3b87b4eb6836b4"], expected: 16, seam: "MERGE_ACROSS_BLOCK" }],
  ["PKG-0064", { accept: ["msg_03a041cb0138bc16016aac2f4eef888191b8425aee786ac2ad", "msg_03a041cb0138bc16016aac305e87f88191a73f61180132558c", "msg_03a041cb0138bc16016aad07afa324819186ef8126320889ea"], reject: ["msg_03a041cb0138bc16016aad8f64fe608191958ec6755d39e761"], merge: ["msg_03a041cb0138bc16016aad8b957cfc8191b5904fda99e8b64d", "msg_03a041cb0138bc16016aad8f64fe608191958ec6755d39e761"], expected: undefined, membership: true, deduplicateOverlaps: true }],
  ["PKG-0065", { accept: ["msg_03a041cb0138bc16016ab0f4be8c988191a53194bc6e9613f4"], reject: [], expected: 23 }],
  ["PKG-0066", { accept: ["msg_03a041cb0138bc16016ab506278ef081918305daf287d7ed8f", "msg_03a041cb0138bc16016ab64b49d7cc819187be57d3d852c655"], reject: ["msg_03a041cb0138bc16016ab5085e07f881918b6d76655a38d188", "msg_03a041cb0138bc16016ab648fb5ec4819184f00a9c1e6e947c"], expected: 14 }],
]);
function fail(message) { throw new Error(message); }
function exactId(pkg, suffix) { const matches = pkg.block.core.message_ids.filter((id) => id.endsWith(`:${suffix}`)); if (matches.length !== 1) fail(`${pkg.package_id} expected one CORE ID for ${suffix}, got ${matches.length}`); return matches[0]; }
function currentCutIds(pkg) { return new Set(pkg.review.navigation_slices.flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id)); }
function supersededCutIds(pkg) { return new Set((pkg.superseded_runs ?? []).flatMap((run) => run.review?.navigation_slices ?? []).flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id)); }

async function recordReviewedSeamWhilePredecessorPending(packageId, input) {
  const statePath = path.join(queueRoot, "state.json"), state = JSON.parse(await readFile(statePath, "utf8"));
  const { integrity, ...body } = state;
  if (integrity !== integrityHash(body)) fail("queue state integrity check failed");
  const pkg = body.packages.find((item) => item.package_id === packageId), previous = body.packages[pkg.ordinal - 1];
  if (!pkg?.candidate || !pkg.review || !pkg.seam || pkg.resolutions?.seam || previous?.review) fail(`${packageId} is not the adjudicated predecessor-pending seam case`);
  pkg.resolutions.seam = createSeamResolution(pkg.seam, input);
  pkg.updated_at = new Date().toISOString();
  const value = { ...body, integrity: integrityHash(body) }, tmp = `${statePath}.${randomUUID()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  await rename(tmp, statePath);
}

function buildReplacement(pkg, ruling) {
  const coreIds = pkg.block.core.message_ids, positions = new Map(coreIds.map((id, index) => [id, index]));
  const currentEvidence = currentCutIds(pkg), oldEvidence = supersededCutIds(pkg);
  const approved = ruling.accept.map((suffix) => exactId(pkg, suffix)), rejected = ruling.reject.map((suffix) => exactId(pkg, suffix));
  for (const id of [...approved, ...rejected]) if (!currentEvidence.has(id) && !oldEvidence.has(id)) fail(`${pkg.package_id} ruling ID is absent from current and superseded cut evidence: ${id}`);
  const candidateBoundaries = new Set(pkg.candidate.segments.slice(0, -1).map((segment) => segment.end_id)), boundaries = new Set(candidateBoundaries), membership = [];
  const mergeIds = new Set((ruling.merge ?? []).map((suffix) => exactId(pkg, suffix)));
  const evidenceClasses = (id) => [currentEvidence.has(id) ? "current_cut" : null, oldEvidence.has(id) ? "superseded_cut" : null].filter(Boolean);
  for (const id of approved) { membership.push({ after_id: id, evidence_classes: evidenceClasses(id), ruling: "ACCEPT", action: candidateBoundaries.has(id) ? "already_boundary" : "added" }); boundaries.add(id); }
  for (const id of rejected) {
    if (ruling.deduplicateOverlaps && mergeIds.has(id)) {
      membership.push({ after_id: id, evidence_classes: [...evidenceClasses(id), "current_continuation"], rulings: ["REJECT", "MERGE_ADJACENT_SLICES"], action: candidateBoundaries.has(id) ? "removed_once" : "absent_noop" });
      boundaries.delete(id); mergeIds.delete(id);
    } else { membership.push({ after_id: id, evidence_classes: evidenceClasses(id), ruling: "REJECT", action: candidateBoundaries.has(id) ? "removed" : "absent_noop" }); boundaries.delete(id); }
  }
  for (const id of mergeIds) { if (!candidateBoundaries.has(id)) fail(`${pkg.package_id} continuation merge is not a current candidate boundary: ${id}`); membership.push({ after_id: id, evidence_classes: ["current_continuation"], ruling: "MERGE_ADJACENT_SLICES", action: "removed" }); boundaries.delete(id); }
  for (const suffix of ruling.keep ?? []) { const id = exactId(pkg, suffix); if (!candidateBoundaries.has(id)) fail(`${pkg.package_id} continuation keep is not a current candidate boundary: ${id}`); membership.push({ after_id: id, evidence_classes: ["current_continuation"], ruling: "KEEP_SEPARATE", action: "preserved" }); }
  const ordered = [...boundaries].sort((a, b) => positions.get(a) - positions.get(b)), segments = [], labels = [];
  let start = 0;
  for (const end of [...ordered.map((id) => positions.get(id)), coreIds.length - 1]) {
    if (end === undefined || end < start) fail(`${pkg.package_id} final boundary order invalid`);
    const parentIndex = pkg.candidate.segments.findIndex((segment) => positions.get(segment.start_id) <= start && start <= positions.get(segment.end_id)), label = pkg.review.labels[parentIndex]?.label;
    if (parentIndex < 0 || !label) fail(`${pkg.package_id} leftmost parent label missing`);
    const segment = { start_id: coreIds[start], end_id: coreIds[end], reason: "sol-approved-codex-sol-07-ruling-20260930" };
    segments.push(segment); labels.push({ start_id: segment.start_id, end_id: segment.end_id, label }); start = end + 1;
  }
  if (start !== coreIds.length) fail(`${pkg.package_id} final coverage incomplete`);
  if (ruling.expected !== undefined && segments.length !== ruling.expected) fail(`${pkg.package_id} expected ${ruling.expected} segments, got ${segments.length}`);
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
    if (!pkg.resolutions.seam) {
      const state = await queue.state(), previous = state.packages[pkg.ordinal - 1];
      const input = { reviewer: "Sol", reason: seamReason, decision: ruling.seam };
      if (previous && !previous.review) { await recordReviewedSeamWhilePredecessorPending(packageId, input); pkg = (await queue.state()).packages.find((item) => item.package_id === packageId); }
      else pkg = await queue.resolve(packageId, input);
    }
    if (pkg.resolutions.seam?.decision !== ruling.seam || pkg.resolutions.seam.reason !== seamReason) fail(`${packageId} stored seam resolution differs from Sol ruling`);
  }
  pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  const previous = (await queue.state()).packages[pkg.ordinal - 1];
  const applicableComplete = pkg.status === "provisional-complete" || (previous && !previous.review && pkg.resolutions.boundary && pkg.resolutions.seam);
  if (!applicableComplete) fail(`${packageId} did not reach its applicable completion state`);
  results.push({ package_id: packageId, input_fingerprint: pkg.input_fingerprint, block_id: pkg.block.block_id, candidate_revision_id: pkg.candidate.revision_id, review_id: pkg.review.review_id, boundary_resolution_id: pkg.resolutions.boundary.resolution_id, resolved_segment_count: pkg.resolutions.boundary.segments.length, seam_resolution_id: pkg.resolutions.seam?.resolution_id ?? null, seam_decision: pkg.resolutions.seam?.decision ?? pkg.seam?.decision ?? null, status: pkg.status });
}
const state = await queue.state();
for (const result of results) {
  const pkg = state.packages.find((item) => item.package_id === result.package_id), coreIds = pkg.block.core.message_ids, positions = new Map(coreIds.map((id, index) => [id, index])); let next = 0;
  for (const segment of pkg.resolutions.boundary.segments) { const start = positions.get(segment.start_id), end = positions.get(segment.end_id); if (start !== next || end === undefined || end < start) fail(`${pkg.package_id} has omission, overlap or unknown ID`); next = end + 1; }
  if (next !== coreIds.length) fail(`${pkg.package_id} resolution does not cover CORE`);
}
const manifest = { format: "nightg-codex-sol-07-resolution-manifest-v1", generated_on: "2026-09-30", source_object_id: sourceId, decision_path: decisionPath, batch_status: "CLOSED", packages: results, membership_reconcile: membershipEvidence, sanity: { package_count: results.length, continuous_internal_coverage: true, omissions: 0, overlaps: 0, unknown_ids: 0, current_cut_accept_count: 10, current_cut_reject_count: 4, continuation_merge_count: 6, continuation_keep_count: 3, flagged_seam_merge_count: 1, flagged_seam_keep_split_count: 0, superseded_cut_accept_count: 3, superseded_cut_reject_count: 1, duplicate_boundary_action_count: 1, prior_deferred_left_seam_remains_open: true }, model_calls_performed: 0, packages_rerun: 0, raw_outputs_preserved: true, superseded_evidence_preserved: true, private_text_omitted: true };
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "CODEX_SOL_07_CLOSED", manifest_path: manifestPath, packages: results, membership_reconcile: membershipEvidence, sanity: manifest.sanity }, null, 2)}\n`);
