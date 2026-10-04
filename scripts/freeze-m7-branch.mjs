import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, realpath, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { inventoryM7CurrentState } from "../src/memory/m7-current-state.mjs";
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
const FINAL_BUILD = "m7.build.20261004.final.001";
const STORE_ROOT = local("m7-precutover", "test-stores", FINAL_BUILD);
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const exists = async (target) => stat(target).then(() => true, (error) => error.code === "ENOENT" ? false : Promise.reject(error));

async function writeJsonAtomic(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${process.pid}`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, file);
}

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
  return out.sort((left, right) => path.relative(root, left).localeCompare(path.relative(root, right)));
}

async function directoryIdentity(root) {
  const files = await filesUnder(root), entries = [], hash = createHash("sha256");
  let bytes = 0;
  for (const file of files) {
    const raw = await readFile(file), relative = path.relative(root, file).replaceAll("\\", "/"), fileHash = sha256(raw);
    bytes += raw.byteLength;
    entries.push({ relative_path: relative, bytes: raw.byteLength, sha256: fileHash });
    hash.update(`${relative}\0${raw.byteLength}\0${fileHash}\n`);
  }
  return { file_count: files.length, bytes, tree_sha256: hash.digest("hex"), entries_hash: integrityHash(entries) };
}

function withoutEvidenceHash(value) {
  const copy = structuredClone(value);
  delete copy.evidence_hash;
  return copy;
}

const packagingFile = docs("M7_final_pre_freeze_packaging_manifest_20261004.json");
const readinessFile = docs("M7_final_pre_freeze_store_readiness_20261004.json");
const bindingFile = docs("M7_M5_controlled_challenge_final_store_binding_20261004.json");
const packaging = await readJson(packagingFile);
const readiness = await readJson(readinessFile);
const binding = await readJson(bindingFile);
const privatePackaging = await readJson(path.join(CONTROL_ROOT, "final-pre-freeze-packaging-private.json"));
const ownerBefore = await readJson(path.join(CONTROL_ROOT, "owner.json"));
const diaryIngress = await readJson(local("diary-real-prep", "repo-safe-ingress-manifest.json"));
const chatState = await readJson(local("m2-provisional", "sources", "nightg-chat-era-visible-v2", "m2-provisional", "state.json"));
const codexStateFile = local("m2-provisional", "sources", "nightg-codex-era-visible-v1", "m2-provisional", "state.json");
const codexState = await readJson(codexStateFile);
const currentState = await inventoryM7CurrentState({
  nightgProjectRoot: NIGHTG,
  personaLibraryRoot: path.join(QICHI, "AI人格连续系统", "06_资料库"),
  foregroundEntrypoints: [path.join(NIGHTG, "NightG记忆库", "眼前页"), path.join(QICHI, "AI人格连续系统", "06_资料库", "09_AI自我记录", "眼前页")],
});
const openedStore = await openM7PrecutoverTestStore({ allowedRoot: path.dirname(STORE_ROOT), testRoot: STORE_ROOT });

assert(packaging.status === "PASS_STOP_FOR_SOL", "pre-freeze packaging is not accepted for freeze");
assert(integrityHash(withoutEvidenceHash(packaging)) === packaging.evidence_hash, "pre-freeze packaging evidence hash is invalid");
assert(integrityHash(withoutEvidenceHash(readiness)) === readiness.evidence_hash, "final store readiness evidence hash is invalid");
assert(integrityHash(withoutEvidenceHash(binding)) === binding.evidence_hash, "M5 binding evidence hash is invalid");
assert(privatePackaging.repo_safe_manifest_sha256 === sha256(await readFile(packagingFile)), "private/public packaging linkage is invalid");
assert(ownerBefore.branch_point_frozen === false && ownerBefore.m7_started === false, "control owner is not in pre-freeze state");
assert(openedStore.manifest.root_identity === packaging.final_store.root_identity && openedStore.manifest.build_id === FINAL_BUILD, "final store identity drifted");

const commonHead = packaging.four_heads.canonical_head;
const codexHeads = codexState.high_water;
const chatHead = chatState.high_water.processed;
const resourceChecks = [];
for (const expected of packaging.live_runtime.resources) {
  const mapping = privatePackaging.source_copy_map.find((item) => item.resource_id === expected.resource_id);
  assert(mapping, `private source mapping is missing for ${expected.resource_id}`);
  const source = await directoryIdentity(mapping.source), target = await directoryIdentity(mapping.target);
  const expectedIdentity = { file_count: expected.file_count, bytes: expected.bytes, tree_sha256: expected.tree_sha256, entries_hash: expected.entries_hash };
  resourceChecks.push({
    resource_id: expected.resource_id,
    target_relative_path: path.relative(LIVE_ROOT, mapping.target),
    current_identity: target,
    source_matches_packaging: same(source, expectedIdentity),
    target_matches_packaging: same(target, expectedIdentity),
    source_target_exact: same(source, target),
  });
}

const activeRelative = [
  "README.md", "AGENTS.md", ".codex/config.toml", ".codex/hooks.json", ".agents/plugins/marketplace.json", "resource-map.json",
  "resources/handoff/current.md", "resources/handoff/migration-v5.md", "resources/guidance/v04-capability-map.md", "resources/persona/current-manifest.json", "resources/persona/current.md",
  "plugins/v04-continuity-a/.codex-plugin/plugin.json", "plugins/v04-continuity-a/.mcp.json", "plugins/v04-continuity-a/skills/v04-continuity-workflows/SKILL.md", "plugins/v04-continuity-a/skills/v04-continuity-workflows/agents/openai.yaml",
  "state/tools/v04-profile/profile.json", "state/tools/v04-profile/config/capabilities.json", "state/tools/v04-profile/config/collections.json",
];
const activeFiles = activeRelative.map((relative) => path.join(LIVE_ROOT, relative));
assert((await Promise.all(activeFiles.map(exists))).every(Boolean), "active runtime input is incomplete");
const activeFileIdentities = [];
for (const file of activeFiles) {
  const raw = await readFile(file);
  activeFileIdentities.push({ relative_path: path.relative(LIVE_ROOT, file).replaceAll("\\", "/"), bytes: raw.byteLength, sha256: sha256(raw) });
}
const profile = await readJson(path.join(LIVE_ROOT, "state", "tools", "v04-profile", "profile.json"));
const pathScan = await scanM7RuntimePathReferences({ files: activeFiles, canonicalRoots: [NIGHTG, QICHI, V04_PROFILE], runtimeRoot: LIVE_ROOT, sharedImmutableRoots: [V04_CODE, COREADING_CODE, path.dirname(profile.runtime.node_exe), path.dirname(profile.runtime.python_exe)] });
const configText = await readFile(path.join(LIVE_ROOT, ".codex", "config.toml"), "utf8");
const pluginState = (name) => new RegExp(`\\[plugins\\.\"${name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}\"\\]\\s*enabled\\s*=\\s*(true|false)`, "iu").exec(configText)?.[1]?.toLowerCase() === "true";
const pluginAndMemory = {
  official_memory_read: /\[memories\][\s\S]*?use_memories\s*=\s*false/iu.test(configText) ? false : "UNKNOWN",
  official_memory_generation: /\[memories\][\s\S]*?generate_memories\s*=\s*false/iu.test(configText) ? false : "UNKNOWN",
  canonical_v04_enabled: pluginState("v04-continuity@personal"),
  canonical_coreading_enabled: pluginState("nightg-coreading@personal"),
  canonical_gemini_media_enabled: pluginState("nightg-gemini-media@personal"),
  continuity_a_enabled: pluginState("v04-continuity-a@continuity-a-local"),
};
const residueFiles = [...await filesUnder(path.join(LIVE_ROOT, ".m7-runtime", "tmp")), ...await filesUnder(path.join(LIVE_ROOT, "logs"))];

const checks = {
  codex_four_heads_exact: codexHeads.canonical === commonHead && codexHeads.extracted === commonHead && codexHeads.processed === commonHead && readiness.store_heads.archive.codex === commonHead,
  chat_head_unchanged: chatHead === packaging.four_heads.chat_store_head && readiness.store_heads.archive.chat === chatHead,
  diary_ingress_unchanged: diaryIngress.manifest_hash === packaging.diary_identities.diary_ingress_manifest_hash,
  diary_current_inventory_unchanged: readiness.store_heads.diary_current_inventory === packaging.diary_identities.diary_current_revision_inventory_hash,
  diary_shape_unchanged: readiness.diary.logical_source_count === packaging.diary_identities.logical_source_count && readiness.diary.current_first_level_unit_count === packaging.diary_identities.first_level_unit_count && readiness.diary.active_segmentation_binding_count === packaging.diary_identities.active_segmentation_binding_count && readiness.diary.canonical_revision_inventory.revision2_count === packaging.diary_identities.revision2_count,
  agents_current_unchanged: currentState.agents.current.sha256 === packaging.current_state.agents_sha256 && sha256(await readFile(path.join(LIVE_ROOT, "AGENTS.md"))) === packaging.current_state.agents_sha256,
  persona_current_unchanged: currentState.persona.current.sha256 === packaging.current_state.persona_current_sha256 && currentState.persona.versions.length === packaging.current_state.persona_version_count && sha256(await readFile(path.join(LIVE_ROOT, "resources", "persona", "current.md"))) === packaging.current_state.persona_current_sha256,
  foreground_not_instantiated: currentState.foreground.state === "NOT_INSTANTIATED" && readiness.store_heads.foreground === "NOT_INSTANTIATED",
  live_resources_exact: resourceChecks.every((item) => item.source_matches_packaging && item.target_matches_packaging && item.source_target_exact),
  active_path_scan_pass: pathScan.status === "PASS" && pathScan.unresolved_canonical_path_refs === 0 && pathScan.scanned_file_count === packaging.active_path_scan.scanned_file_count,
  active_plugin_config_unchanged: same(pluginAndMemory, packaging.plugin_and_memory_state),
  smoke_residue_absent: residueFiles.length === 0,
  m5_final_binding_valid: binding.status === "PASS" && binding.evidence_hash === packaging.m5.binding_evidence_hash && binding.checks.all_lineage_pass && binding.private_delivery_performed === false,
  m7_not_started: ownerBefore.m7_started === false && packaging.boundaries.m7_started === false,
  challenge_not_delivered: packaging.boundaries.m5_challenge_delivered === false && packaging.m5.delivered === 0,
};
assert(Object.values(checks).every(Boolean), `branch freeze precondition failed: ${Object.entries(checks).filter(([, value]) => !value).map(([key]) => key).join(", ")}`);

// Re-read the mutable heads immediately before signing. Any drift aborts without writing freeze state.
const codexFinal = await readJson(codexStateFile);
const chatFinal = await readJson(local("m2-provisional", "sources", "nightg-chat-era-visible-v2", "m2-provisional", "state.json"));
assert(same(codexFinal.high_water, codexHeads) && chatFinal.high_water.processed === chatHead, "source head drifted during freeze readout");

const frozenAt = new Date().toISOString();
const identitySeed = {
  schema_version: "m7-branch-freeze-identity-seed-v1",
  branch_point: commonHead,
  final_store_root_identity: packaging.final_store.root_identity,
  live_runtime_root_identity: packaging.live_runtime.root_identity,
  packaging_evidence_hash: packaging.evidence_hash,
  m5_binding_evidence_hash: binding.evidence_hash,
  active_files_identity: integrityHash(activeFileIdentities),
};
const snapshotId = `m7.snapshot.${integrityHash({ ...identitySeed, kind: "snapshot" }).slice(0, 32)}`;
const runId = `m7.run.${integrityHash({ ...identitySeed, kind: "run" }).slice(0, 32)}`;
const freezeManifest = {
  schema_version: "m7-branch-freeze-manifest-v1",
  generated_on: "2026-10-04",
  frozen_at: frozenAt,
  contains_private_body: false,
  status: "BRANCH_FROZEN_STOP_FOR_SOL",
  run_id: runId,
  snapshot_id: snapshotId,
  snapshot_cutoff: commonHead,
  branch_point: commonHead,
  source_inventory: {
    chat: { logical_source_id: "nightg-chat-era-visible-v2", head: chatHead, message_count: readiness.archive.find((item) => item.logical_source_id === "nightg-chat-era-visible-v2").message_count, package_count: readiness.archive.find((item) => item.logical_source_id === "nightg-chat-era-visible-v2").package_count },
    codex: { logical_source_id: "nightg-codex-era-visible-v1", head: commonHead, message_count: readiness.archive.find((item) => item.logical_source_id === "nightg-codex-era-visible-v1").message_count, package_count: readiness.archive.find((item) => item.logical_source_id === "nightg-codex-era-visible-v1").package_count },
    diary: packaging.diary_identities,
    current_state: packaging.current_state,
  },
  final_store: packaging.final_store,
  live_runtime: {
    bundle_id: packaging.live_runtime.bundle_id,
    root_identity: packaging.live_runtime.root_identity,
    path_map_schema: packaging.live_runtime.path_map_schema,
    resources: resourceChecks.map((item) => ({ resource_id: item.resource_id, target_relative_path: item.target_relative_path, ...item.current_identity })),
    active_file_count: activeFileIdentities.length,
    active_files_identity: identitySeed.active_files_identity,
  },
  versions: {
    ...packaging.versions,
    freeze_contract: "m7-branch-freeze-v1",
    runtime_path_map: packaging.live_runtime.path_map_schema,
    packaging_manifest_schema: packaging.schema_version,
    readiness_schema: readiness.schema_version,
  },
  evidence: {
    packaging_evidence_hash: packaging.evidence_hash,
    final_store_readiness_evidence_hash: readiness.evidence_hash,
    m5_final_store_binding_evidence_hash: binding.evidence_hash,
    active_path_scan_status: pathScan.status,
    active_path_unresolved_count: pathScan.unresolved_canonical_path_refs,
    plugin_and_memory_state: pluginAndMemory,
    smoke_residue_file_count: residueFiles.length,
    precondition_checks: checks,
  },
  boundaries: {
    branch_point_frozen: true,
    run_id_issued: true,
    snapshot_id_issued: true,
    m7_started: false,
    m5_challenge_delivered: false,
    formal_branch_thread_created: false,
    canonical_heartbeat_resumed: false,
    foreground_instantiated: false,
    m8_started: false,
    m9_started: false,
  },
};
freezeManifest.evidence_hash = integrityHash(freezeManifest);

const privateEvidence = {
  schema_version: "m7-branch-freeze-private-control-v1",
  frozen_at: frozenAt,
  run_id: runId,
  snapshot_id: snapshotId,
  snapshot_cutoff: commonHead,
  branch_point: commonHead,
  live_root: await realpath(LIVE_ROOT),
  control_root: await realpath(CONTROL_ROOT),
  source_store_root: await realpath(STORE_ROOT),
  source_copy_map: privatePackaging.source_copy_map,
  active_files: activeFileIdentities,
  repo_safe_manifest_sha256: null,
  branch_point_frozen: true,
  m7_started: false,
  m5_challenge_delivered: false,
};

const publicFile = docs("M7_branch_freeze_manifest_20261004.json");
await writeJsonAtomic(publicFile, freezeManifest);
privateEvidence.repo_safe_manifest_sha256 = sha256(await readFile(publicFile));
await writeJsonAtomic(path.join(CONTROL_ROOT, "branch-freeze-private.json"), privateEvidence);
await writeJsonAtomic(path.join(CONTROL_ROOT, "owner.json"), {
  ...ownerBefore,
  stage: "M7_BRANCH_FROZEN",
  branch_point_frozen: true,
  run_id: runId,
  snapshot_id: snapshotId,
  snapshot_cutoff: commonHead,
  branch_point: commonHead,
  m7_started: false,
  m5_challenge_delivered: false,
  freeze_manifest_sha256: privateEvidence.repo_safe_manifest_sha256,
});

process.stdout.write(`${JSON.stringify({ status: freezeManifest.status, run_id: runId, snapshot_id: snapshotId, snapshot_cutoff: commonHead, branch_point: commonHead, checks_passed: Object.keys(checks).length, resource_count: resourceChecks.length, active_file_count: activeFileIdentities.length, branch_point_frozen: true, m7_started: false, m5_challenge_delivered: false, evidence_hash: freezeManifest.evidence_hash }, null, 2)}\n`);
