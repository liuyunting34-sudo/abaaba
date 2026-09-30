import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { analyzeArchiveExchanges, createSeamResolution } from "../src/memory/m2-archive.mjs";
import { createManualSemanticFinal, createManualSemanticSeamFinal, validateManualSemanticFinal, validateManualSemanticSeamFinal } from "../src/memory/m2-manual-final.mjs";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const localRoot = path.join(repo, ".local", "final-anomaly-manual-final-20261001");
const allowlist = JSON.parse(await readFile(path.join(repo, "docs", "memory", "Final_Anomaly_manual_semantic_final_allowlist_20261001.json"), "utf8"));
const previewManifest = JSON.parse(await readFile(path.join(repo, "docs", "memory", "Final_Anomaly_manual_semantic_final_preview_manifest_20261001.json"), "utf8"));
const labels0040 = JSON.parse(await readFile(path.join(repo, "docs", "memory", "Final_Anomaly_CODEX_PKG0040_Sol_navigation_labels_20261001.json"), "utf8"));
const manifestPath = path.join(repo, "docs", "memory", "Final_Anomaly_manual_semantic_final_resolution_manifest_20261001.json");
const sourceIds = ["nightg-chat-era-visible-v2", "nightg-codex-era-visible-v1"];
const queueRoot = (sourceId) => path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");

