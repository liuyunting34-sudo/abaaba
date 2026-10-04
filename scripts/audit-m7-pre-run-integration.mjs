import { createHash } from "node:crypto";
import { access, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validateProductionImportEligibility } from "../src/memory/m6-runtime.mjs";
import { openM7PrecutoverTestStore } from "../src/memory/m7-test-store.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const local = (...parts) => path.join(repo, ".local", "m7-precutover", ...parts);
const docs = (...parts) => path.join(repo, "docs", "memory", ...parts);
const bundleId = "m7.bundle.20261004.pre-freeze.001";
const buildId = "m7.build.20261003.first.005";
const bundleRoot = local("runtime-bundles", bundleId);
const runtimeRoot = path.join(bundleRoot, "runtime");
const controlRoot = path.join(bundleRoot, "control");
const allowedTestStoreRoot = local("test-stores");
const testStoreRoot = path.join(allowedTestStoreRoot, buildId);
const sharedV04Code = "C:\\Users\\86130\\plugins\\v04-continuity";
const output = docs("M7_pre_run_full_integration_audit_20261004.json");

const findings = [];
const checks = [];
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const inside = (parent, child) => { const relative = path.relative(parent, child); return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative)); };
const json = async (file) => JSON.parse(await readFile(file, "utf8"));
const exists = async (file) => { try { await access(file); return true; } catch { return false; } };
const record = (area, id, condition, evidence, impact = "") => {
  const status = condition ? "PASS" : "FINDING";
  checks.push({ area, id, status, evidence });
  if (!condition) findings.push({ id, area, impact, evidence });
};
const pluginState = (config, name) => {
  const match = config.match(new RegExp(`\\[plugins\\."${name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}"\\]\\s*enabled\\s*=\\s*(true|false)`, "iu"));
  return match ? match[1].toLowerCase() === "true" : null;
};

const runtimePhysical = await realpath(runtimeRoot);
const controlPhysical = await realpath(controlRoot);
const bundleOwner = await json(path.join(controlRoot, "owner.json"));
const resourceReport = await json(docs("M7_resource_path_inventory_and_bundle_readiness_20261004.json"));
const config = await readFile(path.join(runtimeRoot, "workspace", ".codex", "config.toml"), "utf8");
const hooks = await json(path.join(runtimeRoot, "workspace", ".codex", "hooks.json"));
const profileRoot = path.join(runtimeRoot, "state", "tools", "v04-profile");
const profile = await json(path.join(profileRoot, "profile.json"));
const pluginRoot = path.join(runtimeRoot, "workspace", "plugins", "v04-continuity-a");
const pluginManifest = await json(path.join(pluginRoot, "plugin.json"));
const pluginMcp = await json(path.join(pluginRoot, "mcp.json"));
const readiness = await json(docs("M7_pre_cutover_core_test_store_readiness_20261003.json"));
const foreground = await json(docs("M7_pre_run_foreground_first_create_canary_20261003.json"));
const challenge = await json(docs("M7_M5_controlled_challenge_fixture_manifest_20261004.json"));

record("runtime_identity", "M7-AUDIT-A01", bundleOwner.test_only === true && bundleOwner.branch_point_frozen === false && bundleOwner.m7_started === false, "runtime owner remains pre-freeze/test-only and M7 is not started", "runtime identity could be mistaken for an active M7 life");
record("runtime_identity", "M7-AUDIT-A02", !inside(runtimePhysical, controlPhysical) && !(await exists(path.join(runtimeRoot, "engineering"))), "control plane is physically outside runtime and runtime has no engineering directory", "private control metadata could become model-visible");
record("runtime_identity", "M7-AUDIT-A03", resourceReport.static_path_scan?.status === "PASS" && resourceReport.static_path_scan?.scanned_file_count === 19 && resourceReport.static_path_scan?.unresolved_canonical_path_refs === 0, "19 runtime-visible/consumed files have zero unresolved canonical path references", "runtime guidance or bindings could navigate into canonical data");
record("runtime_identity", "M7-AUDIT-A04", /use_memories\s*=\s*false/iu.test(config) && /generate_memories\s*=\s*false/iu.test(config), "derived project explicitly disables official Memory read and generation", "official Memory could silently mix with the isolated system");
record("runtime_identity", "M7-AUDIT-A05", pluginState(config, "nightg-gemini-media@personal") === false && pluginState(config, "nightg-coreading@personal") === false && pluginState(config, "v04-continuity@personal") === false && pluginState(config, "v04-continuity-a@continuity-a-local") === true, "canonical Gemini media, co-reading, and V0.4 are disabled; Continuity A alone is enabled", "a personal plugin could reconnect canonical mutable state");

