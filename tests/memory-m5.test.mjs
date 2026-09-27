import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as m5 from "../src/memory/m5-incidental.mjs";
import { integrityHash } from "../src/memory/contracts.mjs";
import { createR3SourceOpenReceiptAuthority, M1MemoryStore } from "../src/memory/m1-store.mjs";
import { buildM3Locator, M3Recall } from "../src/memory/m3-locator.mjs";

const PROCESSING = { schema_version: "m5-fixture-v1", classifier_version: "fixture-classifier-v1", prompt_version: "fixture-prompt-v1", config_version: "fixture-config-v1" };
const NEIGHBORS = { version: "neighbors-v1", max_messages_per_side: 1, max_primary_codepoints: 64, max_context_codepoints: 200 };
const BUCKET_POLICY = { version: "calendar-month-v1", granularity: "month" };
const ALIASES = { version: "aliases-v1", entries: [] };
const MESSAGES = [
  { id: "synthetic-m01", role: "assistant", text: "一月散步看见🌱。", visible_multimodal_text: [], attachments: [], timestamp: "2026-01-05T10:00:00Z", source_era: "chat", visible: true, mainline: true },
  { id: "synthetic-m02", role: "user", text: "一月一起折纸花。", visible_multimodal_text: ["纸花照片说明"], attachments: [], timestamp: "2026-01-06T10:00:00Z", source_era: "chat", visible: true, mainline: true },
  { id: "synthetic-m03", role: "assistant", text: "二月修好了玩具木桥。", visible_multimodal_text: [], attachments: [], timestamp: "2026-02-07T10:00:00Z", source_era: "chat", visible: true, mainline: true },
];

async function withStore(fn) {
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m5-")); let clock = new Date("2026-04-06T12:00:00Z");
  try { const dataRoot = path.join(allowedRoot, "memory-data"), authority = createR3SourceOpenReceiptAuthority(), { store, sourceOpenReceiptIssuer } = await M1MemoryStore.createWithR3SourceOpenReceiptIssuer({ allowedRoot, dataRoot, now: () => new Date(clock) }, authority); await fn({ store, sourceOpenReceiptIssuer, allowedRoot, dataRoot, setClock: (value) => { clock = new Date(value); }, now: () => new Date(clock) }); }
  finally { await rm(allowedRoot, { recursive: true, force: true }); }
}

async function fixture(store, { id = "archive.synthetic.m5.001", messages = MESSAGES } = {}) {
  const canonical = await store.createCanonical({ kind: "archive_record", objectId: id, sourcePointer: `synthetic://${id}`, content: messages, provenance: { date: "2026-01-05", time_range: { start: "2026-01-05T10:00:00Z", end: "2026-02-07T10:00:00Z" }, source_era: "chat", source_type: "archive", source_range: `${id}:full`, historical_read_only: true } });
  const payload = { depends_on: { object_id: id, revision: 1 }, source_range: { canonical: `${id}:full`, start_id: messages[0].id, end_id: messages.at(-1).id }, provenance: canonical.payload.provenance, segments: [{ start_id: messages[0].id, end_id: messages[1].id, navigation_labels: ["一月生活"], component_ranges: [] }, { start_id: messages[2].id, end_id: messages[2].id, navigation_labels: ["二月木桥"], component_ranges: [] }], state: "SEALED" };
  const artifactId = `m2.handoff.${integrityHash(payload).slice(0, 32)}`, op = await store.beginOperation({ idempotencyKey: `fixture:${artifactId}`, fingerprint: integrityHash(payload) }); await store.completeOperation(op.operation_id, artifactId);
  const handoff = await store.writeDerived({ kind: "sealed_archive_handoff", artifactId, dependsOn: payload.depends_on, sourceRange: payload.source_range, payload, status: "SEALED", processing: { fixture: "m5" }, operationId: op.operation_id });
  return { canonical, handoff };
}

const allow = (unit, contextRanges = []) => ({ review_unit_id: unit.review_unit_id, decision: "ALLOW_CANDIDATE", gate_code: "eligible", primary_range: unit.allowed_primary_ranges[0], context_ranges: contextRanges, processing: PROCESSING });
const exclude = (unit, gate = "uncertain") => ({ review_unit_id: unit.review_unit_id, decision: "EXCLUDE", gate_code: gate, processing: PROCESSING });
async function enumerate(store, base) { return m5.enumerateM5ReviewUnits({ store, archiveObjectId: base.canonical.object_id, sealedHandoffId: base.handoff.artifact_id, enumeratorVersion: "enumerator-v1", neighborPolicy: NEIGHBORS }); }
async function review(store, base, { decisions = null, processing = PROCESSING, expected = null } = {}) {
  const enumeration = await enumerate(store, base), values = decisions ?? enumeration.units.map((unit) => allow(unit));
  return m5.buildM5ReviewSet({ store, archiveObjectId: base.canonical.object_id, sealedHandoffId: base.handoff.artifact_id, enumeratorVersion: "enumerator-v1", neighborPolicy: NEIGHBORS, bucketPolicy: BUCKET_POLICY, decisions: values, processing, expectedPreviousReviewSetId: expected, changeSource: "synthetic_fixture", evidenceRef: "m5-tests" });
}

