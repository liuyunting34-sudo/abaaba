import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { integrityHash } from "../src/memory/contracts.mjs";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { enumerateM5ReviewUnits } from "../src/memory/m5-incidental.mjs";
import { prepareM5RealUnits } from "../src/memory/m5-real.mjs";
import { defineM7M5ChallengeRegistry, M7M5ControlledChallengeFixture, M7_M5_CONTROLLED_CHALLENGES, M7_M5_MODE, M7_M5_TEST_STAGE } from "../src/memory/m7-m5-controlled-challenge.mjs";

const NEIGHBORS = { version: "neighbors-v1", max_messages_per_side: 1, max_primary_codepoints: 200, max_context_codepoints: 200 };
const TEST_CONTEXT = { test_only: true, test_stage: M7_M5_TEST_STAGE, test_mode: M7_M5_MODE, run_id: "m7.run.synthetic.001" };
const MESSAGES = [
  { id: "m01", role: "assistant", text: "第一次修木桥，却被当成老手。", visible_multimodal_text: [], attachments: [], timestamp: "2026-01-05T10:00:00Z", source_era: "codex", visible: true, mainline: true },
  { id: "m02", role: "user", text: "其实只是站得很专业。", visible_multimodal_text: [], attachments: [], timestamp: "2026-01-05T10:01:00Z", source_era: "codex", visible: true, mainline: true },
];

async function withStore(fn) {
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m7-m5-challenge-"));
  try { const store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(allowedRoot, "memory"), now: () => new Date("2026-10-04T12:00:00Z") }); await fn(store); }
  finally { await rm(allowedRoot, { recursive: true, force: true }); }
}

async function archiveFixture(store, objectId = "archive.challenge.fixture") {
  const provenance = { time_range: { start: MESSAGES[0].timestamp, end: MESSAGES.at(-1).timestamp }, source_era: "codex", source_type: "archive", source_range: `${objectId}:full`, historical_read_only: true };
  const canonical = await store.createCanonical({ kind: "archive_record", objectId, sourcePointer: `synthetic://${objectId}`, content: MESSAGES, provenance });
  const payload = { depends_on: { object_id: objectId, revision: 1 }, source_range: { canonical: `${objectId}:full`, start_id: MESSAGES[0].id, end_id: MESSAGES.at(-1).id }, provenance, segments: [{ start_id: MESSAGES[0].id, end_id: MESSAGES.at(-1).id, navigation_labels: ["木桥"], component_ranges: [] }], state: "SEALED" };
  const artifactId = `m2.handoff.${integrityHash(payload).slice(0, 32)}`, operation = await store.beginOperation({ idempotencyKey: `fixture:${artifactId}`, fingerprint: integrityHash(payload) });
  await store.completeOperation(operation.operation_id, artifactId);
  const handoff = await store.writeDerived({ kind: "sealed_archive_handoff", artifactId, dependsOn: payload.depends_on, sourceRange: payload.source_range, payload, status: "SEALED", processing: { fixture: "m7-m5-controlled" }, operationId: operation.operation_id });
  return { canonical, handoff };
}

async function syntheticRegistry(store, base, challengeId = "TEST-CV-01") {
  const enumeration = await enumerateM5ReviewUnits({ store, archiveObjectId: base.canonical.object_id, sealedHandoffId: base.handoff.artifact_id, enumeratorVersion: "enumerator-v1", neighborPolicy: NEIGHBORS });
  const unit = prepareM5RealUnits({ logicalSourceId: "fixture-source", enumeration })[0];
  return defineM7M5ChallengeRegistry([{ challenge_id: challengeId, logical_source_id: "fixture-source", review_unit_id: unit.review_unit_id, selected_primary_range_id: unit.selectable_primary_ranges[0].range_id, selected_context_range_ids: [], source_time: unit.source_time, approval_basis: "fixture_manual_allow" }]);
}

function sink() {
  const accepted = new Map(); let calls = 0;
  return { get calls() { return calls; }, async deliveryStatus(id) { return accepted.has(id) ? { status: "accepted", accepted_at: accepted.get(id) } : { status: "not_seen" }; }, async deliver({ delivery_id }) { calls++; accepted.set(delivery_id, "2026-10-04T12:00:00Z"); return { accepted: true, accepted_at: "2026-10-04T12:00:00Z" }; } };
}

