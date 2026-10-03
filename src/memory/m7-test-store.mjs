import { randomUUID } from "node:crypto";
import { mkdir, readFile, realpath, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { integrityHash } from "./contracts.mjs";
import { initMemoryDataRoot, resolveMemoryDataRoot } from "./data-root.mjs";

export const M7_TEST_STORE_SCHEMA = "m7-precutover-test-store-v1";
export const M7_TEST_STAGE = "M7_PRECUTOVER_TEST_STORE";

const fail = (message) => { throw new Error(message); };
const text = (value, label) => typeof value === "string" && value.trim() ? value : fail(`${label} is required`);
const object = (value, label) => value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`);
const inside = (parent, child) => { const relative = path.relative(parent, child); return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative)); };
const exists = async (target) => { try { await stat(target); return true; } catch (error) { if (error.code === "ENOENT") return false; throw error; } };
async function atomicJson(file, value) { await mkdir(path.dirname(file), { recursive: true }); const temp = `${file}.${process.pid}.${randomUUID()}.tmp`; await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" }); await rename(temp, file); }

function normalizeManifest(input, testRoot) {
  const value = object(input, "M7 test-store build manifest");
  if (value.test_only !== true || value.test_stage !== M7_TEST_STAGE) fail("M7 test-store manifest requires exact test provenance");
  if (value.branch_point_frozen !== false || value.m7_started !== false) fail("M7 first build cannot freeze a branch point or start M7");
  for (const forbidden of ["run_id", "snapshot_id", "snapshot_cutoff"]) if (Object.hasOwn(value, forbidden)) fail(`M7 first build must not contain ${forbidden}`);
  const versions = object(value.versions, "M7 build versions"), sourceIdentities = object(value.source_identities, "M7 source identities"), buildBasis = object(value.build_basis, "M7 build basis");
  if (!Object.keys(versions).length || !Object.keys(sourceIdentities).length || !Object.keys(buildBasis).length) fail("M7 build manifest requires versions, source identities, and build basis");
  return { ...structuredClone(value), schema: M7_TEST_STORE_SCHEMA, build_id: text(value.build_id, "M7 build ID"), test_only: true, test_stage: M7_TEST_STAGE, test_root: path.resolve(testRoot), branch_point_frozen: false, m7_started: false, versions, source_identities: sourceIdentities, build_basis: buildBasis };
}

function rootIdentity(manifest) { return integrityHash({ schema: manifest.schema, build_id: manifest.build_id, test_stage: manifest.test_stage, test_root: manifest.test_root }); }
function paths(testRoot) { return { owner: path.join(testRoot, ".m7-test-store-owner.json"), manifest: path.join(testRoot, "build-manifest.json"), memory: path.join(testRoot, "runtime", "memory") }; }

async function assertPhysicalRoot(allowedRoot, testRoot) {
  resolveMemoryDataRoot({ allowedRoot, dataRoot: testRoot });
  const physicalAllowed = await realpath(allowedRoot), physicalTest = await realpath(testRoot);
  if (!inside(physicalAllowed, physicalTest)) fail("M7 test root escapes the allowed root through a link");
}

export async function createM7PrecutoverTestStore({ allowedRoot, testRoot, buildManifest }) {
  const allowed = path.resolve(text(allowedRoot, "M7 allowed root")), root = path.resolve(text(testRoot, "M7 test root"));
  if (!inside(allowed, root) || allowed === root) fail("M7 test root must be a dedicated child of the allowed root");
  if (await exists(root)) fail("M7 test root already exists");
  const manifest = normalizeManifest(buildManifest, root), targetPaths = paths(root);
  await initMemoryDataRoot({ allowedRoot: allowed, dataRoot: targetPaths.memory });
  await assertPhysicalRoot(allowed, root);
  const owner = { schema: M7_TEST_STORE_SCHEMA, build_id: manifest.build_id, test_only: true, test_stage: M7_TEST_STAGE, root_identity: rootIdentity(manifest) };
  const storedManifest = { ...manifest, root_identity: owner.root_identity, manifest_integrity: integrityHash(manifest) };
  await atomicJson(targetPaths.owner, owner); await atomicJson(targetPaths.manifest, storedManifest);
  return { allowed_root: allowed, test_root: root, memory_root: targetPaths.memory, manifest: structuredClone(storedManifest) };
}

export async function openM7PrecutoverTestStore({ allowedRoot, testRoot }) {
  const allowed = path.resolve(text(allowedRoot, "M7 allowed root")), root = path.resolve(text(testRoot, "M7 test root")), targetPaths = paths(root);
  await assertPhysicalRoot(allowed, root);
  const owner = JSON.parse(await readFile(targetPaths.owner, "utf8")), stored = JSON.parse(await readFile(targetPaths.manifest, "utf8"));
  const { root_identity: _storedIdentity, manifest_integrity: storedIntegrity, ...manifestInput } = stored, manifest = normalizeManifest(manifestInput, root), identity = rootIdentity(manifest);
  if (storedIntegrity !== integrityHash(manifest) || stored.root_identity !== identity) fail("M7 build manifest integrity failed");
  if (owner.schema !== M7_TEST_STORE_SCHEMA || owner.test_only !== true || owner.test_stage !== M7_TEST_STAGE || owner.build_id !== manifest.build_id || owner.root_identity !== identity) fail("M7 test root ownership is invalid");
  return { allowed_root: allowed, test_root: root, memory_root: targetPaths.memory, manifest: structuredClone(stored) };
}
