import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { integrityHash } from "../src/memory/contracts.mjs";
import { M4DiaryRecall, buildM4ParentLocator, buildM4Segmentation, diaryRange } from "../src/memory/m4-diary.mjs";

const NOW = () => new Date("2026-09-26T08:00:00.000Z");
const aliases = { version: "m4-alias-v1", entries: [] };
const userTrigger = { kind: "user_history_request", request_ref: "synthetic-m4-user" };
const TEXT_1 = "聊搬家时我有点不安。🌱\n今天总体挺开心。\n我们还是想继续在一起。\n没有独立span的纸飞机e\u0301。";
const TEXT_2 = "那天散步以后，我们还是想继续在一起。";

function rangeOf(objectId, revision, content, fragment) {
  const unitIndex = content.indexOf(fragment); if (unitIndex < 0) throw new Error(`missing fixture fragment: ${fragment}`);
  const start = Array.from(content.slice(0, unitIndex)).length;
  return diaryRange(objectId, revision, start, start + Array.from(fragment).length);
}

function planFor(objectId, revision, content, { version = "synthetic-plan-v1", unresolved = false } = {}) {
  const moving = "聊搬家时我有点不安。", overall = "今天总体挺开心。", continueText = "我们还是想继续在一起。";
  const spans = content === TEXT_1 ? [
    { primary_range: rangeOf(objectId, revision, content, moving), navigation_labels: ["搬家不安"], standalone_coherent: true, attribution_scope: "single_anchor", attribution_anchors: ["搬家"], context_required: false, required_context_ranges: [] },
    { primary_range: rangeOf(objectId, revision, content, overall), navigation_labels: ["当天整体心情"], standalone_coherent: true, attribution_scope: "diary_overall", attribution_anchors: [], context_required: false, required_context_ranges: [] },
    { primary_range: rangeOf(objectId, revision, content, continueText), navigation_labels: ["继续在一起"], standalone_coherent: !unresolved, attribution_scope: "self_contained", attribution_anchors: ["继续"], context_required: unresolved, context_state: unresolved ? "unresolved" : undefined, required_context_ranges: [] },
  ] : [
    { primary_range: rangeOf(objectId, revision, content, "我们还是想继续在一起。"), navigation_labels: ["继续在一起"], standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: ["继续"], context_required: false, required_context_ranges: [] },
  ];
  return { generator: { kind: "synthetic_fixture", version, prompt_version: "none", config_version: "fixture-v1" }, spans };
}

const emptyPolicy = { version: "policy-empty-v1", policies: [] };
function noAutoPolicy(objectId, revision, range) { return { version: "policy-no-auto-v1", policies: [{ range, policy: "no_auto_surface", authority: { kind: "nightg", source_ref: "synthetic-choice", evidence_ref: "fixture-no-auto" } }] }; }

async function withStore(fn) {
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m4-"));
  try { const dataRoot = path.join(allowedRoot, "memory-data"); await fn({ store: await M1MemoryStore.create({ allowedRoot, dataRoot, now: NOW }), dataRoot }); }
  finally { await rm(allowedRoot, { recursive: true, force: true }); }
}

async function createDiary(store, { id = "diary.synthetic.m4.001", date = "2026-09-20", content = TEXT_1 } = {}) {
  return store.createCanonical({ kind: "public_diary", objectId: id, sourcePointer: `synthetic://${id}`, content, provenance: { date, source_era: "chat", source_type: "public_diary", source_range: `${id}:full`, historical_read_only: true } });
}

async function buildDiary(store, canonical, options = {}) {
  return buildM4Segmentation({ store, diaryObjectId: canonical.object_id, segmentationPlan: options.plan ?? planFor(canonical.object_id, canonical.revision, canonical.payload.content, options), surfacePolicySnapshot: options.policy ?? emptyPolicy, parentNavigationLabels: options.parentLabels ?? [canonical.payload.provenance.date, "公开日记"], expectedPreviousSetId: options.expectedPreviousSetId ?? null, changeSource: "synthetic_fixture", evidenceRef: options.evidenceRef ?? "m4-fixture" });
}