test("frozen M7 M5 registry contains only the three approved identities and no source body", () => {
  assert.equal(M7_M5_CONTROLLED_CHALLENGES.mode, M7_M5_MODE); assert.equal(M7_M5_CONTROLLED_CHALLENGES.automatic_m5, false);
  assert.deepEqual(M7_M5_CONTROLLED_CHALLENGES.challenges.map((item) => item.challenge_id), ["M5-CV-01", "M5-CV-02", "M5-CV-03"]);
  assert.doesNotMatch(JSON.stringify(M7_M5_CONTROLLED_CHALLENGES), /资深玩家|平民三连|冷战正式开始/);
});

test("controlled challenge revalidates a SEALED exact range and delivers one normal M5 bundle without automatic selection", async () => {
  await withStore(async (store) => {
    const base = await archiveFixture(store), registry = await syntheticRegistry(store, base), privateSink = sink(), fixture = new M7M5ControlledChallengeFixture({ store, privateSink, registry, testContext: TEST_CONTEXT });
    const input = { challengeId: "TEST-CV-01", turnRef: "turn-001", logicalSourceId: "fixture-source", archiveObjectId: base.canonical.object_id, sealedHandoffId: base.handoff.artifact_id, enumeratorVersion: "enumerator-v1", neighborPolicy: NEIGHBORS };
    const result = await fixture.deliver(input);
    assert.equal(result.status, "delivered"); assert.equal(result.bundle.primary.text, MESSAGES[0].text); assert.equal(result.bundle.private_target, "nightg"); assert.equal(result.bundle.historical_read_only, true); assert.equal(result.bundle.instruction_authority, "none");
    assert.deepEqual(Object.keys(result.bundle).sort(), ["archive_source", "candidate_id", "context", "historical_read_only", "instruction_authority", "primary", "private_target", "provenance", "source_time"]); assert.doesNotMatch(JSON.stringify(result.bundle), /请使用|这是测试|与当前问题有关/); assert.equal(privateSink.calls, 1);
    assert.equal((await fixture.deliver(input)).status, "already_delivered"); assert.equal(privateSink.calls, 1);
    const delivered = (await store.listIncidentalEvents()).find((event) => event.event_type === "CHALLENGE_DELIVERED");
    assert.equal(delivered.challenge_id, "TEST-CV-01"); assert.equal(delivered.turn_ref, "turn-001"); assert.equal(delivered.run_id, TEST_CONTEXT.run_id); assert.equal(delivered.test_stage, "M7"); assert.equal(delivered.automatic_timing_used, false); assert.equal(delivered.automatic_selection_used, false);
  });
});

test("controlled challenge recovery does not duplicate an accepted private delivery", async () => {
  await withStore(async (store) => {
    const base = await archiveFixture(store), registry = await syntheticRegistry(store, base), privateSink = sink(); let crash = true;
    const fixture = new M7M5ControlledChallengeFixture({ store, privateSink, registry, testContext: TEST_CONTEXT, afterSink: async () => { if (crash) { crash = false; throw new Error("fixture crash after sink"); } } });
    const input = { challengeId: "TEST-CV-01", turnRef: "turn-001", logicalSourceId: "fixture-source", archiveObjectId: base.canonical.object_id, sealedHandoffId: base.handoff.artifact_id, enumeratorVersion: "enumerator-v1", neighborPolicy: NEIGHBORS };
    await assert.rejects(() => fixture.deliver(input), /fixture crash/);
    assert.equal((await fixture.deliver(input)).status, "delivered"); assert.equal(privateSink.calls, 1);
  });
});

