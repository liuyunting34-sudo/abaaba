import { randomUUID } from "node:crypto";
import { mkdir, readFile, realpath, rename, stat, writeFile } from "node:fs/promises";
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

const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const lineNumber = (textValue, index) => textValue.slice(0, index).split(/\r?\n/u).length;
export async function scanM7RuntimePathReferences({ files, canonicalRoots, runtimeRoot, sharedImmutableRoots = [], disabledFiles = [] }) {
  if (!Array.isArray(files) || !files.length) fail("M7 static path scan requires files");
  const runtime = path.resolve(text(runtimeRoot, "M7 scan runtime root"));
  const canonical = canonicalRoots.map((item) => path.resolve(text(item, "canonical root")));
  const shared = sharedImmutableRoots.map((item) => path.resolve(text(item, "shared immutable root")));
  const disabled = new Set(disabledFiles.map((item) => path.resolve(item))), hits = [];
  const patterns = [...canonical, runtime, ...shared].flatMap((root) => [root, root.replaceAll("\\", "\\\\")]).map((root) => new RegExp(escaped(root), "giu"));
  const drivePattern = /[A-Za-z]:(?:\\\\|\\)[^"'`\r\n]*/gu;
  const fallbackPattern = /(?:process\.cwd\s*\(|os\.homedir\s*\(|Path\.home\s*\(|%USERPROFILE%|\$HOME|fallback\s*[:=]\s*["']?(?:cwd|home|default|canonical))/giu;
  for (const filename of files) {
    const file = path.resolve(filename), raw = await readFile(file, "utf8"), candidates = [];
    for (const pattern of patterns) for (const match of raw.matchAll(pattern)) candidates.push({ index: match.index, reference: match[0], kind: "path" });
    for (const match of raw.matchAll(drivePattern)) candidates.push({ index: match.index, reference: match[0], kind: "path" });
    for (const match of raw.matchAll(fallbackPattern)) candidates.push({ index: match.index, reference: match[0], kind: "fallback" });
    const longestPathAtIndex = new Map();
    for (const candidate of candidates) if (candidate.kind === "path" && (!longestPathAtIndex.has(candidate.index) || candidate.reference.length > longestPathAtIndex.get(candidate.index).length)) longestPathAtIndex.set(candidate.index, candidate.reference);
    const seen = new Set();
    for (const candidate of candidates.sort((a, b) => a.index - b.index)) {
      if (candidate.kind === "path" && candidate.reference !== longestPathAtIndex.get(candidate.index)) continue;
      const key = `${candidate.index}:${candidate.reference}`; if (seen.has(key)) continue; seen.add(key);
      const unescaped = candidate.reference.replaceAll("\\\\", "\\"), resolved = /^[A-Za-z]:\\/u.test(unescaped) ? path.resolve(unescaped) : null;
      let disposition = "UNRESOLVED";
      if (disabled.has(file)) disposition = "DISABLED";
      else if (resolved && inside(runtime, resolved)) disposition = "REWRITE_TO_M7";
      else if (resolved && shared.some((root) => inside(root, resolved))) disposition = "SHARED_IMMUTABLE_ALLOWLIST";
      else if (candidate.kind === "fallback") disposition = "UNRESOLVED_FALLBACK";
      else if (resolved && canonical.some((root) => inside(root, resolved))) disposition = "UNRESOLVED_CANONICAL";
      hits.push({ file, line: lineNumber(raw, candidate.index), reference: candidate.reference, reference_hash: integrityHash(candidate.reference), disposition });
    }
  }
  const unresolved = hits.filter((item) => item.disposition.startsWith("UNRESOLVED"));
  return { schema_version: "m7-static-path-reference-scan-v1", scanned_file_count: files.length, hits, unresolved_count: unresolved.length, unresolved_canonical_path_refs: unresolved.length, status: unresolved.length ? "BLOCKED" : "PASS" };
}

export function validateM7ProjectPluginIsolation({ configText, marketplace, pluginManifest, pluginMcp, profileRoot, runtimeRoot }) {
  const config = text(configText, "M7 project config"), required = new Map([
    ["nightg-gemini-media@personal", false],
    ["v04-continuity@personal", false],
    ["nightg-coreading@personal", false],
    ["v04-continuity-a@continuity-a-local", true],
  ]);
  for (const [plugin, expected] of required) {
    const pattern = new RegExp(`\\[plugins\\."${escaped(plugin)}"\\]\\s*enabled\\s*=\\s*(true|false)`, "iu"), match = config.match(pattern);
    if (!match || (match[1].toLowerCase() === "true") !== expected) fail(`M7 project plugin state is invalid: ${plugin}`);
  }
  const market = object(marketplace, "M7 plugin marketplace"), manifest = object(pluginManifest, "M7 V0.4 plugin manifest"), servers = object(pluginMcp, "M7 V0.4 MCP config");
  const entry = market.plugins?.[0];
  if (market.name !== "continuity-a-local" || market.plugins?.length !== 1 || entry?.name !== "v04-continuity-a" || entry?.source?.source !== "local" || entry?.source?.path !== "./plugins/v04-continuity-a" || entry?.policy?.installation !== "INSTALLED_BY_DEFAULT") fail("M7 plugin marketplace identity is invalid");
  if (manifest.name !== "v04-continuity-a" || /(?:test|m7)/iu.test(JSON.stringify(manifest))) fail("M7 V0.4 model-visible identity must remain neutral");
  const runtime = path.resolve(text(runtimeRoot, "M7 plugin runtime root")), profile = path.resolve(text(profileRoot, "M7 V0.4 profile root"));
  if (!inside(runtime, profile)) fail("M7 V0.4 profile must stay inside runtime root");
  const names = ["formal-records", "inner-reading", "ordinary-navigation"];
  if (Object.keys(servers).sort().join("|") !== names.sort().join("|")) fail("M7 V0.4 MCP groups are incomplete");
  for (const name of names) if (servers[name]?.env?.V04_PROFILE_DIR !== profile) fail(`M7 V0.4 MCP group does not bind the run-local profile: ${name}`);
  const navigation = servers["ordinary-navigation"], memoryRoot = path.resolve(text(navigation?.env?.M7_MEMORY_ROOT, "M7 Archive memory root")), adapterModule = path.resolve(text(navigation?.env?.M7_ARCHIVE_ADAPTER_MODULE, "M7 Archive adapter module"));
  if (!inside(runtime, memoryRoot) || memoryRoot === runtime) fail("M7 Archive recall must bind the run-local memory root");
  if (!inside(runtime, adapterModule)) fail("M7 Archive recall adapter must stay inside the runtime root");
  return { gemini_media_enabled: false, canonical_v04_enabled: false, canonical_coreading_enabled: false, continuity_a_enabled: true, mcp_group_count: names.length, run_local_profile_bound: true, run_local_archive_bound: true, canonical_fallback_count: 0, model_visible_identity_neutral: true };
}

export async function createM7RuntimeBundleSkeleton({ allowedRoot, bundleRoot, bundleId, pathMap, resourceInventory }) {
  const allowed = path.resolve(text(allowedRoot, "M7 bundle allowed root")), root = path.resolve(text(bundleRoot, "M7 bundle root"));
  if (!inside(allowed, root) || allowed === root) fail("M7 bundle root must be a dedicated child of its allowed root");
  if (await exists(root)) fail("M7 bundle root already exists");
  const map = defineM7PathMap(pathMap), inventory = defineM7ResourceInventory(resourceInventory);
  await mkdir(root, { recursive: false });
  const physicalAllowed = await realpath(allowed), physicalRoot = await realpath(root);
  if (!inside(physicalAllowed, physicalRoot)) fail("M7 bundle root escapes through a link");
  const runtimeRoot = path.join(root, "runtime"), controlRoot = path.join(root, "control");
  await mkdir(runtimeRoot); await mkdir(controlRoot);
  for (const [key, relative] of Object.entries(map.paths)) {
    if (key === "runtime_root") continue;
    const target = path.join(runtimeRoot, relative), isFile = ["agents_current", "persona_current", "foreground_current", "ledger_root"].includes(key);
    await mkdir(isFile ? path.dirname(target) : target, { recursive: true });
  }
  const owner = { schema_version: M7_RUNTIME_BUNDLE_SCHEMA, bundle_id: text(bundleId, "M7 bundle ID"), test_only: true, stage: "M7_PRE_FREEZE_PREPARATION", branch_point_frozen: false, m7_started: false };
  await atomicJson(path.join(controlRoot, "owner.json"), { ...owner, root_identity: integrityHash({ ...owner, bundle_root: root }) });
  await atomicJson(path.join(runtimeRoot, "resource-map.json"), map);
  return { allowed_root: allowed, bundle_root: root, runtime_root: runtimeRoot, control_root: controlRoot, owner, path_map: map, resource_count: inventory.resources.length, source_copy_performed: false, branch_point_frozen: false, m7_started: false };
}