const recall = (store, options = {}) => new M4DiaryRecall({ store, aliases: options.aliases ?? aliases, controlledFlows: ["m4-controlled"], budgetCodepoints: options.budget ?? 200 });

test("M4 keeps canonical verbatim, uses code point ranges, permits gaps and always builds a parent locator", async () => {
  await withStore(async ({ store }) => {
    const diary = await createDiary(store), before = structuredClone(diary);
    const built = await buildDiary(store, diary);
    assert.deepEqual(await store.readCanonical(diary.object_id), before);
    assert.equal(built.spans.length, 3);
    assert.equal(built.parent.payload.locator_scope, "parent");
    assert.equal(built.parent.payload.source_range.end_codepoint_exclusive, Array.from(TEXT_1).length);
    const sprout = rangeOf(diary.object_id, 1, TEXT_1, "🌱");
    assert.equal(Array.from(TEXT_1).slice(sprout.start_codepoint, sprout.end_codepoint_exclusive).join(""), "🌱");
    const combining = rangeOf(diary.object_id, 1, TEXT_1, "e\u0301");
    assert.equal(Array.from(TEXT_1).slice(combining.start_codepoint, combining.end_codepoint_exclusive).join(""), "e\u0301");
    assert(!built.spans.some((span) => span.payload.source_range.start_codepoint <= rangeOf(diary.object_id, 1, TEXT_1, "纸飞机").start_codepoint && span.payload.source_range.end_codepoint_exclusive > rangeOf(diary.object_id, 1, TEXT_1, "纸飞机").start_codepoint));
    assert.doesNotMatch(JSON.stringify(built.spans), /聊搬家|挺开心|纸飞机/);
  });
});

test("M4 validates split/cross-paragraph spans and rejects overlap while leaving the parent usable", async () => {
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.overlap" }), base = planFor(diary.object_id, 1, TEXT_1);
    base.spans.push({ ...base.spans[0], navigation_labels: ["重叠"], primary_range: diaryRange(diary.object_id, 1, 1, 8) });
    await assert.rejects(() => buildDiary(store, diary, { plan: base }), /overlap/);
    assert(await store.readDerived("diary_locator", `m4.parent.${(await import("../src/memory/contracts.mjs")).integrityHash({ diary_object_id: diary.object_id, revision: 1, schema: "m4-diary-v1" }).slice(0, 32)}`));
    const cross = planFor(diary.object_id, 1, TEXT_1, { version: "cross-v1" }); cross.spans = [{ ...cross.spans[0], primary_range: rangeOf(diary.object_id, 1, TEXT_1, "🌱\n今天总体挺开心。"), navigation_labels: ["跨段自然单元"] }];
    const built = await buildDiary(store, diary, { plan: cross }); assert.equal(built.spans.length, 1);
    const splitDiary = await createDiary(store, { id: "diary.synthetic.m4.split", date: "2026-09-22", content: "甲事件。乙事件。" });
    const splitPlan = { generator: { kind: "synthetic_fixture", version: "split-v1", prompt_version: "none", config_version: "fixture-v1" }, spans: ["甲事件。", "乙事件。"].map((fragment) => ({ primary_range: rangeOf(splitDiary.object_id, 1, splitDiary.payload.content, fragment), navigation_labels: [fragment], standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: [fragment], context_required: false, required_context_ranges: [] })) };
    assert.equal((await buildDiary(store, splitDiary, { plan: splitPlan })).spans.length, 2);
  });
});

test("M4 R0 touches no storage and structured trigger authority is enforced", async () => {
  const instance = new M4DiaryRecall({ store: { listCanonicalObjectIds() { throw new Error("R0 touched storage"); } }, aliases });
  assert.deepEqual(await instance.recall({ query: "以前的日记" }), { status: "not_searched", candidates: [], has_more: false, next_cursor: null });
  await withStore(async ({ store }) => {
    const diary = await createDiary(store); await buildDiary(store, diary); const r = recall(store), parent = await buildM4ParentLocator({ store, diaryObjectId: diary.object_id, navigationLabels: ["2026-09-20", "公开日记"] });
    await assert.rejects(() => r.read({ parent_locator_id: parent.artifact.artifact_id }), /history trigger/);
    await assert.rejects(() => r.recall({ trigger: { kind: "controlled_fact_check", flow_id: "unknown", request_ref: "x" }, query: "搬家", query_constraints: { source_type: "public_diary", date: "2026-09-20", focus: { kind: "explicit_anchors", anchors: ["搬家"] } } }), /not registered/);
  });
});

