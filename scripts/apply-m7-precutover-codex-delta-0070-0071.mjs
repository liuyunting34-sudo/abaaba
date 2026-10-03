import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { analyzeArchiveExchanges } from "../src/memory/m2-archive.mjs";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";
import { MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE, validateManualSemanticFinal, validateManualSemanticSeamFinal } from "../src/memory/m2-manual-final.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-codex-era-visible-v1";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const statePath = path.join(queueRoot, "state.json");
const snapshotPath = path.join(queueRoot, "snapshot.json");
const grokPath = path.join(repo, ".local", "m7-precutover", "codex-grok-supplement", "manifest-private.json");
const allowlistPath = path.join(repo, "docs", "memory", "M7_pre_cutover_Codex_delta_manual_final_allowlist_20261003.json");
const manifestPath = path.join(repo, "docs", "memory", "M7_pre_cutover_Codex_delta_readiness_manifest_20261003.json");
const decision0070 = "docs/memory/Sol_0070_GLM拒答事实修正与人工闭合路线_20261002.md";
const decision0070Commit = "cf07514d3b0e005c6709fc1d775feec58f9f64a6";
const decision0071 = "docs/memory/Sol_M7预cutover_Codex增量0070_0071窄裁决_20261002.md";
const decision0071Commit = "a02fbf931c7d6762174bcbb807f879ab7a72a9dc";
const decisionLeftSeam = "docs/memory/青翎转达_Sol_0069_0070左seam补充确认_20261002.md";
const decisionLeftSeamCommit = "d65ee25";
const currentHead = "codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016abf404ad3d88191b030af3adc7aca83";
const cut0071 = "codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016abeb6bb2b808191ba09455affd6447f";
const secondStart0071 = "codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:01a0f8fd-93d1-7222-8119-44098dde6ac4";

function fail(message) { throw new Error(message); }
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function packageIdentity(pkg) {
  return { scope_id: MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE, source_object_id: pkg.source_object_id, package_id: pkg.package_id, block_id: pkg.block.block_id, input_fingerprint: pkg.input_fingerprint, source_fingerprint: pkg.source_fingerprint, candidate_revision_id: pkg.candidate.revision_id };
}
function seamIdentity(left, right) {
  return { scope_id: MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE, source_object_id: right.source_object_id, left_package_id: left.package_id, right_package_id: right.package_id, left_block_id: left.block.block_id, right_block_id: right.block.block_id, left_candidate_revision_id: left.candidate.revision_id, right_candidate_revision_id: right.candidate.revision_id, left_end_id: left.block.core.end_id, right_start_id: right.block.core.start_id };
}
function assertCoverage(pkg, segments, label) {
  const ids = pkg.block.core.message_ids, positions = new Map(ids.map((id, index) => [id, index]));
  let next = 0;
  for (const segment of segments) {
    const start = positions.get(segment.start_id), end = positions.get(segment.end_id);
    if (start !== next || end === undefined || end < start) fail(`${label} has omission, overlap or unknown ID`);
    next = end + 1;
  }
  if (next !== ids.length) fail(`${label} does not cover CORE`);
}
function rawEvidenceHash(state) {
  return integrityHash(state.packages.map((pkg) => ({ raw_outputs: pkg.raw_outputs, attempts: pkg.attempts, superseded_runs: pkg.superseded_runs })));
}
function completeExchangeBoundaryAfterIds(snapshot) {
  const ends = new Set(), messages = snapshot.messages;
  if (snapshot.packing_mode === "closed_message_manual") {
    for (let start = 0; start < messages.length;) {
      let after = start + 1;
      while (after < messages.length && messages[after].source_frame === messages[start].source_frame) after += 1;
      for (const [, unitAfter] of analyzeArchiveExchanges(messages.slice(start, after), { allow_consecutive_users: true }).units) ends.add(messages[start + unitAfter - 1].id);
      start = after;
    }
  } else {
    const allowConsecutive = snapshot.packing_mode === "complete_exchange_multi_user_manual";
    for (const [, after] of analyzeArchiveExchanges(messages, { allow_consecutive_users: allowConsecutive }).units) ends.add(messages[after - 1].id);
  }
  return [...ends];
}

