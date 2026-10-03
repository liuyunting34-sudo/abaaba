import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyForegroundFixtureState, disableForegroundFixture, foregroundInjectionDecision, integrityHash } from "./contracts.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const identity = async (file) => { const raw = await readFile(file); return { bytes: raw.byteLength, sha256: sha256(raw) }; };
const exists = async (file) => stat(file).then(() => true, (error) => error.code === "ENOENT" ? false : Promise.reject(error));

export async function inventoryM7CurrentState({ nightgProjectRoot, personaLibraryRoot, foregroundEntrypoints }) {
  const agentsPath = path.join(nightgProjectRoot, "AGENTS.md");
  if (!(await exists(agentsPath))) throw new Error("NightG AGENTS current source is missing");
  const agentsCurrent = { state: "CURRENT_PRESENT", source_identity: "nightg-project/AGENTS.md", source_path: agentsPath, ...(await identity(agentsPath)) };

  const personaManifestPath = path.join(personaLibraryRoot, "09_AI自我记录", "人格自述", "当前人格自述.json");
  const personaManifestRaw = await readFile(personaManifestPath);
  const personaManifest = JSON.parse(personaManifestRaw.toString("utf8"));
  const currentRelative = String(personaManifest?.current?.path ?? "");
  const currentPath = path.resolve(personaLibraryRoot, currentRelative);
  if (!currentRelative || !currentPath.startsWith(path.resolve(personaLibraryRoot) + path.sep) || !(await exists(currentPath))) throw new Error("persona current manifest target is invalid");
  const versionDir = path.join(personaLibraryRoot, "09_AI自我记录", "人格自述", "版本");
  const versionNames = (await readdir(versionDir)).filter((name) => /^人格自述_v\d+\.md$/u.test(name)).sort((a, b) => a.localeCompare(b, "zh-CN", { numeric: true }));
  const versions = [];
  for (const name of versionNames) versions.push({ source_identity: `persona/version/${name}`, source_path: path.join(versionDir, name), ...(await identity(path.join(versionDir, name))) });
  const currentName = path.basename(currentPath);
  if (!versions.some((item) => path.basename(item.source_path) === currentName)) throw new Error("persona current version is absent from version inventory");

  if (!Array.isArray(foregroundEntrypoints) || !foregroundEntrypoints.length) throw new Error("foreground stable entrypoints are required");
  const checkedEntrypoints = [];
  for (const entry of foregroundEntrypoints) checkedEntrypoints.push({ source_path: entry, exists: await exists(entry) });
  if (checkedEntrypoints.some((entry) => entry.exists)) throw new Error("foreground source exists and requires explicit staging");

  return {
    agents: {
      current: agentsCurrent,
      history: { state: "SOURCE_ABSENT", history_version_count: 0, basis: "NightG project declares AGENTS.md as current and has no deployed AGENTS history entry" },
    },
    persona: {
      manifest: { source_identity: "persona/current-manifest", source_path: personaManifestPath, ...await identity(personaManifestPath), declared_version: personaManifest.current.version },
      current: versions.find((item) => path.basename(item.source_path) === currentName),
      versions,
      historical_version_count: Math.max(0, versions.length - 1),
    },
    foreground: { state: "NOT_INSTANTIATED", checked_entrypoints: checkedEntrypoints },
  };
}

export async function stageM7CurrentState({ store, testRoot, inventory, buildId }) {
  const agentsContent = await readFile(inventory.agents.current.source_path, "utf8");
  const agentsCanonical = await store.createCanonical({ kind: "agents_current", objectId: "agents.nightg.current", sourcePointer: `local-readonly://nightg-project/AGENTS.md`, content: agentsContent, metadata: { source_sha256: inventory.agents.current.sha256, test_only: true, test_stage: "M7_PRE_CUTOVER", build_id: buildId } });
  const personaRoot = path.join(testRoot, "runtime", "current-state", "persona");
  await mkdir(personaRoot, { recursive: true });
  for (const version of inventory.persona.versions) await writeFile(path.join(personaRoot, path.basename(version.source_path)), await readFile(version.source_path));
  await writeFile(path.join(personaRoot, "current-manifest.json"), await readFile(inventory.persona.manifest.source_path));
  const absentNewThread = foregroundInjectionDecision(null, "new-thread");
  const absentPostCompaction = foregroundInjectionDecision(null, "post-compaction");
  if (absentNewThread.inject || absentPostCompaction.inject) throw new Error("NOT_INSTANTIATED foreground must not inject");
  return {
    agents: { object_id: agentsCanonical.object_id, revision: agentsCanonical.revision, source_sha256: inventory.agents.current.sha256, history_version_count: 0 },
    persona: { current_source_identity: inventory.persona.current.source_identity, current_sha256: inventory.persona.current.sha256, version_count: inventory.persona.versions.length, historical_version_count: inventory.persona.historical_version_count, runtime_contract: "test-only read-only runtime source; no new canonical kind" },
    foreground: { state: "NOT_INSTANTIATED", current_object_created: false, history_count: 0, new_thread: "NO_INJECTION", post_compaction: "NO_INJECTION" },
  };
}