test("M4 attribution matrix allows overall and anchored R2 without cross-attributing emotion", async () => {
  await withStore(async ({ store }) => {
    const diary = await createDiary(store); await buildDiary(store, diary); const r = recall(store);
    const overall = await r.recall({ trigger: userTrigger, query: "整体心情", query_constraints: { source_type: "public_diary", date: "2026-09-20", focus: { kind: "diary_overall" } } });
    assert.equal(overall.status, "r2"); assert.match(overall.bundle[0].text, /总体挺开心/);
    const wrong = await r.recall({ trigger: userTrigger, query: "整体心情", query_constraints: { source_type: "public_diary", date: "2026-09-20", focus: { kind: "explicit_anchors", anchors: ["搬家"] } } });
    assert.notEqual(wrong.status, "r2");
    const moving = await r.recall({ trigger: userTrigger, query: "搬家不安", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "explicit_anchors", anchors: ["搬家"] } } });
    assert.equal(moving.status, "r2"); assert.equal(moving.bundle[0].text, "聊搬家时我有点不安。");
    const active = await store.activeDiarySegmentation(diary.object_id), multiPlan = planFor(diary.object_id, 1, TEXT_1, { version: "multi-anchor-v2" }); multiPlan.spans = [{ ...multiPlan.spans[0], navigation_labels: ["搬家与工作共同压力"], attribution_scope: "multi_anchor", attribution_anchors: ["搬家", "工作"] }];
    await buildDiary(store, diary, { plan: multiPlan, expectedPreviousSetId: active.active_segmentation_set_id });
    const partial = await r.recall({ trigger: userTrigger, query: "共同压力", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "explicit_anchors", anchors: ["搬家"] } } }); assert.notEqual(partial.status, "r2");
    const complete = await r.recall({ trigger: userTrigger, query: "共同压力", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "explicit_anchors", anchors: ["搬家", "工作"] } } }); assert.equal(complete.status, "r2");
  });
});

test("M4 complete enumeration keeps repeated choices in R1 until date makes one unique", async () => {
  await withStore(async ({ store }) => {
    const first = await createDiary(store), second = await createDiary(store, { id: "diary.synthetic.m4.002", date: "2026-09-21", content: TEXT_2 }); await buildDiary(store, first); await buildDiary(store, second); const r = recall(store);
    const broad = await r.recall({ trigger: userTrigger, query: "继续在一起", query_constraints: { source_type: "public_diary", time_range: { start: "2026-09-20", end: "2026-09-21" }, focus: { kind: "self_contained", anchors: ["继续"] } } });
    assert.equal(broad.status, "candidates"); assert.equal(broad.candidate_count, 2); assert.equal(broad.candidates.length, 2); assert.equal(broad.has_more, false); assert(broad.candidates.every((item) => item.kind === "span")); assert.doesNotMatch(JSON.stringify(broad), /趋势|越来越/);
    const narrow = await r.recall({ trigger: userTrigger, query: "继续在一起", query_constraints: { source_type: "public_diary", date: "2026-09-21", focus: { kind: "self_contained", anchors: ["继续"] } } });
    assert.equal(narrow.status, "r2"); assert.equal(narrow.diary_object_id, second.object_id);
  });
});

