import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { integrityHash, validateProvenance } from "../src/memory/contracts.mjs";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { M4DiaryRecall, buildM4Segmentation, diaryRange } from "../src/memory/m4-diary.mjs";
import { batchDiaryUnits, buildRealDiaryIngressManifest, importPreparedDiaryDocuments, invokeDiaryFirstRead, preparePublicDiaryMarkdown, repoSafeDerivationManifest, verifyDiarySourceAdvance } from "../src/memory/diary-real.mjs";
import { buildDiaryDualReviewEvidence, buildDiaryManualResolution, buildDiaryReviewInput, buildFinalDiaryPlan, buildFinalDiaryProjection, renderDiaryUnitForModel, validateDiaryPrimaryOutput, validateDiaryReviewOutput } from "../src/memory/diary-real-canary.mjs";

const NOW = () => new Date("2026-10-01T08:00:00.000Z");
const HASH = "a".repeat(64);
const trigger = { kind: "user_history_request", request_ref: "real-diary-test" };
const aliases = { version: "real-diary-alias-v1", entries: [] };

async function withStore(fn) {
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-real-diary-"));
  try { await fn({ store: await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(allowedRoot, "memory"), now: NOW }), dataRoot: path.join(allowedRoot, "memory") }); }
  finally { await rm(allowedRoot, { recursive: true, force: true }); }
}

function realPlan(canonical, { scope, text = canonical.payload.content, unitId = "unit.real.0001", labels = ["抱抱与散步"], finalStatus = "PASS" } = {}) {
  const full = diaryRange(canonical.object_id, canonical.revision, 0, Array.from(text).length);
  return {
    generator: { kind: "real_diary_two_step_v1", version: "real-v1", config_version: "cfg-v1", primary_model: "primary-model", reviewer_model: "review-model", segmentation_prompt_version: "seg-v1", review_prompt_version: "review-v1", batch_id: "batch-real-0001", canonical_input_fingerprint: HASH, first_level_unit_ids: [unitId], primary_output_hash: HASH, review_output_hash: HASH, final_status: finalStatus },
    first_level_units: [{ unit_id: unitId, source_range: full, date_scope: scope }],
    coverage_review: { meaning_changing_residuals: "covered", reviewer: "thin-review" },
    spans: [{ source_unit_id: unitId, date_scope: scope, primary_range: full, navigation_labels: labels, standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: ["抱抱"], context_required: false, required_context_ranges: [] }],
  };
}

async function createAndBuild(store, { id, date, dateRange, scope, content = "今天散步以后抱抱了。", labels } = {}) {
  const provenance = { historical_read_only: true, source_era: "diary", source_type: "public_diary", source_range: `${id}:full`, ...(date ? { date } : { date_range: dateRange }) };
  const canonical = await store.createCanonical({ kind: "public_diary", objectId: id, sourcePointer: `private-diary://${id}`, content, provenance, metadata: { diary_first_level_unit_ids: ["unit.real.0001"] } });
  const built = await buildM4Segmentation({ store, diaryObjectId: id, segmentationPlan: realPlan(canonical, { scope, labels }), surfacePolicySnapshot: { version: "empty", policies: [] }, parentNavigationLabels: [date ?? `${dateRange.start}..${dateRange.end}`, "公开日记"], changeSource: "real_diary_two_step_v1", evidenceRef: "evidence-test" });
  return { canonical, built };
}

const recall = (store) => new M4DiaryRecall({ store, aliases, budgetCodepoints: 500 });
const query = (constraints) => ({ trigger, query: "抱抱", query_constraints: { source_type: "public_diary", focus: { kind: "self_contained", anchors: ["抱抱"] }, ...constraints } });

test("Diary provenance accepts date_range and rejects malformed or missing date evidence", () => {
  assert.deepEqual(validateProvenance({ historical_read_only: true, source_era: "diary", source_type: "public_diary", source_range: "x", date_range: { start: "2026-05-25", end: "2026-05-26" } }).date_range, { start: "2026-05-25", end: "2026-05-26" });
  assert.throws(() => validateProvenance({ historical_read_only: true, source_era: "diary", source_type: "public_diary", source_range: "x", date_range: { start: "2026-05-26", end: "2026-05-25" } }), /date_range/);
  assert.throws(() => validateProvenance({ historical_read_only: true, source_era: "diary", source_type: "public_diary", source_range: "x" }), /date, date_range, or time_range/);
});

test("real Diary generator fails closed on evidence, unit, context, and gap-contract defects", async () => {
  await withStore(async ({ store }) => {
    const id = "diary.public.real.validation", scope = { kind: "single_date", start: "2026-06-25", end: "2026-06-25", basis: "filename_only" };
    const canonical = await store.createCanonical({ kind: "public_diary", objectId: id, sourcePointer: "private-diary://validation", content: "甲。乙。", provenance: { historical_read_only: true, source_era: "diary", source_type: "public_diary", source_range: "validation:full", date: "2026-06-25", date_basis: "filename_only" }, metadata: { diary_first_level_unit_ids: ["unit.real.0001"] } });
    const base = realPlan(canonical, { scope });
    const build = (plan) => buildM4Segmentation({ store, diaryObjectId: id, segmentationPlan: plan, surfacePolicySnapshot: { version: "empty", policies: [] }, parentNavigationLabels: ["2026-06-25", "公开日记"] });
    const missing = structuredClone(base); delete missing.generator.review_output_hash; await assert.rejects(() => build(missing), /review_output_hash/);
    const flagged = structuredClone(base); flagged.generator.final_status = "FLAGGED"; await assert.rejects(() => build(flagged), /not final/);
    const gap = structuredClone(base); delete gap.coverage_review; await assert.rejects(() => build(gap), /residual coverage/);
    const partial = structuredClone(base); partial.generator.first_level_unit_ids = ["unit.other"]; await assert.rejects(() => build(partial), /canonical first-level unit set/);
    const crossing = structuredClone(base); crossing.first_level_units[0].source_range = { ...crossing.first_level_units[0].source_range, end_codepoint_exclusive: 2 }; await assert.rejects(() => build(crossing), /crosses its first-level unit/);
    const policy = structuredClone(base); policy.spans[0].no_auto_surface = true; const built = await build(policy); assert.equal(built.index.payload.surface_policy_snapshot.policies.length, 0); assert.equal("no_auto_surface" in built.spans[0].payload, false);
  });
});

