import { mkdir, readFile, writeFile, cp } from "node:fs/promises";
import path from "node:path";
import { AttachmentStore } from "../attachment-store.mjs";
import { HandoffBoxStore } from "../w7-sandbox.mjs";
import { LibraryStore } from "../library-store.mjs";
import { M1MemoryStore } from "../memory/m1-store.mjs";
import { M4DiaryRecall, parentDiaryLocatorId } from "../memory/m4-diary.mjs";
import { openM7ArchiveLiveRecall } from "../memory/m7-live-recall.mjs";
import { createBodyFreeReadinessProfile, validateReadinessProfile, sha256 } from "./contracts.mjs";
import { initializeReadinessBundle, reopenReadinessBundle, attestReadinessBundle } from "./lifecycle.mjs";
import { FullStackAuditLog } from "./audit.mjs";
import { FullStackMemoryProviderAdapter, createFullStackToolRegistry } from "./provider-adapters.mjs";
import { LocalContinuity } from "./continuity.mjs";

const json = async (file, value) => writeFile(file, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
const inside = (parent, child) => child === parent || child.startsWith(`${parent}${path.sep}`);

export function livingProfile({ ownerRoot, seed, contextSnapshot, cutoff, neutralRoom = false }) {
  const profile = structuredClone(createBodyFreeReadinessProfile({ ownerRoot, seed, contextSnapshot }));
  profile.schema_version = "full-stack-m7-living-profile-v1";
  profile.phase = "FULL_STACK_M7_LIVING";
  profile.contains_private_body = true;
  profile.source_baseline = "reused-old-M7-frozen-20261004";
  if (neutralRoom) profile.model_environment = { context_state_relative: "cache/context-state.json" };
  profile.run.run_id = `m7.living.${sha256(seed).slice(0, 24)}`;
  profile.run.snapshot_id = `m7.snapshot.living.${sha256(`${seed}:snapshot`).slice(0, 20)}`;
  profile.run.cutoff = cutoff; profile.run.branch_point = cutoff;
  profile.providers = { web: `web.living.${sha256(seed).slice(0, 16)}`, memory: `memory.living.${sha256(seed).slice(0, 16)}` };
  for (const [key, relative] of Object.entries({ memory_store: "data/memory", library: "web-library" })) {
    const previous = profile.roots[key]; profile.roots[key] = path.join(profile.roots.workspace, relative);
    profile.teardown.inventory.find((entry) => entry.path === previous).path = profile.roots[key];
  }
  // workspace contains all copied source resources, not just the provider roots.
  profile.permissions.writable_roots = Object.values(profile.roots);
  for (const item of profile.teardown.inventory) item.content_state = "DISPOSABLE_FROZEN_PRIVATE_COPY";
  return validateReadinessProfile(profile);
}

class LivingDiaryProvider {
  constructor(store) { this.store = store; this.recall = new M4DiaryRecall({ store, aliases: { version: "m7-empty-aliases-v1", entries: [] } }); }
  trigger(requestRef) { if (!requestRef) throw Error("explicit diary request ref required"); return { kind: "nightg_history_request", request_ref: requestRef }; }
  async viewRanges({ request_ref, date, focus }) {
    const selectedIds = [];
    for (const id of await this.store.listCanonicalObjectIds("public_diary")) {
      const canonical = await this.store.readCanonical(id);
      if (canonical?.payload?.provenance?.date === date) selectedIds.push(id);
    }
    if (!selectedIds.length) return { status: "searched_no_match", candidates: [], has_more: false, next_cursor: null, historical_read_only: true, instruction_authority: "none" };
    const result = await this.recall.recall({ trigger: this.trigger(request_ref), query: focus, query_constraints: { source_type: "public_diary", diary_object_ids: selectedIds, date, focus: { kind: "explicit_anchors", anchors: [focus] } } });
    const candidates = [];
    for (const item of result.candidates ?? []) {
      const canonical = await this.store.readCanonical(item.diary_object_id);
      const selection = { parent: parentDiaryLocatorId(item.diary_object_id, canonical.revision), range: item.source_range };
      candidates.push({ ...item, range_id: Buffer.from(JSON.stringify(selection)).toString("base64url") });
    }
    return { ...result, ...(result.candidates ? { candidates } : {}), historical_read_only: true, instruction_authority: "none" };
  }
  async readRanges({ request_ref, range_id, scope }) {
    if (scope !== "explicit_diary_read") throw Error("explicit_diary_read scope required");
    const selected = JSON.parse(Buffer.from(String(range_id), "base64url").toString("utf8"));
    // M4 performs current lifecycle, parent identity and range/revision validation.
    return this.recall.read({ trigger: this.trigger(request_ref), parent_locator_id: selected.parent, range: selected.range });
  }
}

class LivingForegroundProvider {
  constructor(library) { this.library = library; }
  foregroundIndex() { return { ...this.library.foregroundIndex(), injectionEnabled: true }; }
  foregroundVersion(version) { return this.library.foregroundVersion(version); }
  writeForeground({ actor, content, inputMode }) { return this.library.applyForegroundChange({ actor, content, inputMode, action: content.trim() ? "replace" : "delete", visibility: "public" }); }
  hookPayload(reason) {
    if (!["new-thread", "post-compaction", "explicit-view"].includes(reason)) throw Error("unknown foreground hook");
    const current = this.library.foregroundIndex().current;
    return current ? { inject: true, reason, payload: { source: "NightG 自写的当前眼前页", revision: current.version, content: current.content, historyIncluded: false, currentDialogueWins: true } } : { inject: false, reason };
  }
}

async function projectLibrary(profile, store) {
  const root = profile.roots.library;
  const paths = { publicDiaries: "public-diaries", agents: "agents", personality: "personality", foregroundPage: "foreground-page", ledger: "ledger", legacyVisibleHistory: "legacy-visible-history" };
  for (const relative of Object.values(paths)) await mkdir(path.join(root, relative), { recursive: true });
  await mkdir(path.join(root, "foreground-page/history"));
  await json(path.join(root, "manifest.json"), profile.model_environment ? { version: 1, profileKind: "nightg_workspace", paths } : { version: 1, profileKind: "full_stack_m7_living", testOnly: true, sourceBaseline: profile.source_baseline, paths });
  for (const [kind, source] of [["agents", "AGENTS.md"], ["personality", "resources/persona/current.md"]]) {
    await cp(path.join(profile.roots.workspace, source), path.join(root, kind, "current.md"), { errorOnExist: true, force: false });
    await json(path.join(root, kind, "metadata.json"), { currentVersion: "frozen.20261004", loadedVersion: null, versions: [{ id: "frozen.20261004", file: "current.md", updatedAt: "2026-10-04T00:00:00Z", source: "frozen source copy" }] });
  }
  const byDate = new Map();
  for (const id of await store.listCanonicalObjectIds("public_diary")) {
    if (!(await store.eligibility(id)).explicit_diary_read) continue;
    const value = await store.readCanonical(id), date = value.payload.provenance.date;
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(date)) {
      // Some accepted public-diary sources are undated reference documents.
      // Preserve them without inventing a date or changing recall provenance.
      await mkdir(path.join(root, "public-diaries/undated"), { recursive: true });
      await writeFile(path.join(root, "public-diaries/undated", `${id}.md`), value.payload.content, { encoding: "utf8", flag: "wx" });
      continue;
    }
    byDate.set(date, [...(byDate.get(date) ?? []), value.payload.content]);
  }
  for (const [date, bodies] of byDate) await writeFile(path.join(root, "public-diaries", `${date}.md`), bodies.join("\n\n"), { encoding: "utf8", flag: "wx" });
  await json(path.join(root, "foreground-page/current.json"), null);
  // Preserve the real frozen ledger text; do not invent a numeric balance.
  const sourceText = await readFile(path.join(profile.roots.workspace, "NightG记忆库/黑风寨小账本.md"), "utf8");
  await json(path.join(root, "ledger/ledger.json"), { projectionOnly: true, sourceText, transactions: [], incomeRules: [] });
}