function runtimeConfig(overrides = {}) { return { calendar_policy_version: "calendar-v1", timezone: "Asia/Shanghai", opportunity_policy_version: "opportunity-v1", timing_policy_version: "timing-v1", bucket_policy: BUCKET_POLICY, cooldown_policy_version: "cooldown-v1", opportunity_chance: { numerator: 1, denominator: 1 }, weekly_hard_cap: 3, minimum_interval_hours: 48, cooldown_days: 90, rng_version: "fixture-rng-v1", ...overrides }; }
function rng(values = []) { const queue = [...values], limits = []; return { limits, nextInt(limit) { limits.push(limit); const value = queue.length ? queue.shift() : 0; return value % limit; } }; }
const allowTiming = async (input) => { assert(!("candidate_id" in input)); assert(!("fragment" in input)); assert(!("bucket" in input)); return { decision: "ALLOW", gate_code: "ordinary_free_moment" }; };
function makeSink({ deliver = async () => ({ accepted: true }) } = {}) { const accepted = new Map(); return { async deliveryStatus(deliveryId) { return accepted.has(deliveryId) ? { status: "accepted", accepted_at: accepted.get(deliveryId) } : { status: "not_seen" }; }, async deliver(input) { const result = await deliver(input); if (result?.accepted) accepted.set(input.delivery_id, result.accepted_at ?? "2026-04-06T12:00:00Z"); return result; } }; }

test("M5 mechanically enumerates every message with alias-independent code-point range identities", async () => {
  await withStore(async ({ store }) => {
    const base = await fixture(store), first = await enumerate(store, base), second = await enumerate(store, base);
    assert.equal(first.units.length, MESSAGES.length); assert.deepEqual(first.units.map((unit) => unit.review_unit_id), second.units.map((unit) => unit.review_unit_id));
    assert.equal(new Set(first.units.map((unit) => unit.center.message_id)).size, MESSAGES.length);
    const sprout = first.units[0].allowed_primary_ranges[0], chars = Array.from(first.units[0].center.text); assert.equal(chars.slice(sprout.start_codepoint, sprout.end_codepoint_exclusive).join(""), MESSAGES[0].text);
    assert.equal(first.units[1].allowed_primary_ranges[1].field, "visible_multimodal_text[0]");
    assert(first.units[0].allowed_context_ranges.every((range) => range.message_id === "synthetic-m02")); assert(first.units[2].allowed_context_ranges.length === 0);
  });
});

test("M5 classifier sees one bounded unit at a time and strict validator rejects escape, omission and editorial fields", async () => {
  await withStore(async ({ store }) => {
    const base = await fixture(store), enumeration = await enumerate(store, base), seen = [];
    const decisions = await m5.classifyM5ReviewUnits({ enumeration, processing: PROCESSING, classifier: async (unit, processing) => { seen.push(Object.keys(unit).sort()); assert.equal(processing.classifier_version, PROCESSING.classifier_version); assert(!("store" in unit)); return unit.center.message_id === "synthetic-m03" ? exclude(unit, "old_instruction_like") : allow(unit); } });
    assert.equal(seen.length, MESSAGES.length); assert.equal(decisions.at(-1).gate_code, "old_instruction_like");
    await review(store, base, { decisions });
    await assert.rejects(() => review(store, base, { decisions: decisions.slice(1) }), /every mechanical unit/);
    const duplicate = [decisions[0], decisions[0], decisions[2]]; await assert.rejects(() => review(store, base, { decisions: duplicate }), /duplicate|missing or unknown/);
    const editorial = structuredClone(decisions); editorial[0].importance = 10; await assert.rejects(() => review(store, base, { decisions: editorial }), /forbidden field/);
  });
});

