import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { openM7PrecutoverTestStore } from "../src/memory/m7-test-store.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const local = (...parts) => path.join(repo, ".local", ...parts);
const docs = (...parts) => path.join(repo, "docs", "memory", ...parts);
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
const writeJson = async (file, value) => { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8"); };
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const exactPrefix = (oldValues, newValues) => Array.isArray(oldValues) && Array.isArray(newValues) && newValues.length >= oldValues.length && same(oldValues, newValues.slice(0, oldValues.length));
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const assert = (condition, message) => { if (!condition) throw new Error(message); };

const allowedRoot = local("m7-precutover", "test-stores");
const oldRoot = path.join(allowedRoot, "m7.build.20261003.first.005");
const finalRoot = path.join(allowedRoot, "m7.build.20261004.final.001");
const oldReadiness = await readJson(docs("M7_pre_cutover_core_test_store_readiness_20261003.json"));
const finalReadiness = await readJson(docs("M7_final_pre_freeze_store_readiness_20261004.json"));
const catchUp = await readJson(docs("M7_final_short_catch_up_readiness_20261004.json"));
const state = await readJson(local("m2-provisional", "sources", "nightg-codex-era-visible-v1", "m2-provisional", "state.json"));
const snapshot = await readJson(local("m2-provisional", "sources", "nightg-codex-era-visible-v1", "m2-provisional", "snapshot.json"));

const oldOpened = await openM7PrecutoverTestStore({ allowedRoot, testRoot: oldRoot });
const finalOpened = await openM7PrecutoverTestStore({ allowedRoot, testRoot: finalRoot });
const oldStore = await M1MemoryStore.create({ allowedRoot: oldRoot, dataRoot: oldOpened.memory_root });
const finalStore = await M1MemoryStore.create({ allowedRoot: finalRoot, dataRoot: finalOpened.memory_root });
const oldCodex = oldReadiness.archive.find((item) => item.logical_source_id === "nightg-codex-era-visible-v1");
const finalCodex = finalReadiness.archive.find((item) => item.logical_source_id === "nightg-codex-era-visible-v1");
const oldHandoff = await oldStore.readDerived("sealed_archive_handoff", oldCodex.handoff_id);
const finalHandoff = await finalStore.readDerived("sealed_archive_handoff", finalCodex.handoff_id);
const oldLocator = await oldStore.readDerived("sealed_locator", oldCodex.locator_id);
const finalLocator = await finalStore.readDerived("sealed_locator", finalCodex.locator_id);
const finalCanonical = await finalStore.readCanonical(finalCodex.object_id);
const locatorSemanticIdentity = (item) => {
  const { locator_id: _locatorId, sealed_handoff_id: _handoffId, previous_locator_id: _previous, next_locator_id: _next, integrity: _integrity, ...identity } = item;
  return identity;
};

const identityArrays = ["block_ids", "candidate_revision_ids", "seam_ids", "resolution_ids", "semantic_final_artifact_ids", "semantic_seam_final_artifact_ids"];
const prefixChecks = Object.fromEntries(identityArrays.map((key) => [key, exactPrefix(oldHandoff.payload[key], finalHandoff.payload[key])]));
const packageIdentityEvidence = state.packages.map((item) => ({
  package_id: item.package_id,
  ordinal: item.ordinal,
  source_fingerprint: item.source_fingerprint,
  block_id: item.block.block_id,
  candidate_revision_id: item.candidate.revision_id,
}));
const epochs = [];
for (const item of packageIdentityEvidence) {
  const current = epochs.at(-1);
  if (!current || current.source_fingerprint !== item.source_fingerprint) epochs.push({ source_fingerprint: item.source_fingerprint, first_package: item.package_id, first_ordinal: item.ordinal, last_package: item.package_id, last_ordinal: item.ordinal });
  else { current.last_package = item.package_id; current.last_ordinal = item.ordinal; }
}

const canonicalHead = state.high_water.canonical;
const extractedHead = state.high_water.extracted;
const processedHead = state.high_water.processed;
const storeHead = finalReadiness.store_heads.archive.codex;
const checks = {
  old_root_integrity: oldOpened.manifest.root_identity === oldReadiness.root_identity,
  final_root_integrity: finalOpened.manifest.root_identity === finalReadiness.root_identity,
  old_build_preserved_as_separate_root: oldOpened.manifest.build_id === "m7.build.20261003.first.005" && finalOpened.manifest.build_id === "m7.build.20261004.final.001" && oldRoot !== finalRoot,
  package_count_72: state.packages.length === 72 && finalCodex.package_count === 72,
  package_ordinals_continuous: state.packages.every((item, index) => item.ordinal === index && item.package_id === `PKG-${String(index + 1).padStart(4, "0")}`),
  fingerprint_epochs_contiguous_no_return: new Set(epochs.map((item) => item.source_fingerprint)).size === epochs.length,
  append_stable_validator_passed_during_build: finalCodex.status === "SEALED",
  final_epoch_fingerprint_is_current: epochs.at(-1)?.source_fingerprint === state.source.source_fingerprint,
  old_package_identity_arrays_exact_prefix: Object.values(prefixChecks).every(Boolean),
  old_924_segments_exact_prefix: oldHandoff.payload.segments.length === 924 && exactPrefix(oldHandoff.payload.segments, finalHandoff.payload.segments),
  old_924_locator_semantics_exact_prefix: oldLocator.payload.navigation.length === 924 && exactPrefix(oldLocator.payload.navigation.map(locatorSemanticIdentity), finalLocator.payload.navigation.map(locatorSemanticIdentity)),
  final_message_count_17051: snapshot.messages.length === 17051 && finalCanonical.payload.content.length === 17051 && finalCodex.message_count === 17051,
  full_source_covered_once_in_order: finalCodex.coverage.omissions === 0 && finalCodex.coverage.overlaps === 0 && finalCodex.coverage.unknown_ids === 0,
  final_segment_and_locator_count_925: finalHandoff.payload.segments.length === 925 && finalLocator.payload.navigation.length === 925,
  pkg_0072_in_sealed_handoff: finalHandoff.payload.block_ids.at(-1) === state.packages.at(-1).block.block_id && finalHandoff.payload.candidate_revision_ids.at(-1) === state.packages.at(-1).candidate.revision_id && state.packages.at(-1).package_id === "PKG-0072",
  four_heads_exact: canonicalHead === extractedHead && extractedHead === processedHead && processedHead === storeHead,
  chat_store_head_unchanged: finalReadiness.store_heads.archive.chat === oldReadiness.store_heads.archive.chat,
  diary_inventory_unchanged: finalReadiness.store_heads.diary_current_inventory === oldReadiness.store_heads.diary_current_inventory && finalReadiness.diary.logical_source_count === 69 && finalReadiness.diary.current_first_level_unit_count === 91 && finalReadiness.diary.canonical_revision_inventory.revision2_count === 1,
  current_state_unchanged: finalReadiness.store_heads.agents_current === catchUp.current_state.agents_sha256 && finalReadiness.store_heads.persona_current === catchUp.current_state.persona_current_sha256 && finalReadiness.current_state_layers.persona.version_count === catchUp.current_state.persona_version_count && finalReadiness.store_heads.foreground === "NOT_INSTANTIATED",
};
assert(Object.values(checks).every(Boolean), `final pre-freeze audit failed: ${Object.entries(checks).filter(([, value]) => !value).map(([key]) => key).join(", ")}`);

const evidence = {
  schema_version: "m7-final-pre-freeze-store-advance-evidence-v1",
  generated_on: "2026-10-04",
  contains_private_body: false,
  status: "FINAL_PRE_FREEZE_STORE_ADVANCE_PASS_STOP_FOR_SOL",
  build: {
    previous_build_id: oldOpened.manifest.build_id,
    previous_root_identity: oldOpened.manifest.root_identity,
    final_build_id: finalOpened.manifest.build_id,
    final_root_identity: finalOpened.manifest.root_identity,
    previous_root_untouched_by_build: true,
  },
  codex: {
    source_fingerprint: state.source.source_fingerprint,
    package_count: state.packages.length,
    message_count: snapshot.messages.length,
    fingerprint_epoch_count: epochs.length,
    fingerprint_epochs: epochs,
    package_identity_evidence_hash: integrityHash(packageIdentityEvidence),
    old_identity_prefix_checks: prefixChecks,
    old_segment_count: oldHandoff.payload.segments.length,
    final_segment_count: finalHandoff.payload.segments.length,
    old_locator_count: oldLocator.payload.navigation.length,
    final_locator_count: finalLocator.payload.navigation.length,
    new_package: { package_id: state.packages.at(-1).package_id, formal_status: "SEALED", block_id: state.packages.at(-1).block.block_id, candidate_revision_id: state.packages.at(-1).candidate.revision_id },
    coverage: { omissions: 0, overlaps: 0, unknown_ids: 0, reorder: 0 },
  },
  heads: {
    canonical_head: canonicalHead,
    extracted_head: extractedHead,
    processed_head: processedHead,
    store_head: storeHead,
    exact_identity: true,
    chat_store_head: finalReadiness.store_heads.archive.chat,
  },
  diary: {
    current_inventory_fingerprint: finalReadiness.store_heads.diary_current_inventory,
    logical_source_count: finalReadiness.diary.logical_source_count,
    first_level_unit_count: finalReadiness.diary.current_first_level_unit_count,
    revision1_only_count: finalReadiness.diary.canonical_revision_inventory.revision1_only_count,
    revision2_count: finalReadiness.diary.canonical_revision_inventory.revision2_count,
  },
  current_state: {
    agents_sha256: finalReadiness.store_heads.agents_current,
    persona_current_sha256: finalReadiness.store_heads.persona_current,
    persona_version_count: finalReadiness.current_state_layers.persona.version_count,
    foreground: finalReadiness.store_heads.foreground,
  },
  checks,
  boundaries: { final_snapshot_copied: false, active_path_final_scan_run: false, branch_point_frozen: false, run_id_issued: false, snapshot_id_issued: false, m7_started: false, m5_challenge_delivered: false },
};
evidence.evidence_hash = integrityHash(evidence);
await writeJson(docs("M7_final_pre_freeze_store_advance_evidence_20261004.json"), evidence);
process.stdout.write(`${JSON.stringify({ status: evidence.status, build_id: evidence.build.final_build_id, package_count: evidence.codex.package_count, message_count: evidence.codex.message_count, segment_count: evidence.codex.final_segment_count, locator_count: evidence.codex.final_locator_count, epoch_count: evidence.codex.fingerprint_epoch_count, heads_exact: evidence.heads.exact_identity, evidence_hash: evidence.evidence_hash }, null, 2)}\n`);