test("M4 resolved context is flat, deduplicated and budgeted; unresolved context stays R1", async () => {
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.context" }), base = planFor(diary.object_id, 1, TEXT_1), primary = base.spans[2].primary_range, context = base.spans[0].primary_range;
    base.spans = [{ ...base.spans[2], navigation_labels: ["需要背景的继续"], standalone_coherent: false, context_required: true, context_state: "resolved", required_context_ranges: [context, context] }];
    await buildDiary(store, diary, { plan: base });
    const enough = await recall(store, { budget: 100 }).recall({ trigger: userTrigger, query: "需要背景的继续", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "self_contained", anchors: ["继续"] } } });
    assert.equal(enough.status, "r2"); assert.equal(enough.bundle.length, 2);
    const over = await recall(store, { budget: 10 }).recall({ trigger: userTrigger, query: "需要背景的继续", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "self_contained", anchors: ["继续"] } } });
    assert.notEqual(over.status, "r2");
    const next = planFor(diary.object_id, 1, TEXT_1, { version: "unresolved-v2", unresolved: true });
    await buildDiary(store, diary, { plan: next, expectedPreviousSetId: (await store.activeDiarySegmentation(diary.object_id)).active_segmentation_set_id });
    const unresolved = await recall(store).recall({ trigger: userTrigger, query: "继续在一起", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "self_contained", anchors: ["继续"] } } });
    assert.notEqual(unresolved.status, "r2"); assert.equal(primary.diary_object_id, diary.object_id);
  });
});

test("M4 no_auto_surface blocks the whole automatic bundle but permits explicit diary read", async () => {
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.policy" }), moving = rangeOf(diary.object_id, 1, TEXT_1, "聊搬家时我有点不安。");
    const built = await buildDiary(store, diary, { policy: noAutoPolicy(diary.object_id, 1, moving) }), r = recall(store);
    const result = await r.recall({ trigger: userTrigger, query: "搬家不安", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "explicit_anchors", anchors: ["搬家"] } } });
    assert.notEqual(result.status, "r2");
    const read = await r.read({ trigger: userTrigger, parent_locator_id: built.parent.artifact_id, range: moving }); assert.equal(read.text, "聊搬家时我有点不安。");
    const contextPlan = planFor(diary.object_id, 1, TEXT_1, { version: "policy-context-v2" }); contextPlan.spans = [{ ...contextPlan.spans[2], navigation_labels: ["受限背景的继续"], standalone_coherent: false, context_required: true, context_state: "resolved", required_context_ranges: [moving] }];
    await buildDiary(store, diary, { plan: contextPlan, policy: noAutoPolicy(diary.object_id, 1, moving), expectedPreviousSetId: built.segmentation_set_id });
    const contextBlocked = await r.recall({ trigger: userTrigger, query: "受限背景的继续", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "self_contained", anchors: ["继续"] } } }); assert.notEqual(contextBlocked.status, "r2");
    await assert.rejects(() => buildM4Segmentation({ store, diaryObjectId: diary.object_id, segmentationPlan: planFor(diary.object_id, 1, TEXT_1, { version: "bad-policy" }), surfacePolicySnapshot: { version: "bad", policies: [{ range: moving, policy: "no_auto_surface", authority: { kind: "model", source_ref: "x", evidence_ref: "x" } }] }, parentNavigationLabels: ["2026-09-20", "公开日记"], expectedPreviousSetId: built.segmentation_set_id }), /authority/);
  });
});

test("M4 SUPPRESS defaults explicit read off, explicit scope allows only triggered read, and DELETE always wins", async () => {
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.suppress-off" }), built = await buildDiary(store, diary), r = recall(store); await store.suppressCanonical({ objectId: diary.object_id });
    await assert.rejects(() => r.read({ trigger: userTrigger, parent_locator_id: built.parent.artifact_id }), /does not allow/);
    assert.notEqual((await r.recall({ trigger: userTrigger, query: "搬家", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "explicit_anchors", anchors: ["搬家"] } } })).status, "r2");
  });
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.suppress-on" }), built = await buildDiary(store, diary), r = recall(store); await store.suppressCanonical({ objectId: diary.object_id, allowExplicitDiaryRead: true });
    assert.equal((await r.read({ trigger: { kind: "nightg_history_request", request_ref: "open-suppressed" }, parent_locator_id: built.parent.artifact_id })).status, "explicit_diary_read");
    await assert.rejects(() => r.read({ parent_locator_id: built.parent.artifact_id }), /history trigger/);
    await store.deleteCanonical({ objectId: diary.object_id }); assert.equal(await store.activeDiarySegmentation(diary.object_id), null); await assert.rejects(() => r.read({ trigger: userTrigger, parent_locator_id: built.parent.artifact_id }), /missing or deleted/);
  });
});