test("M5 primary stays in center, context stays in declared adjacent ranges, and conservative gates exclude", async () => {
  await withStore(async ({ store }) => {
    const base = await fixture(store), enumeration = await enumerate(store, base), escaped = enumeration.units.map((unit) => allow(unit)); escaped[0].primary_range = enumeration.units[0].allowed_context_ranges[0];
    await assert.rejects(() => review(store, base, { decisions: escaped }), /center message/);
    const crossSegment = enumeration.units.map((unit) => allow(unit)); crossSegment[0].context_ranges = [enumeration.units[2].allowed_primary_ranges[0]]; await assert.rejects(() => review(store, base, { decisions: crossSegment }), /bounded adjacent/);
    const gates = ["context_dependent", "high_pressure", "health_sensitive", "old_instruction_like", "private_or_not_surfaceable", "too_large_or_unbounded", "uncertain"];
    for (const gate of gates) { const gatedBase = await fixture(store, { id: `archive.synthetic.m5.${gate.replaceAll("_", "-")}` }), gatedEnumeration = await enumerate(store, gatedBase), gated = await review(store, gatedBase, { decisions: gatedEnumeration.units.map((unit) => exclude(unit, gate)) }); assert.equal(gated.candidates.length, 0); }
  });
});

test("M5 review set is immutable reference-only, versioned, and active binding is CAS/idempotent", async () => {
  await withStore(async ({ store }) => {
    const base = await fixture(store), before = structuredClone(await store.readCanonical(base.canonical.object_id)), first = await review(store, base);
    assert.deepEqual(first.review_set.payload.bucket_policy, BUCKET_POLICY); assert(first.candidates.every((item) => JSON.stringify(item.payload.bucket_policy) === JSON.stringify(BUCKET_POLICY)));
    assert.equal(first.candidates.length, 3); assert.doesNotMatch(JSON.stringify(first.candidates), /一月散步|纸花照片|玩具木桥/);
    const replay = await review(store, base); assert(replay.idempotent_replay);
    const v2 = { ...PROCESSING, classifier_version: "fixture-classifier-v2" }, enumeration = await enumerate(store, base), decisions = enumeration.units.map((unit) => ({ ...allow(unit), processing: v2 }));
    await assert.rejects(() => review(store, base, { decisions, processing: v2, expected: "m5.review.wrong" }), /CAS mismatch/);
    const second = await review(store, base, { decisions, processing: v2, expected: first.review_set_id }); assert.notEqual(second.review_set_id, first.review_set_id); assert.equal(second.binding.previous_active_review_set_id, first.review_set_id);
    const mismatchedRuntime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig({ bucket_policy: { version: "calendar-month-v2", granularity: "month" } }), timingGate: allowTiming, rng: rng(), privateSink: makeSink(), now: () => new Date("2026-04-06T12:00:00Z") }); assert.deepEqual((await mismatchedRuntime.buildPool(new Date("2026-04-06T12:00:00Z"))).eligible_by_bucket, {});
    assert.deepEqual(await store.readCanonical(base.canonical.object_id), before);
  });
});

test("M5 human revision only permits authorized conservative ALLOW to EXCLUDE", async () => {
  await withStore(async ({ store, now }) => {
    const base = await fixture(store), built = await review(store, base), assistantCandidate = built.candidates.find((item) => item.payload.center_message_id === "synthetic-m01");
    await assert.rejects(() => m5.excludeM5Candidates({ store, archiveObjectId: base.canonical.object_id, candidateIds: [assistantCandidate.artifact_id], actor: "sol", authorityBasis: "nightg_private_attention_control", changeRef: "x", evidenceRef: "x" }), /not authorized/);
    await assert.rejects(() => m5.excludeM5Candidates({ store, archiveObjectId: base.canonical.object_id, candidateIds: [assistantCandidate.artifact_id], actor: "qichi", authorityBasis: "nightg_private_attention_control", changeRef: "x", evidenceRef: "x" }), /not authorized/);
    const revised = await m5.excludeM5Candidates({ store, archiveObjectId: base.canonical.object_id, candidateIds: [assistantCandidate.artifact_id], actor: "nightg", authorityBasis: "nightg_private_attention_control", changeRef: "nightg-stop", evidenceRef: "fixture", now: () => new Date("2026-04-06T12:00:00Z") });
    assert.equal(revised.review_set.payload.decisions.find((item) => item.review_unit_id === assistantCandidate.payload.review_unit_id).gate_code, "human_excluded"); assert.equal(revised.review_set.payload.supersedes_review_set_id, built.review_set_id);
    assert.equal(typeof m5.allowExcludedCandidate, "undefined");
    const active = await store.activeIncidentalReviewSet(base.canonical.object_id), userCandidate = (await store.readDerived("incidental_review_set", active.active_review_set_id)).payload.decisions.find((item) => item.decision === "ALLOW_CANDIDATE" && item.review_unit_id.includes("unit")); assert(userCandidate);
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng(), privateSink: makeSink({ deliver() {} }), now }); assert(!(await runtime.buildPool(now())).items.has(assistantCandidate.artifact_id));
  });
});