test("prepared ingress creates canonical and parent locator before segmentation and replays identically", async () => {
  await withStore(async ({ store }) => {
    const prepared = preparePublicDiaryMarkdown({ logical_source_key: "daily:parent", source_name: "2026-06-25_日记.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-06-25", date_basis: "filename_only", content: "当天原文。" });
    const first = await importPreparedDiaryDocuments({ store, preparedDocuments: [prepared] }), second = await importPreparedDiaryDocuments({ store, preparedDocuments: [prepared] });
    assert.equal(first.length, 1); assert.equal(second[0].idempotent_replay, true); assert(await store.readDerived("diary_locator", first[0].parent_locator_id)); assert.equal(await store.activeDiarySegmentation(first[0].diary_object_id), null);
  });
});

test("advanced public diary revision can build and activate a fresh segmentation", async () => {
  await withStore(async ({ store }) => {
    const prepared = preparePublicDiaryMarkdown({ logical_source_key: "daily:advance", source_name: "2026-10-01_日记.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-10-01", date_basis: "filename_only", content: "旧正文。" });
    await importPreparedDiaryDocuments({ store, preparedDocuments: [prepared] });
    const canonical = await store.advancePublicDiaryCanonical({ objectId: prepared.canonical_input.objectId, expectedCurrentRevision: 1, sourcePointer: "private-diary://daily:advance?r=2", content: "旧正文。\n新增正文。", provenance: { ...prepared.canonical_input.provenance, source_range: "daily:advance:r2:full" }, metadata: { ...prepared.canonical_input.metadata, diary_first_level_unit_ids: ["diary.unit.advance.r2"] } });
    const scope = { kind: "single_date", start: "2026-10-01", end: "2026-10-01", basis: "filename_only" };
    const built = await buildM4Segmentation({ store, diaryObjectId: canonical.object_id, segmentationPlan: realPlan(canonical, { scope, text: canonical.payload.content, unitId: "diary.unit.advance.r2" }), surfacePolicySnapshot: { version: "empty", policies: [] }, parentNavigationLabels: ["2026-10-01", "公开日记"], changeSource: "source_advance_test", evidenceRef: "r2" });
    const active = await store.activeDiarySegmentation(canonical.object_id);
    assert.equal(active.canonical_revision, 2); assert.equal(active.active_segmentation_set_id, built.segmentation_set_id);
    assert.deepEqual(await store.listCanonicalRevisions(canonical.object_id), [1, 2]);
  });
});

test("accepted multi-source Diary evidence projects only the canonical document units", async () => {
  await withStore(async ({ store }) => {
    const prepared = preparePublicDiaryMarkdown({ logical_source_key: "daily:projection", source_name: "2026-10-01_日记.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-10-01", date_basis: "filename_only", content: "投影正文。" });
    await importPreparedDiaryDocuments({ store, preparedDocuments: [prepared] });
    const canonical = await store.readCanonical(prepared.canonical_input.objectId), unit = prepared.first_level_units[0], base = realPlan(canonical, { scope: unit.date_scope, text: canonical.payload.content, unitId: unit.unit_id });
    const otherId = "diary.unit.other.accepted", evidence = { ...base.generator, kind: "real_diary_two_step_v1", first_level_unit_ids: [unit.unit_id, otherId] };
    const reviewUnit = { unit_id: unit.unit_id, spans: base.spans.map(({ source_unit_id: _id, ...span }) => span) }, otherUnit = { unit_id: otherId, spans: [] };
    const projection = buildFinalDiaryProjection({ canonical: prepared.canonical_input, firstLevelUnits: prepared.first_level_units, review: { batch_id: evidence.batch_id, status: "PASS", units: [reviewUnit, otherUnit], flags: [] }, evidence, evidenceRef: "fixture://accepted-batch" });
    assert.deepEqual(projection.generator.first_level_unit_ids, [unit.unit_id]); assert.deepEqual(projection.generator.source_evidence_bindings[0].source_first_level_unit_ids, [unit.unit_id, otherId]);
    const built = await buildM4Segmentation({ store, diaryObjectId: canonical.object_id, segmentationPlan: projection, surfacePolicySnapshot: { version: "empty", policies: [] }, parentNavigationLabels: ["2026-10-01", "公开日记", "daily_document"], changeSource: "projection_test", evidenceRef: "fixture://accepted-batch" });
    assert.equal(built.spans.length, 1); assert.equal((await store.activeDiarySegmentation(canonical.object_id)).canonical_revision, 1);
  });
});

