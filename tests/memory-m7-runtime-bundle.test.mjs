import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createM7RuntimeBundleSkeleton, defineM7PathMap, defineM7ResourceInventory, M7_REQUIRED_PATHS, repoSafeM7ResourceInventory } from "../src/memory/m7-runtime-bundle.mjs";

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
    assert.equal(JSON.parse(await readFile(path.join(root, "engineering", "owner.json"), "utf8")).test_only, true);
    await assert.rejects(() => createM7RuntimeBundleSkeleton({ allowedRoot: allowed, bundleRoot: root, bundleId: "bundle-001", pathMap: { paths: PATHS }, resourceInventory: INVENTORY }), /already exists/);
    await assert.rejects(() => createM7RuntimeBundleSkeleton({ allowedRoot: allowed, bundleRoot: path.join(temporary, "outside"), bundleId: "bad", pathMap: { paths: PATHS }, resourceInventory: INVENTORY }), /dedicated child/);
  } finally { await rm(temporary, { recursive: true, force: true }); }
});