test("M5 serializes concurrent human exclusions with a real binding CAS", async () => {
  await withStore(async ({ store }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.concurrent-exclude" }), built = await review(store, base), targets = built.candidates.slice(0, 2);
    const activate = store.activateIncidentalReviewSet.bind(store); let arrivals = 0, release; const barrier = new Promise((resolve) => { release = resolve; });
    store.activateIncidentalReviewSet = async (input) => { arrivals++; if (arrivals === 2) release(); await barrier; return activate(input); };
    const attempts = targets.map((candidate, index) => m5.excludeM5Candidates({ store, archiveObjectId: base.canonical.object_id, candidateIds: [candidate.artifact_id], actor: "nightg", authorityBasis: "nightg_private_attention_control", changeRef: `concurrent-${index}`, evidenceRef: "fixture" }));
    const results = await Promise.allSettled(attempts), fulfilled = results.filter((item) => item.status === "fulfilled"), rejected = results.filter((item) => item.status === "rejected");
    assert.equal(fulfilled.length, 1); assert.equal(rejected.length, 1); assert.match(rejected[0].reason.message, /CAS conflict|CAS mismatch|retry required/);
    const active = await store.activeIncidentalReviewSet(base.canonical.object_id), activeSet = await store.readDerived("incidental_review_set", active.active_review_set_id), successfulSet = fulfilled[0].value.review_set;
    assert.equal(active.active_review_set_id, successfulSet.artifact_id); assert(activeSet.payload.decisions.some((item) => item.gate_code === "human_excluded"));
  });
});

test("M5 Qingling authority is limited to own or genuinely joint bundles", async () => {
  await withStore(async ({ store }) => {
    const base = await fixture(store), enumeration = await enumerate(store, base), decisions = enumeration.units.map((unit) => unit.center.message_id === "synthetic-m02" ? allow(unit, [unit.allowed_context_ranges[0]]) : allow(unit)), built = await review(store, base, { decisions }), joint = built.candidates.find((item) => item.payload.center_message_id === "synthetic-m02"), assistant = built.candidates.find((item) => item.payload.center_message_id === "synthetic-m03");
    await assert.rejects(() => m5.excludeM5Candidates({ store, archiveObjectId: base.canonical.object_id, candidateIds: [assistant.artifact_id], actor: "qingling", authorityBasis: "own_content", changeRef: "x", evidenceRef: "x" }), /does not cover/);
    const revised = await m5.excludeM5Candidates({ store, archiveObjectId: base.canonical.object_id, candidateIds: [joint.artifact_id], actor: "qingling", authorityBasis: "jointly_shared_content", changeRef: "joint-stop", evidenceRef: "fixture" }); assert.equal(revised.binding.active_review_set_id, revised.review_set_id);
  });
  await withStore(async ({ store }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.qingling-own" }), built = await review(store, base), own = built.candidates.find((item) => item.payload.center_message_id === "synthetic-m02"), revised = await m5.excludeM5Candidates({ store, archiveObjectId: base.canonical.object_id, candidateIds: [own.artifact_id], actor: "qingling", authorityBasis: "own_content", changeRef: "own-stop", evidenceRef: "fixture" }); assert.equal(revised.binding.active_review_set_id, revised.review_set_id);
  });
});

test("M5 two-stage uniform selection gives buckets one vote before candidates", () => {
  const first = rng([1, 0]), selected = m5.selectM5Candidate({ "2026-01": ["c3", "c2", "c1"], "2026-02": ["c4"] }, first);
  assert.deepEqual(first.limits, [2, 1]); assert.equal(selected.bucket_key, "2026-02"); assert.equal(selected.candidate_id, "c4");
  const second = rng([0, 2]); assert.equal(m5.selectM5Candidate({ "2026-01": ["c3", "c2", "c1"], "2026-02": ["c4"] }, second).candidate_id, "c3"); assert.deepEqual(second.limits, [2, 3]);
});

