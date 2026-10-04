import { createHash } from "node:crypto";
import { access, cp, mkdir, readFile, readdir, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { buildM5ValidatedDeliveryBundle, enumerateM5ReviewUnits } from "../src/memory/m5-incidental.mjs";
import { prepareM5RealUnits } from "../src/memory/m5-real.mjs";
import { M7_M5_CONTROLLED_CHALLENGES, M7_M5_MODE, prepareM7M5ControlledChallenge } from "../src/memory/m7-m5-controlled-challenge.mjs";
import { scanM7RuntimePathReferences } from "../src/memory/m7-runtime-bundle.mjs";
import { openM7PrecutoverTestStore } from "../src/memory/m7-test-store.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const local = (...parts) => path.join(repo, ".local", ...parts);
const docs = (...parts) => path.join(repo, "docs", "memory", ...parts);
const NIGHTG = "C:\\Users\\86130\\Documents\\黑风寨-大熊猫饲养计划";
const QICHI = "C:\\Users\\86130\\Documents\\黑风寨养熊基地";
const V04_PROFILE = "C:\\Users\\86130\\AppData\\Local\\V04Continuity\\profiles\\nightg-main";
const V04_CODE = "C:\\Users\\86130\\plugins\\v04-continuity";
const COREADING_CODE = "C:\\Users\\86130\\plugins\\nightg-coreading";
const LIVE_ROOT = "C:\\Users\\86130\\Documents\\NightG-Continuity-A";
const CONTROL_ROOT = "C:\\Users\\86130\\Documents\\NightG-Continuity-A-control";
const OLD_BUILD = "m7.build.20261003.first.005";
const FINAL_BUILD = "m7.build.20261004.final.001";
const STORE_ROOTS = local("m7-precutover", "test-stores");
const oldStoreRoot = path.join(STORE_ROOTS, OLD_BUILD), finalStoreRoot = path.join(STORE_ROOTS, FINAL_BUILD);
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
const writeJson = async (file, value) => { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8"); };
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const exists = async (target) => access(target).then(() => true, () => false);

async function filesUnder(root) {
  const out = [];
  async function visit(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await visit(full);
      else if (entry.isFile()) out.push(full);
    }
  }
  if (await exists(root)) await visit(root);
  return out.sort((a, b) => path.relative(root, a).localeCompare(path.relative(root, b)));
}

async function directoryIdentity(root) {
  const files = await filesUnder(root), entries = [], hash = createHash("sha256");
  let bytes = 0;
  for (const file of files) {
    const raw = await readFile(file), relative = path.relative(root, file).replaceAll("\\", "/");
    const fileHash = sha256(raw); bytes += raw.byteLength; entries.push({ relative_path: relative, bytes: raw.byteLength, sha256: fileHash });
    hash.update(`${relative}\0${raw.byteLength}\0${fileHash}\n`);
  }
  return { file_count: files.length, bytes, tree_sha256: hash.digest("hex"), entries_hash: integrityHash(entries) };
}

async function assertEmptyDirectory(target, label) {
  assert(await exists(target), `${label} target is missing`);
  assert((await filesUnder(target)).length === 0, `${label} target is not empty`);
}

function rangeSemantic(range) {
  const { sealed_handoff_id: _handoff, ...value } = range;
  return value;
}

function unitSemantic(unit) {
  return {
    source_order: unit.source_order,
    source_time: unit.source_time,
    segment_start_id: unit.segment_start_id,
    segment_end_id: unit.segment_end_id,
    center: unit.center,
    neighbors: unit.neighbors,
  };
}

function bundleSemantic(bundle) {
  return {
    ...bundle,
    archive_source: { ...bundle.archive_source, sealed_handoff_id: "<CURRENT_SEALED_HANDOFF>" },
    primary: { ...bundle.primary, range: rangeSemantic(bundle.primary.range) },
    context: bundle.context.map((item) => ({ ...item, range: rangeSemantic(item.range) })),
  };
}

const originalFixtureFile = docs("M7_M5_controlled_challenge_fixture_manifest_20261004.json");
const originalFixtureRaw = await readFile(originalFixtureFile);
const originalFixture = JSON.parse(originalFixtureRaw.toString("utf8"));
const finalReadinessFile = docs("M7_final_pre_freeze_store_readiness_20261004.json");
const finalReadiness = await readJson(finalReadinessFile);
const finalBuildManifest = await readJson(docs("M7_final_pre_freeze_store_build_manifest_20261004.json"));
const fourHeadEvidence = await readJson(docs("M7_final_pre_freeze_store_advance_evidence_20261004.json"));
const diaryIngress = await readJson(local("diary-real-prep", "repo-safe-ingress-manifest.json"));
const smokeEvidence = await readJson(docs("M7_blank_chat_live_environment_smoke_20261004.json"));
const resourceReport = await readJson(docs("M7_resource_path_inventory_and_bundle_readiness_20261004.json"));
const codexStateFile = local("m2-provisional", "sources", "nightg-codex-era-visible-v1", "m2-provisional", "state.json");
const codexSnapshotFile = local("m2-provisional", "sources", "nightg-codex-era-visible-v1", "m2-provisional", "snapshot.json");
const headAtStart = (await readJson(codexStateFile)).high_water;

const oldOpened = await openM7PrecutoverTestStore({ allowedRoot: STORE_ROOTS, testRoot: oldStoreRoot });
const finalOpened = await openM7PrecutoverTestStore({ allowedRoot: STORE_ROOTS, testRoot: finalStoreRoot });
const oldStore = await M1MemoryStore.create({ allowedRoot: oldStoreRoot, dataRoot: oldOpened.memory_root });
const finalStore = await M1MemoryStore.create({ allowedRoot: finalStoreRoot, dataRoot: finalOpened.memory_root });
const source = originalFixture.source;
const finalCodex = finalReadiness.archive.find((item) => item.logical_source_id === source.logical_source_id);
assert(finalCodex?.status === "SEALED", "final Codex handoff is not SEALED");
const finalHandoff = await finalStore.readDerived("sealed_archive_handoff", finalCodex.handoff_id);
assert(finalHandoff?.status === "SEALED", "final Codex handoff artifact is not SEALED");

const oldEnumeration = await enumerateM5ReviewUnits({ store: oldStore, archiveObjectId: source.archive_object_id, sealedHandoffId: source.sealed_handoff_id, enumeratorVersion: source.enumerator_version, neighborPolicy: source.neighbor_policy });
const finalEnumeration = await enumerateM5ReviewUnits({ store: finalStore, archiveObjectId: source.archive_object_id, sealedHandoffId: finalCodex.handoff_id, enumeratorVersion: source.enumerator_version, neighborPolicy: source.neighbor_policy });
const oldUnits = prepareM5RealUnits({ logicalSourceId: source.logical_source_id, enumeration: oldEnumeration });
const finalUnits = prepareM5RealUnits({ logicalSourceId: source.logical_source_id, enumeration: finalEnumeration });
const lineage = [];
for (const challenge of M7_M5_CONTROLLED_CHALLENGES.challenges) {
  const accepted = originalFixture.challenges.find((item) => item.challenge_id === challenge.challenge_id);
  assert(accepted, `accepted fixture is missing ${challenge.challenge_id}`);
  const oldPrepared = await prepareM7M5ControlledChallenge({ store: oldStore, challengeId: challenge.challenge_id, logicalSourceId: source.logical_source_id, archiveObjectId: source.archive_object_id, sealedHandoffId: source.sealed_handoff_id, enumeratorVersion: source.enumerator_version, neighborPolicy: source.neighbor_policy });
  const oldUnit = oldUnits.find((item) => item.review_unit_id === challenge.review_unit_id);
  assert(oldUnit, `old unit is missing for ${challenge.challenge_id}`);
  const oldPrimary = oldUnit.selectable_primary_ranges.find((item) => item.range_id === challenge.selected_primary_range_id);
  const oldContexts = challenge.selected_context_range_ids.map((id) => oldUnit.selectable_context_ranges.find((item) => item.range_id === id));
  assert(oldPrimary && oldContexts.every(Boolean), `old selected ranges are missing for ${challenge.challenge_id}`);
  const matchingUnits = finalUnits.filter((item) => same(unitSemantic(item), unitSemantic(oldUnit)));
  assert(matchingUnits.length === 1, `final semantic unit lineage is not unique for ${challenge.challenge_id}`);
  const finalUnit = matchingUnits[0];
  const matchingPrimary = finalUnit.selectable_primary_ranges.filter((item) => same(rangeSemantic(item.range), rangeSemantic(oldPrimary.range)));
  assert(matchingPrimary.length === 1, `final primary range lineage is not unique for ${challenge.challenge_id}`);
  const finalPrimary = matchingPrimary[0], finalContexts = oldContexts.map((oldContext) => {
    const matches = finalUnit.selectable_context_ranges.filter((item) => same(rangeSemantic(item.range), rangeSemantic(oldContext.range)));
    assert(matches.length === 1, `final context range lineage is not unique for ${challenge.challenge_id}`); return matches[0];
  });
  const finalBundle = await buildM5ValidatedDeliveryBundle({ store: finalStore, archiveObjectId: source.archive_object_id, sealedHandoffId: finalCodex.handoff_id, candidateId: oldPrepared.candidate_id, primaryRange: finalPrimary.range, contextRanges: finalContexts.map((item) => item.range), sourceTime: challenge.source_time });
  const finalBundleFingerprint = integrityHash(finalBundle), sourceMessageIds = [oldUnit.center.message_id, ...oldUnit.neighbors.map((item) => item.message_id)];
  const checks = {
    source_message_ids_equal: same(sourceMessageIds, [finalUnit.center.message_id, ...finalUnit.neighbors.map((item) => item.message_id)]),
    unit_semantics_equal: same(unitSemantic(oldUnit), unitSemantic(finalUnit)),
    primary_range_semantics_equal: same(rangeSemantic(oldPrimary.range), rangeSemantic(finalPrimary.range)),
    context_range_semantics_equal: oldContexts.every((item, index) => same(rangeSemantic(item.range), rangeSemantic(finalContexts[index].range))),
    primary_content_integrity_equal: oldPrimary.range.content_integrity === finalPrimary.range.content_integrity && finalPrimary.range.content_integrity === accepted.primary_range_integrity,
    context_content_integrities_equal: same(finalContexts.map((item) => item.range.content_integrity), accepted.context_range_integrities),
    source_time_equal: oldUnit.source_time === finalUnit.source_time && finalUnit.source_time === challenge.source_time,
    candidate_identity_equal: oldPrepared.candidate_id === accepted.candidate_id,
    old_bundle_fingerprint_reproduced: oldPrepared.bundle_fingerprint === accepted.bundle_fingerprint,
    semantic_bundle_equal: same(bundleSemantic(oldPrepared.bundle), bundleSemantic(finalBundle)),
    final_current_sealed_handoff: finalBundle.archive_source.sealed_handoff_id === finalCodex.handoff_id && finalHandoff.status === "SEALED",
  };
  assert(Object.values(checks).every(Boolean), `M5 final-store lineage failed for ${challenge.challenge_id}`);
  lineage.push({
    challenge_id: challenge.challenge_id,
    semantic_candidate_id: accepted.candidate_id,
    source_message_ids: sourceMessageIds,
    old_identity: { build_id: OLD_BUILD, sealed_handoff_id: source.sealed_handoff_id, review_unit_id: oldUnit.review_unit_id, primary_range_id: oldPrimary.range_id, context_range_ids: oldContexts.map((item) => item.range_id), bundle_fingerprint: accepted.bundle_fingerprint },
    final_store_identity: { build_id: FINAL_BUILD, sealed_handoff_id: finalCodex.handoff_id, review_unit_id: finalUnit.review_unit_id, primary_range_id: finalPrimary.range_id, context_range_ids: finalContexts.map((item) => item.range_id), bundle_fingerprint: finalBundleFingerprint },
    content_identity: { primary_integrity: finalPrimary.range.content_integrity, context_integrities: finalContexts.map((item) => item.range.content_integrity), source_time: finalUnit.source_time },
    checks,
    status: "PASS",
  });
}

const bindingEvidence = {
  schema_version: "m7-m5-controlled-challenge-final-store-binding-v1",
  generated_on: "2026-10-04",
  contains_private_body: false,
  status: "PASS",
  original_fixture: { schema_version: originalFixture.schema_version, file_sha256: sha256(originalFixtureRaw), manifest_integrity: integrityHash(originalFixture), build_id: originalFixture.build_id },
  final_store: { build_id: FINAL_BUILD, root_identity: finalOpened.manifest.root_identity, canonical_revision: 1, sealed_handoff_id: finalCodex.handoff_id },
  mode: M7_M5_MODE,
  challenge_count: lineage.length,
  automatic_m5: false,
  private_delivery_performed: false,
  actual_challenge_started: false,
  lineage,
  checks: { all_lineage_pass: lineage.every((item) => item.status === "PASS"), content_identity_preserved: lineage.every((item) => item.checks.semantic_bundle_equal), final_current_sealed_revalidated: lineage.every((item) => item.checks.final_current_sealed_handoff), no_model_calls: true, material_reselected: false },
};
bindingEvidence.evidence_hash = integrityHash(bindingEvidence);
await writeJson(docs("M7_M5_controlled_challenge_final_store_binding_20261004.json"), bindingEvidence);

const correctedReadiness = structuredClone(finalReadiness);
correctedReadiness.gates.M7_PRE_RUN_M5_READY = bindingEvidence.status === "PASS" && bindingEvidence.checks.all_lineage_pass;
correctedReadiness.m5 = { status: "CONTROLLED_CHALLENGES_FINAL_STORE_BOUND", mode: M7_M5_MODE, fixture_schema_version: originalFixture.schema_version, final_store_binding_evidence_hash: bindingEvidence.evidence_hash, controlled_challenge_count: lineage.length, automatic_classifier: "OFF", controlled_challenge_delivered: false, classifier_invocations: 0, candidate_pool_created: false };
delete correctedReadiness.evidence_hash;
correctedReadiness.evidence_hash = integrityHash(correctedReadiness);
await writeJson(finalReadinessFile, correctedReadiness);
await writeJson(path.join(finalStoreRoot, "evidence", "build-readiness.json"), correctedReadiness);

await assertEmptyDirectory(path.join(LIVE_ROOT, "data", "memory"), "live memory");
await assertEmptyDirectory(path.join(LIVE_ROOT, "data", "v04-library"), "live V0.4 library");
await assertEmptyDirectory(path.join(LIVE_ROOT, "NightG记忆库"), "live NightG archive");
assert(!(await exists(path.join(LIVE_ROOT, "黑风寨小屋游戏"))), "live house-games target already exists");
assert(!(await exists(path.join(LIVE_ROOT, "临时试玩"))), "live temporary-games target already exists");

const copies = [
  { resource_id: "final-store/memory", source: finalOpened.memory_root, target: path.join(LIVE_ROOT, "data", "memory") },
  { resource_id: "qichi/v04-library", source: path.join(QICHI, "AI人格连续系统", "06_资料库"), target: path.join(LIVE_ROOT, "data", "v04-library") },
  { resource_id: "nightg/life-archive", source: path.join(NIGHTG, "NightG记忆库"), target: path.join(LIVE_ROOT, "NightG记忆库") },
  { resource_id: "nightg/house-games", source: path.join(NIGHTG, "黑风寨小屋游戏"), target: path.join(LIVE_ROOT, "黑风寨小屋游戏") },
  { resource_id: "nightg/temporary-games", source: path.join(NIGHTG, "临时试玩"), target: path.join(LIVE_ROOT, "临时试玩") },
];
for (const item of copies) await cp(item.source, item.target, { recursive: true, force: false });
const stagedPersona = path.join(finalStoreRoot, "runtime", "current-state", "persona");
await cp(path.join(stagedPersona, "人格自述_v2.md"), path.join(LIVE_ROOT, "resources", "persona", "current.md"), { force: false, errorOnExist: true });
await cp(path.join(stagedPersona, "人格自述_v1.md"), path.join(LIVE_ROOT, "resources", "persona", "history", "人格自述_v1.md"), { force: false, errorOnExist: true });
await cp(path.join(stagedPersona, "人格自述_v2.md"), path.join(LIVE_ROOT, "resources", "persona", "history", "人格自述_v2.md"), { force: false, errorOnExist: true });

const copyResults = [];
for (const item of copies) {
  const sourceIdentity = await directoryIdentity(item.source), targetIdentity = await directoryIdentity(item.target);
  assert(same(sourceIdentity, targetIdentity), `snapshot copy identity mismatch: ${item.resource_id}`);
  copyResults.push({ resource_id: item.resource_id, target_relative_path: path.relative(LIVE_ROOT, item.target), ...targetIdentity, source_target_exact: true });
}

const activeFiles = [
  "README.md", "AGENTS.md", ".codex/config.toml", ".codex/hooks.json", ".agents/plugins/marketplace.json", "resource-map.json",
  "resources/handoff/current.md", "resources/handoff/migration-v5.md", "resources/guidance/v04-capability-map.md", "resources/persona/current-manifest.json", "resources/persona/current.md",
  "plugins/v04-continuity-a/.codex-plugin/plugin.json", "plugins/v04-continuity-a/.mcp.json", "plugins/v04-continuity-a/skills/v04-continuity-workflows/SKILL.md", "plugins/v04-continuity-a/skills/v04-continuity-workflows/agents/openai.yaml",
  "state/tools/v04-profile/profile.json", "state/tools/v04-profile/config/capabilities.json", "state/tools/v04-profile/config/collections.json",
].map((relative) => path.join(LIVE_ROOT, relative));
assert((await Promise.all(activeFiles.map(exists))).every(Boolean), "final active-path scan input is incomplete");
const profile = await readJson(path.join(LIVE_ROOT, "state", "tools", "v04-profile", "profile.json"));
const scan = await scanM7RuntimePathReferences({ files: activeFiles, canonicalRoots: [NIGHTG, QICHI, V04_PROFILE], runtimeRoot: LIVE_ROOT, sharedImmutableRoots: [V04_CODE, COREADING_CODE, path.dirname(profile.runtime.node_exe), path.dirname(profile.runtime.python_exe)] });
assert(scan.status === "PASS" && scan.unresolved_canonical_path_refs === 0, "final active-path scan found unresolved references");
const safeScan = { schema_version: scan.schema_version, scanned_file_count: scan.scanned_file_count, hits: scan.hits.map((item) => ({ file: path.relative(LIVE_ROOT, item.file), line: item.line, reference_hash: item.reference_hash, disposition: item.disposition })), unresolved_canonical_path_refs: 0, status: "PASS" };

const smokeThreadId = smokeEvidence.thread_id, codexSnapshotRaw = await readFile(codexSnapshotFile, "utf8");
const residueFiles = [...await filesUnder(path.join(LIVE_ROOT, ".m7-runtime", "tmp")), ...await filesUnder(path.join(LIVE_ROOT, "logs"))];
const stateFiles = await filesUnder(path.join(LIVE_ROOT, "state"));
const stateMentionsSmoke = [];
for (const file of stateFiles) { const raw = await readFile(file); if (raw.includes(Buffer.from(smokeThreadId))) stateMentionsSmoke.push(path.relative(LIVE_ROOT, file)); }
const smokeResidue = {
  smoke_thread_id_hash: sha256(Buffer.from(smokeThreadId)),
  excluded_from_codex_source_snapshot: !codexSnapshotRaw.includes(smokeThreadId),
  excluded_from_archive_and_foreground: !codexSnapshotRaw.includes(smokeThreadId) && correctedReadiness.current_state_layers.foreground.state === "NOT_INSTANTIATED",
  tmp_or_log_residue_file_count: residueFiles.length,
  state_files_referencing_smoke_thread: stateMentionsSmoke,
  formal_branch_requires_new_thread_identity: true,
};
assert(smokeResidue.excluded_from_archive_and_foreground && residueFiles.length === 0 && stateMentionsSmoke.length === 0, "smoke residue exclusion failed");

const headAtEnd = (await readJson(codexStateFile)).high_water;
assert(same(headAtStart, headAtEnd) && fourHeadEvidence.heads.store_head === headAtEnd.processed, "canonical source grew during final packaging");
const controlOwner = await readJson(path.join(CONTROL_ROOT, "owner.json"));
const pathMap = await readJson(path.join(LIVE_ROOT, "resource-map.json"));
const configText = await readFile(path.join(LIVE_ROOT, ".codex", "config.toml"), "utf8");
const pluginState = (name) => new RegExp(`\\[plugins\\.\"${name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}\"\\]\\s*enabled\\s*=\\s*(true|false)`, "iu").exec(configText)?.[1]?.toLowerCase() === "true";
const finalManifest = {
  schema_version: "m7-final-pre-freeze-packaging-manifest-v1",
  generated_on: "2026-10-04",
  contains_private_body: false,
  status: "PASS_STOP_FOR_SOL",
  four_heads: { ...fourHeadEvidence.heads, exact_identity: true },
  final_store: { build_id: FINAL_BUILD, root_identity: finalOpened.manifest.root_identity, chat_handoff_id: correctedReadiness.archive[0].handoff_id, codex_handoff_id: finalCodex.handoff_id, codex_packages: 72, codex_messages: 17051, codex_segments: 925, codex_locators: 925 },
  diary_identities: { diary_ingress_manifest_hash: diaryIngress.manifest_hash, diary_current_revision_inventory_hash: correctedReadiness.store_heads.diary_current_inventory, logical_source_count: 69, first_level_unit_count: 91, active_segmentation_binding_count: 69, revision2_count: 1 },
  current_state: { agents_sha256: correctedReadiness.store_heads.agents_current, persona_current_sha256: correctedReadiness.store_heads.persona_current, persona_version_count: correctedReadiness.current_state_layers.persona.version_count, foreground: "NOT_INSTANTIATED" },
  live_runtime: { bundle_id: controlOwner.bundle_id, root_identity: controlOwner.root_identity, path_map_schema: pathMap.schema_version, source_snapshot_copy_performed: true, resources: copyResults },
  versions: { ...finalBuildManifest.versions, m5_test_config: M7_M5_MODE, m5_fixture_schema: originalFixture.schema_version, m5_final_store_binding_evidence_hash: bindingEvidence.evidence_hash },
  m5: { ready: correctedReadiness.gates.M7_PRE_RUN_M5_READY, mode: M7_M5_MODE, challenge_count: 3, automatic_m5: false, delivered: 0, binding_evidence_hash: bindingEvidence.evidence_hash },
  plugin_and_memory_state: { official_memory_read: false, official_memory_generation: false, canonical_v04_enabled: pluginState("v04-continuity@personal"), canonical_coreading_enabled: pluginState("nightg-coreading@personal"), canonical_gemini_media_enabled: pluginState("nightg-gemini-media@personal"), continuity_a_enabled: pluginState("v04-continuity-a@continuity-a-local") },
  active_path_scan: safeScan,
  smoke_residue_exclusion: smokeResidue,
  source_resource_inventory: { prior_inventory_hash: resourceReport.inventory.inventory_hash, staged_resource_count: copyResults.length, active_file_count: activeFiles.length },
  boundaries: { branch_point_frozen: false, run_id_issued: false, snapshot_id_issued: false, m7_started: false, m5_challenge_delivered: false },
};
assert(finalManifest.m5.ready === true && finalManifest.plugin_and_memory_state.canonical_v04_enabled === false && finalManifest.plugin_and_memory_state.canonical_coreading_enabled === false && finalManifest.plugin_and_memory_state.canonical_gemini_media_enabled === false && finalManifest.plugin_and_memory_state.continuity_a_enabled === true, "final plugin or M5 readiness state is invalid");
finalManifest.evidence_hash = integrityHash(finalManifest);
await writeJson(docs("M7_final_pre_freeze_packaging_manifest_20261004.json"), finalManifest);
await writeJson(path.join(CONTROL_ROOT, "final-pre-freeze-packaging-private.json"), { schema_version: "m7-final-pre-freeze-packaging-private-v1", live_root: await realpath(LIVE_ROOT), control_root: await realpath(CONTROL_ROOT), source_store_root: await realpath(finalStoreRoot), source_copy_map: copies, repo_safe_manifest_sha256: sha256(await readFile(docs("M7_final_pre_freeze_packaging_manifest_20261004.json"))), branch_point_frozen: false, m7_started: false });

process.stdout.write(`${JSON.stringify({ status: finalManifest.status, m5_binding: bindingEvidence.status, m5_ready: finalManifest.m5.ready, copied_resources: copyResults.map((item) => ({ resource_id: item.resource_id, files: item.file_count, bytes: item.bytes })), active_path_scan: safeScan.status, unresolved_canonical_path_refs: 0, smoke_residue_files: residueFiles.length, four_heads_exact: finalManifest.four_heads.exact_identity, branch_point_frozen: false, m7_started: false, evidence_hash: finalManifest.evidence_hash }, null, 2)}\n`);
