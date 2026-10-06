import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { AttachmentStore } from "../attachment-store.mjs";
import { HandoffBoxStore } from "../w7-sandbox.mjs";
import { FullStackAuditLog } from "./audit.mjs";
import {
  BodyFreeArchiveProvider,
  BodyFreeDiaryProvider,
  BodyFreeForegroundProvider,
  FullStackMemoryProviderAdapter,
  createFullStackToolRegistry,
} from "./provider-adapters.mjs";
import { attestReadinessBundle, initializeReadinessBundle, reopenReadinessBundle } from "./lifecycle.mjs";
import { buildRunManifest, sha256, validateReadinessProfile } from "./contracts.mjs";

class WebProviderIdentity {
  constructor(identity) { this.identity = identity; }
  status() {
    return {
      kind: "full_stack_m7_web_provider",
      identity: this.identity,
      rehearsal: true,
      testOnly: true,
      realNightGData: false,
      canonicalFallbackCount: 0,
      canonicalWriteBackCount: 0,
    };
  }
}

async function writeJson(file, value) {
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
}

async function initializeBodyFreeLibrary(root) {
  const paths = {
    publicDiaries: "public-diaries",
    agents: "agents",
    personality: "personality",
    foregroundPage: "foreground-page",
    ledger: "ledger",
    legacyVisibleHistory: "legacy-visible-history",
  };
  for (const relative of Object.values(paths)) await mkdir(path.join(root, relative), { recursive: true });
  await mkdir(path.join(root, "foreground-page", "history"), { recursive: true });
  await writeJson(path.join(root, "manifest.json"), { version: 1, profileKind: "full_stack_m7_readiness", testOnly: true, containsPrivateBody: false, paths });
  for (const [kind, id] of [["agents", "agents.synthetic.v1"], ["personality", "personality.synthetic.v1"]]) {
    await writeJson(path.join(root, kind, "metadata.json"), { currentVersion: id, loadedVersion: null, versions: [{ id, file: "current.md", updatedAt: "2026-10-06T00:00:00.000Z", source: "body-free readiness fixture" }] });
    await writeFile(path.join(root, kind, "current.md"), "Body-free readiness fixture.\n", { encoding: "utf8", flag: "wx" });
  }
  await writeJson(path.join(root, "foreground-page", "current.json"), null);
  await writeJson(path.join(root, "ledger", "ledger.json"), { currency: "synthetic", openingBalance: 0, transactions: [], incomeRules: [] });
}

export async function createReadinessComposition({
  profile,
  contextItems = [],
  archiveProvider = null,
  diaryProvider = null,
  foregroundProvider = null,
  allowBodyFreeSyntheticProviders = false,
  reopen = false,
}) {
  const validatedProfile = validateReadinessProfile(profile);
  if (!Array.isArray(contextItems)) throw new Error("readiness context items must be an array");
  if (contextItems.length !== validatedProfile.context_snapshot.item_count || sha256(contextItems) !== validatedProfile.context_snapshot.payload_hash || sha256(contextItems.map((item) => item.id ?? null)) !== validatedProfile.context_snapshot.ordered_item_ids_hash) {
    throw new Error("readiness context items do not match the manifest descriptor");
  }
  const missingProviders = [
    ["archive", archiveProvider],
    ["diary", diaryProvider],
    ["foreground", foregroundProvider],
  ].filter(([, provider]) => provider === null || provider === undefined).map(([name]) => name);
  if (missingProviders.length > 0 && allowBodyFreeSyntheticProviders !== true) {
    throw new Error(`full-stack readiness provider dependency is missing: ${missingProviders.join(", ")}`);
  }
  const initialized = reopen
    ? await reopenReadinessBundle({ ownerRoot: validatedProfile.owner_root, expectedRun: validatedProfile.run })
    : await initializeReadinessBundle(validatedProfile);
  if (initialized.manifest.manifest_hash !== buildRunManifest(validatedProfile).manifest_hash) throw new Error("readiness reopen profile mismatch");
  if (!reopen) {
    await initializeBodyFreeLibrary(initialized.profile.roots.library);
    await writeJson(path.join(initialized.profile.roots.memory_store, "composition-state.json"), {
      test_only: true, synthetic_providers: allowBodyFreeSyntheticProviders === true,
      context_items: contextItems,
    });
  }
  const audit = await new FullStackAuditLog({
    file: path.join(initialized.profile.roots.logs, "integration-audit.jsonl"),
    run: initialized.profile.run,
    threadIdHash: initialized.profile.context_snapshot.source_thread_id_hash,
  }).init();
  const attachments = await new AttachmentStore(initialized.profile.roots.attachments).init();
  const dropbox = await new HandoffBoxStore(initialized.profile.roots.dropbox).init();
  const memory = new FullStackMemoryProviderAdapter({
    identity: initialized.profile.providers.memory,
    foreground: foregroundProvider ?? await new BodyFreeForegroundProvider({ stateFile: path.join(initialized.profile.roots.memory_store, "foreground.json") }).init(),
    archive: archiveProvider ?? new BodyFreeArchiveProvider(),
    diary: diaryProvider ?? new BodyFreeDiaryProvider(),
  });
  const registry = createFullStackToolRegistry({ attachmentStore: attachments, dropboxStore: dropbox, memoryAdapter: memory, audit });
  const web = new WebProviderIdentity(initialized.profile.providers.web);
  const attestation = await attestReadinessBundle({
    profile: initialized.profile,
    manifest: initialized.manifest,
    providers: [web, memory],
    toolRegistry: registry,
  });
  await audit.record({
    correlation_id: `startup.${initialized.profile.run.run_id}`,
    coverage_key: `startup.${initialized.profile.run.run_id}`,
    subsystem: "integration",
    route: "startup_attestation",
    trigger: "readiness_startup",
    terminal_status: attestation.status === "PASS" ? "PASS" : "FAILED",
    finding_id: attestation.status === "PASS" ? "NONE" : "FULLSTACK-STARTUP-ATTESTATION",
  });
  if (attestation.status !== "PASS") throw new Error(`readiness startup attestation failed: ${attestation.failures.join(", ")}`);
  return { ...initialized, contextItems: structuredClone(contextItems), audit, attachments, dropbox, memory, web, registry, attestation };
}

export async function reopenReadinessComposition({ ownerRoot, expectedRun = null, archiveProvider = null, diaryProvider = null, foregroundProvider = null }) {
  const { profile } = await reopenReadinessBundle({ ownerRoot, expectedRun });
  const saved = JSON.parse(await readFile(path.join(profile.roots.memory_store, "composition-state.json"), "utf8"));
  if (saved.test_only !== true || typeof saved.synthetic_providers !== "boolean") throw new Error("readiness composition state is invalid");
  return createReadinessComposition({
    profile, contextItems: saved.context_items, archiveProvider, diaryProvider, foregroundProvider,
    allowBodyFreeSyntheticProviders: saved.synthetic_providers, reopen: true,
  });
}