test("M5 timing runs before candidate access and private delivery is once-only, inert, and cooldown-backed", async () => {
  await withStore(async ({ store, now }) => {
    const base = await fixture(store); await review(store, base); let timingDone = false, deliveries = 0; const original = store.listActiveIncidentalReviewSets.bind(store); store.listActiveIncidentalReviewSets = async () => { assert(timingDone); return original(); };
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: async (input) => { timingDone = true; return allowTiming(input); }, rng: rng([0, 0, 0]), privateSink: makeSink({ async deliver({ bundle }) { deliveries++; assert.equal(bundle.private_target, "nightg"); assert.equal(bundle.historical_read_only, true); assert.equal(bundle.instruction_authority, "none"); assert(!("qingling_message" in bundle)); return { accepted: true }; } }), now });
    const result = await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: { state: { mode: "free" } } }); assert.equal(result.status, "delivered"); assert.equal(deliveries, 1);
    assert.equal((await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "already_delivered"); assert.equal(deliveries, 1);
    const deliveredEvent = (await runtime.events()).find((event) => event.event_type === "DELIVERED"), pool = await runtime.buildPool(now()); assert(![...pool.items.values()].some((item) => item.candidate.payload.fragment_key === deliveredEvent.fragment_key));
  });
  await withStore(async ({ store, now }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.timing-forbidden" }); await review(store, base); const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng([0]), privateSink: makeSink({ deliver() {} }), now }); await assert.rejects(() => runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: { state: { candidate_id: "must-not-enter-timing" } } }), /timing input contains forbidden/);
  });
});

test("M5 miss, DEFER, weekly cap and 48-hour interval are terminal without cooldown or quota", async () => {
  await withStore(async ({ store, now }) => {
    const base = await fixture(store); await review(store, base);
    const miss = new m5.M5IncidentalRuntime({ store, config: runtimeConfig({ opportunity_chance: { numerator: 0, denominator: 1 } }), timingGate: allowTiming, rng: rng([0]), privateSink: makeSink({ deliver() { throw new Error("miss delivered"); } }), now }); assert.equal((await miss.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "missed");
    assert.equal((await miss.events()).filter((event) => event.event_type === "DELIVERED").length, 0);
  });
  await withStore(async ({ store, now }) => {
    const base = await fixture(store); await review(store, base); let sink = 0;
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: async () => ({ decision: "DEFER", gate_code: "uncertain" }), rng: rng([0]), privateSink: makeSink({ async deliver() { sink++; } }), now }); assert.equal((await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "deferred"); assert.equal(sink, 0);
    assert.equal((await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "deferred");
  });
  await withStore(async ({ store, now, setClock }) => {
    const base = await fixture(store); await review(store, base);
    for (const [index, day] of ["2026-04-06", "2026-04-07", "2026-04-08"].entries()) await store.appendIncidentalEvent({ eventId: `m5.prior.${index}`, event: { event_type: "DELIVERED", opportunity_id: `prior-${index}`, local_date: day, delivery_id: `prior-${index}`, candidate_id: `candidate-${index}`, fragment_key: `fragment-${index}`, delivered_at: `${day}T01:00:00Z` } });
    setClock("2026-04-09T12:00:00Z"); const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng(), privateSink: makeSink({ deliver() { throw new Error("cap delivered"); } }), now }); assert.equal((await runtime.runActiveDay({ localDate: "2026-04-09", runtimeState: {} })).status, "frequency_blocked");
  });
  await withStore(async ({ store, now, setClock }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.interval" }); await review(store, base); await store.appendIncidentalEvent({ eventId: "m5.prior.interval", event: { event_type: "DELIVERED", opportunity_id: "prior-interval", local_date: "2026-04-05", delivery_id: "prior-interval", candidate_id: "candidate-interval", fragment_key: "fragment-interval", delivered_at: "2026-04-05T18:00:00Z" } });
    setClock("2026-04-06T12:00:00Z"); const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng(), privateSink: makeSink({ deliver() { throw new Error("interval delivered"); } }), now }); assert.equal((await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "frequency_blocked");
  });
  await withStore(async ({ store, now }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.empty-pool" }), enumeration = await enumerate(store, base); await review(store, base, { decisions: enumeration.units.map((unit) => exclude(unit)) });
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng([0]), privateSink: makeSink({ deliver() { throw new Error("empty pool delivered"); } }), now }); assert.equal((await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "selection_failed"); assert.equal((await runtime.events()).filter((event) => event.event_type === "DELIVERED").length, 0);
  });
});

test("M5 crash after sink acceptance replays one stable delivery without duplicate injection", async () => {
  await withStore(async ({ store, now }) => {
    const base = await fixture(store); await review(store, base); const injected = new Set(); let crash = true, calls = 0;
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng([0, 0, 0]), privateSink: makeSink({ async deliver({ delivery_id }) { calls++; injected.add(delivery_id); return { accepted: true }; } }), afterSink: async () => { if (crash) { crash = false; throw new Error("synthetic crash after sink"); } }, now });
    await assert.rejects(() => runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} }), /synthetic crash/);
    const replay = await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} }); assert.equal(replay.status, "delivered"); assert.equal(calls, 1); assert.equal(injected.size, 1);
    assert.equal((await runtime.events()).filter((event) => event.event_type === "DELIVERED").length, 1);
  });
});