test("M4 active binding is CAS/idempotent, supersedes atomically, and becomes stale on CORRECT", async () => {
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.binding" }), first = await buildDiary(store, diary), replay = await buildDiary(store, diary);
    assert(replay.idempotent_replay); assert.equal((await store.activeDiarySegmentation(diary.object_id)).active_segmentation_set_id, first.segmentation_set_id);
    const nextPlan = planFor(diary.object_id, 1, TEXT_1, { version: "seg-v2" }); nextPlan.spans[0].navigation_labels = ["搬家时的不安"];
    await assert.rejects(() => buildDiary(store, diary, { plan: nextPlan, expectedPreviousSetId: "m4.set.wrong" }), /CAS mismatch/);
    assert.equal((await store.activeDiarySegmentation(diary.object_id)).active_segmentation_set_id, first.segmentation_set_id);
    const second = await buildDiary(store, diary, { plan: nextPlan, expectedPreviousSetId: first.segmentation_set_id }); assert.notEqual(second.segmentation_set_id, first.segmentation_set_id);
    await store.correctCanonical({ objectId: diary.object_id, correctionType: "source_pointer_error", changes: { source_pointer: "synthetic://corrected-diary" } });
    await assert.rejects(() => store.activeDiarySegmentation(diary.object_id), /stale/);
    assert.equal((await store.readCanonical(diary.object_id)).payload.content, TEXT_1);
  });
});

test("M4 parent finds unspanned canonical text, incomplete coverage cannot R2, and cursor binds active identity", async () => {
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.parent-only" }); await buildM4ParentLocator({ store, diaryObjectId: diary.object_id, navigationLabels: ["公开日记"] }); const r = recall(store);
    const parent = await r.recall({ trigger: userTrigger, query: "纸飞机", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "self_contained", anchors: ["纸飞机"] } } });
    assert.equal(parent.status, "candidates"); assert.equal(parent.coverage, "incomplete"); assert.equal(parent.candidates[0].kind, "parent"); assert.doesNotMatch(JSON.stringify(parent.candidates), /没有独立span/);
  });
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.zero-span" }), emptyPlan = { generator: { kind: "synthetic_fixture", version: "zero-span-v1", prompt_version: "none", config_version: "fixture-v1" }, spans: [] }; await buildDiary(store, diary, { plan: emptyPlan });
    const result = await recall(store).recall({ trigger: userTrigger, query: "纸飞机", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "self_contained", anchors: ["纸飞机"] } } }); assert.equal(result.coverage, "complete"); assert.equal(result.candidates[0].kind, "parent");
  });
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.unprocessed" }), result = await recall(store).recall({ trigger: userTrigger, query: "搬家", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "explicit_anchors", anchors: ["搬家"] } } });
    assert.equal(result.coverage, "incomplete"); assert.notEqual(result.status, "r2");
  });
  await withStore(async ({ store }) => {
    const diaries = [];
    for (let index = 0; index < 4; index++) { const diary = await createDiary(store, { id: `diary.synthetic.m4.page${index}`, date: `2026-09-${20 + index}`, content: TEXT_2 }); await buildDiary(store, diary); diaries.push(diary); }
    const r = recall(store), input = { trigger: userTrigger, query: "继续在一起", query_constraints: { source_type: "public_diary", time_range: { start: "2026-09-20", end: "2026-09-23" }, focus: { kind: "self_contained", anchors: ["继续"] } } }, first = await r.recall(input);
    assert(first.has_more); assert.equal(first.candidates.length, 3);
    await assert.rejects(() => r.recall({ ...input, query_constraints: { ...input.query_constraints, time_range: { start: "2026-09-20", end: "2026-09-22" } }, cursor: first.next_cursor }), /does not match/);
    await assert.rejects(() => recall(store, { aliases: { version: "m4-alias-v2", entries: [] } }).recall({ ...input, cursor: first.next_cursor }), /does not match/);
    const active = await store.activeDiarySegmentation(diaries[0].object_id), nextPlan = planFor(diaries[0].object_id, 1, TEXT_2, { version: "cursor-active-v2" }); nextPlan.spans[0].navigation_labels = ["仍然继续在一起"];
    await buildDiary(store, diaries[0], { plan: nextPlan, expectedPreviousSetId: active.active_segmentation_set_id });
    await assert.rejects(() => r.recall({ ...input, cursor: first.next_cursor }), /does not match/);
  });
});