const runtimePaths = [profile.project_dir, profile.library_dir, profile.continuity_review?.archive_dir].map((value) => path.resolve(value));
record("tool_boundary", "M7-AUDIT-C01", runtimePaths.every((value) => inside(runtimePhysical, value)) && profile.continuity_review?.session_id === "__SESSION_ID_REQUIRED__", "profile project/library/archive are runtime-local and session binding is still required", "Continuity A could read or write canonical records");
const mcpNames = ["formal-records", "inner-reading", "ordinary-navigation"];
record("tool_boundary", "M7-AUDIT-C02", pluginManifest.name === "v04-continuity-a" && mcpNames.every((name) => pluginMcp[name]?.env?.V04_PROFILE_DIR === profileRoot) && Object.keys(pluginMcp).length === 3, "portable Continuity A exposes exactly three groups bound to one run-local profile", "a capability group could inherit the canonical profile");
record("tool_boundary", "M7-AUDIT-C03", hooks.enabled === false && hooks.enable_after_session_binding === true && JSON.stringify(hooks).includes("__SESSION_ID_REQUIRED__") && !JSON.stringify(hooks).includes("nightg-main"), "co-reading hook remains disabled and has no canonical profile fallback", "a disabled capability could still start against canonical state");
const nodeProfileLoader = await readFile(path.join(sharedV04Code, "mcp", "runtime_profile", "runtime_config.mjs"), "utf8");
const pythonProfileLoader = await readFile(path.join(sharedV04Code, "mcp", "runtime_profile", "profile_layout.py"), "utf8");
record("tool_boundary", "M7-AUDIT-C04", nodeProfileLoader.includes("if (!configured)") && nodeProfileLoader.includes("throw configurationError()") && pythonProfileLoader.includes('raise ProfileError("缺少 V04_PROFILE_DIR。")'), "shared V0.4 code fails closed when V04_PROFILE_DIR is absent", "shared code could fall back to home/cwd/canonical data");
const priorProfile = process.env.V04_PROFILE_DIR;
process.env.V04_PROFILE_DIR = profileRoot;
const { loadRuntimeProfile } = await import(`${pathToFileURL(path.join(sharedV04Code, "mcp", "runtime_profile", "runtime_config.mjs")).href}?audit=${Date.now()}`);
const loadedProfile = loadRuntimeProfile();
if (priorProfile === undefined) delete process.env.V04_PROFILE_DIR; else process.env.V04_PROFILE_DIR = priorProfile;
record("tool_boundary", "M7-AUDIT-C05", loadedProfile.profileDir === await realpath(profileRoot), "shared executable code loads the run-local profile in the real environment", "static MCP configuration might not be honored by the executable");

const openedStore = await openM7PrecutoverTestStore({ allowedRoot: allowedTestStoreRoot, testRoot: testStoreRoot });
record("memory_chain", "M7-AUDIT-B01", openedStore.manifest.build_id === buildId && openedStore.manifest.test_only === true && openedStore.manifest.test_stage === "M7_PRECUTOVER_TEST_STORE" && openedStore.manifest.branch_point_frozen === false && openedStore.manifest.m7_started === false, "test-store ownership, integrity, physical root, and test provenance re-open successfully", "the staged memory store could be unowned, tampered, or mistaken for production");
record("memory_chain", "M7-AUDIT-B02", readiness.build_complete === true && readiness.blockers?.length === 0 && readiness.archive?.every((source) => source.status === "SEALED" && Object.values(source.coverage).every((count) => count === 0)), "Chat and Codex archives are SEALED with complete non-overlapping coverage", "Archive R1/R3 could use incomplete or candidate-only boundaries");
record("memory_chain", "M7-AUDIT-B03", readiness.diary?.logical_source_count === 69 && readiness.diary?.current_first_level_unit_count === 91 && readiness.diary?.active_segmentation_binding_count === 69 && readiness.diary?.invalid_current_binding_count === 0 && readiness.diary?.changed_source?.current_revision === 2, "Diary has 69 active sources, 91 current units, valid bindings, and revision 2 selected", "Diary retrieval could route to stale or invalid spans");
record("memory_chain", "M7-AUDIT-B04", readiness.current_state_layers?.agents?.object_id === "agents.nightg.current" && readiness.current_state_layers?.persona?.version_count === 2 && readiness.current_state_layers?.foreground?.state === "NOT_INSTANTIATED" && readiness.current_state_layers?.foreground?.new_thread === "NO_INJECTION" && readiness.current_state_layers?.foreground?.post_compaction === "NO_INJECTION", "AGENTS/persona identity is staged and absent foreground does not inject", "current-state identity could be fabricated or stale");
record("memory_chain", "M7-AUDIT-B05", Object.values(readiness.smoke ?? {}).every((value) => value === "PASS"), "existing store smoke passes R0, Archive R1/R3, Diary R2/R3, current revision, active bindings, and production guard", "one of the accepted memory routes could be disconnected");
record("memory_chain", "M7-AUDIT-B06", foreground.test_only === true && foreground.content_retained === false && foreground.canary_root_removed === true && foreground.checks?.absent_no_injection === true && foreground.checks?.first_create === true && foreground.checks?.permission_negatives === true, "foreground first-create transition and cleanup evidence remain complete", "foreground could create a placeholder, bypass authority, or retain canary content");
record("memory_chain", "M7-AUDIT-B07", challenge.test_only === true && challenge.automatic_m5 === false && challenge.private_delivery_performed === false && challenge.challenge_count === 3 && challenge.checks?.actual_challenge_started === false && challenge.checks?.strict_test_context_admission_tested === true, "automatic M5 is off; three controlled challenges are ready but never delivered", "incidental memory could run before the controlled test or leak into normal turns");