test("single date is R2; range exact-date remains R1; covering date_range and object ID permit R2", async () => {
  await withStore(async ({ store }) => {
    const singleScope = { kind: "single_date", start: "2026-06-25", end: "2026-06-25", basis: "filename_only" };
    const rangeScope = { kind: "source_date_range", start: "2026-05-25", end: "2026-05-26", basis: "source_heading" };
    await createAndBuild(store, { id: "diary.public.real.single", date: "2026-06-25", scope: singleScope });
    await createAndBuild(store, { id: "diary.public.real.range", dateRange: { start: "2026-05-25", end: "2026-05-26" }, scope: rangeScope });
    const r = recall(store);
    const single = await r.recall(query({ date: "2026-06-25" })); assert.equal(single.status, "r2"); assert.equal(single.date_scope.basis, "filename_only"); assert.equal(single.historical_read_only, true); assert.equal(single.instruction_authority, "none");
    const exactInsideRange = await r.recall(query({ date: "2026-05-25" })); assert.equal(exactInsideRange.status, "candidates"); assert.equal(exactInsideRange.candidates[0].date, null);
    const covered = await r.recall(query({ date_range: { start: "2026-05-25", end: "2026-05-26" } })); assert.equal(covered.status, "r2"); assert.deepEqual(covered.date_range, { start: "2026-05-25", end: "2026-05-26" });
    const byId = await r.recall(query({ diary_object_ids: ["diary.public.real.range"] })); assert.equal(byId.status, "r2"); assert.equal(byId.date_precision, "source_heading_range");
  });
});

test("same-date sources remain multiple R1 candidates and R1 is newest-first without changing uniqueness", async () => {
  await withStore(async ({ store }) => {
    for (const [suffix, date] of [["old", "2026-06-14"], ["other", "2026-06-14"], ["new", "2026-06-24"]]) await createAndBuild(store, { id: `diary.public.real.${suffix}`, date, scope: { kind: "single_date", start: date, end: date, basis: "body_and_filename" } });
    const r = recall(store), sameDate = await r.recall(query({ date: "2026-06-14" }));
    assert.equal(sameDate.status, "candidates"); assert.equal(sameDate.candidate_count, 2);
    const all = await r.recall(query({ date_range: { start: "2026-06-14", end: "2026-06-24" } }));
    assert.equal(all.status, "candidates"); assert.equal(all.candidate_count, 3); assert.equal(all.candidates[0].date, "2026-06-24");
  });
});

test("theme-only history search returns recent span R1 candidates, never R2, and omits duplicate parents", async () => {
  await withStore(async ({ store }) => {
    for (const [suffix, date] of [["old-theme", "2026-06-14"], ["new-theme", "2026-06-24"]]) await createAndBuild(store, { id: `diary.public.real.${suffix}`, date, scope: { kind: "single_date", start: date, end: date, basis: "body_and_filename" } });
    const result = await recall(store).recall(query({}));
    assert.equal(result.status, "candidates"); assert.equal(result.candidate_count, 0); assert.equal(result.candidates.length, 2); assert.equal(result.candidates[0].date, "2026-06-24"); assert(result.candidates.every((item) => item.kind === "span"));
  });
});

test("date_scope index mismatch degrades segmentation but keeps parent R1", async () => {
  await withStore(async ({ store, dataRoot }) => {
    const scope = { kind: "single_date", start: "2026-06-25", end: "2026-06-25", basis: "filename_only" }, { built } = await createAndBuild(store, { id: "diary.public.real.tamper", date: "2026-06-25", scope });
    const target = path.join(dataRoot, "derived", "diary_span", `${built.spans[0].artifact_id}.json`), value = JSON.parse(await readFile(target, "utf8"));
    value.payload.date_scope.basis = "body_and_filename"; const { integrity: _old, ...body } = value; value.integrity = integrityHash(body); await writeFile(target, `${JSON.stringify(value)}\n`, "utf8");
    const result = await recall(store).recall(query({ diary_object_ids: ["diary.public.real.tamper"] })); assert.equal(result.coverage, "incomplete"); assert.equal(result.candidates[0].kind, "parent");
  });
});

test("Markdown ingress preserves stable identity, exact legacy units, filename-only date, and repo-safe body exclusion", () => {
  const legacy = preparePublicDiaryMarkdown({ logical_source_key: "legacy:long", source_name: "long.md", source_kind: "legacy_continuous", source_era: "pre-v0.4", date_range: { start: "2026-05-19", end: "2026-05-26" }, content: "\n**2026-5-19 天气晴**\n甲。\n**2026-5-25 夜至 2026-5-26**\n乙。" });
  const daily = preparePublicDiaryMarkdown({ logical_source_key: "daily:2026-06-25", source_name: "2026-06-25_日记.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-06-25", date_basis: "filename_only", content: "没有正文日期，但原文保留。" });
  assert.equal(legacy.first_level_units.length, 2); assert.equal(legacy.first_level_units[1].date_scope.kind, "source_date_range"); assert.equal(daily.first_level_units[0].date_scope.basis, "filename_only");
  const revised = preparePublicDiaryMarkdown({ logical_source_key: "daily:2026-06-25", source_name: "2026-06-25_日记.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-06-25", date_basis: "filename_only", content: "内容机械修复。", revision: 2 });
  assert.equal(revised.canonical_input.objectId, daily.canonical_input.objectId); assert.notEqual(revised.source_document_hash, daily.source_document_hash);
  const renamed = preparePublicDiaryMarkdown({ logical_source_key: "daily:2026-06-25", source_name: "重命名后的文件.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-06-25", date_basis: "filename_only", content: daily.canonical_input.content });
  assert.equal(renamed.canonical_input.objectId, daily.canonical_input.objectId);
  const manifest = buildRealDiaryIngressManifest([legacy, daily]); assert.equal(manifest.contains_private_body, false); assert.doesNotMatch(JSON.stringify(manifest), /没有正文日期|甲。|乙。|C:\\/);
  assert.equal(batchDiaryUnits([...legacy.first_level_units, ...daily.first_level_units], { targetMinChars: 1, targetMaxChars: 30 }).flatMap((batch) => batch.unit_ids).length, 3);
  assert.throws(() => preparePublicDiaryMarkdown({ logical_source_key: "legacy:gap", source_name: "gap.md", source_kind: "legacy_continuous", source_era: "pre-v0.4", date_range: { start: "2026-05-19", end: "2026-05-19" }, content: "遗漏正文\n**2026-5-19**\n正文" }), /omits non-format content/);
});