const initialQueue = await M2ProvisionalQueue.open(queueRoot, { maxInFlight: 4 });
const initial = await initialQueue.state();
const snapshot = await initialQueue.snapshot();
const grok = JSON.parse(await readFile(grokPath, "utf8"));
const pkg69 = initial.packages.find((pkg) => pkg.package_id === "PKG-0069");
const pkg70 = initial.packages.find((pkg) => pkg.package_id === "PKG-0070");
const pkg71 = initial.packages.find((pkg) => pkg.package_id === "PKG-0071");
if (!pkg69?.candidate || !pkg70?.candidate || !pkg71?.candidate || pkg70.review || !pkg71.review) fail("0070/0071 starting evidence differs from the ruled state");
if (pkg69.ordinal + 1 !== pkg70.ordinal || pkg70.ordinal + 1 !== pkg71.ordinal) fail("0069/0070/0071 are not adjacent");
if (snapshot.messages.length !== 17047 || initial.packages.length !== 71 || initial.high_water?.canonical !== currentHead || initial.high_water?.extracted !== currentHead) fail("Codex snapshot identity differs from the reviewed delta");
const grok70 = grok.packages.find((item) => item.package_id === "PKG-0070");
if (!grok70 || grok70.raw_output_hash !== "cb23ad6aa832051347f80039eb5f9a376418f530a3a4f5fcf898852eb5f0df64" || grok70.raw.slices.length !== pkg70.candidate.segments.length) fail("PKG-0070 Grok supplemental evidence differs from reviewed evidence");
for (let index = 0; index < pkg70.candidate.segments.length; index += 1) {
  const segment = pkg70.candidate.segments[index], slice = grok70.raw.slices[index];
  if (segment.start_id !== slice.start || segment.end_id !== slice.end) fail(`PKG-0070 Grok range mismatch at ${index}`);
}

const allowlist = {
  format: "m7-precutover-codex-delta-manual-final-allowlist-v1",
  scope_id: MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE,
  generated_on: "2026-10-03",
  packages: [packageIdentity(pkg70)],
  seams: [seamIdentity(pkg69, pkg70), seamIdentity(pkg70, pkg71)],
  private_text_omitted: true,
};

const final70 = [
  { start_id: pkg70.candidate.segments[0].start_id, end_id: pkg70.candidate.segments[1].end_id, reason: "sol-reviewer-unavailable-ruling-20261002" },
  ...pkg70.candidate.segments.slice(2).map((segment) => ({ ...segment, reason: "sol-reviewer-unavailable-ruling-20261002" })),
];
const navigation70 = final70.map((segment, finalIndex) => {
  if (finalIndex === 0) return { start_id: segment.start_id, end_id: segment.end_id, navigation_labels: ["Antigravity故障与前夫哥纠错"], label_provenance: [{ kind: "sol_manual_resolution", decision_document: decision0070, decision_document_commit: decision0070Commit }] };
  const sourceIndex = finalIndex + 1, slice = grok70.raw.slices[sourceIndex], label = slice.tags.join(" / ");
  return { start_id: segment.start_id, end_id: segment.end_id, navigation_labels: [label], label_provenance: [{ kind: "supplemental_grok_navigation", reviewer_model: "Grok", raw_output_hash: grok70.raw_output_hash, source_slice_index: sourceIndex }] };
});
assertCoverage(pkg70, final70, "PKG-0070 manual final");

const final71 = [], labels71 = [];
for (let index = 0; index < pkg71.candidate.segments.length; index += 1) {
  const segment = pkg71.candidate.segments[index], label = pkg71.review.labels[index]?.label;
  if (segment.start_id === "codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:01a0f8e3-0a86-7ab2-b0c2-6d8d29da964b") {
    const first = { start_id: segment.start_id, end_id: cut0071, reason: "sol-approved-internal-cut-20261002" };
    const second = { start_id: secondStart0071, end_id: segment.end_id, reason: "sol-approved-internal-cut-20261002" };
    final71.push(first, second);
    labels71.push({ start_id: first.start_id, end_id: first.end_id, label: "冷战低温亲密演习" }, { start_id: second.start_id, end_id: second.end_id, label: "蚊子咬眼皮与冷敷" });
  } else {
    if (!label) fail(`PKG-0071 label missing at ${index}`);
    final71.push({ ...segment, reason: "sol-approved-internal-cut-20261002" });
    labels71.push({ start_id: segment.start_id, end_id: segment.end_id, label });
  }
}
assertCoverage(pkg71, final71, "PKG-0071 resolution");

if (process.argv.includes("--preflight-only")) {
  process.stdout.write(`${JSON.stringify({ status: "M7_PRECUTOVER_CODEX_DELTA_PREFLIGHT_PASS", package_0070_final_segments: final70.length, package_0071_final_segments: final71.length, manual_seams: allowlist.seams.map((item) => `${item.left_package_id}->${item.right_package_id}`), model_calls_performed: 0, state_mutated: false }, null, 2)}\n`);
  process.exit(0);
}

await mkdir(path.join(repo, ".local", "m7-precutover", "codex-delta-0070-0071", "pre-landing-backup"), { recursive: true });
await copyFile(statePath, path.join(repo, ".local", "m7-precutover", "codex-delta-0070-0071", "pre-landing-backup", "state.json"));
await copyFile(snapshotPath, path.join(repo, ".local", "m7-precutover", "codex-delta-0070-0071", "pre-landing-backup", "snapshot.json"));
const beforeRawHash = rawEvidenceHash(initial);
const queue = await M2ProvisionalQueue.open(queueRoot, { maxInFlight: 4, manualFinalAllowlist: { packages: allowlist.packages, seams: allowlist.seams } });
await queue.applyManualSemanticFinal("PKG-0070", { reviewer: "Sol", decision_document: decision0070, decision_document_commit: decision0070Commit, final_segments: final70, navigation: navigation70 });
await queue.applyManualSemanticSeamFinal("PKG-0070", { reviewer: "Sol", decision: "KEEP_SPLIT", decision_document: decisionLeftSeam, decision_document_commit: decisionLeftSeamCommit });
await queue.applyManualSemanticSeamFinal("PKG-0071", { reviewer: "Sol", decision: "MERGE_ACROSS_BLOCK", decision_document: decision0070, decision_document_commit: decision0070Commit });
await queue.resolve("PKG-0071", { reviewer: "Sol", reason: `sol-m7-precutover-codex-delta-ruling-20261002 | ${decision0071}`, decision: "REPLACE_SEGMENTS", segments: final71, labels: labels71 });