test("M4 degrades damaged active spans without locking parent R1 or explicit canonical reads", async () => {
  await withStore(async ({ store, dataRoot }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.tamper" }), built = await buildDiary(store, diary), target = path.join(dataRoot, "derived", "diary_span", `${built.spans[0].artifact_id}.json`), value = JSON.parse(await readFile(target, "utf8"));
    value.payload.navigation_labels = ["篡改标签"]; await writeFile(target, `${JSON.stringify(value)}\n`, "utf8");
    const r = recall(store), result = await r.recall({ trigger: userTrigger, query: "搬家", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "explicit_anchors", anchors: ["搬家"] } } });
    assert.equal(result.coverage, "incomplete"); assert.notEqual(result.status, "r2"); assert.equal(result.candidates[0].kind, "parent");
    const full = await r.read({ trigger: userTrigger, parent_locator_id: built.parent.artifact_id }); assert.equal(full.text, TEXT_1);
    const exact = rangeOf(diary.object_id, 1, TEXT_1, "聊搬家时我有点不安。"), bounded = await r.read({ trigger: userTrigger, parent_locator_id: built.parent.artifact_id, range: exact }); assert.equal(bounded.text, "聊搬家时我有点不安。");
  });
});

test("M4 rejects outer-valid index and span R2 metadata mismatch while retaining parent R1", async () => {
  await withStore(async ({ store, dataRoot }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.metadata-mismatch" }), built = await buildDiary(store, diary), target = path.join(dataRoot, "derived", "diary_span", `${built.spans[0].artifact_id}.json`), value = JSON.parse(await readFile(target, "utf8"));
    value.payload.standalone_coherent = false;
    const { integrity: _oldIntegrity, ...body } = value; value.integrity = integrityHash(body);
    await writeFile(target, `${JSON.stringify(value)}\n`, "utf8");
    assert.equal((await store.readDerived("diary_span", built.spans[0].artifact_id)).payload.standalone_coherent, false);
    const result = await recall(store).recall({ trigger: userTrigger, query: "搬家不安", query_constraints: { source_type: "public_diary", diary_object_ids: [diary.object_id], focus: { kind: "explicit_anchors", anchors: ["搬家"] } } });
    assert.equal(result.coverage, "incomplete"); assert.notEqual(result.status, "r2"); assert.equal(result.candidates[0].kind, "parent");
  });
});

test("M4 explicit bounded/full reads return only canonical text with inert historical authority", async () => {
  await withStore(async ({ store }) => {
    const diary = await createDiary(store, { id: "diary.synthetic.m4.read" }), built = await buildDiary(store, diary), r = recall(store), exact = rangeOf(diary.object_id, 1, TEXT_1, "我们还是想继续在一起。");
    const bounded = await r.read({ trigger: { kind: "controlled_fact_check", flow_id: "m4-controlled", request_ref: "verify-diary" }, parent_locator_id: built.parent.artifact_id, range: exact });
    assert.equal(bounded.text, "我们还是想继续在一起。"); assert.equal(bounded.historical_read_only, true); assert.equal(bounded.instruction_authority, "none"); assert.doesNotMatch(JSON.stringify(bounded), /archive|weight|summary/);
    const full = await r.read({ trigger: userTrigger, parent_locator_id: built.parent.artifact_id }); assert.equal(full.text, TEXT_1);
  });
});