function fail(message) { throw new Error(message); }
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function packageInput(artifact) {
  return { reviewer: artifact.reviewer, decision_document: artifact.decision_document, decision_document_commit: artifact.decision_document_commit, final_segments: artifact.final_segments, navigation: artifact.navigation };
}
function completeExchangeBoundaryAfterIds(snapshot) {
  const ends = new Set(), messages = snapshot.messages;
  if (snapshot.packing_mode === "closed_message_manual") {
    for (let start = 0; start < messages.length;) {
      let after = start + 1; while (after < messages.length && messages[after].source_frame === messages[start].source_frame) after += 1;
      for (const [, unitAfter] of analyzeArchiveExchanges(messages.slice(start, after), { allow_consecutive_users: true }).units) ends.add(messages[start + unitAfter - 1].id);
      start = after;
    }
  } else for (const [, after] of analyzeArchiveExchanges(messages, { allow_consecutive_users: snapshot.packing_mode === "complete_exchange_multi_user_manual" }).units) ends.add(messages[after - 1].id);
  return [...ends];
}
function assertRangeCoverage(pkg, segments) {
  const ids = pkg.block.core.message_ids, positions = new Map(ids.map((id, index) => [id, index])); let next = 0;
  for (const segment of segments) { const start = positions.get(segment.start_id), end = positions.get(segment.end_id); if (start !== next || end === undefined || end < start) fail(`${pkg.package_id} final range coverage failed`); next = end + 1; }
  if (next !== ids.length) fail(`${pkg.package_id} final ranges do not cover CORE`);
}
function statePayload(record, label) {
  const { integrity, ...body } = record;
  if (integrity !== integrityHash(body)) fail(`${label} integrity mismatch`);
  return body;
}
function validateExisting0062To0063(state) {
  const left = state.packages.find((pkg) => pkg.package_id === "PKG-0062"), right = state.packages.find((pkg) => pkg.package_id === "PKG-0063"), seam = right?.seam, resolution = right?.resolutions?.seam;
  if (!left?.candidate || !right?.candidate || right.ordinal !== left.ordinal + 1 || !seam || !resolution || right.manual_semantic_seam_final) fail("0062->0063 ordinary seam evidence shape mismatch");
  if (seam.left_candidate_revision_id !== left.candidate.revision_id || seam.right_candidate_revision_id !== right.candidate.revision_id || resolution.seam_id !== seam.seam_id) fail("0062->0063 ordinary seam candidate identity mismatch");
  if (resolution.resolution_id !== "m2.seam-resolution.ab02acf88bd498079cebb4e13fc69cb9" || resolution.decision !== "MERGE_ACROSS_BLOCK") fail("0062->0063 ordinary seam resolution mismatch");
  const recreated = createSeamResolution(seam, resolution);
  if (recreated.resolution_id !== resolution.resolution_id || recreated.seam_id !== resolution.seam_id || recreated.reviewer !== resolution.reviewer || recreated.reason !== resolution.reason || recreated.decision !== resolution.decision || !Number.isFinite(Date.parse(resolution.created_at))) fail("0062->0063 ordinary seam resolution integrity mismatch");
  return { left, right, seam, resolution };
}
async function finalize0063AfterPredecessor(queue, statePath, snapshot) {
  const record = JSON.parse(await readFile(statePath, "utf8")), state = statePayload(record, "Codex corrected landing state"), { left, right, seam, resolution } = validateExisting0062To0063(state);
  if (!left.manual_semantic_final || left.status !== "provisional-complete" || !left.provisional_record || right.status === "provisional-complete" || right.provisional_record) fail("0062->0063 predecessor release preconditions failed");
  if (!right.review || right.review.candidate_revision_id !== right.candidate.revision_id || !right.resolutions.boundary) fail("PKG-0063 internal final evidence mismatch");
  const now = new Date().toISOString(), activeResolutionIds = Object.values(right.resolutions).filter(Boolean).map((item) => item.resolution_id), supersededResolutionIds = (right.superseded_resolutions ?? []).map((item) => item.resolution_id);
  right.status = "provisional-complete"; right.completed_at = now; right.updated_at = now;
  right.provisional_record = { package_id: right.package_id, classification: "provisional-only", source_object_id: right.source_object_id, source_range: right.source_range, input_fingerprint: right.input_fingerprint, source_fingerprint: right.source_fingerprint, original_input_fingerprint: right.original_input_fingerprint, packing_version: right.packing_version, versions: right.versions, candidate_revision_id: right.candidate.revision_id, review_id: right.review.review_id, seam_id: seam.seam_id, semantic_final_kind: "model_review", semantic_final_artifact_id: null, semantic_seam_final_artifact_id: null, resolution_ids: activeResolutionIds, active_resolution_ids: activeResolutionIds, superseded_resolution_ids: supersededResolutionIds, completed_at: now, formal_archive_state: null, formal_locator: null };
  const processed = state.packages.findLast((pkg) => pkg.status === "provisional-complete")?.source_range?.end_id ?? null;
  state.high_water = { canonical: snapshot.messages.at(-1)?.id ?? null, extracted: snapshot.messages.at(-1)?.id ?? null, processed };
  const value = { ...state, integrity: integrityHash(state) }, tmp = `${statePath}.${randomUUID()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" }); await rename(tmp, statePath);
  const reloaded = await queue.state(); validateExisting0062To0063(reloaded);
  const closed = reloaded.packages.find((pkg) => pkg.package_id === "PKG-0063");
  if (closed.status !== "provisional-complete" || closed.manual_semantic_seam_final || closed.provisional_record?.seam_id !== seam.seam_id || !closed.provisional_record?.resolution_ids.includes(resolution.resolution_id)) fail("PKG-0063 corrected closure postcondition failed");
}

const queues = new Map(), before = new Map(), snapshots = new Map();
for (const sourceId of sourceIds) {
  const root = queueRoot(sourceId), stateRecord = JSON.parse(await readFile(path.join(root, "state.json"), "utf8")), snapshotRecord = JSON.parse(await readFile(path.join(root, "snapshot.json"), "utf8"));
  const state = statePayload(stateRecord, `${sourceId} state`), snapshot = statePayload(snapshotRecord, `${sourceId} snapshot`);
  if (state.source?.source_object_id !== sourceId || snapshot.source_object_id !== sourceId || state.source.source_fingerprint !== snapshot.source_fingerprint) fail(`${sourceId} canonical identity mismatch`);
  before.set(sourceId, { rawEvidenceHash: integrityHash(state.packages.map((pkg) => ({ raw_outputs: pkg.raw_outputs, superseded_runs: pkg.superseded_runs }))), statePath: path.join(root, "state.json") });
  snapshots.set(sourceId, snapshot);
  queues.set(sourceId, await M2ProvisionalQueue.open(root, { manualFinalAllowlist: { packages: allowlist.packages, seams: allowlist.seams } }));
}

const preparedFinals = new Map();
for (const entry of previewManifest.packages) {
  const queue = queues.get(entry.package_identity.source_object_id), state = await queue.state(), pkg = state.packages.find((item) => item.package_id === entry.package_id), snapshot = snapshots.get(entry.package_identity.source_object_id);
  if (!pkg?.candidate || pkg.review || pkg.manual_semantic_final || !same(entry.package_identity, allowlist.packages.find((item) => item.package_id === entry.package_id && item.source_object_id === entry.package_identity.source_object_id))) fail(`${entry.package_id} package identity is not ready for manual final`);
  let artifact;
  if (entry.package_id === "PKG-0040") {
    if (labels0040.label_count !== entry.final_ranges.length || labels0040.labels.length !== entry.final_ranges.length) fail("PKG-0040 label count mismatch");
    const final_segments = entry.final_ranges.map((range) => ({ ...range, reason: "sol-final-anomaly-ruling-20261001" }));
    const navigation = labels0040.labels.map((item, index) => {
      const range = entry.final_ranges[index];
      if (item.ordinal !== index + 1 || item.start_id !== range.start_id || item.end_id !== range.end_id) fail(`PKG-0040 label range mismatch at ordinal ${index + 1}`);
      return { start_id: item.start_id, end_id: item.end_id, navigation_labels: [item.label], label_provenance: [labels0040.label_provenance_template] };
    });
    artifact = createManualSemanticFinal(pkg.candidate, entry.package_identity, { reviewer: labels0040.reviewer, decision_document: labels0040.decision_document, decision_document_commit: labels0040.decision_document_identity, final_segments, navigation }, { allowlist: allowlist.packages, completeExchangeBoundaryAfterIds: completeExchangeBoundaryAfterIds(snapshot) });
  } else {
    const localPreview = JSON.parse(await readFile(entry.private_preview_local_path, "utf8"));
    artifact = validateManualSemanticFinal(localPreview.artifact, pkg.candidate, entry.package_identity, { allowlist: allowlist.packages, completeExchangeBoundaryAfterIds: completeExchangeBoundaryAfterIds(snapshot) });
  }
  assertRangeCoverage(pkg, artifact.final_segments);
  preparedFinals.set(`${entry.package_identity.source_object_id}:${entry.package_id}`, artifact);
}
if (preparedFinals.size !== 9) fail(`expected 9 prepared manual finals, got ${preparedFinals.size}`);

const leftSeamDecisions = previewManifest.packages.map((entry) => ({ source_object_id: entry.package_identity.source_object_id, left_package_id: entry.left_seam.left_package_id, right_package_id: entry.left_seam.right_package_id, decision: entry.left_seam.decision, decision_document: entry.decision_document, decision_document_commit: entry.decision_document_identity }));
const specialSeams = [
  { source_object_id: "nightg-codex-era-visible-v1", left_package_id: "PKG-0040", right_package_id: "PKG-0041", decision: "KEEP_SPLIT", basis_package_id: "PKG-0040" },
].map((item) => { const basis = previewManifest.packages.find((entry) => entry.package_id === item.basis_package_id && entry.package_identity.source_object_id === item.source_object_id); return { ...item, decision_document: basis.decision_document, decision_document_commit: basis.decision_document_identity }; });
const seamPlans = [...leftSeamDecisions, ...specialSeams], preparedSeams = new Map();
for (const plan of seamPlans) {
  const queue = queues.get(plan.source_object_id), state = await queue.state(), left = state.packages.find((pkg) => pkg.package_id === plan.left_package_id), right = state.packages.find((pkg) => pkg.package_id === plan.right_package_id);
  if (!left?.candidate || !right?.candidate || right.ordinal !== left.ordinal + 1 || right.manual_semantic_seam_final) fail(`${plan.left_package_id}->${plan.right_package_id} is not ready for manual seam final`);
  const identity = allowlist.seams.find((item) => item.source_object_id === plan.source_object_id && item.left_package_id === plan.left_package_id && item.right_package_id === plan.right_package_id);
  if (!identity) fail(`${plan.left_package_id}->${plan.right_package_id} is absent from seam allowlist`);
  const artifact = createManualSemanticSeamFinal(left.candidate, right.candidate, identity, { reviewer: "Sol", decision: plan.decision, decision_document: plan.decision_document, decision_document_commit: plan.decision_document_commit }, { allowlist: allowlist.seams });
  validateManualSemanticSeamFinal(artifact, left.candidate, right.candidate, identity, { allowlist: allowlist.seams });
  preparedSeams.set(`${plan.source_object_id}:${plan.right_package_id}`, artifact);
}
if (preparedSeams.size !== 10) fail(`expected 10 prepared manual seams, got ${preparedSeams.size}`);
const codexPreflightState = await queues.get("nightg-codex-era-visible-v1").state();
validateExisting0062To0063(codexPreflightState);

if (process.argv.includes("--preflight-only")) {
  process.stdout.write(`${JSON.stringify({ status: "FINAL_ANOMALY_MANUAL_FINAL_PREFLIGHT_PASS", package_count: preparedFinals.size, manual_seam_count: preparedSeams.size, existing_ordinary_seam_resolution_id: "m2.seam-resolution.ab02acf88bd498079cebb4e13fc69cb9", model_calls_performed: 0, formal_state_mutated: false }, null, 2)}\n`);
  process.exit(0);
}

const backupRoot = path.join(localRoot, "pre-landing-state-backup");
await mkdir(backupRoot, { recursive: true });
for (const sourceId of sourceIds) await copyFile(before.get(sourceId).statePath, path.join(backupRoot, `${sourceId}-state.json`));

for (const entry of previewManifest.packages) {
  const sourceId = entry.package_identity.source_object_id, queue = queues.get(sourceId), artifact = preparedFinals.get(`${sourceId}:${entry.package_id}`);
  await queue.applyManualSemanticFinal(entry.package_id, packageInput(artifact));
  const seam = preparedSeams.get(`${sourceId}:${entry.package_id}`);
  await queue.applyManualSemanticSeamFinal(entry.package_id, { reviewer: seam.reviewer, decision: seam.decision, decision_document: seam.decision_document, decision_document_commit: seam.decision_document_commit });
}
for (const plan of specialSeams) {
  const seam = preparedSeams.get(`${plan.source_object_id}:${plan.right_package_id}`), queue = queues.get(plan.source_object_id);
  await queue.applyManualSemanticSeamFinal(plan.right_package_id, { reviewer: seam.reviewer, decision: seam.decision, decision_document: seam.decision_document, decision_document_commit: seam.decision_document_commit });
}
await finalize0063AfterPredecessor(queues.get("nightg-codex-era-visible-v1"), before.get("nightg-codex-era-visible-v1").statePath, snapshots.get("nightg-codex-era-visible-v1"));

const sourceResults = [], packageResults = [], seamResults = [];
for (const sourceId of sourceIds) {
  const queue = queues.get(sourceId), state = await queue.state(), snapshot = snapshots.get(sourceId), allCoreIds = state.packages.flatMap((pkg) => pkg.block.core.message_ids), canonicalIds = snapshot.messages.map((message) => message.id);
  if (!same(allCoreIds, canonicalIds)) fail(`${sourceId} package CORE coverage differs from canonical snapshot`);
  if (state.packages.some((pkg) => pkg.status !== "provisional-complete" || !pkg.provisional_record)) fail(`${sourceId} still has an incomplete package`);
  if (state.high_water?.canonical !== canonicalIds.at(-1) || state.high_water?.extracted !== canonicalIds.at(-1) || state.high_water?.processed !== canonicalIds.at(-1)) fail(`${sourceId} high-water reconciliation failed`);
  if (state.pending_delta?.message_count !== 0 || state.tail !== null || state.incomplete_tail !== null) fail(`${sourceId} retains unexpected pending history`);
  if (before.get(sourceId).rawEvidenceHash !== integrityHash(state.packages.map((pkg) => ({ raw_outputs: pkg.raw_outputs, superseded_runs: pkg.superseded_runs })))) fail(`${sourceId} raw model evidence changed`);
  sourceResults.push({ source_object_id: sourceId, source_fingerprint: state.source.source_fingerprint, canonical_message_count: canonicalIds.length, package_count: state.packages.length, continuous_coverage: true, omissions: 0, overlaps: 0, unknown_ids: 0, high_water: state.high_water, pending_delta: state.pending_delta });
  for (const entry of previewManifest.packages.filter((item) => item.package_identity.source_object_id === sourceId)) {
    const pkg = state.packages.find((item) => item.package_id === entry.package_id), expected = preparedFinals.get(`${sourceId}:${entry.package_id}`);
    validateManualSemanticFinal(pkg.manual_semantic_final, pkg.candidate, entry.package_identity, { allowlist: allowlist.packages, completeExchangeBoundaryAfterIds: completeExchangeBoundaryAfterIds(snapshot) });
    if (pkg.manual_semantic_final.artifact_id !== expected.artifact_id || pkg.provisional_record?.semantic_final_kind !== "manual_semantic_final" || pkg.provisional_record?.review_id !== null) fail(`${entry.package_id} manual final did not land honestly`);
    packageResults.push({ source_object_id: sourceId, package_id: pkg.package_id, block_id: pkg.block.block_id, candidate_revision_id: pkg.candidate.revision_id, final_segment_count: pkg.manual_semantic_final.final_segments.length, navigation_label_count: pkg.manual_semantic_final.navigation.reduce((sum, item) => sum + item.navigation_labels.length, 0), semantic_final_artifact_id: pkg.manual_semantic_final.artifact_id, left_semantic_seam_final_artifact_id: pkg.manual_semantic_seam_final.artifact_id, status: pkg.status });
  }
  for (const plan of seamPlans.filter((item) => item.source_object_id === sourceId)) {
    const right = state.packages.find((pkg) => pkg.package_id === plan.right_package_id), left = state.packages[right.ordinal - 1], identity = allowlist.seams.find((item) => item.source_object_id === sourceId && item.left_package_id === plan.left_package_id && item.right_package_id === plan.right_package_id);
    validateManualSemanticSeamFinal(right.manual_semantic_seam_final, left.candidate, right.candidate, identity, { allowlist: allowlist.seams });
    if (right.manual_semantic_seam_final.decision !== plan.decision) fail(`${plan.left_package_id}->${plan.right_package_id} manual seam decision mismatch`);
    seamResults.push({ source_object_id: sourceId, left_package_id: plan.left_package_id, right_package_id: plan.right_package_id, decision: plan.decision, artifact_id: right.manual_semantic_seam_final.artifact_id, right_status: right.status, dependency_status: right.left_seam_deferral?.status ?? "CLOSED_BY_PREDECESSOR_COMPLETION" });
  }
  if (sourceId === "nightg-codex-era-visible-v1") {
    const ordinary = validateExisting0062To0063(state);
    seamResults.push({ source_object_id: sourceId, left_package_id: "PKG-0062", right_package_id: "PKG-0063", decision: ordinary.resolution.decision, evidence_kind: "existing_ordinary_seam_plus_sol_resolution", seam_id: ordinary.seam.seam_id, seam_resolution_id: ordinary.resolution.resolution_id, manual_semantic_seam_final_artifact_id: null, right_status: ordinary.right.status, dependency_status: "CLOSED_BY_PREDECESSOR_FINAL" });
  }
}

const manifest = {
  format: "nightg-final-anomaly-manual-semantic-final-resolution-manifest-v1",
  scope_id: "final-anomaly-20261001",
  generated_on: "2026-10-01",
  decision_basis: "docs/memory/Sol_FINAL_ANOMALY_manual_final窄桥验收与0040标签交付_20261001.md",
  packages: packageResults,
  seams: seamResults,
  sources: sourceResults,
  sanity: { final_anomaly_package_count: packageResults.length, manual_seam_count: seamResults.filter((item) => item.artifact_id).length, existing_ordinary_resolved_seam_count: seamResults.filter((item) => item.evidence_kind === "existing_ordinary_seam_plus_sol_resolution").length, package_count_by_source: Object.fromEntries(sourceResults.map((item) => [item.source_object_id, item.package_count])), all_packages_provisional_complete: true, continuous_coverage: true, omissions: 0, overlaps: 0, unknown_ids: 0, canonical_identity_match: true, processed_high_water_equals_canonical: true, dependency_0040_0041: "KEEP_SPLIT_CLOSED_BY_MANUAL_SEAM", dependency_0062_0063: "MERGE_ACROSS_BLOCK_CLOSED_BY_EXISTING_ORDINARY_SEAM_RESOLUTION", raw_model_evidence_preserved: true },
  model_calls_performed: 0,
  packages_rerun: 0,
  private_text_omitted: true,
};
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "FINAL_ANOMALY_MANUAL_FINAL_LANDED", manifest_path: manifestPath, sanity: manifest.sanity, sources: sourceResults }, null, 2)}\n`);
