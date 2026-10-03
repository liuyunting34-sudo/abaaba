import { randomUUID } from "node:crypto";
import { mkdir, realpath, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { integrityHash } from "./contracts.mjs";

export const M7_RESOURCE_INVENTORY_SCHEMA = "m7-runtime-resource-inventory-v1";
export const M7_PATH_MAP_SCHEMA = "nightg-runtime-path-map-v1";
export const M7_RUNTIME_BUNDLE_SCHEMA = "m7-isolated-runtime-bundle-v1";
export const M7_RESOURCE_CLASSES = Object.freeze([
  "M7_LOCAL_MUTABLE",
  "M7_LOCAL_READONLY_COPY",
  "SHARED_IMMUTABLE_CODE",
  "EXTERNAL_LIVE_CAPABILITY",
  "DISABLED_OR_TEST_OBJECT_ONLY",
]);
export const M7_REQUIRED_PATHS = Object.freeze([
  "runtime_root", "workspace_root", "data_root", "agents_current", "agents_history",
  "persona_current", "persona_history", "foreground_current", "foreground_history",
  "diary_root", "ledger_root", "memory_root", "dropbox_root", "dropbox_inbox",
  "dropbox_outbox", "dropbox_work", "dropbox_cache", "tool_state_root", "tmp_root", "log_root",
]);

const fail = (message) => { throw new Error(message); };
const text = (value, label) => typeof value === "string" && value.trim() ? value.trim() : fail(`${label} is required`);
const object = (value, label) => value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`);
const exists = async (target) => stat(target).then(() => true, (error) => error.code === "ENOENT" ? false : Promise.reject(error));
const inside = (parent, child) => { const relative = path.relative(parent, child); return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative)); };
const relativePath = (value, label, allowDot = false) => {
  const candidate = text(value, label);
  if (path.isAbsolute(candidate) || /^[A-Za-z]:[\\/]/u.test(candidate)) fail(`${label} must be runtime-relative`);
  const normalized = path.normalize(candidate);
  if ((!allowDot && normalized === ".") || normalized === ".." || normalized.startsWith(`..${path.sep}`)) fail(`${label} escapes runtime root`);
  return normalized;
};
async function atomicJson(file, value) { await mkdir(path.dirname(file), { recursive: true }); const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`; await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" }); await rename(temporary, file); }

export function defineM7PathMap(input) {
  const value = object(input, "M7 path map"), paths = object(value.paths, "M7 path map paths");
  const keys = Object.keys(paths).sort(), required = [...M7_REQUIRED_PATHS].sort();
  if (JSON.stringify(keys) !== JSON.stringify(required)) fail("M7 path map must contain the exact required logical resources");
  const normalized = {};
  for (const key of M7_REQUIRED_PATHS) normalized[key] = relativePath(paths[key], `M7 path ${key}`, key === "runtime_root");
  if (normalized.runtime_root !== ".") fail("M7 runtime_root must be dot inside the owned bundle");
  for (const key of M7_REQUIRED_PATHS.filter((item) => item !== "runtime_root")) {
    const resolved = path.resolve("X:\\m7-runtime", normalized[key]);
    if (!inside("X:\\m7-runtime", resolved)) fail(`M7 path ${key} escapes runtime root`);
  }
  return Object.freeze({ schema_version: M7_PATH_MAP_SCHEMA, paths: Object.freeze(normalized), fallback: "NONE_FAIL_CLOSED" });
}

export function defineM7ResourceInventory({ resources, navigation_edges: navigationEdges = [], findings = [] }) {
  if (!Array.isArray(resources) || !resources.length) fail("M7 resource inventory requires resources");
  const ids = new Set(), normalized = resources.map((raw) => {
    const item = object(raw, "M7 resource"), resourceId = text(item.resource_id, "M7 resource ID"), classification = text(item.classification, "M7 resource classification");
    if (ids.has(resourceId)) fail("M7 resource IDs must be unique"); ids.add(resourceId);
    if (!M7_RESOURCE_CLASSES.includes(classification)) fail("M7 resource classification is invalid");
    const local = classification === "M7_LOCAL_MUTABLE" || classification === "M7_LOCAL_READONLY_COPY";
    const bundleTarget = local ? relativePath(item.bundle_target, `bundle target for ${resourceId}`) : null;
    if (!local && item.bundle_target != null) fail("non-local resource cannot declare a bundle target");
    return Object.freeze({ ...structuredClone(item), resource_id: resourceId, classification, bundle_target: bundleTarget });
  });
  const edges = navigationEdges.map((raw) => {
    const edge = object(raw, "M7 navigation edge"), from = text(edge.from, "navigation source"), to = text(edge.to, "navigation target"), disposition = text(edge.disposition, "navigation disposition");
    if (!ids.has(from) || !ids.has(to)) fail("M7 navigation edge references an unknown resource");
    if (!["MAP_TO_M7", "REWRITE_TO_LOGICAL_RESOURCE", "EXTERNAL_CAPABILITY", "DISABLE"].includes(disposition)) fail("M7 navigation disposition is invalid");
    return Object.freeze({ from, to, disposition });
  });
  return Object.freeze({ schema_version: M7_RESOURCE_INVENTORY_SCHEMA, resources: Object.freeze(normalized), navigation_edges: Object.freeze(edges), findings: Object.freeze(structuredClone(findings)), closure_complete: true });
}

export function repoSafeM7ResourceInventory(inventory) {
  const value = defineM7ResourceInventory(inventory);
  const resources = value.resources.map(({ source_path: _sourcePath, ...item }) => item);
  const safe = { ...value, resources, contains_private_body: false, contains_absolute_source_paths: false };
  safe.inventory_hash = integrityHash(safe);
  return safe;
}

export async function createM7RuntimeBundleSkeleton({ allowedRoot, bundleRoot, bundleId, pathMap, resourceInventory }) {
  const allowed = path.resolve(text(allowedRoot, "M7 bundle allowed root")), root = path.resolve(text(bundleRoot, "M7 bundle root"));
  if (!inside(allowed, root) || allowed === root) fail("M7 bundle root must be a dedicated child of its allowed root");
  if (await exists(root)) fail("M7 bundle root already exists");
  const map = defineM7PathMap(pathMap), inventory = defineM7ResourceInventory(resourceInventory);
  await mkdir(root, { recursive: false });
  const physicalAllowed = await realpath(allowed), physicalRoot = await realpath(root);
  if (!inside(physicalAllowed, physicalRoot)) fail("M7 bundle root escapes through a link");
  for (const [key, relative] of Object.entries(map.paths)) {
    if (key === "runtime_root") continue;
    const target = path.join(root, relative), isFile = ["agents_current", "persona_current", "foreground_current", "ledger_root"].includes(key);
    await mkdir(isFile ? path.dirname(target) : target, { recursive: true });
  }
  const owner = { schema_version: M7_RUNTIME_BUNDLE_SCHEMA, bundle_id: text(bundleId, "M7 bundle ID"), test_only: true, stage: "M7_PRE_FREEZE_PREPARATION", branch_point_frozen: false, m7_started: false };
  const engineeringRoot = path.join(root, "engineering");
  await atomicJson(path.join(engineeringRoot, "owner.json"), { ...owner, root_identity: integrityHash({ ...owner, bundle_root: root }) });
  await atomicJson(path.join(engineeringRoot, "path-map.json"), map);
  await atomicJson(path.join(engineeringRoot, "resource-inventory-private.json"), inventory);
  return { allowed_root: allowed, bundle_root: root, owner, path_map: map, resource_count: inventory.resources.length, source_copy_performed: false, branch_point_frozen: false, m7_started: false };
}