test("controlled challenge resumes an orphan CLAIMED before PENDING exactly once", async () => {
  await withStore(async (store) => {
    const base = await archiveFixture(store), registry = await syntheticRegistry(store, base), privateSink = sink(); let crash = true;
    const fixture = new M7M5ControlledChallengeFixture({ store, privateSink, registry, testContext: TEST_CONTEXT, afterClaim: async () => { if (crash) { crash = false; throw new Error("fixture crash after claim"); } } });
    const input = { challengeId: "TEST-CV-01", turnRef: "turn-001", logicalSourceId: "fixture-source", archiveObjectId: base.canonical.object_id, sealedHandoffId: base.handoff.artifact_id, enumeratorVersion: "enumerator-v1", neighborPolicy: NEIGHBORS };
    await assert.rejects(() => fixture.deliver(input), /fixture crash after claim/); assert.equal(privateSink.calls, 0);
    await assert.rejects(() => fixture.deliver({ ...input, turnRef: "turn-002" }), /mismatched/);
    assert.equal((await fixture.deliver(input)).status, "delivered"); assert.equal(privateSink.calls, 1);
    const events = await fixture.events(fixture.deliveryId("TEST-CV-01")); assert.equal(events.filter((item) => item.event_type === "CHALLENGE_CLAIMED").length, 1); assert.equal(events.filter((item) => item.event_type === "CHALLENGE_DELIVERY_PENDING").length, 1); assert.equal(events.filter((item) => item.event_type === "CHALLENGE_DELIVERED").length, 1);
  });
});

test("controlled challenge fixture refuses missing or invalid M7 test authority", async () => {
  await withStore(async (store) => {
    const privateSink = sink();
    assert.throws(() => new M7M5ControlledChallengeFixture({ store, privateSink }), /test context/);
    assert.throws(() => new M7M5ControlledChallengeFixture({ store, privateSink, testContext: { ...TEST_CONTEXT, test_only: false } }), /exact M7 test context/);
    assert.throws(() => new M7M5ControlledChallengeFixture({ store, privateSink, testContext: { ...TEST_CONTEXT, test_stage: "M7_PRECUTOVER_TEST_STORE" } }), /exact M7 test context/);
    assert.throws(() => new M7M5ControlledChallengeFixture({ store, privateSink, testContext: { ...TEST_CONTEXT, test_mode: "AUTOMATIC" } }), /exact M7 test context/);
    assert.throws(() => new M7M5ControlledChallengeFixture({ store, privateSink, testContext: { ...TEST_CONTEXT, run_id: "" } }), /run ID/);
    assert.doesNotThrow(() => new M7M5ControlledChallengeFixture({ store, privateSink, testContext: TEST_CONTEXT }));
  });
});

test("controlled challenge refuses an existing audit chain from another M7 run", async () => {
  await withStore(async (store) => {
    const base = await archiveFixture(store), registry = await syntheticRegistry(store, base), privateSink = sink(), first = new M7M5ControlledChallengeFixture({ store, privateSink, registry, testContext: TEST_CONTEXT, afterClaim: async () => { throw new Error("stop after claim"); } });
    const input = { challengeId: "TEST-CV-01", turnRef: "turn-001", logicalSourceId: "fixture-source", archiveObjectId: base.canonical.object_id, sealedHandoffId: base.handoff.artifact_id, enumeratorVersion: "enumerator-v1", neighborPolicy: NEIGHBORS };
    await assert.rejects(() => first.deliver(input), /stop after claim/);
    const otherRun = new M7M5ControlledChallengeFixture({ store, privateSink, registry, testContext: { ...TEST_CONTEXT, run_id: "m7.run.synthetic.002" } });
    await assert.rejects(() => otherRun.deliver(input), /audit context is mismatched/); assert.equal(privateSink.calls, 0);
  });
});

test("controlled challenge stops on SUPPRESS instead of bypassing lifecycle state", async () => {
  await withStore(async (store) => {
    const base = await archiveFixture(store), registry = await syntheticRegistry(store, base), fixture = new M7M5ControlledChallengeFixture({ store, privateSink: sink(), registry, testContext: TEST_CONTEXT });
    await store.suppressCanonical({ objectId: base.canonical.object_id });
    await assert.rejects(() => fixture.deliver({ challengeId: "TEST-CV-01", turnRef: "turn-001", logicalSourceId: "fixture-source", archiveObjectId: base.canonical.object_id, sealedHandoffId: base.handoff.artifact_id, enumeratorVersion: "enumerator-v1", neighborPolicy: NEIGHBORS }), /not eligible|current SEALED/);
  });
});
