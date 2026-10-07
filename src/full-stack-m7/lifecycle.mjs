import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, rmdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildRunManifest, sha256, validateReadinessProfile } from "./contracts.mjs";

const exists = (target) => stat(target).then(() => true, (error) => error.code === "ENOENT" ? false : Promise.reject(error));
const inside = (parent, child) => {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
};

async function atomicJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, file);
}

export async function initializeReadinessBundle(profileInput) {
  const profile = validateReadinessProfile(profileInput);
  if (await exists(profile.owner_root)) throw new Error("readiness owner root already exists");
  await mkdir(profile.owner_root, { recursive: false });
  try {
    for (const root of Object.values(profile.roots)) await mkdir(root, { recursive: true });
    const owner = {
      schema_version: "full-stack-m7-owner-v1",
      run_id: profile.run.run_id,
      run_revision: profile.run.run_revision,
      epoch: profile.run.epoch,
      test_only: true,
      contains_private_body: profile.contains_private_body,
      owner_root_hash: sha256(profile.owner_root),
    };
    const manifest = buildRunManifest(profile);
    await atomicJson(path.join(profile.owner_root, "owner.json"), owner);
    await atomicJson(path.join(profile.owner_root, "run-manifest.json"), manifest);
    return { profile, owner, manifest };
  } catch (error) {
    await rm(profile.owner_root, { recursive: true, force: true });
    throw error;
  }
}

export async function reopenReadinessBundle({ ownerRoot, expectedRun = null }) {
  const root = path.resolve(ownerRoot);
  const owner = JSON.parse(await readFile(path.join(root, "owner.json"), "utf8"));
  const manifest = JSON.parse(await readFile(path.join(root, "run-manifest.json"), "utf8"));
  const living = manifest.phase === "FULL_STACK_M7_LIVING";
  const profile = validateReadinessProfile({ ...manifest, schema_version: living ? "full-stack-m7-living-profile-v1" : "full-stack-m7-readiness-profile-v1", contains_private_body: living, owner_root: root });
  if (owner.schema_version !== "full-stack-m7-owner-v1" || owner.test_only !== true || owner.contains_private_body !== profile.contains_private_body || owner.owner_root_hash !== sha256(root) ||
      ["run_id", "run_revision", "epoch"].some((key) => owner[key] !== profile.run[key]) ||
      (expectedRun && sha256(expectedRun) !== sha256(profile.run)) ||
      manifest.manifest_hash !== buildRunManifest(profile).manifest_hash) {
    throw new Error("readiness reopen owner/manifest identity mismatch");
  }
  for (const [name, target] of Object.entries(profile.roots)) if (!(await exists(target))) throw new Error(`readiness reopen missing root: ${name}`);
  return { profile, owner, manifest };
}

export async function saveReadinessExternalIdentities({ profile, identities }) {
  await reopenReadinessBundle({ ownerRoot: profile.owner_root, expectedRun: profile.run });
  const previous = await readReadinessExternalIdentities(profile);
  if (previous.web_thread_id && identities.web_thread_id && previous.web_thread_id !== identities.web_thread_id) throw new Error("readiness external thread identity cannot be replaced");
  await atomicJson(path.join(profile.owner_root, "external-identities.json"), {
    run: profile.run,
    identities: { ...previous, ...identities },
  });
}

export async function readReadinessExternalIdentities(profile) {
  const saved = JSON.parse(await readFile(path.join(profile.owner_root, "external-identities.json"), "utf8").catch((error) => error.code === "ENOENT" ? "null" : Promise.reject(error)));
  if (!saved) return {};
  if (sha256(saved.run) !== sha256(profile.run)) throw new Error("readiness external ownership mismatch");
  return saved.identities;
}

export async function attestReadinessBundle({ profile: profileInput, manifest, providers, toolRegistry }) {
  const profile = validateReadinessProfile(profileInput);
  const failures = [];
  const owner = JSON.parse(await readFile(path.join(profile.owner_root, "owner.json"), "utf8").catch(() => "null"));
  if (owner?.run_id !== profile.run.run_id || owner?.test_only !== true) failures.push("owner_identity");
  if (manifest?.manifest_hash !== buildRunManifest(profile).manifest_hash) failures.push("manifest_integrity");
  for (const [name, root] of Object.entries(profile.roots)) if (!(await exists(root))) failures.push(`missing_root:${name}`);
  const providerStatus = providers.map((provider) => provider.status());
  if (providerStatus.some((status) => status.realNightGData !== (profile.phase === "FULL_STACK_M7_LIVING") || status.canonicalFallbackCount !== 0 || status.canonicalWriteBackCount !== 0)) failures.push("provider_isolation");
  const tools = toolRegistry.status();
  const names = new Set(tools.map((item) => item.name));
  for (const required of ["search_archive_history", "read_archive_history_segment", "view_daily_context_ranges", "read_daily_context_ranges", "write_current_foreground_page", "read_local_attachment", "list_dropbox_items"]) if (!names.has(required)) failures.push(`missing_tool:${required}`);
  return {
    schema_version: "full-stack-m7-startup-attestation-v1",
    run_id: profile.run.run_id,
    run_revision: profile.run.run_revision,
    epoch: profile.run.epoch,
    status: failures.length ? "STOP" : "PASS",
    failures,
    evidence_scope: "LOCAL_COMPOSITION_ONLY",
    runtime_verified: false,
    expected_model: profile.model,
    official_memory_read: null,
    official_memory_generation: null,
    canonical_fallback: 0,
    canonical_write_back: 0,
    provider_identities: profile.providers,
    tool_count: tools.length,
    contains_private_body: false,
  };
}