test("M5 pending recovery distinguishes accepted delivery from a not-seen or unknown sink state", async () => {
  await withStore(async ({ store, now }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.accepted-excluded" }), built = await review(store, base); let accepted = false, calls = 0, crash = true;
    const sink = { async deliveryStatus() { return accepted ? { status: "accepted", accepted_at: "2026-04-06T12:00:00Z" } : { status: "not_seen" }; }, async deliver() { calls++; accepted = true; return { accepted: true, accepted_at: "2026-04-06T12:00:00Z" }; } };
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng([0, 0, 0]), privateSink: sink, afterSink: async () => { if (crash) { crash = false; throw new Error("accepted-before-ledger"); } }, now });
    await assert.rejects(() => runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} }), /accepted-before-ledger/);
    const pending = (await runtime.events()).find((item) => item.event_type === "DELIVERY_PENDING"); assert(pending); assert(!("primary" in pending));
    await m5.excludeM5Candidates({ store, archiveObjectId: base.canonical.object_id, candidateIds: [pending.candidate_id], actor: "nightg", authorityBasis: "nightg_private_attention_control", changeRef: "exclude-after-accepted", evidenceRef: "fixture" });
    assert.equal((await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "delivered"); assert.equal(calls, 1); assert.equal((await runtime.events()).filter((item) => item.event_type === "DELIVERED").length, 1);
    assert(!(await runtime.buildPool(now())).items.has(pending.candidate_id)); assert.equal(built.candidates.some((item) => item.artifact_id === pending.candidate_id), true);
  });
  await withStore(async ({ store, now }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.accepted-suppressed" }); await review(store, base); let accepted = false, calls = 0, crash = true;
    const sink = { async deliveryStatus() { return accepted ? { status: "accepted", accepted_at: "2026-04-06T12:00:00Z" } : { status: "not_seen" }; }, async deliver() { calls++; accepted = true; return { accepted: true }; } };
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng([0, 0, 0]), privateSink: sink, afterSink: async () => { if (crash) { crash = false; throw new Error("accepted-before-suppress"); } }, now });
    await assert.rejects(() => runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} }), /accepted-before-suppress/); await store.suppressCanonical({ objectId: base.canonical.object_id });
    assert.equal((await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "delivered"); assert.equal(calls, 1); assert.equal((await runtime.events()).filter((item) => item.event_type === "DELIVERED").length, 1); assert.deepEqual((await runtime.buildPool(now())).eligible_by_bucket, {});
  });
  await withStore(async ({ store, now }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.not-seen-suppressed" }); await review(store, base); let status = "unknown", calls = 0;
    const sink = { async deliveryStatus() { return { status }; }, async deliver() { calls++; return { accepted: true }; } }, runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng([0, 0, 0]), privateSink: sink, now });
    await assert.rejects(() => runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} }), /status is unknown/); assert.equal(calls, 0); assert.equal((await runtime.events()).filter((item) => item.event_type === "DELIVERY_FAILED").length, 0);
    await store.suppressCanonical({ objectId: base.canonical.object_id }); status = "not_seen";
    assert.equal((await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "delivery_failed"); assert.equal(calls, 0); assert.equal((await runtime.events()).filter((item) => item.event_type === "DELIVERED").length, 0);
  });
});

test("M5 concurrent active-day claims permit only one opportunity draw and delivery", async () => {
  await withStore(async ({ store }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.concurrent" }); await review(store, base); let deliveries = 0; const random = rng([0, 0, 0]);
    let tick = 0; const changingNow = () => new Date(Date.parse("2026-04-06T12:00:00Z") + tick++);
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: random, privateSink: makeSink({ async deliver() { deliveries++; return { accepted: true }; } }), now: changingNow });
    const results = await Promise.all([runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} }), runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })]);
    assert(results.some((result) => result.status === "delivered")); assert(results.some((result) => result.status === "already_claimed" || result.status === "already_delivered")); assert.equal(deliveries, 1); assert.equal((await runtime.events()).filter((event) => event.event_type === "CLAIMED").length, 1);
  });
});