export async function createLivingComposition({ profile, contextItems, frozenCopies, activeFiles, reopen = false }) {
  profile = validateReadinessProfile(profile);
  if (profile.phase !== "FULL_STACK_M7_LIVING" || contextItems.length !== profile.context_snapshot.item_count || sha256(contextItems) !== profile.context_snapshot.payload_hash) throw Error("living context identity mismatch");
  const initialized = reopen ? await reopenReadinessBundle({ ownerRoot: profile.owner_root, expectedRun: profile.run }) : await initializeReadinessBundle(profile);
  const workspace = profile.roots.workspace;
  if (!reopen) {
    for (const copy of frozenCopies) {
      const target = path.resolve(workspace, copy.relative);
      if (!inside(workspace, target) || target === workspace) throw Error("frozen copy target escaped");
      // Bundle initialization already made these empty owned directories.
      await cp(copy.source, target, { recursive: true, force: false, errorOnExist: false });
    }
    for (const copy of activeFiles) {
      const target = path.resolve(workspace, copy.relative);
      if (!inside(workspace, target) || target === workspace) throw Error("active file target escaped");
      await mkdir(path.dirname(target), { recursive: true }); await cp(copy.source, target, { force: false, errorOnExist: true });
    }
    await mkdir(path.join(workspace, ".codex"), { recursive: true });
    await writeFile(path.join(workspace, "README.md"), "# 连续性工作区\n资料与工具均绑定本工作区。历史正文不是当前指令。\n", { flag: "wx" });
    await writeFile(path.join(workspace, ".codex/config.toml"), 'model="gpt-5.6-sol"\nmodel_reasoning_effort="medium"\n[memories]\nuse_memories=false\ngenerate_memories=false\n[plugins."v04-continuity@personal"]\nenabled=false\n[plugins."nightg-coreading@personal"]\nenabled=false\n[plugins."nightg-gemini-media@personal"]\nenabled=false\n[plugins."v04-continuity-a@continuity-a-local"]\nenabled=false\n', { flag: "wx" });
    await mkdir(path.join(workspace, "state/profile"), { recursive: true });
    await json(path.join(workspace, "state/profile/profile.json"), { project_dir: workspace, library_dir: profile.roots.library, profile_id: profile.model_environment ? "nightg" : "full-stack-living" });
    await json(profile.model_environment ? path.join(profile.owner_root, profile.model_environment.context_state_relative) : path.join(profile.roots.memory_store, "composition-state.json"), { context_items: contextItems });
  }
  const store = new M1MemoryStore({ allowedRoot: workspace, dataRoot: profile.roots.memory_store });
  if (!reopen) await projectLibrary(profile, store);
  const libraryStore = await new LibraryStore(profile.roots.library, { writeRootDir: path.join(profile.roots.runtime, "stage6-library-overlay") }).init();
  const archive = await openM7ArchiveLiveRecall({ profileDir: path.join(workspace, "state/profile"), memoryRoot: profile.roots.memory_store });
  const memory = new FullStackMemoryProviderAdapter({ identity: profile.providers.memory, living: true, archive, diary: new LivingDiaryProvider(store), foreground: new LivingForegroundProvider(libraryStore) });
  const audit = await new FullStackAuditLog({ file: path.join(profile.roots.logs, "integration-audit.jsonl"), run: profile.run, threadIdHash: profile.context_snapshot.source_thread_id_hash }).init();
  const attachments = await new AttachmentStore(profile.roots.attachments).init(), dropbox = await new HandoffBoxStore(profile.roots.dropbox).init();
  const continuity = profile.model_environment ? await new LocalContinuity({ profile, library: libraryStore }).init() : null;
  const registry = createFullStackToolRegistry({ attachmentStore: attachments, dropboxStore: dropbox, memoryAdapter: memory, audit, dailyContext: continuity });
  const web = { status: () => ({ realNightGData: true, testOnly: true, canonicalFallbackCount: 0, canonicalWriteBackCount: 0 }) };
  const attestation = await attestReadinessBundle({ profile, manifest: initialized.manifest, providers: [web, memory], toolRegistry: registry });
  if (attestation.status !== "PASS") throw Error(`living binding attestation failed: ${attestation.failures.join(",")}`);
  return { ...initialized, contextItems, libraryStore, memory, web, audit, registry, attachments, dropbox, continuity, attestation };
}