const landed = await queue.state();
const landed70 = landed.packages.find((pkg) => pkg.package_id === "PKG-0070"), landed71 = landed.packages.find((pkg) => pkg.package_id === "PKG-0071");
if (landed70.status !== "provisional-complete" || landed71.status !== "provisional-complete") fail("0070/0071 did not close");
validateManualSemanticFinal(landed70.manual_semantic_final, landed70.candidate, packageIdentity(landed70), { allowlist: allowlist.packages, completeExchangeBoundaryAfterIds: completeExchangeBoundaryAfterIds(snapshot) });
validateManualSemanticSeamFinal(landed70.manual_semantic_seam_final, pkg69.candidate, landed70.candidate, seamIdentity(pkg69, landed70), { allowlist: allowlist.seams });
validateManualSemanticSeamFinal(landed71.manual_semantic_seam_final, landed70.candidate, landed71.candidate, seamIdentity(landed70, landed71), { allowlist: allowlist.seams });
if (landed70.manual_semantic_seam_final.decision !== "KEEP_SPLIT" || landed71.manual_semantic_seam_final.decision !== "MERGE_ACROSS_BLOCK") fail("manual seam decisions differ from Sol rulings");
if (!same(landed71.resolutions.boundary?.segments, final71) || !same(landed71.resolutions.boundary?.labels, labels71)) fail("PKG-0071 stored resolution differs from Sol ruling");
const canonicalIds = snapshot.messages.map((message) => message.id), packageIds = landed.packages.flatMap((pkg) => pkg.block.core.message_ids);
if (!same(canonicalIds, packageIds)) fail("all-package CORE coverage differs from canonical snapshot");
if (landed.packages.some((pkg) => pkg.status !== "provisional-complete" || !pkg.provisional_record)) fail("a Codex package remains incomplete");
if (landed.high_water?.canonical !== currentHead || landed.high_water?.extracted !== currentHead || landed.high_water?.processed !== currentHead) fail("Codex high-water did not reach the reviewed head");
if (landed.pending_delta?.message_count !== 0 || landed.tail !== null || landed.incomplete_tail !== null) fail("Codex queue retains pending history");
if (beforeRawHash !== rawEvidenceHash(landed)) fail("raw model evidence changed during landing");

const manifest = {
  format: "m7-precutover-codex-delta-readiness-v1",
  generated_on: "2026-10-03",
  source_object_id: sourceId,
  baseline_message_count: 16717,
  canonical_message_count: canonicalIds.length,
  delta_message_count: 330,
  package_count: landed.packages.length,
  delta_packages: [
    { package_id: "PKG-0070", status: landed70.status, final_segment_count: landed70.manual_semantic_final.final_segments.length, semantic_final_artifact_id: landed70.manual_semantic_final.artifact_id, left_seam: "KEEP_SPLIT", left_seam_artifact_id: landed70.manual_semantic_seam_final.artifact_id, navigation_provenance: "Sol manual decision plus supplemental Grok navigation" },
    { package_id: "PKG-0071", status: landed71.status, final_segment_count: landed71.resolutions.boundary.segments.length, boundary_resolution_id: landed71.resolutions.boundary.resolution_id, left_seam: "MERGE_ACROSS_BLOCK", left_seam_artifact_id: landed71.manual_semantic_seam_final.artifact_id },
  ],
  high_water: landed.high_water,
  coverage: { continuous: true, omissions: 0, overlaps: 0, unknown_ids: 0 },
  raw_model_evidence_preserved: true,
  grok_role: "named supplemental evidence",
  all_packages_provisional_complete: true,
  preprocessing_status: "READY_FOR_SOL_REVIEW",
  test_store_build_ready: false,
  store_import_started: false,
  m7_started: false,
  model_calls_performed: 0,
  private_text_omitted: true,
};
manifest.manifest_hash = integrityHash(manifest);
await writeFile(allowlistPath, `${JSON.stringify(allowlist, null, 2)}\n`, "utf8");
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "M7_PRECUTOVER_CODEX_DELTA_LANDED", allowlist_path: allowlistPath, manifest_path: manifestPath, package_0070_final_segments: final70.length, package_0071_final_segments: final71.length, high_water: landed.high_water, coverage: manifest.coverage }, null, 2)}\n`);
