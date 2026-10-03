import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { inventoryM7CurrentState, runForegroundFirstCreateCanary, stageM7CurrentState } from "../src/memory/m7-current-state.mjs";

const exists = async (file) => stat(file).then(() => true, (error) => error.code === "ENOENT" ? false : Promise.reject(error));

test("M7 current-state inventory stages AGENTS and persona while preserving absent foreground", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-m7-current-"));
  try {
    const project = path.join(root, "nightg"), library = path.join(root, "library"), persona = path.join(library, "09_AI自我记录", "人格自述"), versions = path.join(persona, "版本"), testRoot = path.join(root, "test-store");
    await mkdir(project, { recursive: true }); await mkdir(versions, { recursive: true }); await mkdir(testRoot, { recursive: true });
    await writeFile(path.join(project, "AGENTS.md"), "当前规则", "utf8");
    await writeFile(path.join(versions, "人格自述_v1.md"), "旧版", "utf8"); await writeFile(path.join(versions, "人格自述_v2.md"), "当前版", "utf8");
    await writeFile(path.join(persona, "当前人格自述.json"), JSON.stringify({ current: { version: 2, path: "09_AI自我记录/人格自述/版本/人格自述_v2.md" } }), "utf8");
    const inventory = await inventoryM7CurrentState({ nightgProjectRoot: project, personaLibraryRoot: library, foregroundEntrypoints: [path.join(library, "09_AI自我记录", "眼前页"), path.join(project, "NightG记忆库", "眼前页")] });
    assert.equal(inventory.agents.current.state, "CURRENT_PRESENT"); assert.equal(inventory.persona.versions.length, 2); assert.equal(inventory.foreground.state, "NOT_INSTANTIATED");
    const store = await M1MemoryStore.create({ allowedRoot: testRoot, dataRoot: path.join(testRoot, "memory") });
    const staged = await stageM7CurrentState({ store, testRoot, inventory, buildId: "m7.build.fixture.001" });
    assert.equal(staged.foreground.new_thread, "NO_INJECTION"); assert.equal(staged.persona.historical_version_count, 1); assert.equal((await store.readCanonical("agents.nightg.current")).payload.content, "当前规则");
    assert.equal(await readFile(path.join(testRoot, "runtime", "current-state", "persona", "人格自述_v2.md"), "utf8"), "当前版");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("M7 foreground first-create canary covers transitions, authority and complete cleanup", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-m7-foreground-"));
  try {
    const canaryRoot = path.join(root, "canary");
    const evidence = await runForegroundFirstCreateCanary({ canaryRoot });
    assert.equal(evidence.canary_root_removed, true); assert.equal(evidence.content_retained, false); assert.equal(evidence.checks.permission_negatives, true); assert.equal(evidence.checks.active_empty, "NOT_SUPPORTED_BY_CURRENT_CONTRACT"); assert.equal(await exists(canaryRoot), false);
  } finally { await rm(root, { recursive: true, force: true }); }
});