test("Diary source advance proves CRLF normalization plus append and rejects drift", () => {
  const proof = verifyDiarySourceAdvance({ previousContent: "旧段。\n第二段。\n", currentContent: "旧段。\r\n第二段。\r\n新增段。\r\n" });
  assert.equal(proof.transform_id, "normalize_both_crlf_to_lf_then_compare_prefix_v1"); assert.equal(proof.prefix_verified, true); assert.equal(proof.appended_codepoints, 5);
  assert.throws(() => verifyDiarySourceAdvance({ previousContent: "旧段。\r\n", currentContent: "改写。\n新增。\n" }), /exact normalized previous prefix/);
  assert.throws(() => verifyDiarySourceAdvance({ previousContent: "旧段。\r\n", currentContent: "旧段。\n" }), /requires appended content/);
});

test("repo-safe evidence requires a supported final status and never contains raw outputs", () => {
  const evidence = { kind: "real_diary_two_step_v1", primary_model: "p", reviewer_model: "r", segmentation_prompt_version: "s", review_prompt_version: "v", config_version: "c", batch_id: "b", canonical_input_fingerprint: HASH, first_level_unit_ids: ["u"], primary_output_hash: HASH, review_output_hash: HASH, final_status: "PASS", raw_output: "private" };
  const manifest = repoSafeDerivationManifest({ ingressManifestHash: HASH, batches: [{ batch_id: "b", unit_ids: ["u"] }], evidence: [evidence] });
  assert.doesNotMatch(JSON.stringify(manifest), /"raw_output"|"raw_model_answer"/);
  assert.equal(manifest.evidence[0].primary_model, "p"); assert.equal(manifest.evidence[0].review_prompt_version, "v"); assert.equal(manifest.evidence[0].config_version, "c");
  assert.throws(() => repoSafeDerivationManifest({ ingressManifestHash: HASH, batches: [], evidence: [{ ...evidence, final_status: "FLAGGED" }] }), /not final/);
});

test("first-read preflight stops before the model call when the complete input does not fit", async () => {
  let calls = 0;
  await assert.rejects(() => invokeDiaryFirstRead({ preflight: { effectiveInputBudget: 20, budgetSource: "provider-doc", budgetVersion: "v1", knownSystemAndDeveloperText: "system", agentsText: "agents", skillText: "skill", firstReadInstructionText: "instruction", outputContractText: "contract", renderedUnitsText: "全文全文全文", structureText: "markers", outputReserve: 10, hiddenRuntimeOverheadReserve: 10, safetyMargin: 10 }, invokeModel: async () => { calls++; } }), /preflight failed/);
  assert.equal(calls, 0);
  const ok = await invokeDiaryFirstRead({ preflight: { effectiveInputBudget: 200, budgetSource: "provider-doc", budgetVersion: "v1", firstReadInstructionText: "instruction", renderedUnitsText: "全文", outputReserve: 10, hiddenRuntimeOverheadReserve: 10, safetyMargin: 10 }, invokeModel: async () => { calls++; return "ok"; } });
  assert.equal(ok.output, "ok"); assert.equal(calls, 1); assert(ok.preflight.preflight_identity); assert.match(ok.preflight.accounting_note, /not claimed as visible/);
});

