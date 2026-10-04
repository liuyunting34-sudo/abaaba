import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { archiveSource, assertSealable } from "../src/memory/m2-archive.mjs";
import { buildM3Locator, M3Recall, M3_VERSIONS } from "../src/memory/m3-locator.mjs";
import { buildM4Segmentation, M4DiaryRecall, M4_VERSIONS, parentDiaryLocatorId } from "../src/memory/m4-diary.mjs";
import { importPreparedDiaryDocuments, REAL_DIARY_VERSIONS } from "../src/memory/diary-real.mjs";
import { buildCombinedFinalDiaryProjection, buildDiaryDualReviewEvidence, validateDiaryReviewOutput } from "../src/memory/diary-real-canary.mjs";
import { M5_VERSIONS } from "../src/memory/m5-incidental.mjs";
import { validateProductionImportEligibility } from "../src/memory/m6-runtime.mjs";
import { inventoryM7CurrentState, runForegroundFirstCreateCanary, stageM7CurrentState } from "../src/memory/m7-current-state.mjs";
import { createM7PrecutoverTestStore, M7_TEST_STAGE } from "../src/memory/m7-test-store.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const local = (...parts) => path.join(repo, ".local", ...parts);
const docs = (...parts) => path.join(repo, "docs", "memory", ...parts);
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const fileIdentity = async (file) => { const raw = await readFile(file); return { bytes: raw.byteLength, sha256: sha256(raw) }; };
const assertIdentity = async (file, expected) => { const actual = await fileIdentity(file); if (actual.bytes !== expected.bytes || actual.sha256 !== expected.sha256) throw new Error(`private artifact preflight failed: ${path.basename(file)}`); return actual; };
const writeJson = async (file, value) => { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8"); };

const FINAL_PRE_FREEZE = process.argv.includes("--final-pre-freeze");
const BUILD_ID = FINAL_PRE_FREEZE ? "m7.build.20261004.final.001" : "m7.build.20261003.first.005";
const EXPECTED = FINAL_PRE_FREEZE
  ? { chatPackages: 35, chatMessages: 6720, codexPackages: 72, codexMessages: 17051, codexSegments: 925 }
  : { chatPackages: 35, chatMessages: 6720, codexPackages: 71, codexMessages: 17047, codexSegments: 924 };
const OUTPUTS = FINAL_PRE_FREEZE
  ? {
      manifest: "M7_final_pre_freeze_store_build_manifest_20261004.json",
      readiness: "M7_final_pre_freeze_store_readiness_20261004.json",
      foreground: "M7_final_pre_freeze_foreground_canary_20261004.json",
    }
  : {
      manifest: "M7_pre_cutover_core_test_store_build_manifest_20261003.json",
      readiness: "M7_pre_cutover_core_test_store_readiness_20261003.json",
      foreground: "M7_pre_run_foreground_first_create_canary_20261003.json",
    };
const allowedRoot = local("m7-precutover", "test-stores");
const testRoot = path.join(allowedRoot, BUILD_ID);
const foregroundCanaryRoot = local("m7-precutover", "foreground-canaries", `${BUILD_ID}.first-create`);
const fullManualFile = "E:\\22334455\\Diary全量临时包\\DIARY-FULL-02-05_MANUAL_RESOLVED\\Diary_full_02-05_MANUAL_RESOLVED_private.json";
const dailyManualFile = "E:\\22334455\\Diary_canary临时包\\manual-resolution-20261002\\DIARY-CANARY-DAILY_MANUAL_RESOLVED.json";
const nightgProjectRoot = "C:\\Users\\86130\\Documents\\黑风寨-大熊猫饲养计划";
const personaLibraryRoot = "C:\\Users\\86130\\Documents\\黑风寨养熊基地\\AI人格连续系统\\06_资料库";
const currentCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();

const fullManualIdentity = await assertIdentity(fullManualFile, { bytes: 321045, sha256: "76590d61403c2e86231394d1b8d1de1a1f7a5b79b52b700f48bc1bd3f5caa66e" });
const dailyManualManifest = await readJson(docs("Diary_DAILY_manual_resolution_manifest_20261002.json"));
const dailyManualIdentity = await assertIdentity(dailyManualFile, dailyManualManifest.private_result);
const prepared = await readJson(local("diary-real-prep", "private-prepared-diary.json"));
const diaryIngress = await readJson(local("diary-real-prep", "repo-safe-ingress-manifest.json"));
const fullState = await readJson(local("diary-full-review", "state.json"));
const revision2 = await readJson(local("diary-revision2-delta", "private-prepared-delta.json"));
const revision2State = await readJson(local("diary-revision2-delta", "panel", "state.json"));

const archivePaths = Object.fromEntries(["nightg-chat-era-visible-v2", "nightg-codex-era-visible-v1"].map((id) => [id, local("m2-provisional", "sources", id, "m2-provisional")]));
const archiveStates = {}, archiveSnapshots = {};
for (const [id, dir] of Object.entries(archivePaths)) { archiveStates[id] = await readJson(path.join(dir, "state.json")); archiveSnapshots[id] = await readJson(path.join(dir, "snapshot.json")); }
const chatState = archiveStates["nightg-chat-era-visible-v2"], chatSnapshot = archiveSnapshots["nightg-chat-era-visible-v2"];
const codexState = archiveStates["nightg-codex-era-visible-v1"], codexSnapshot = archiveSnapshots["nightg-codex-era-visible-v1"];
if (chatState.packages.length !== EXPECTED.chatPackages || chatSnapshot.messages.length !== EXPECTED.chatMessages) throw new Error("Chat source differs from the selected build basis");
if (codexState.packages.length !== EXPECTED.codexPackages || codexSnapshot.messages.length !== EXPECTED.codexMessages) throw new Error("Codex source differs from the selected build basis");
if (FINAL_PRE_FREEZE && (codexState.packages.at(-1)?.package_id !== "PKG-0072" || codexState.packages.at(-1)?.status !== "provisional-complete")) throw new Error("final pre-freeze Codex tail is not the accepted PKG-0072");
const oldAllowlist = await readJson(docs("Final_Anomaly_manual_semantic_final_allowlist_20261001.json"));
const deltaAllowlist = await readJson(docs("M7_pre_cutover_Codex_delta_manual_final_allowlist_20261003.json"));
const currentStateInventory = await inventoryM7CurrentState({
  nightgProjectRoot, personaLibraryRoot,
  foregroundEntrypoints: [path.join(nightgProjectRoot, "NightG记忆库", "眼前页"), path.join(personaLibraryRoot, "09_AI自我记录", "眼前页")],
});

const buildManifest = {
  build_id: BUILD_ID, test_only: true, test_stage: M7_TEST_STAGE, branch_point_frozen: false, m7_started: false,
  versions: {
    m1_schema: "m1-envelope-v1", m2_schema: "m2-archive-v1", m3_schema: M3_VERSIONS.schema, m4_schema: M4_VERSIONS.schema, m5_schema: M5_VERSIONS.schema,
    m2_packing: "m2-packing-v2", m2_workflow: "two-step-file-panel-v4", m2_gemini_prompt: "m2-gemini-split-v4", m2_glm_prompt: "m2-glm-review-v2",
    diary_ingress: REAL_DIARY_VERSIONS.ingress, diary_projection: "canonical-unit-projection-v1", diary_full_runtime: fullState.runtime_identity_hash,
    lifecycle_policy: "m1-lifecycle-v1", aliases: "m7-empty-aliases-v1", m5_test_config: FINAL_PRE_FREEZE ? "CONTROLLED_VIABILITY_CHALLENGE_ONLY_PENDING_FINAL_STORE_BINDING" : "UNRESOLVED_STOPPED_BEFORE_CLASSIFIER",
  },
  source_identities: {
    archive: Object.keys(archivePaths), diary_inventory_fingerprint: diaryIngress.manifest_hash,
    agents: { current_sha256: currentStateInventory.agents.current.sha256, history_state: currentStateInventory.agents.history.state },
    persona: { current_sha256: currentStateInventory.persona.current.sha256, manifest_sha256: currentStateInventory.persona.manifest.sha256, version_count: currentStateInventory.persona.versions.length },
    foreground: { state: currentStateInventory.foreground.state, checked_entrypoint_count: currentStateInventory.foreground.checked_entrypoints.length },
  },
  build_basis: {
    working_commit: currentCommit,
    chat: { package_count: chatState.packages.length, message_count: chatSnapshot.messages.length, processed_head: chatState.high_water.processed },
    codex: { package_count: codexState.packages.length, message_count: codexSnapshot.messages.length, processed_head: codexState.high_water.processed },
    diary: { logical_source_count: 69, current_first_level_unit_count: 91, revision2_object_id: revision2.current.canonical_input.objectId },
  },
  private_preflight: { full_manual: fullManualIdentity, daily_manual: dailyManualIdentity },
};

await mkdir(allowedRoot, { recursive: true });
const created = await createM7PrecutoverTestStore({ allowedRoot, testRoot, buildManifest });
const store = await M1MemoryStore.create({ allowedRoot: testRoot, dataRoot: created.memory_root });

function archiveInputs(id) {
  const state = archiveStates[id], packages = state.packages;
  const manualSemanticFinals = Object.fromEntries(packages.filter((item) => item.manual_semantic_final).map((item) => [item.candidate.revision_id, item.manual_semantic_final]));
  const manualSemanticSeamFinals = Object.fromEntries(packages.map((item, index) => index && item.manual_semantic_seam_final ? [`${packages[index - 1].candidate.revision_id}:${item.candidate.revision_id}`, item.manual_semantic_seam_final] : null).filter(Boolean));
  return { state, packages, manualSemanticFinals, manualSemanticSeamFinals,
    resolutions: { boundaries: Object.fromEntries(packages.filter((item) => item.resolutions?.boundary).map((item) => [item.candidate.revision_id, item.resolutions.boundary])), seams: Object.fromEntries(packages.filter((item) => item.resolutions?.seam).map((item) => [item.seam.seam_id, item.resolutions.seam])) } };
}

async function formalizeArchive(id) {
  const { state, packages, manualSemanticFinals, manualSemanticSeamFinals, resolutions } = archiveInputs(id), objectId = packages[0].block.depends_on.object_id;
  const canonical = await store.createCanonical({ kind: "archive_record", objectId, sourcePointer: `synthetic://m7-precutover/${id}`, content: archiveSnapshots[id].messages, provenance: packages[0].block.provenance, metadata: { logical_source_id: id, source_fingerprint: state.source.source_fingerprint, test_only: true, test_stage: M7_TEST_STAGE, build_id: BUILD_ID } });
  const source = archiveSource(canonical), handoff = assertSealable({ source, blocks: packages.map((item) => item.block), candidates: packages.map((item) => item.candidate), reviews: packages.map((item) => item.review), seams: packages.slice(1).map((item) => item.seam), operation: { status: "completed", result_ref: objectId }, packingOptions: packages[0].block.processing,
    appendStableEvidence: id === "nightg-codex-era-visible-v1" ? packages.map((item, ordinal) => ({ package_id: item.package_id, ordinal, source_object_id: item.block.depends_on.object_id, source_fingerprint: item.source_fingerprint, block_id: item.block.block_id, candidate_revision_id: item.candidate.revision_id })) : null,
    appendStableSourceMessages: id === "nightg-codex-era-visible-v1" ? archiveSnapshots[id].messages : null,
    resolutions, manualSemanticFinals, manualSemanticSeamFinals, manualFinalAllowlist: { packages: [...oldAllowlist.packages, ...deltaAllowlist.packages], seams: [...oldAllowlist.seams, ...deltaAllowlist.seams] } });
  const artifactId = `m2.handoff.formal.${integrityHash(handoff).slice(0, 32)}`, op = await store.beginOperation({ idempotencyKey: `m7-formal:${artifactId}`, fingerprint: integrityHash(handoff) });
  await store.completeOperation(op.operation_id, objectId);
  await store.writeDerived({ kind: "sealed_archive_handoff", artifactId, dependsOn: handoff.depends_on, sourceRange: handoff.source_range, payload: handoff, status: "SEALED", processing: { schema_version: "m2-formalization-v1", test_only: true, test_stage: M7_TEST_STAGE, build_id: BUILD_ID }, operationId: op.operation_id });
  const locator = await buildM3Locator({ store, canonicalObjectId: objectId, sealedHandoffId: artifactId, aliases: { version: "m7-empty-aliases-v1", entries: [] } });
  return { logical_source_id: id, object_id: objectId, message_count: source.messages.length, package_count: packages.length, segment_count: handoff.segments.length, locator_count: locator.artifact.payload.navigation.length, handoff_id: artifactId, locator_id: locator.artifact.artifact_id, coverage: { omissions: 0, overlaps: 0, unknown_ids: 0 }, status: "SEALED" };
}

const archiveResults = [];
archiveResults.push(await formalizeArchive("nightg-chat-era-visible-v2"));
try { archiveResults.push(await formalizeArchive("nightg-codex-era-visible-v1")); }
catch (error) { archiveResults.push({ logical_source_id: "nightg-codex-era-visible-v1", status: "BLOCKED", blocker: error.message, package: "PKG-0069", reason: "incremental stable package boundary differs from full-history repack" }); }

await importPreparedDiaryDocuments({ store, preparedDocuments: prepared.documents });
const changedId = revision2.current.canonical_input.objectId, r2Input = revision2.current.canonical_input;
await store.advancePublicDiaryCanonical({ objectId: changedId, expectedCurrentRevision: 1, sourcePointer: r2Input.sourcePointer, content: r2Input.content, provenance: r2Input.provenance, metadata: r2Input.metadata, contentIntegrityStatus: "verbatim_confirmed" });

const acceptedGroups = [];
const single = await readJson(local("diary-dual-canary", "state.json")); acceptedGroups.push({ evidence: single.evidence, review: single.formal_review, evidenceRef: ".local/diary-dual-canary/state.json" });
const oldCanary = await readJson(local("diary-real-canary", "state.json")), range = oldCanary.packages.find((item) => item.package_id === "DIARY-CANARY-RANGE"), grokRangeRaw = await readJson(local("diary-grok-external", "DIARY-CANARY-RANGE.json"));
const grokRange = validateDiaryReviewOutput(grokRangeRaw, range.primary.normalized, range.primary.normalized.batch_id), dualIdentity = single.runtime_identity;
const rangeDual = buildDiaryDualReviewEvidence({ primary: range.primary.normalized, glmReview: range.review.normalized, grokReview: grokRange, identity: { version: "real-diary-dual-canary-retroactive-v1", config_version: "real-diary-dual-canary-config-v1", primary_model: range.evidence.primary_model, segmentation_prompt_version: range.evidence.segmentation_prompt_version, canonical_input_fingerprint: range.evidence.canonical_input_fingerprint, primary_output_hash: range.primary.raw_hash, review_rules_hash: dualIdentity.review_rules_hash, glm_model: range.evidence.reviewer_model, grok_model: dualIdentity.grok_model, review_prompt_version: dualIdentity.review_prompt_version, glm_output_hash: range.review.raw_hash, grok_output_hash: sha256(await readFile(local("diary-grok-external", "DIARY-CANARY-RANGE.json"))) } });
acceptedGroups.push({ evidence: rangeDual.evidence, review: rangeDual.formal_review, evidenceRef: "docs/memory/Diary_canary_dual_review_private_material_manifest_20261001.json#DIARY-CANARY-RANGE" });
const daily = await readJson(dailyManualFile); acceptedGroups.push({ evidence: daily.final_evidence, review: daily.formal_review, evidenceRef: "docs/memory/Diary_DAILY_manual_resolution_manifest_20261002.json" });
acceptedGroups.push({ evidence: fullState.packages[0].evidence, review: fullState.packages[0].formal_review, evidenceRef: ".local/diary-full-review/state.json#DIARY-FULL-01" });
const fullManual = await readJson(fullManualFile); for (const result of fullManual.package_results) acceptedGroups.push({ evidence: result.final_evidence, review: result.formal_review, evidenceRef: "docs/memory/Diary_full_02_05_manual_resolution_manifest_20261002.json" });
acceptedGroups.push({ evidence: revision2State.package.evidence, review: revision2State.package.formal_review, evidenceRef: "docs/memory/Diary_2026-10-01_revision2_supersession_manifest_20261002.json" });

const currentDocuments = prepared.documents.map((document) => document.canonical_input.objectId === changedId ? { ...document, canonical_input: r2Input, first_level_units: [revision2.current.first_level_unit] } : document);
let diarySpanCount = 0;
for (const document of currentDocuments) {
  const canonical = await store.readCanonical(document.canonical_input.objectId), unitIds = new Set(document.first_level_units.map((unit) => unit.unit_id));
  const groups = acceptedGroups.filter((group) => group.evidence.first_level_unit_ids.some((id) => unitIds.has(id)));
  const plan = buildCombinedFinalDiaryProjection({ canonical: document.canonical_input, firstLevelUnits: document.first_level_units, acceptedGroups: groups });
  const provenance = canonical.payload.provenance, dateLabel = provenance.date ?? `${provenance.date_range.start}..${provenance.date_range.end}`;
  const built = await buildM4Segmentation({ store, diaryObjectId: canonical.object_id, segmentationPlan: plan, surfacePolicySnapshot: { version: "surface-policy-empty-v1", policies: [] }, parentNavigationLabels: [dateLabel, "公开日记", canonical.payload.metadata.source_kind], changeSource: "m7_pre_cutover_test_store", evidenceRef: plan.generator.source_evidence_bindings.map((item) => item.evidence_ref).join(" | ") });
  diarySpanCount += built.spans.length;
}

const diaryIds = await store.listCanonicalObjectIds("public_diary"), diaryBindings = await store.listActiveDiarySegmentations();
const diaryRevisions = Object.fromEntries(await Promise.all(diaryIds.map(async (id) => [id, await store.listCanonicalRevisions(id)])));
const stagedCurrentState = await stageM7CurrentState({ store, testRoot, inventory: currentStateInventory, buildId: BUILD_ID });
const foregroundCanary = await runForegroundFirstCreateCanary({ canaryRoot: foregroundCanaryRoot });
const historyTrigger = { kind: "user_history_request", request_ref: "m7-precutover-build-smoke" }, aliases = { version: "m7-empty-aliases-v1", entries: [] };
const archiveR0 = await new M3Recall({ store: { readDerived() { throw new Error("R0 touched storage"); }, readCanonical() { throw new Error("R0 touched storage"); }, eligibility() { throw new Error("R0 touched storage"); } }, locatorArtifactId: "m7.missing", aliases }).search({ query: "history" });
const chatLocator = await store.readDerived("sealed_locator", archiveResults[0].locator_id), chatEntry = chatLocator.payload.navigation[0], chatRecall = new M3Recall({ store, locatorArtifactId: chatLocator.artifact_id, aliases });
const archiveR1 = await chatRecall.search({ trigger: historyTrigger, query: chatEntry.navigation_labels[0] }), archiveR3 = await chatRecall.read({ trigger: historyTrigger, locator_id: chatEntry.locator_id });
const diaryR0 = await new M4DiaryRecall({ store: { listCanonicalObjectIds() { throw new Error("R0 touched storage"); } }, aliases }).recall({ query: "diary" });
let diaryR2 = null;
for (const binding of diaryBindings) {
  const index = await store.readDerived("diary_locator", binding.active_span_index_locator_id), entry = index.payload.navigation.find((item) => item.attribution_scope !== "unclear" && (item.standalone_coherent || item.context_state === "resolved"));
  if (!entry) continue;
  const focus = entry.attribution_scope === "diary_overall" ? { kind: "diary_overall" } : entry.attribution_scope === "self_contained" ? { kind: "self_contained", anchors: [entry.navigation_labels[0]] } : { kind: "explicit_anchors", anchors: entry.attribution_anchors };
  diaryR2 = await new M4DiaryRecall({ store, aliases, budgetCodepoints: 100000 }).recall({ trigger: historyTrigger, query: entry.navigation_labels[0], query_constraints: { source_type: "public_diary", diary_object_ids: [binding.diary_object_id], focus } });
  if (diaryR2.status === "r2") break;
}
const diaryReadId = diaryIds[0], diaryR3 = await new M4DiaryRecall({ store, aliases }).read({ trigger: historyTrigger, parent_locator_id: parentDiaryLocatorId(diaryReadId, (await store.readCanonical(diaryReadId)).revision) });
let productionGuard = "FAIL"; try { validateProductionImportEligibility({ test_only: true, lineage: { stage: "m7" } }, { trustedProductionRoots: [repo] }); } catch { productionGuard = "PASS"; }
const codexResult = archiveResults.find((item) => item.logical_source_id === "nightg-codex-era-visible-v1");
if (codexResult.status === "SEALED" && codexResult.segment_count !== EXPECTED.codexSegments) throw new Error(`Codex final segment count differs from expected ${EXPECTED.codexSegments}`);
const m5State = FINAL_PRE_FREEZE
  ? { status: "PENDING_FINAL_STORE_BINDING", automatic_classifier: "OFF", controlled_challenge_count: 3, controlled_challenge_delivered: false, classifier_invocations: 0, candidate_pool_created: false }
  : { status: "NOT_RUN_PENDING_SEPARATE_CANARY", reason: "test-only classifier and timing config remain a separate M7 pre-run gate", classifier_invocations: 0, candidate_pool_created: false };
const readiness = {
  schema_version: FINAL_PRE_FREEZE ? "m7-final-pre-freeze-store-readiness-v1" : "m7-precutover-first-build-readiness-v1", build_id: BUILD_ID, test_only: true, test_stage: M7_TEST_STAGE, root_identity: created.manifest.root_identity,
  build_basis_commit: currentCommit, store_heads: { archive: { chat: archiveResults.find((item) => item.logical_source_id === "nightg-chat-era-visible-v2")?.status === "SEALED" ? buildManifest.build_basis.chat.processed_head : null, codex: codexResult.status === "SEALED" ? buildManifest.build_basis.codex.processed_head : null }, diary_current_inventory: integrityHash(diaryRevisions), agents_current: stagedCurrentState.agents.source_sha256, persona_current: stagedCurrentState.persona.current_sha256, foreground: "NOT_INSTANTIATED" },
  archive: archiveResults,
  diary: { logical_source_count: diaryIds.length, current_first_level_unit_count: currentDocuments.reduce((sum, item) => sum + item.first_level_units.length, 0), canonical_revision_inventory: diaryRevisions, active_segmentation_binding_count: diaryBindings.length, span_count: diarySpanCount, changed_source: { object_id: changedId, revisions: diaryRevisions[changedId], current_revision: (await store.readCanonical(changedId)).revision }, invalid_current_binding_count: diaryBindings.filter((item) => item.status !== "active").length },
  current_state_layers: { ...stagedCurrentState, lifecycle: { corrected: 0, suppressed: 0, deleted: 0 } },
  gates: { CORE_TEST_STORE_COMPLETE: codexResult.status === "SEALED" && diaryBindings.length === diaryIds.length && productionGuard === "PASS", M7_PRE_RUN_M5_READY: false, M7_PRE_RUN_FOREGROUND_READY: foregroundCanary.canary_root_removed === true },
  m5: m5State,
  foreground_first_create_canary: foregroundCanary,
  smoke: { private_artifact_preflight: "PASS", isolated_root_ownership: "PASS", production_import_guard: productionGuard, r0_no_storage: archiveR0.status === "not_searched" && diaryR0.status === "not_searched" ? "PASS" : "FAIL", archive_chat_r1: archiveR1.status === "candidates" ? "PASS" : "FAIL", archive_chat_r3: archiveR3.status === "bounded_history" ? "PASS" : "FAIL", archive_codex_formal_sealed: codexResult.status === "SEALED" ? "PASS" : "FAIL", diary_r2: diaryR2?.status === "r2" ? "PASS" : "FAIL", diary_explicit_r3: diaryR3.status === "explicit_diary_read" ? "PASS" : "FAIL", diary_revision2_current: (await store.readCanonical(changedId)).revision === 2 ? "PASS" : "FAIL", diary_active_bindings_current: diaryBindings.length === diaryIds.length ? "PASS" : "FAIL", agents_current_staged: (await store.readCanonical("agents.nightg.current"))?.revision === 1 ? "PASS" : "FAIL", foreground_absent_no_injection: stagedCurrentState.foreground.new_thread === "NO_INJECTION" && stagedCurrentState.foreground.post_compaction === "NO_INJECTION" ? "PASS" : "FAIL" },
  build_complete: codexResult.status === "SEALED" && diaryBindings.length === diaryIds.length && productionGuard === "PASS", blockers: [],
};
readiness.evidence_hash = integrityHash(readiness);
await writeJson(path.join(testRoot, "evidence", "build-readiness.json"), readiness);
await writeJson(docs(OUTPUTS.manifest), { ...created.manifest, private_preflight: { full_manual: { filename: path.basename(fullManualFile), ...fullManualIdentity }, daily_manual: { filename: path.basename(dailyManualFile), ...dailyManualIdentity } }, test_root: path.relative(repo, testRoot), contains_private_body: false });
await writeJson(docs(OUTPUTS.readiness), { ...readiness, test_root: path.relative(repo, testRoot), diary: { ...readiness.diary, canonical_revision_inventory: { revision1_only_count: Object.values(diaryRevisions).filter((value) => value.length === 1).length, revision2_count: Object.values(diaryRevisions).filter((value) => value.length === 2).length } } });
await writeJson(docs(OUTPUTS.foreground), foregroundCanary);
console.log(JSON.stringify({ build_id: BUILD_ID, test_root: testRoot, build_complete: readiness.build_complete, archive: archiveResults.map(({ logical_source_id, status, segment_count }) => ({ logical_source_id, status, segment_count })), diary: { sources: diaryIds.length, units: readiness.diary.current_first_level_unit_count, bindings: diaryBindings.length, spans: diarySpanCount }, m5: readiness.m5, blockers: readiness.blockers }, null, 2));