let productionRejected = false;
try {
  validateProductionImportEligibility({ test_only: true, lineage: { stage: "m7", test_only: true } }, { trustedProductionRoots: [repo] });
} catch (error) {
  productionRejected = /rejects test_only|rejects M6\/M7/iu.test(error.message);
}
record("lifecycle_audit", "M7-AUDIT-D01", productionRejected, "production import actively rejects M7 test provenance", "test-life content could enter canonical production state");
record("lifecycle_audit", "M7-AUDIT-D02", inside(await realpath(allowedTestStoreRoot), await realpath(testStoreRoot)) && openedStore.manifest.root_identity === readiness.root_identity, "destruction scope is an owned dedicated test-store child with matching identity", "cleanup could escape into canonical storage");
record("lifecycle_audit", "M7-AUDIT-D03", foreground.content_retained === false && foreground.canary_root_removed === true && readiness.current_state_layers?.lifecycle?.corrected === 0 && readiness.current_state_layers?.lifecycle?.suppressed === 0 && readiness.current_state_layers?.lifecycle?.deleted === 0, "canary cleanup retained no content and current test-store lifecycle has no hidden mutations", "prior test actions could contaminate the next branch");
record("lifecycle_audit", "M7-AUDIT-D04", resourceReport.control_plane?.physically_outside_runtime_root === true && resourceReport.control_plane?.owner_metadata_inside_runtime === false && resourceReport.control_plane?.private_source_paths_inside_runtime === false, "audit/control metadata and private source paths remain outside the model runtime", "engineering evidence could enter NightG context");

const result = {
  schema_version: "m7-pre-run-full-integration-audit-v1",
  status: findings.length ? "FINDINGS" : "PASS",
  bundle_id: bundleId,
  build_id: buildId,
  audit_scope: ["runtime_identity_and_isolation", "memory_chain", "tool_boundary", "lifecycle_and_audit"],
  checks,
  findings,
  summary: {
    check_count: checks.length,
    pass_count: checks.filter((item) => item.status === "PASS").length,
    finding_count: findings.length,
    known_tool_binding_blockers: 0,
    final_snapshot_copied: false,
    branch_point_frozen: false,
    m7_started: false,
    controlled_challenge_delivered: false,
  },
  deferred_live_smoke: {
    status: "REQUIRED_AFTER_AUDIT_BEFORE_FINAL_CATCH_UP",
    purpose: "trusted blank-chat discovery and one run-local tmp write/read/delete",
    carries_m7_life_content: false,
  },
  evidence: {
    resource_report_sha256: sha256(await readFile(docs("M7_resource_path_inventory_and_bundle_readiness_20261004.json"))),
    core_readiness_sha256: sha256(await readFile(docs("M7_pre_cutover_core_test_store_readiness_20261003.json"))),
    foreground_evidence_sha256: sha256(await readFile(docs("M7_pre_run_foreground_first_create_canary_20261003.json"))),
    controlled_challenge_manifest_sha256: sha256(await readFile(docs("M7_M5_controlled_challenge_fixture_manifest_20261004.json"))),
  },
  contains_private_body: false,
  contains_absolute_source_paths: false,
};

await import("node:fs/promises").then(({ writeFile }) => writeFile(output, `${JSON.stringify(result, null, 2)}\n`, "utf8"));
console.log(JSON.stringify({ status: result.status, checks: result.summary.check_count, findings: result.summary.finding_count, output: path.relative(repo, output) }, null, 2));
if (findings.length) process.exitCode = 2;