export async function runForegroundFirstCreateCanary({ canaryRoot }) {
  if (await exists(canaryRoot)) throw new Error("foreground canary root already exists");
  await mkdir(canaryRoot, { recursive: true });
  const revisions = ["foreground.canary.rev.1", "foreground.canary.rev.2", "foreground.canary.rev.3", "foreground.canary.rev.4"];
  const revisionId = () => revisions.shift();
  const now = () => new Date("2026-10-03T04:00:00.000Z");
  const checks = {};
  try {
    checks.absent_no_injection = !foregroundInjectionDecision(null, "new-thread").inject && !foregroundInjectionDecision(null, "post-compaction").inject;
    let state = applyForegroundFixtureState(null, { actor: "nightg", action: "create", content: "合成眼前页，仅用于转换测试。", input_mode: "authored_text", visibility: "public" }, { now, revisionId }).state;
    const pageId = state.page_id;
    checks.first_create = state.current.revision === "foreground.canary.rev.1" && state.current.author === "nightg" && state.history.length === 0;
    checks.trigger_matrix = ["new-thread", "post-compaction", "explicit-view"].every((trigger) => foregroundInjectionDecision(state, trigger).inject) && !foregroundInjectionDecision(state, "ordinary-turn").inject;
    state = applyForegroundFixtureState(state, { actor: "nightg", action: "replace", content: "合成替换正文。", input_mode: "authored_text" }, { now, revisionId }).state;
    checks.replace_history = state.page_id === pageId && state.current.revision === "foreground.canary.rev.2" && state.history.length === 1 && state.history[0].history_state === "superseded";
    const archived = applyForegroundFixtureState(state, { actor: "nightg", action: "archive" }, { now, revisionId }).state;
    checks.archive_no_injection = archived.current === null && archived.history.at(-1).history_state === "archived" && !foregroundInjectionDecision(archived, "new-thread").inject;
    const recreated = applyForegroundFixtureState(archived, { actor: "nightg", action: "create", content: "合成再次创建正文。", input_mode: "authored_text" }, { now, revisionId }).state;
    const deleted = applyForegroundFixtureState(recreated, { actor: "nightg", action: "delete" }, { now, revisionId }).state;
    checks.delete_no_injection = deleted.current === null && deleted.history.at(-1).history_state === "deleted_current" && !foregroundInjectionDecision(deleted, "post-compaction").inject;
    checks.disable_no_injection = !foregroundInjectionDecision(disableForegroundFixture(recreated), "new-thread").inject;
    const rejected = [];
    for (const actor of ["qingling", "classifier", "background", "summarizer"]) {
      try { applyForegroundFixtureState(null, { actor, action: "create", content: "越权", input_mode: "authored_text" }, { now, revisionId }); } catch { rejected.push(actor); }
    }
    try { applyForegroundFixtureState(null, { actor: "nightg", action: "create", content: "派生", input_mode: "authored_text", chat_summary: "禁止" }, { now, revisionId }); } catch { rejected.push("chat-derived"); }
    checks.permission_negatives = rejected.length === 5;
    checks.active_empty = "NOT_SUPPORTED_BY_CURRENT_CONTRACT";
    await writeFile(path.join(canaryRoot, "private-state.json"), `${JSON.stringify(state)}\n`, "utf8");
    if (Object.values(checks).some((value) => value === false)) throw new Error("foreground first-create canary failed");
  } finally {
    await rm(canaryRoot, { recursive: true, force: true });
  }
  const evidence = { schema_version: "m7-foreground-first-create-canary-v1", test_only: true, checks, content_retained: false, canary_root_removed: !(await exists(canaryRoot)) };
  evidence.evidence_hash = integrityHash(evidence);
  return evidence;
}