test("canary contracts express two exact spans inside one line and fail closed on unknown fields", () => {
  const prepared = preparePublicDiaryMarkdown({ logical_source_key: "daily:canary", source_name: "canary.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-06-25", date_basis: "filename_only", content: "第一件事。第二件事。\n" });
  const rendered = renderDiaryUnitForModel({ canonicalContent: prepared.canonical_input.content, unit: prepared.first_level_units[0] });
  const base = { standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: [], context_required: false, context_state: "not_required", required_context: [] };
  const rawPrimary = { batch_id: "canary-1", units: [{ unit_id: rendered.unit_id, date_scope: rendered.date_scope, spans: [{ start: { marker: "L00001", offset: 0 }, end: { marker: "L00001", offset: 5 }, ...base }, { start: { marker: "L00001", offset: 5 }, end: { marker: "L00001", offset: 10 }, ...base }] }] };
  const primary = validateDiaryPrimaryOutput(rawPrimary, [rendered], "canary-1");
  assert.deepEqual(primary.units[0].spans.map((span) => [span.primary_range.start_codepoint, span.primary_range.end_codepoint_exclusive]), [[0, 5], [5, 10]]);
  const reviewInput = buildDiaryReviewInput(primary), reviewed = validateDiaryReviewOutput({ batch_id: "canary-1", status: "PASS", units: [{ unit_id: rendered.unit_id, spans: reviewInput.units[0].spans.map((span, index) => ({ candidate_hash: span.candidate_hash, navigation_labels: [`事件${index + 1}`] })) }], flags: [] }, primary, "canary-1");
  assert.deepEqual(reviewed.units[0].spans[0].navigation_labels, ["事件1"]);
  assert.throws(() => validateDiaryPrimaryOutput({ ...rawPrimary, summary: "额外总结" }, [rendered], "canary-1"), /unknown field/);
  assert.throws(() => validateDiaryPrimaryOutput({ ...rawPrimary, units: [{ ...rawPrimary.units[0], spans: [{ ...rawPrimary.units[0].spans[0], confidence: 0.9 }, rawPrimary.units[0].spans[1]] }] }, [rendered], "canary-1"), /unknown field/);
  assert.throws(() => validateDiaryReviewOutput({ batch_id: "canary-1", status: "PASS", units: [{ unit_id: rendered.unit_id, spans: reviewInput.units[0].spans.map((span) => ({ candidate_hash: span.candidate_hash, navigation_labels: ["标签"], summary: "额外" })) }], flags: [] }, primary, "canary-1"), /unknown field/);
  assert.throws(() => validateDiaryReviewOutput({ batch_id: "canary-1", status: "PASS", units: [{ unit_id: rendered.unit_id, spans: reviewInput.units[0].spans.map((span) => ({ candidate_hash: "stale", navigation_labels: ["标签"] })) }], flags: [] }, primary, "canary-1"), /stale/);
});

test("canary context states, FLAGGED targets, and unresolved Sol finals fail closed", () => {
  const prepared = preparePublicDiaryMarkdown({ logical_source_key: "daily:strict-canary", source_name: "strict-canary.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-06-25", date_basis: "filename_only", content: "第一件事。第二件事。\n" });
  const rendered = renderDiaryUnitForModel({ canonicalContent: prepared.canonical_input.content, unit: prepared.first_level_units[0] });
  const span = { start: { marker: "L00001", offset: 0 }, end: { marker: "L00001", offset: 5 }, standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: [], context_required: false, context_state: "not_required", required_context: [] };
  const output = (candidate) => ({ batch_id: "strict-1", units: [{ unit_id: rendered.unit_id, date_scope: rendered.date_scope, spans: [candidate] }] });
  assert.throws(() => validateDiaryPrimaryOutput(output((({ context_state: _state, ...rest }) => rest)(span)), [rendered], "strict-1"), /context_state is invalid/);
  assert.throws(() => validateDiaryPrimaryOutput(output({ ...span, context_required: true, context_state: "unknown" }), [rendered], "strict-1"), /context_state is invalid/);
  assert.throws(() => validateDiaryPrimaryOutput(output({ ...span, context_state: "resolved" }), [rendered], "strict-1"), /context-free span requires/);
  assert.throws(() => validateDiaryPrimaryOutput(output({ ...span, context_state: "unresolved" }), [rendered], "strict-1"), /context-free span requires/);
  assert.throws(() => validateDiaryPrimaryOutput(output({ ...span, context_required: true }), [rendered], "strict-1"), /required context cannot use/);
  assert.throws(() => validateDiaryPrimaryOutput(output({ ...span, required_context: [{ start: span.start, end: span.end }] }), [rendered], "strict-1"), /not_required context/);
  const primary = validateDiaryPrimaryOutput(output(span), [rendered], "strict-1"), reviewInput = buildDiaryReviewInput(primary);
  const units = [{ unit_id: rendered.unit_id, spans: reviewInput.units[0].spans.map((item) => ({ candidate_hash: item.candidate_hash, navigation_labels: ["事件"] })) }];
  const flagged = (flag) => ({ batch_id: "strict-1", status: "FLAGGED", units, flags: [flag] });
  const baseFlag = { unit_id: rendered.unit_id, span_index: 0, issue: "局部问题", suggestion: "局部建议" };
  assert.equal(validateDiaryReviewOutput(flagged(baseFlag), primary, "strict-1").flags[0].span_index, 0);
  assert.equal(validateDiaryReviewOutput(flagged({ ...baseFlag, span_index: null }), primary, "strict-1").flags[0].span_index, null);
  assert.throws(() => validateDiaryReviewOutput(flagged({ ...baseFlag, unit_id: "missing-unit" }), primary, "strict-1"), /unit_id is unknown/);
  assert.throws(() => validateDiaryReviewOutput(flagged({ ...baseFlag, span_index: 1 }), primary, "strict-1"), /span_index is invalid/);
  const passReview = validateDiaryReviewOutput({ batch_id: "strict-1", status: "PASS", units, flags: [] }, primary, "strict-1");
  const evidence = { kind: "real_diary_two_step_v1", primary_model: "p", reviewer_model: "r", segmentation_prompt_version: "s", review_prompt_version: "v", config_version: "c", batch_id: "strict-1", canonical_input_fingerprint: HASH, first_level_unit_ids: [rendered.unit_id], primary_output_hash: HASH, review_output_hash: HASH, final_status: "PASS" };
  assert.equal(buildFinalDiaryPlan({ canonical: prepared.canonical_input, firstLevelUnits: prepared.first_level_units, review: passReview, evidence }).spans.length, 1);
  assert.throws(() => buildFinalDiaryPlan({ canonical: prepared.canonical_input, firstLevelUnits: prepared.first_level_units, review: passReview, evidence: { ...evidence, final_status: "SOL_RESOLVED", sol_decision_identity: "decision-1" } }), /legacy SOL_RESOLVED/);
});

