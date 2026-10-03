import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createM7PrecutoverTestStore, M7_TEST_STAGE, openM7PrecutoverTestStore } from "../src/memory/m7-test-store.mjs";
import { validateProductionImportEligibility } from "../src/memory/m6-runtime.mjs";

const manifest = (buildId = "m7.build.synthetic.001") => ({
  build_id: buildId, test_only: true, test_stage: M7_TEST_STAGE, branch_point_frozen: false, m7_started: false,
  versions: { m1: "v1", m2: "v1", m3: "v1", m4: "v1", m5: "test-v1" },
  source_identities: { archive: ["chat", "codex"], diary_inventory: "fixture" },
  build_basis: { working_commit: "fixture", store_head: "fixture-head" },
});

test("M7 pre-cutover store is an owned isolated child with build identity only", async () => {
  const allowed = await mkdtemp(path.join(os.tmpdir(), "nightg-m7-")), root = path.join(allowed, "build-001");
  try {
    const created = await createM7PrecutoverTestStore({ allowedRoot: allowed, testRoot: root, buildManifest: manifest() });
    assert.equal(created.manifest.test_only, true); assert.equal(created.manifest.test_stage, M7_TEST_STAGE); assert.equal(Object.hasOwn(created.manifest, "run_id"), false); assert.equal(Object.hasOwn(created.manifest, "snapshot_id"), false);
    assert.equal((await openM7PrecutoverTestStore({ allowedRoot: allowed, testRoot: root })).memory_root, path.join(root, "runtime", "memory"));
    await assert.rejects(() => createM7PrecutoverTestStore({ allowedRoot: allowed, testRoot: path.join(allowed, "bad-run"), buildManifest: { ...manifest("m7.build.synthetic.002"), run_id: "not-allowed" } }), /must not contain run_id/);
    await assert.rejects(() => createM7PrecutoverTestStore({ allowedRoot: allowed, testRoot: path.join(allowed, "bad-stage"), buildManifest: { ...manifest("m7.build.synthetic.003"), test_stage: "M7" } }), /exact test provenance/);
  } finally { await rm(allowed, { recursive: true, force: true }); }
});

test("M7 test ownership fails closed on tamper and production guard rejects its provenance", async () => {
  const allowed = await mkdtemp(path.join(os.tmpdir(), "nightg-m7-")), root = path.join(allowed, "build-guard");
  try {
    await createM7PrecutoverTestStore({ allowedRoot: allowed, testRoot: root, buildManifest: manifest("m7.build.synthetic.guard") });
    const file = path.join(root, "build-manifest.json"), stored = JSON.parse(await readFile(file, "utf8")); stored.build_basis.store_head = "tampered"; await writeFile(file, JSON.stringify(stored), "utf8");
    await assert.rejects(() => openM7PrecutoverTestStore({ allowedRoot: allowed, testRoot: root }), /integrity/);
    assert.throws(() => validateProductionImportEligibility({ test_only: true, lineage: { stage: "m7" } }, { trustedProductionRoots: [allowed] }), /rejects test_only/);
  } finally { await rm(allowed, { recursive: true, force: true }); }
});

test("M7 test root rejects an existing path and paths outside its allowed root", async () => {
  const allowed = await mkdtemp(path.join(os.tmpdir(), "nightg-m7-")), outside = await mkdtemp(path.join(os.tmpdir(), "nightg-m7-out-"));
  try {
    await assert.rejects(() => createM7PrecutoverTestStore({ allowedRoot: allowed, testRoot: outside, buildManifest: manifest("m7.build.synthetic.outside") }), /dedicated child/);
    await assert.rejects(() => createM7PrecutoverTestStore({ allowedRoot: allowed, testRoot: allowed, buildManifest: manifest("m7.build.synthetic.same") }), /dedicated child/);
  } finally { await rm(allowed, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});
