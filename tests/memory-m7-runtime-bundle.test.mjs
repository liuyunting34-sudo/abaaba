import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createM7RuntimeBundleSkeleton, defineM7PathMap, defineM7ResourceInventory, M7_REQUIRED_PATHS, repoSafeM7ResourceInventory, scanM7RuntimePathReferences, validateM7ProjectPluginIsolation } from "../src/memory/m7-runtime-bundle.mjs";

const PATHS = Object.fromEntries(M7_REQUIRED_PATHS.map((key) => [key, ({ runtime_root: ".", workspace_root: "workspace", data_root: "data", agents_current: "workspace/AGENTS.md", agents_history: "workspace/resources/agents/history", persona_current: "workspace/resources/persona/current.md", persona_history: "workspace/resources/persona/history", foreground_current: "data/foreground/current.json", foreground_history: "data/foreground/history", diary_root: "data/diary", ledger_root: "data/ledger/current.md", memory_root: "data/memory", dropbox_root: "data/dropbox", dropbox_inbox: "data/dropbox/inbox", dropbox_outbox: "data/dropbox/outbox", dropbox_work: "data/dropbox/work", dropbox_cache: "data/dropbox/cache", tool_state_root: "state/tools", tmp_root: "tmp", log_root: "logs" })[key]]));
const INVENTORY = { resources: [
  { resource_id: "nightg/readme", classification: "M7_LOCAL_READONLY_COPY", source_path: "C:\\canonical\\README.md", bundle_target: "workspace/README.md" },
  { resource_id: "nightg/dropbox", classification: "M7_LOCAL_MUTABLE", source_path: "C:\\canonical\\dropbox", bundle_target: "data/dropbox" },
  { resource_id: "api/gemini", classification: "EXTERNAL_LIVE_CAPABILITY" },
], navigation_edges: [
  { from: "nightg/readme", to: "nightg/dropbox", disposition: "REWRITE_TO_LOGICAL_RESOURCE" },
  { from: "nightg/readme", to: "api/gemini", disposition: "EXTERNAL_CAPABILITY" },
] };

test("M7 runtime path map is exact, relative, and fail-closed", () => {
  const map = defineM7PathMap({ paths: PATHS }); assert.equal(map.fallback, "NONE_FAIL_CLOSED");
  assert.throws(() => defineM7PathMap({ paths: { ...PATHS, memory_root: "C:\\canonical\\memory" } }), /runtime-relative/);
  assert.throws(() => defineM7PathMap({ paths: { ...PATHS, memory_root: "..\\canonical" } }), /escapes/);
  const { log_root: _removed, ...missing } = PATHS; assert.throws(() => defineM7PathMap({ paths: missing }), /exact required/);
});

test("M7 resource inventory closes navigation and repo-safe form removes source paths", () => {
  const inventory = defineM7ResourceInventory(INVENTORY); assert.equal(inventory.closure_complete, true);
  const safe = repoSafeM7ResourceInventory(INVENTORY); assert.equal(safe.contains_absolute_source_paths, false); assert.doesNotMatch(JSON.stringify(safe), /C:\\\\canonical/);
  assert.throws(() => defineM7ResourceInventory({ ...INVENTORY, navigation_edges: [{ from: "nightg/readme", to: "unknown", disposition: "MAP_TO_M7" }] }), /unknown resource/);
});

test("M7 bundle skeleton owns isolated roots without copying canonical content", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "m7-runtime-bundle-"));
  try {
    const allowed = path.join(temporary, "bundles"); await mkdir(allowed);
    const root = path.join(allowed, "bundle-001"), result = await createM7RuntimeBundleSkeleton({ allowedRoot: allowed, bundleRoot: root, bundleId: "bundle-001", pathMap: { paths: PATHS }, resourceInventory: INVENTORY });
    assert.equal(result.source_copy_performed, false); assert.equal(result.branch_point_frozen, false); assert.equal(result.m7_started, false);
    assert.equal(JSON.parse(await readFile(path.join(root, "control", "owner.json"), "utf8")).test_only, true);
    assert.equal(JSON.parse(await readFile(path.join(root, "runtime", "resource-map.json"), "utf8")).fallback, "NONE_FAIL_CLOSED");
    assert.deepEqual((await readdir(path.join(root, "runtime"))).includes("control"), false);
    assert.doesNotMatch(await readFile(path.join(root, "runtime", "resource-map.json"), "utf8"), /source_path|test_only|M7_PRE_FREEZE/);
    await assert.rejects(() => createM7RuntimeBundleSkeleton({ allowedRoot: allowed, bundleRoot: root, bundleId: "bundle-001", pathMap: { paths: PATHS }, resourceInventory: INVENTORY }), /already exists/);
    await assert.rejects(() => createM7RuntimeBundleSkeleton({ allowedRoot: allowed, bundleRoot: path.join(temporary, "outside"), bundleId: "bad", pathMap: { paths: PATHS }, resourceInventory: INVENTORY }), /dedicated child/);
  } finally { await rm(temporary, { recursive: true, force: true }); }
});

