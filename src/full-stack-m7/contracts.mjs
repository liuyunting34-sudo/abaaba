import { createHash, randomUUID } from "node:crypto";
import path from "node:path";

export const FULL_STACK_M7_BASELINE = Object.freeze({
  model: "gpt-5.6-sol",
  effort: "medium",
});

export const REQUIRED_ROOTS = Object.freeze([
  "runtime",
  "workspace",
  "memory_store",
  "library",
  "attachments",
  "dropbox",
  "cache",
  "logs",
  "backups",
  "local_session",
]);

const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{7,159}$/u;
const HASH = /^[a-f0-9]{64}$/u;

export function sha256(value) {
  return createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");
}

function fail(message) { throw new Error(message); }
function object(value, label) { return value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`); }
function text(value, label) { return typeof value === "string" && value.trim() ? value.trim() : fail(`${label} is required`); }
function id(value, label) { const normalized = text(value, label); return ID.test(normalized) ? normalized : fail(`${label} is invalid`); }
function hash(value, label) { const normalized = text(value, label); return HASH.test(normalized) ? normalized : fail(`${label} must be sha256`); }
function inside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

export function validateReadinessProfile(input) {
  const profile = structuredClone(object(input, "full-stack profile"));
  const living = profile.phase === "FULL_STACK_M7_LIVING" && profile.schema_version === "full-stack-m7-living-profile-v1";
  if (!living && profile.schema_version !== "full-stack-m7-readiness-profile-v1") fail("full-stack profile schema is invalid");
  if (profile.test_only !== true || (living ? profile.contains_private_body !== true || profile.source_baseline !== "reused-old-M7-frozen-20261004" : profile.phase !== "FULL_STACK_M7_READINESS" || profile.contains_private_body !== false)) {
    fail("full-stack profile must be body-free readiness only");
  }

  const run = object(profile.run, "run identity");
  for (const key of ["run_id", "snapshot_id", "cutoff", "branch_point"]) id(run[key], `run.${key}`);
  if (!Number.isInteger(run.run_revision) || run.run_revision < 1) fail("run.run_revision must be positive");
  if (!Number.isInteger(run.epoch) || run.epoch < 1) fail("run.epoch must be positive and explicit");

  const model = object(profile.model, "model baseline");
  if (model.name !== FULL_STACK_M7_BASELINE.model || model.effort !== FULL_STACK_M7_BASELINE.effort) {
    fail("full-stack M7 model baseline cannot be substituted");
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/u.test(text(model.provider, "model.provider"))) fail("model.provider is invalid");
  if (profile.runtime?.transport !== "codex-app-server-stdio") fail("runtime transport identity is required separately from model provider");

  const ownerRoot = path.resolve(text(profile.owner_root, "owner_root"));
  const roots = object(profile.roots, "roots");
  if (Object.keys(roots).sort().join("|") !== [...REQUIRED_ROOTS].sort().join("|")) fail("roots must contain the exact readiness inventory");
  const normalizedRoots = {};
  for (const key of REQUIRED_ROOTS) {
    const root = path.resolve(text(roots[key], `roots.${key}`));
    if (!inside(ownerRoot, root) || root === ownerRoot) fail(`roots.${key} must be a dedicated child of owner_root`);
    normalizedRoots[key] = root;
  }
  if (normalizedRoots.attachments === normalizedRoots.dropbox) fail("ordinary attachments and dropbox must use different roots");

  const permissions = object(profile.permissions, "permissions");
  if (permissions.official_memory_read !== false || permissions.official_memory_generation !== false) fail("official Memory must be off");
  if (permissions.canonical_fallback !== 0 || permissions.canonical_write_back !== 0) fail("canonical fallback and write-back must be zero");
  if (!Array.isArray(permissions.writable_roots) || !permissions.writable_roots.length) fail("writable roots are required");
  const writableRoots = permissions.writable_roots.map((value) => path.resolve(text(value, "writable root")));
  for (const root of writableRoots) if (!inside(ownerRoot, root)) fail("writable root escapes owner_root");
  if (profile.model_environment && (!living || profile.model_environment.context_state_relative !== "cache/context-state.json")) fail("invalid local context state location");

  const providers = object(profile.providers, "providers");
  id(providers.web, "providers.web");
  id(providers.memory, "providers.memory");
  if (providers.web === providers.memory) fail("Web and memory provider identities must be distinct");

  const context = object(profile.context_snapshot, "context_snapshot");
  id(context.snapshot_id, "context_snapshot.snapshot_id");
  hash(context.source_thread_id_hash, "context_snapshot.source_thread_id_hash");
  hash(context.ordered_item_ids_hash, "context_snapshot.ordered_item_ids_hash");
  hash(context.payload_hash, "context_snapshot.payload_hash");
  if (!Number.isInteger(context.item_count) || context.item_count < 0) fail("context_snapshot.item_count is invalid");
  if (!Number.isInteger(context.native_compaction_count) || context.native_compaction_count < 0) fail("context_snapshot.native_compaction_count is invalid");
  if (context.body_included !== false || "items" in context || "body" in context) fail("readiness context descriptor must not contain body items");

  const teardown = object(profile.teardown, "teardown");
  if (!Array.isArray(teardown.inventory) || !teardown.inventory.length) fail("teardown inventory is required before startup");
  const inventory = teardown.inventory.map((raw) => {
    const item = object(raw, "teardown item");
    const category = id(item.category, "teardown category");
    const contentState = text(item.content_state, "teardown content_state");
    if (item.target_kind === "external") {
      return {
        category,
        target_kind: "external",
        identity_slot: id(item.identity_slot, "teardown identity_slot"),
        cleanup_action: id(item.cleanup_action, "teardown cleanup_action"),
        content_state: contentState,
      };
    }
    const target = path.resolve(text(item.path, "teardown item path"));
    if (!inside(ownerRoot, target) || target === ownerRoot) fail("teardown item escapes owner_root");
    return { category, target_kind: "path", path: target, content_state: contentState };
  });

  return Object.freeze({
    ...profile,
    owner_root: ownerRoot,
    roots: Object.freeze(normalizedRoots),
    permissions: Object.freeze({ ...permissions, writable_roots: Object.freeze(writableRoots) }),
    teardown: Object.freeze({ inventory: Object.freeze(inventory) }),
  });
}

export function createBodyFreeReadinessProfile({ ownerRoot, provider = "openai", seed = randomUUID(), contextSnapshot = null }) {
  const root = path.resolve(ownerRoot);
  const runId = `m7.readiness.${sha256(seed).slice(0, 24)}`;
  const snapshotId = `m7.snapshot.synthetic.${sha256(`${seed}:snapshot`).slice(0, 20)}`;
  const roots = Object.fromEntries(REQUIRED_ROOTS.map((key) => [key, path.join(root, key.replaceAll("_", "-"))]));
  const inventory = [
    { category: "state.web_thread", target_kind: "external", identity_slot: "web_thread_id", cleanup_action: "thread.archive", content_state: "TEST_ONLY_BODY_FREE" },
    { category: "state.app_server_session", target_kind: "external", identity_slot: "app_server_session_id", cleanup_action: "session.close", content_state: "TEST_ONLY_BODY_FREE" },
    ...Object.entries(roots).map(([category, target]) => ({ category: `state.${category}`, target_kind: "path", path: target, content_state: "TEST_ONLY_BODY_FREE" })),
  ];
  return validateReadinessProfile({
    schema_version: "full-stack-m7-readiness-profile-v1",
    phase: "FULL_STACK_M7_READINESS",
    test_only: true,
    contains_private_body: false,
    owner_root: root,
    run: {
      run_id: runId,
      snapshot_id: snapshotId,
      cutoff: `synthetic.cutoff.${sha256(`${seed}:cutoff`).slice(0, 16)}`,
      branch_point: `synthetic.branch.${sha256(`${seed}:branch`).slice(0, 16)}`,
      run_revision: 1,
      epoch: 1,
    },
    model: { name: FULL_STACK_M7_BASELINE.model, effort: FULL_STACK_M7_BASELINE.effort, provider },
    runtime: { transport: "codex-app-server-stdio" },
    providers: { web: "web.provider.readiness.v1", memory: "memory.provider.readiness.v1" },
    roots,
    permissions: {
      official_memory_read: false,
      official_memory_generation: false,
      canonical_fallback: 0,
      canonical_write_back: 0,
      writable_roots: Object.values(roots),
    },
    context_snapshot: contextSnapshot ?? {
      snapshot_id: `context.synthetic.${sha256(`${seed}:context`).slice(0, 20)}`,
      source_thread_id_hash: sha256(`${seed}:source-thread`),
      ordered_item_ids_hash: sha256([]),
      payload_hash: sha256([]),
      item_count: 0,
      native_compaction_count: 0,
      body_included: false,
      native_structure_preserved: true,
      fixed_n_replay: false,
    },
    teardown: { inventory },
  });
}

export function buildRunManifest(profileInput) {
  const profile = validateReadinessProfile(profileInput);
  const manifest = {
    schema_version: "full-stack-m7-run-manifest-v1",
    phase: profile.phase,
    ...(profile.source_baseline ? { source_baseline: profile.source_baseline } : {}),
    test_only: true,
    contains_private_body: false,
    run: profile.run,
    model: profile.model,
    runtime: profile.runtime,
    ...(profile.model_environment ? { model_environment: profile.model_environment } : {}),
    providers: profile.providers,
    roots: profile.roots,
    permissions: profile.permissions,
    context_snapshot: profile.context_snapshot,
    teardown: profile.teardown,
  };
  return Object.freeze({ ...manifest, manifest_hash: sha256(manifest) });
}