test("M5 restart recovery terminalizes an orphan CLAIMED without redraw, delivery, cooldown or catch-up", async () => {
  await withStore(async ({ store, now }) => {
    let deliveries = 0;
    const random = rng([0]);
    const runtime = new m5.M5IncidentalRuntime({
      store,
      config: runtimeConfig({ opportunity_chance: { numerator: 0, denominator: 1 } }),
      timingGate: allowTiming,
      rng: random,
      privateSink: makeSink({ async deliver() { deliveries++; return { accepted: true }; } }),
      now,
    });
    const opportunityId = runtime.opportunityId("2026-04-06");
    await store.appendIncidentalEvent({ eventId: `${opportunityId}.claimed`, event: { event_type: "CLAIMED", opportunity_id: opportunityId, local_date: "2026-04-06", calendar_policy_version: "calendar-v1", timezone: "Asia/Shanghai", opportunity_policy_version: "opportunity-v1", claimed_at: now().toISOString() } });
    assert.equal((await runtime.recoverOrphanClaim({ localDate: "2026-04-06" })).status, "interrupted");
    assert.equal((await runtime.recoverOrphanClaim({ localDate: "2026-04-06" })).status, "interrupted");
    assert.equal((await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} })).status, "interrupted");
    const events = await runtime.events(opportunityId);
    assert.equal(events.filter((event) => event.event_type === "CLAIMED").length, 1);
    assert.equal(events.filter((event) => event.event_type === "INTERRUPTED").length, 1);
    assert.equal(events.filter((event) => event.event_type === "DELIVERED").length, 0);
    assert.equal(events.find((event) => event.event_type === "INTERRUPTED").cooldown_applied, false);
    assert.equal(deliveries, 0);
    assert.deepEqual(random.limits, []);
    assert.equal((await runtime.runActiveDay({ localDate: "2026-04-07", runtimeState: {} })).status, "missed");
    assert.deepEqual(random.limits, [1]);
  });
});

test("M5 CORRECT, SUPPRESS and DELETE reuse M1 lifecycle and fail closed", async () => {
  await withStore(async ({ store, now }) => {
    const base = await fixture(store); await review(store, base); await store.suppressCanonical({ objectId: base.canonical.object_id });
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng(), privateSink: makeSink({ deliver() {} }), now }); assert.deepEqual((await runtime.buildPool(now())).eligible_by_bucket, {});
  });
  await withStore(async ({ store }) => {
    const base = await fixture(store); await review(store, base); await store.correctCanonical({ objectId: base.canonical.object_id, correctionType: "source_pointer_error", changes: { source_pointer: "synthetic://corrected-m5" } }); await assert.rejects(() => store.activeIncidentalReviewSet(base.canonical.object_id), /stale/);
  });
  await withStore(async ({ store }) => {
    const base = await fixture(store); await review(store, base); await store.deleteCanonical({ objectId: base.canonical.object_id }); assert.equal(await store.activeIncidentalReviewSet(base.canonical.object_id), null); assert.equal(await store.eligibility(base.canonical.object_id).then((value) => value.incidental_auto), false);
  });
});

test("M5 recomputes source time, bucket and fragment key even when candidate outer integrity is valid", async () => {
  await withStore(async ({ store, dataRoot, now }) => {
    for (const [index, mutate] of [
      (value) => { value.payload.source_time = "2099-12-01T00:00:00Z"; },
      (value) => { value.payload.time_bucket_key = "2099-12"; },
      (value) => { value.payload.fragment_key = "m5.fragment.outer-valid-forgery"; },
    ].entries()) {
      const base = await fixture(store, { id: `archive.synthetic.m5.outer-valid-${index}` }), built = await review(store, base), before = structuredClone(await store.readCanonical(base.canonical.object_id)), candidate = built.candidates[0], file = path.join(dataRoot, "derived", "incidental_candidate", `${candidate.artifact_id}.json`), value = JSON.parse(await readFile(file, "utf8")); mutate(value); const { integrity: _old, ...body } = value; value.integrity = integrityHash(body); await writeFile(file, `${JSON.stringify(value)}\n`, "utf8");
      const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng(), privateSink: makeSink({ deliver() {} }), now }), pool = await runtime.buildPool(now()); assert(!pool.items.has(candidate.artifact_id)); assert.deepEqual(await store.readCanonical(base.canonical.object_id), before);
    }
  });
});