export async function executeOwnedTeardown({ profile: profileInput, evidenceDir, reason = "READINESS_COMPLETE", externalIdentities = {}, externalCleanup = {} }) {
  const profile = validateReadinessProfile(profileInput);
  const ownerPath = path.join(profile.owner_root, "owner.json");
  const owner = JSON.parse(await readFile(ownerPath, "utf8"));
  if (owner.run_id !== profile.run.run_id || owner.run_revision !== profile.run.run_revision || owner.epoch !== profile.run.epoch || owner.test_only !== true) throw new Error("teardown ownership validation failed");
  const savedIdentities = await readReadinessExternalIdentities(profile);
  for (const [key, value] of Object.entries(externalIdentities)) if (savedIdentities[key] && savedIdentities[key] !== value) throw new Error("teardown external identity mismatch");
  externalIdentities = { ...savedIdentities, ...externalIdentities };
  const results = [];
  const ordered = [...profile.teardown.inventory].sort((left, right) => Number(right.target_kind === "external") - Number(left.target_kind === "external"));
  for (const item of ordered) {
    if (item.target_kind === "external") {
      const identity = externalIdentities[item.identity_slot] ?? null;
      if (!identity) {
        results.push({ category: item.category, target_kind: "external", identity_hash: null, status: "NOT_CREATED" });
        continue;
      }
      const cleanup = externalCleanup[item.cleanup_action];
      if (typeof cleanup !== "function") {
        results.push({ category: item.category, target_kind: "external", identity_hash: sha256(String(identity)), status: "FAILED", error_code: "CLEANUP_HANDLER_MISSING" });
        continue;
      }
      try {
        await cleanup({ identity: String(identity), run_id: profile.run.run_id, run_revision: profile.run.run_revision, epoch: profile.run.epoch });
        results.push({ category: item.category, target_kind: "external", identity_hash: sha256(String(identity)), status: "REMOVED" });
      } catch (error) {
        results.push({ category: item.category, target_kind: "external", identity_hash: sha256(String(identity)), status: "FAILED", error_code: error.code ?? "ERROR" });
      }
      continue;
    }
    if (!inside(profile.owner_root, item.path) || item.path === profile.owner_root) throw new Error("teardown target escaped the owned root");
    if (results.some((result) => result.target_kind === "external" && result.status === "FAILED")) {
      results.push({ category: item.category, target_kind: "path", path_hash: sha256(item.path), status: "RETAINED_FOR_RETRY" });
      continue;
    }
    try {
      const present = await exists(item.path);
      if (present) await rm(item.path, { recursive: true, force: false });
      results.push({ category: item.category, target_kind: "path", path_hash: sha256(item.path), status: present ? "REMOVED" : "ABSENT" });
    } catch (error) {
      results.push({ category: item.category, target_kind: "path", path_hash: sha256(item.path), status: "FAILED", error_code: error.code ?? "ERROR" });
    }
  }
  const failed = results.filter((item) => item.status === "FAILED");
  if (!failed.length) {
    await rm(path.join(profile.owner_root, "run-manifest.json"), { force: true });
    await rm(path.join(profile.owner_root, "external-identities.json"), { force: true });
    await rm(ownerPath, { force: true });
    await rmdir(profile.owner_root);
  }
  const receipt = {
    schema_version: "full-stack-m7-teardown-receipt-v1",
    run_id: profile.run.run_id,
    run_revision: profile.run.run_revision,
    epoch: profile.run.epoch,
    reason,
    status: failed.length ? "PARTIAL_FAILURE" : "PASS",
    content_retained: failed.length > 0,
    retention_status: failed.length ? "RETRY_REQUIRED" : "NONE",
    contains_private_body: false,
    results,
  };
  receipt.receipt_hash = sha256(receipt);
  await atomicJson(path.join(path.resolve(evidenceDir), `${profile.run.run_id}.teardown.json`), receipt);
  return receipt;
}

export async function rollbackFailedStartup(args) {
  return executeOwnedTeardown({ ...args, reason: "STARTUP_FAILURE_ROLLBACK" });
}