test("multi-unit review requires the exact primary unit set without duplicates", () => {
  const scope = { kind: "single_date", start: "2026-06-25", end: "2026-06-25", basis: "filename_only" };
  const makeSpan = (offset) => ({ primary_range: { diary_object_id: `diary.${offset}`, revision: 1, start_codepoint: 0, end_codepoint_exclusive: 1 }, standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: [], context_required: false, context_state: "not_required", required_context_ranges: [] });
  const primary = { batch_id: "multi-1", units: [{ unit_id: "A", date_scope: scope, spans: [makeSpan("a")] }, { unit_id: "B", date_scope: scope, spans: [makeSpan("b")] }] };
  const reviewUnit = (unit) => ({ unit_id: unit.unit_id, spans: unit.spans.map((span) => ({ candidate_hash: integrityHash(span), navigation_labels: [`标签-${unit.unit_id}`] })) });
  const [a, b] = primary.units.map(reviewUnit), review = (units) => ({ batch_id: "multi-1", status: "PASS", units, flags: [] });
  assert.throws(() => validateDiaryReviewOutput(review([a, a]), primary, "multi-1"), /repeats a unit/);
  assert.throws(() => validateDiaryReviewOutput(review([a, { ...b, unit_id: "C" }]), primary, "multi-1"), /unknown unit/);
  assert.deepEqual(validateDiaryReviewOutput(review([b, a]), primary, "multi-1").units.map((unit) => unit.unit_id), ["B", "A"]);
});

test("primary and required-context offsets reject boundaries inside Unicode grapheme clusters", () => {
  const content = "Ae\u0301B❤️C👍🏽D👩‍💻E\n";
  const prepared = preparePublicDiaryMarkdown({ logical_source_key: "daily:graphemes", source_name: "graphemes.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-06-25", date_basis: "filename_only", content });
  const rendered = renderDiaryUnitForModel({ canonicalContent: prepared.canonical_input.content, unit: prepared.first_level_units[0] });
  const base = { standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: [], context_required: false, context_state: "not_required", required_context: [] };
  const output = (span) => ({ batch_id: "graphemes-1", units: [{ unit_id: rendered.unit_id, date_scope: rendered.date_scope, spans: [span] }] });
  const valid = { start: { marker: "L00001", offset: 0 }, end: { marker: "L00001", offset: Array.from(content).length }, ...base };
  assert.equal(validateDiaryPrimaryOutput(output(valid), [rendered], "graphemes-1").units[0].spans.length, 1);
  for (const offset of [2, 5, 8, 11, 12]) assert.throws(() => validateDiaryPrimaryOutput(output({ ...valid, start: { marker: "L00001", offset } }), [rendered], "graphemes-1"), /Unicode grapheme boundary/);
  const contextInsideCombining = { start: { marker: "L00001", offset: 0 }, end: { marker: "L00001", offset: 1 }, ...base, context_required: true, context_state: "resolved", required_context: [{ start: { marker: "L00001", offset: 2 }, end: { marker: "L00001", offset: 3 } }] };
  assert.throws(() => validateDiaryPrimaryOutput(output(contextInsideCombining), [rendered], "graphemes-1"), /Unicode grapheme boundary/);
});

test("dual Diary review requires two valid keys and uses only GLM labels on dual PASS", () => {
  const prepared = preparePublicDiaryMarkdown({ logical_source_key: "daily:dual", source_name: "dual.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-06-25", date_basis: "filename_only", content: "第一件事。\n" });
  const rendered = renderDiaryUnitForModel({ canonicalContent: prepared.canonical_input.content, unit: prepared.first_level_units[0] });
  const rawPrimary = { batch_id: "dual-1", units: [{ unit_id: rendered.unit_id, date_scope: rendered.date_scope, spans: [{ start: { marker: "L00001", offset: 0 }, end: { marker: "L00001", offset: 6 }, standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: [], context_required: false, context_state: "not_required", required_context: [] }] }] };
  const primary = validateDiaryPrimaryOutput(rawPrimary, [rendered], "dual-1"), candidate = buildDiaryReviewInput(primary).units[0].spans[0];
  const review = (status, label) => validateDiaryReviewOutput({ batch_id: "dual-1", status, units: [{ unit_id: rendered.unit_id, spans: [{ candidate_hash: candidate.candidate_hash, navigation_labels: [label] }] }], flags: status === "PASS" ? [] : [{ unit_id: rendered.unit_id, span_index: 0, issue: "边界分歧", suggestion: "交 Sol" }] }, primary, "dual-1");
  const glm = review("PASS", "GLM 标签"), grok = review("PASS", "Grok 标签");
  const identity = { version: "dual-v1", config_version: "cfg-v1", primary_model: "Gemini exact", segmentation_prompt_version: "primary-v2", canonical_input_fingerprint: HASH, primary_output_hash: HASH, review_rules_hash: HASH, glm_model: "GLM exact", grok_model: "Grok exact", review_prompt_version: "review-v1", glm_output_hash: HASH, grok_output_hash: HASH };
  const passed = buildDiaryDualReviewEvidence({ primary, glmReview: glm, grokReview: grok, identity });
  assert.equal(passed.consensus_status, "DUAL_PASS"); assert.equal(passed.formal_review.units[0].spans[0].navigation_labels[0], "GLM 标签"); assert.equal(passed.evidence.navigation_labels_source, "glm");
  const manifest = repoSafeDerivationManifest({ ingressManifestHash: HASH, batches: [{ batch_id: "dual-1", unit_ids: [rendered.unit_id] }], evidence: [passed.evidence] });
  assert.equal(manifest.evidence[0].reviewers.grok.model, "Grok exact"); assert.doesNotMatch(JSON.stringify(manifest), /第一件事|GLM 标签|Grok 标签/);
  const disputed = buildDiaryDualReviewEvidence({ primary, glmReview: glm, grokReview: review("FLAGGED", "Grok 标签"), identity });
  assert.equal(disputed.consensus_status, "MANUAL_REVIEW_REQUIRED"); assert.equal(disputed.formal_review, null); assert.equal(disputed.evidence.final_status, "PENDING_MANUAL_REVIEW");
  const legacy = structuredClone(disputed.evidence); legacy.consensus_status = "SOL_REVIEW_REQUIRED"; legacy.final_status = "PENDING_SOL_REVIEW";
  assert.equal(repoSafeDerivationManifest({ ingressManifestHash: HASH, batches: [{ batch_id: "dual-1", unit_ids: [rendered.unit_id] }], evidence: [legacy] }).evidence[0].consensus_status, "SOL_REVIEW_REQUIRED");
  assert.throws(() => buildFinalDiaryPlan({ canonical: prepared.canonical_input, firstLevelUnits: prepared.first_level_units, review: glm, evidence: disputed.evidence }), /accepted review evidence/);
});