test("M7 static path scan resolves runtime and shared code but blocks canonical and fallback paths", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "m7-path-scan-"));
  try {
    const runtime = path.join(temporary, "runtime"), shared = path.join(temporary, "shared"), canonical = path.join(temporary, "canonical"); await mkdir(runtime); await mkdir(shared); await mkdir(canonical);
    const good = path.join(runtime, "good.json"), bad = path.join(runtime, "bad.md");
    await writeFile(good, JSON.stringify({ local: path.join(runtime, "data"), code: path.join(shared, "tool.mjs") }));
    await writeFile(bad, `canonical=${path.join(canonical, "records")}\nfallback=home\n`);
    const pass = await scanM7RuntimePathReferences({ files: [good], canonicalRoots: [canonical], runtimeRoot: runtime, sharedImmutableRoots: [shared] });
    assert.equal(pass.status, "PASS"); assert.deepEqual(new Set(pass.hits.map((item) => item.disposition)), new Set(["REWRITE_TO_M7", "SHARED_IMMUTABLE_ALLOWLIST"]));
    const blocked = await scanM7RuntimePathReferences({ files: [bad], canonicalRoots: [canonical], runtimeRoot: runtime, sharedImmutableRoots: [shared] });
    assert.equal(blocked.status, "BLOCKED"); assert.equal(blocked.unresolved_canonical_path_refs, 2);
  } finally { await rm(temporary, { recursive: true, force: true }); }
});

test("M7 project disables canonical plugins and binds neutral Continuity A to its local profile", () => {
  const runtime = path.resolve("C:/fixture/continuity-a"), profile = path.join(runtime, "state/tools/v04-profile");
  const configText = `[plugins."nightg-gemini-media@personal"]\nenabled = false\n[plugins."v04-continuity@personal"]\nenabled = false\n[plugins."nightg-coreading@personal"]\nenabled = false\n[plugins."v04-continuity-a@continuity-a-local"]\nenabled = true\n`;
  const marketplace = { name: "continuity-a-local", plugins: [{ name: "v04-continuity-a", source: { source: "local", path: "./plugins/v04-continuity-a" }, policy: { installation: "INSTALLED_BY_DEFAULT" } }] };
  const pluginManifest = { name: "v04-continuity-a", interface: { displayName: "V0.4 Continuity A" } };
  const pluginMcp = Object.fromEntries(["formal-records", "inner-reading", "ordinary-navigation"].map((name) => [name, { env: { V04_PROFILE_DIR: profile, ...(name === "ordinary-navigation" ? { M7_MEMORY_ROOT: path.join(runtime, "data/memory"), M7_ARCHIVE_ADAPTER_MODULE: path.join(runtime, "state/tools/memory-runtime/m7-live-recall.mjs") } : {}) } }]));
  const result = validateM7ProjectPluginIsolation({ configText, marketplace, pluginManifest, pluginMcp, profileRoot: profile, runtimeRoot: runtime });
  assert.equal(result.gemini_media_enabled, false); assert.equal(result.canonical_v04_enabled, false); assert.equal(result.canonical_coreading_enabled, false); assert.equal(result.run_local_profile_bound, true);
  assert.equal(result.run_local_archive_bound, true); assert.equal(result.canonical_fallback_count, 0);
  assert.throws(() => validateM7ProjectPluginIsolation({ configText: configText.replace("v04-continuity@personal\"]\nenabled = false", "v04-continuity@personal\"]\nenabled = true"), marketplace, pluginManifest, pluginMcp, profileRoot: profile, runtimeRoot: runtime }), /plugin state/);
});