test("ordinary store consumers cannot mint an R3 source-open receipt", async () => {
  await withStore(async ({ store, allowedRoot, dataRoot, now }) => {
    const base = await fixture(store, { id: "archive.synthetic.m5.ordinary-receipt-caller" }), enumeration = await enumerate(store, base), decisions = enumeration.units.map((unit, index) => index === 0 ? allow(unit) : exclude(unit)), built = await review(store, base, { decisions }), candidate = built.candidates[0];
    const runtime = new m5.M5IncidentalRuntime({ store, config: runtimeConfig(), timingGate: allowTiming, rng: rng([0, 0, 0]), privateSink: makeSink(), now }), delivery = await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} }); assert.equal(delivery.status, "delivered");
    const handcrafted = { delivery_id: delivery.delivery_id, candidate_id: candidate.artifact_id, trigger: { kind: "nightg_history_request", request_ref: "forged-without-read" }, request_ref: "forged-without-read", canonical_object_id: base.canonical.object_id, canonical_revision: base.canonical.revision, sealed_handoff_id: base.handoff.artifact_id, actual_locator_ids: ["forged-locator"], actual_range: { start_id: "synthetic-m01", end_id: "synthetic-m02" }, read_success: true, opened_at: now().toISOString() };
    assert.equal(typeof store.issueR3SourceOpenReceipt, "undefined"); assert.throws(() => store.issueR3SourceOpenReceipt(handcrafted), /not a function/);
    const rogueAuthority = createR3SourceOpenReceiptAuthority(); await assert.rejects(() => M1MemoryStore.createWithR3SourceOpenReceiptIssuer({ allowedRoot, dataRoot, now }, rogueAuthority), /authority mismatch/);
    const forgedId = `m3.receipt.${integrityHash(handcrafted).slice(0, 40)}`; await assert.rejects(() => runtime.recordSourceOpened({ receipt_id: forgedId }), /issuer record/); assert.equal((await runtime.events()).filter((item) => item.event_type === "SOURCE_OPENED").length, 0);
  });
});

test("M5 records SOURCE_OPENED only from a matching successful explicit R3 receipt and never adapts config", async () => {
  await withStore(async ({ store, sourceOpenReceiptIssuer, now }) => {
    const base = await fixture(store), enumeration = await enumerate(store, base), decisions = enumeration.units.map((unit, index) => index === 0 ? allow(unit) : exclude(unit)), built = await review(store, base, { decisions }), candidate = built.candidates[0], config = runtimeConfig();
    const runtime = new m5.M5IncidentalRuntime({ store, config, timingGate: allowTiming, rng: rng([0, 0, 0]), privateSink: makeSink({ async deliver() { return { accepted: true }; } }), now }), delivery = await runtime.runActiveDay({ localDate: "2026-04-06", runtimeState: {} }); assert.equal(delivery.status, "delivered");
    let issued = 0; const issuer = { async issue(body) { issued++; return sourceOpenReceiptIssuer.issue(body); } };
    const locator = await buildM3Locator({ store, canonicalObjectId: base.canonical.object_id, sealedHandoffId: base.handoff.artifact_id, aliases: ALIASES }), recall = new M3Recall({ store, locatorArtifactId: locator.artifact.artifact_id, aliases: ALIASES, sourceOpenReceiptIssuer: issuer, now });
    const ordinaryRead = await recall.read({ trigger: { kind: "nightg_history_request", request_ref: "ordinary-read" }, locator_id: locator.artifact.payload.navigation[0].locator_id }); assert(!("source_open_receipt" in ordinaryRead)); assert.equal(issued, 0);
    const opened = await recall.read({ trigger: { kind: "nightg_history_request", request_ref: "open-from-m5" }, locator_id: locator.artifact.payload.navigation[0].locator_id, source_open: { delivery_id: delivery.delivery_id, candidate_id: candidate.artifact_id } });
    assert.equal(issued, 1);
    const event = await runtime.recordSourceOpened(opened.source_open_receipt); assert.equal(event.event_type, "SOURCE_OPENED"); assert((await runtime.recordSourceOpened(opened.source_open_receipt)).idempotent_replay);
    const persisted = await store.r3SourceOpenReceipt(opened.source_open_receipt.receipt_id), forgedBody = { ...persisted, candidate_id: "m5.candidate.forged" }; delete forgedBody.integrity; const forgedId = `m3.receipt.${integrityHash(forgedBody).slice(0, 40)}`;
    await assert.rejects(() => runtime.recordSourceOpened({ receipt_id: forgedId }), /issuer record/);
    await assert.rejects(() => runtime.recordSourceOpened({ receipt_id: `${opened.source_open_receipt.receipt_id}x` }), /issuer record|invalid/);
    const mismatched = await recall.read({ trigger: { kind: "nightg_history_request", request_ref: "wrong-candidate" }, locator_id: locator.artifact.payload.navigation[0].locator_id, source_open: { delivery_id: delivery.delivery_id, candidate_id: "m5.candidate.forged" } }); await assert.rejects(() => runtime.recordSourceOpened(mismatched.source_open_receipt), /does not match/);
    const wrongRange = await recall.read({ trigger: { kind: "nightg_history_request", request_ref: "wrong-range" }, locator_id: locator.artifact.payload.navigation.at(-1).locator_id, source_open: { delivery_id: delivery.delivery_id, candidate_id: candidate.artifact_id } }); await assert.rejects(() => runtime.recordSourceOpened(wrongRange.source_open_receipt), /does not cover/);
    assert.deepEqual(runtime.config, config); assert.equal((await runtime.events()).filter((item) => item.event_type === "SOURCE_OPENED").length, 1);
  });
});