test("manual Diary resolution binds frozen evidence, decides every flag, and changes only typed fields", async () => {
  const content = "标题\n556与熊感。\n坏猫说不想失去你。\n我愿意让自己被她认出来。\n";
  const prepared = preparePublicDiaryMarkdown({ logical_source_key: "daily:manual", source_name: "manual.md", source_kind: "daily_document", source_era: "v0.4", date: "2026-06-25", date_basis: "filename_only", content });
  const rendered = renderDiaryUnitForModel({ canonicalContent: content, unit: prepared.first_level_units[0] }), unitId = rendered.unit_id;
  const rawPrimary = { batch_id: "manual-1", units: [{ unit_id: unitId, date_scope: rendered.date_scope, spans: [
    { start: { marker: "L00002", offset: 0 }, end: { marker: "L00002", offset: 7 }, standalone_coherent: true, attribution_scope: "single_anchor", attribution_anchors: ["坏猫"], context_required: false, context_state: "not_required", required_context: [] },
    { start: { marker: "L00004", offset: 0 }, end: { marker: "L00004", offset: 12 }, standalone_coherent: true, attribution_scope: "diary_overall", attribution_anchors: [], context_required: false, context_state: "not_required", required_context: [] },
  ] }] };
  const primary = validateDiaryPrimaryOutput(rawPrimary, [rendered], "manual-1"), reviewInput = buildDiaryReviewInput(primary);
  const units = (labels) => [{ unit_id: unitId, spans: reviewInput.units[0].spans.map((span, index) => ({ candidate_hash: span.candidate_hash, navigation_labels: [labels[index]] })) }];
  const glm = validateDiaryReviewOutput({ batch_id: "manual-1", status: "PASS", units: units(["556旧帖", "最后感觉"]), flags: [] }, primary, "manual-1");
  const flags = [
    { unit_id: unitId, span_index: null, issue: "标题不在切分内", suggestion: "把标题放入切分" },
    { unit_id: unitId, span_index: 0, issue: "归因锚点不符", suggestion: "改成事件锚点" },
    { unit_id: unitId, span_index: 1, issue: "她没有先行词", suggestion: "补最小上下文" },
  ];
  const grok = validateDiaryReviewOutput({ batch_id: "manual-1", status: "FLAGGED", units: units(["556", "结尾"]), flags }, primary, "manual-1");
  const sourceEvidence = { schema_version: "real-diary-manual-source-evidence-v1", source_schema_version: "external-dual-v1", source_artifact_hash: HASH, evidence_class: "external_parallel_observation", retroactive_formal_evidence: false, canonical_input_fingerprint: HASH, models: { primary: "Gemini", glm: "GLM", grok: "Grok" }, prompt_versions: { primary: "primary-v1", review: "review-v1" }, review_rules_hash: HASH, raw_output_hashes: { primary: HASH, glm: HASH, grok: HASH } };
  const decisions = [
    { reviewer: "grok", flag_index: 0, disposition: "REJECT_FLAG", reason_code: "source_heading_excluded_from_semantic_segmentation", action: null },
    { reviewer: "grok", flag_index: 1, disposition: "ACCEPT_FLAG", reason_code: "event_anchors_replace_incidental_person", action: { kind: "replace_attribution", unit_id: unitId, span_index: 0, attribution_scope: "multi_anchor", attribution_anchors: ["556", "熊感"] } },
    { reviewer: "grok", flag_index: 2, disposition: "ACCEPT_FLAG", reason_code: "resolve_pronoun_with_minimal_context", action: { kind: "replace_context", unit_id: unitId, span_index: 1, standalone_coherent: false, context_required: true, context_state: "resolved", required_context: [{ start: { marker: "L00003", offset: 0 }, end: { marker: "L00003", offset: 9 } }] } },
  ];
  const resolution = { schema_version: "real-diary-manual-resolution-v1", resolution_id: "manual.daily.2026-06-25", decision_authority: "qingling", prepared_by: "qichi", decisions };
  const built = buildDiaryManualResolution({ primary, glmReview: glm, grokReview: grok, renderedUnits: [rendered], sourceEvidence, resolution });
  assert.equal(built.evidence.final_status, "MANUAL_RESOLVED"); assert.equal(built.evidence.source_evidence.retroactive_formal_evidence, false);
  assert.deepEqual(built.formal_review.units[0].spans[0].attribution_anchors, ["556", "熊感"]); assert.equal(built.formal_review.units[0].spans[0].attribution_scope, "multi_anchor");
  assert.equal(built.formal_review.units[0].spans[1].standalone_coherent, false); assert.equal(built.formal_review.units[0].spans[1].context_required, true); assert.deepEqual(built.formal_review.units[0].spans[1].navigation_labels, ["最后感觉"]);
  const unresolvedDecisions = structuredClone(decisions); unresolvedDecisions[2].action = { ...unresolvedDecisions[2].action, context_state: "unresolved", required_context: [] };
  const unresolved = buildDiaryManualResolution({ primary, glmReview: glm, grokReview: grok, renderedUnits: [rendered], sourceEvidence, resolution: { ...resolution, decisions: unresolvedDecisions } });
  assert.equal(unresolved.formal_review.units[0].spans[1].standalone_coherent, false); assert.equal(unresolved.formal_review.units[0].spans[1].context_state, "unresolved"); assert.deepEqual(unresolved.formal_review.units[0].spans[1].required_context_ranges, []);
  const unresolvedWithRange = structuredClone(unresolvedDecisions); unresolvedWithRange[2].action.required_context = decisions[2].action.required_context;
  assert.throws(() => buildDiaryManualResolution({ primary, glmReview: glm, grokReview: grok, renderedUnits: [rendered], sourceEvidence, resolution: { ...resolution, decisions: unresolvedWithRange } }), /Diary context action is invalid/);
  const resolvedWithoutRange = structuredClone(decisions); resolvedWithoutRange[2].action.required_context = [];
  assert.throws(() => buildDiaryManualResolution({ primary, glmReview: glm, grokReview: grok, renderedUnits: [rendered], sourceEvidence, resolution: { ...resolution, decisions: resolvedWithoutRange } }), /Diary context action is invalid/);
  const plan = buildFinalDiaryPlan({ canonical: prepared.canonical_input, firstLevelUnits: prepared.first_level_units, review: built.formal_review, evidence: built.evidence });
  assert.equal(plan.spans.length, 2); assert.equal(plan.generator.kind, "real_diary_manual_resolution_v1");
  assert.throws(() => buildDiaryManualResolution({ primary, glmReview: glm, grokReview: grok, renderedUnits: [rendered], sourceEvidence, resolution: { ...resolution, decisions: decisions.slice(1) } }), /decide every reviewer flag/);
  await withStore(async ({ store }) => {
    await store.createCanonical(prepared.canonical_input);
    assert.equal((await buildM4Segmentation({ store, diaryObjectId: prepared.canonical_input.objectId, segmentationPlan: plan, surfacePolicySnapshot: { version: "empty", policies: [] }, parentNavigationLabels: ["2026-06-25", "公开日记"] })).spans.length, 2);
    const stale = structuredClone(plan); stale.generator.resolution.source_bindings.source_artifact_hash = "b".repeat(64);
    await assert.rejects(() => buildM4Segmentation({ store, diaryObjectId: prepared.canonical_input.objectId, segmentationPlan: stale, surfacePolicySnapshot: { version: "empty", policies: [] }, parentNavigationLabels: ["2026-06-25", "公开日记"] }), /source artifact binding differs/);
  });
});

test("M4 accepts complete dual PASS evidence and rejects incomplete reviewer identity", async () => {
  await withStore(async ({ store }) => {
    const id = "diary.public.real.dual", scope = { kind: "single_date", start: "2026-06-25", end: "2026-06-25", basis: "filename_only" };
    const canonical = await store.createCanonical({ kind: "public_diary", objectId: id, sourcePointer: "private-diary://dual", content: "今天散步以后抱抱了。", provenance: { historical_read_only: true, source_era: "diary", source_type: "public_diary", source_range: "dual:full", date: "2026-06-25", date_basis: "filename_only" }, metadata: { diary_first_level_unit_ids: ["unit.real.0001"] } });
    const plan = realPlan(canonical, { scope });
    plan.generator = { kind: "real_diary_dual_review_v1", version: "dual-v1", config_version: "cfg-v1", primary_model: "Gemini exact", segmentation_prompt_version: "primary-v2", batch_id: "dual-1", canonical_input_fingerprint: HASH, first_level_unit_ids: ["unit.real.0001"], primary_output_hash: HASH, review_rules_hash: HASH, reviewers: { glm: { model: "GLM exact", prompt_version: "review-v1", raw_output_hash: HASH, normalized_status: "PASS" }, grok: { model: "Grok exact", prompt_version: "review-v1", raw_output_hash: HASH, normalized_status: "PASS" } }, consensus_status: "DUAL_PASS", final_status: "PASS", navigation_labels_source: "glm" };
    const build = (value) => buildM4Segmentation({ store, diaryObjectId: id, segmentationPlan: value, surfacePolicySnapshot: { version: "empty", policies: [] }, parentNavigationLabels: ["2026-06-25", "公开日记"] });
    assert.equal((await build(plan)).spans.length, 1);
    const incomplete = structuredClone(plan); delete incomplete.generator.reviewers.grok.raw_output_hash;
    await assert.rejects(() => build(incomplete), /raw_output_hash/);
  });
});
