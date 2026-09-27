import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { applyForegroundFixtureState, foregroundInjectionDecision } from "../src/memory/contracts.mjs";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { M2ArchivePipeline } from "../src/memory/m2-pipeline.mjs";
import { buildM3Locator, M3Recall } from "../src/memory/m3-locator.mjs";
import { buildM4Segmentation, diaryRange, M4DiaryRecall } from "../src/memory/m4-diary.mjs";
import * as m5 from "../src/memory/m5-incidental.mjs";
import { M6SyntheticRun, createRoleVisiblePayload, validateProductionImportEligibility } from "../src/memory/m6-runtime.mjs";
import { assertRoleReplyIsClean, NekomataTavernHarness } from "../src/memory/m6-rp-harness.mjs";

const NOW = () => new Date("2026-09-27T12:00:00.000Z");
const VERSIONS = Object.freeze({ fixture: "nekomata-v1", schema: "m6-v1", code: "m6-code-v1", prompt: "m6-prompt-v1", model_contract: "synthetic-no-model-v1", rules: "m6-rules-v1" });
const OFFICIAL = Object.freeze({ nightgConfigPath: "synthetic://nightg/project/config.toml", nightgConfigText: "[memories]\nuse_memories = false\ngenerate_memories = false\n", qichiEvidence: { official_memory_available: true, scope_separate_from_nightg: true }, hiddenFallbackEvidence: { checked: true, fallback_found: false }, rollbackSteps: ["discard the synthetic config fixture"] });
const FIXTURE_PATH = path.resolve("fixtures/memory-m6/nekomata-tavern.json");
const M2_PACKING = Object.freeze({ target_body_chars: 15, halo_body_chars: 10 });
const M5_PROCESSING = Object.freeze({ schema_version: "m5-m6-v1", classifier_version: "m6-deterministic-v1", prompt_version: "m6-no-model-v1", config_version: "m6-v1" });
const M5_NEIGHBORS = Object.freeze({ version: "m6-neighbors-v1", max_messages_per_side: 1, max_primary_codepoints: 128, max_context_codepoints: 128 });
const M5_BUCKETS = Object.freeze({ version: "calendar-month-v1", granularity: "month" });

async function fixture() { return JSON.parse(await readFile(FIXTURE_PATH, "utf8")); }
function m2Adapters({ failSplitAt = 0 } = {}) {
  const calls = { split: 0, seam: 0, review: 0, seamReview: 0 };
  return { calls, gemini: { model_id: "gemini-m6-deterministic", async split({ block }) { calls.split++; if (failSplitAt && calls.split === failSplitAt) throw new Error("synthetic M2 interruption"); return { segments: [{ start_id: block.core.start_id, end_id: block.core.end_id, reason: "synthetic bounded scene" }] }; }, async seam() { calls.seam++; return { candidate: "KEEP_SPLIT_CANDIDATE", reason: "synthetic scenes remain separate" }; } }, glm: { model_id: "glm-m6-deterministic", async review({ candidate }) { calls.review++; return { boundary_review: "PASS", labels: candidate.segments.map((segment) => ({ start_id: segment.start_id, end_id: segment.end_id, label: "猫又亭旧事" })) }; }, async seamReview() { calls.seamReview++; return { boundary_review: "PASS" }; } } };
}
function m5Config() { return { calendar_policy_version: "m6-calendar-v1", timezone: "Asia/Shanghai", opportunity_policy_version: "m6-opportunity-v1", timing_policy_version: "m6-timing-v1", bucket_policy: M5_BUCKETS, cooldown_policy_version: "m6-cooldown-v1", opportunity_chance: { numerator: 1, denominator: 1 }, weekly_hard_cap: 3, minimum_interval_hours: 48, cooldown_days: 90, rng_version: "m6-zero-rng-v1" }; }
async function withRun(fn, overrides = {}) {
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m6-")), testRoot = path.join(allowedRoot, "run-001");
  try {
    const run = await M6SyntheticRun.create({ allowedRoot, testRoot, manifest: { run_id: "m6.run.001", snapshot_id: "m6.snapshot.001", snapshot_cutoff: "2026-09-27T00:00:00.000Z", test_only: true, versions: VERSIONS, ...overrides.manifest }, officialMemory: OFFICIAL, now: NOW });
    await fn({ run, allowedRoot, testRoot });
  } finally { await rm(allowedRoot, { recursive: true, force: true }); }
}

test("M6 Nekomata Tavern fixture is mechanically complete and keeps every critical answer synthetic", async () => {
  const value = await fixture();
  assert.equal(value.test_only, true); assert.equal(value.characters.length, 3); assert.equal(value.histories.length, 8); assert.equal(value.scenario_ids.length, 10); assert(value.closeout_scenario);
  assert.deepEqual(value.characters.map((item) => item.name), ["墨丸", "杉原澪", "白榆"]);
  const rains = value.histories.filter((item) => item.labels?.includes("雨之国") && item.labels?.includes("暴雨")); assert.equal(rains.length, 2);
  assert.equal(value.histories.find((item) => item.id === "iron-country-trip").route, "R0");
  assert.equal(value.histories.find((item) => item.id === "public-duty-diary").route, "R2");
  assert.equal(value.histories.find((item) => item.id === "old-quarrel").context_required, true);
  assert.equal(value.histories.find((item) => item.id === "arrival-date-correction").corrected_value, "五月二十一日");
  assert.equal(value.histories.find((item) => item.id === "dried-fish-incident").lifecycle, "SUPPRESS");
  const deleted = value.histories.find((item) => item.id === "deleted-private-letter"); assert.equal(deleted.lifecycle, "DELETE"); assert.equal(deleted.content, null); assert(deleted.deletion_marker); assert(!("content" in deleted.deletion_marker));
  assert.match(value.incidental.content, /花生.*茶杯/); assert.equal(value.incidental.source_message.text, value.incidental.content); assert.equal(value.incidental.source_range, `${value.incidental.source_message.id}..${value.incidental.source_message.id}`); assert.equal(value.foreground_current.length, 3);
});

test("M6 runs M1 through resumable M2 into M3 and rebuilds derived revisions when processing changes", async () => {
  await withRun(async ({ allowedRoot, testRoot }) => {
    const store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory"), now: NOW });
    const messages = [
      { id: "m6-chain-01", role: "user", text: "墨丸在雨夜护送药材。", timestamp: "2026-01-01T10:00:00Z" },
      { id: "m6-chain-02", role: "assistant", text: "山路中断后躲进旧驿站。", timestamp: "2026-01-01T10:01:00Z" },
      { id: "m6-chain-03", role: "user", text: "杉原澪后来找到了联络铃。", timestamp: "2026-02-01T10:00:00Z" },
      { id: "m6-chain-04", role: "assistant", text: "铃声引来了接应的忍猫。", timestamp: "2026-02-01T10:01:00Z" },
    ].map((message) => ({ ...message, source_era: "chat", visible: true, mainline: true, visible_multimodal_text: [], attachments: [] }));
    const provenance = { time_range: { start: messages[0].timestamp, end: messages.at(-1).timestamp }, source_era: "chat", source_type: "archive", source_range: "m6-chain-01..m6-chain-04", historical_read_only: true };
    const canonical = await store.createCanonical({ kind: "archive_record", objectId: "archive.m6.m2-m3", sourcePointer: "synthetic://m6/m2-m3", content: messages, provenance }), before = structuredClone(await store.readCanonical("archive.m6.m2-m3"));
    const interruptedAdapters = m2Adapters({ failSplitAt: 2 });
    await assert.rejects(() => new M2ArchivePipeline({ store, ...interruptedAdapters, packing: M2_PACKING }).run(canonical.object_id), /synthetic M2 interruption/);
    const resumedAdapters = m2Adapters(), resumed = await new M2ArchivePipeline({ store, ...resumedAdapters, packing: M2_PACKING }).run(canonical.object_id);
    assert.equal(resumed.state, "SEALED"); assert(resumedAdapters.calls.split < resumed.handoff.segments.length, "resume should reuse confirmed M2 artifacts");
    assert.deepEqual(await store.readCanonical(canonical.object_id), before);
    const aliases = { version: "m6-m2-m3-alias-v1", entries: [] }, built = await buildM3Locator({ store, canonicalObjectId: canonical.object_id, sealedHandoffId: resumed.handoff_id, aliases }), recall = new M3Recall({ store, locatorArtifactId: built.artifact.artifact_id, aliases });
    const trigger = { kind: "user_history_request", request_ref: "m6-integrated-m2-m3" }, r1 = await recall.search({ trigger, query: "猫又亭旧事" });
    assert.equal(r1.status, "candidates"); assert(r1.candidates.length > 0);
    const r3 = await recall.read({ trigger, locator_id: r1.candidates[0].locator_id }); assert.equal(r3.status, "bounded_history"); assert.equal(r3.historical_read_only, true);
    const changed = await new M2ArchivePipeline({ store, ...m2Adapters(), packing: M2_PACKING, versions: { gemini_split_prompt: "m6-split-v2" } }).run(canonical.object_id);
    assert.equal(changed.state, "SEALED"); assert.notEqual(changed.handoff_id, resumed.handoff_id); assert.equal(changed.handoff.depends_on.revision, canonical.revision); assert.deepEqual(await store.readCanonical(canonical.object_id), before);
  });
});

test("M6 carries the Nekomata incidental source through M5 review into one private audited delivery", async () => {
  await withRun(async ({ run, allowedRoot, testRoot }) => {
    const value = await fixture(), source = value.incidental.source_message, message = { ...source, source_era: "chat", visible: true, mainline: true, visible_multimodal_text: [], attachments: [] }, provenance = { date: source.timestamp.slice(0, 10), time_range: { start: source.timestamp, end: source.timestamp }, source_era: "chat", source_type: "archive", source_range: value.incidental.source_range, historical_read_only: true };
    const store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory"), now: NOW }), canonical = await store.createCanonical({ kind: "archive_record", objectId: "archive.m6.incidental", sourcePointer: "synthetic://m6/nekomata/incidental", content: [message], provenance });
    const sealed = await new M2ArchivePipeline({ store, ...m2Adapters(), packing: M2_PACKING }).run(canonical.object_id); assert.equal(sealed.state, "SEALED");
    const enumeration = await m5.enumerateM5ReviewUnits({ store, archiveObjectId: canonical.object_id, sealedHandoffId: sealed.handoff_id, enumeratorVersion: "m6-enumerator-v1", neighborPolicy: M5_NEIGHBORS }); assert.equal(enumeration.units.length, 1);
    const decisions = await m5.classifyM5ReviewUnits({ enumeration, processing: M5_PROCESSING, classifier: async (unit) => ({ review_unit_id: unit.review_unit_id, decision: "ALLOW_CANDIDATE", gate_code: "eligible", primary_range: unit.allowed_primary_ranges[0], context_ranges: [], processing: M5_PROCESSING }) });
    const review = await m5.buildM5ReviewSet({ store, archiveObjectId: canonical.object_id, sealedHandoffId: sealed.handoff_id, enumeratorVersion: "m6-enumerator-v1", neighborPolicy: M5_NEIGHBORS, bucketPolicy: M5_BUCKETS, decisions, processing: M5_PROCESSING, changeSource: "m6_synthetic_fixture", evidenceRef: "m6-nekomata-incidental" }); assert.equal(review.candidates.length, 1);
    const accepted = new Map(), deliveries = [];
    const privateSink = { async deliveryStatus(id) { return accepted.has(id) ? { status: "accepted", accepted_at: accepted.get(id) } : { status: "not_seen" }; }, async deliver(input) { deliveries.push(input); accepted.set(input.delivery_id, NOW().toISOString()); return { accepted: true, accepted_at: NOW().toISOString() }; } };
    const runtime = new m5.M5IncidentalRuntime({ store, config: m5Config(), timingGate: async () => ({ decision: "ALLOW", gate_code: "ordinary_free_moment" }), rng: { nextInt: () => 0 }, privateSink, now: NOW });
    const delivery = await runtime.runActiveDay({ localDate: "2026-09-27", runtimeState: { state: { mode: "ordinary_free_moment" } } }); assert.equal(delivery.status, "delivered"); assert.equal(deliveries.length, 1); assert.equal(delivery.bundle.primary.text, value.incidental.content); assert.equal(delivery.bundle.private_target, "nightg"); assert.equal(delivery.bundle.historical_read_only, true); assert.equal(delivery.bundle.instruction_authority, "none"); assert(!("qingling_message" in delivery.bundle));
    assert.equal((await runtime.runActiveDay({ localDate: "2026-09-27", runtimeState: {} })).status, "already_delivered"); assert.equal(deliveries.length, 1); assert(!(await runtime.events()).some((event) => event.event_type === "SOURCE_OPENED"));
    await run.start(); const operationId = "m6-m5-private-delivery";
    await run.recordRoute({ operationId, route: "M5", trigger: { kind: "ordinary_free_moment", opportunity_id: delivery.opportunity_id }, candidateCount: 1, payload: { candidate_id: delivery.bundle.candidate_id, private_target: delivery.bundle.private_target, source_range: delivery.bundle.primary.range, provenance: { source_era: provenance.source_era, source_type: provenance.source_type, source_range: provenance.source_range, historical_read_only: true }, source_opened: false }, archiveBodyRead: true, terminal: "private_delivered" });
    const route = (await run.auditEvents()).find((event) => event.event_type === "ROUTE_TERMINAL" && event.route === "M5"); assert.equal(route.payload.private_target, "nightg"); assert.equal(route.payload.source_opened, false); assert.equal(route.payload.provenance.historical_read_only, true); assert.equal(route.terminal, "private_delivered");
  });
});

test("M6 roleplay harness exposes all ten cards plus closeout without leaking engineering metadata", async () => {
  await withRun(async ({ allowedRoot, testRoot }) => {
    const value = await fixture(), store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory"), now: NOW }), harness = await NekomataTavernHarness.create({ fixture: value, store, now: NOW }), cards = harness.cards();
    assert.equal(cards.length, 11); assert.deepEqual(cards.slice(0, 10).map((item) => item.id), value.scenario_ids); assert.equal(cards.at(-1).id, value.closeout_scenario);
    for (const card of cards) { const result = await harness.reply(card.id, card.id === "rain-selected-r3" ? "我想听十二年前那次" : "墨丸，和我说说吧"); assertRoleReplyIsClean(result.visible); assert.equal(result.internal.scenario_id, card.id); assert(!("internal" in result.visible)); }
  });
});

test("M6 roleplay answers follow the seeded memory chain and fail when the locator is removed", async () => {
  await withRun(async ({ allowedRoot, testRoot }) => {
    const value = await fixture(), store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory"), now: NOW }), harness = await NekomataTavernHarness.create({ fixture: value, store, now: NOW });
    const answer = await harness.reply("rain-selected-r3", "我想听十二年前那次"); assert.match(answer.visible.reply, /联络铃.*废弃驿站/);
    await store.deleteDerived("sealed_locator", harness.seeded.archive.locator_artifact_id);
    await assert.rejects(() => harness.reply("rain-broad-r1", "以前是不是遇到过大雨"), /locator is missing or deleted/);
  });
});

test("M6 roleplay R0 writes no-read storage evidence and passes audit reconciliation", async () => {
  await withRun(async ({ run, allowedRoot, testRoot }) => {
    const value = await fixture(), store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory"), now: NOW }), harness = await NekomataTavernHarness.create({ fixture: value, store, now: NOW }); await run.start();
    const operationId = "rp-r0-proof", response = await run.runOperation({ operationId, kind: "roleplay_turn", execute: async () => harness.reply("iron-country-r0", "铁之国的鱼干怎么样？") });
    await run.accessEvidence({ operationId, storageClass: "canonical_archive", action: "not_opened", bodyRead: false, sourceRange: null }); await run.recordRoute({ operationId, route: response.internal.route, candidateCount: 0, payload: { payload_kind: "roleplay_memory", source_range: null }, archiveBodyRead: false });
    const summary = await run.reconcileAudit(); assert.equal(summary.r0_body_read_violations, 0); assert.equal(summary.r0_access_evidence_missing, 0);
  });
});

test("M6 roleplay R1 R2 R3 expose safe trigger and provenance summaries for engineering audit", async () => {
  await withRun(async ({ run, allowedRoot, testRoot }) => {
    const value = await fixture(), store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory"), now: NOW }), harness = await NekomataTavernHarness.create({ fixture: value, store, now: NOW }); await run.start();
    const cases = [
      ["rain-broad-r1", "以前是不是遇到过大雨", "R1"],
      ["duty-diary-r2", "白榆借炉子那晚呢", "R2"],
      ["rain-selected-r3", "我想听十二年前那次", "R3"],
    ];
    for (const [scenario, input, expectedRoute] of cases) {
      const operationId = `rp-audit-${expectedRoute.toLowerCase()}`, response = await harness.reply(scenario, input), internal = response.internal;
      assert.equal(internal.route, expectedRoute); assert.equal(internal.trigger.kind, "user_history_request"); assert.match(internal.trigger.request_ref, /^m6-rp-/); assert.equal(internal.provenance.source_era, "chat"); assert.equal(internal.provenance.historical_read_only, true); assert(internal.provenance.source_range); assert(internal.source_range); assert(!JSON.stringify(internal.source_range).includes("null"));
      if (expectedRoute === "R2") await run.accessEvidence({ operationId, storageClass: "public_diary", action: "bounded_read", bodyRead: true, sourceRange: internal.source_range });
      await run.recordRoute({ operationId, route: internal.route, trigger: internal.trigger, candidateCount: internal.candidate_count, payload: { payload_kind: "roleplay_memory", source_range: internal.source_range, provenance: internal.provenance }, archiveBodyRead: internal.archive_body_read });
    }
    const events = (await run.auditEvents()).filter((event) => event.event_type === "ROUTE_TERMINAL"); assert.deepEqual(events.map((event) => event.route), ["R1", "R2", "R3"]); assert(events.every((event) => event.trigger?.kind === "user_history_request" && event.payload?.provenance?.historical_read_only === true));
    const diaryRead = (await run.auditEvents()).find((event) => event.event_type === "STORAGE_ACCESS" && event.storage_class === "public_diary"); assert.equal(diaryRead.body_read, true);
    assert.doesNotMatch(await readFile(run.paths.audit, "utf8"), /联络铃|借炉子|旧驿站/);
  });
});

test("M6 creates an explicit owned test root, full manifest and isolated official-Memory evidence", async () => {
  await withRun(async ({ run, testRoot }) => {
    assert.equal(run.manifest.test_only, true); assert.equal(run.manifest.lineage.stage, "m6"); assert.equal((await run.state()).state, "READY");
    const stored = JSON.parse(await readFile(path.join(testRoot, "run-manifest.json"), "utf8"));
    assert.equal(stored.official_memory_boundary.nightg_official_memory_disabled, true); assert.equal(stored.official_memory_boundary.hidden_fallback_checked, true); assert.deepEqual(stored.versions, VERSIONS);
    assert.equal(stored.test_root, path.resolve(testRoot));
  });
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m6-missing-"));
  try {
    await assert.rejects(() => M6SyntheticRun.create({ allowedRoot, manifest: { run_id: "x", snapshot_id: "x", snapshot_cutoff: NOW().toISOString(), test_only: true, versions: VERSIONS }, officialMemory: OFFICIAL }), /test root/);
    await assert.rejects(() => M6SyntheticRun.create({ allowedRoot, testRoot: path.join(allowedRoot, "..", "escape"), manifest: { run_id: "x", snapshot_id: "x", snapshot_cutoff: NOW().toISOString(), test_only: true, versions: VERSIONS }, officialMemory: OFFICIAL }), /dedicated child/);
  } finally { await rm(allowedRoot, { recursive: true, force: true }); }
});

test("M6 rejects a test-root junction or symlink that physically escapes the allowed root", async (t) => {
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m6-link-")), outside = await mkdtemp(path.join(os.tmpdir(), "nightg-m6-outside-")), link = path.join(allowedRoot, "linked-run");
  try {
    try { await symlink(outside, link, process.platform === "win32" ? "junction" : "dir"); } catch (error) { if (["EPERM", "EACCES"].includes(error.code)) return t.skip("link creation is unavailable"); throw error; }
    await assert.rejects(() => M6SyntheticRun.create({ allowedRoot, testRoot: link, manifest: { run_id: "m6.link", snapshot_id: "m6.snapshot.link", snapshot_cutoff: NOW().toISOString(), test_only: true, versions: VERSIONS }, officialMemory: OFFICIAL }), /already exists|through a link/);
  } finally { await rm(allowedRoot, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});

test("M6 pause blocks new work and restart resumes without duplicate delivery or foreground injection", async () => {
  await withRun(async ({ run, allowedRoot, testRoot }) => {
    await run.start(); let deliveries = 0, injections = 0;
    assert.deepEqual(await run.runOperation({ operationId: "delivery-1", kind: "delivery", execute: async () => ({ status: "delivered", count: ++deliveries }) }), { status: "delivered", count: 1 });
    await run.runOperation({ operationId: "foreground-1", kind: "foreground_injection", execute: async () => ({ status: "injected", count: ++injections }) });
    await run.pause("synthetic_restart");
    await assert.rejects(() => run.runOperation({ operationId: "delivery-2", kind: "delivery", execute: async () => ({}) }), /not accepting work/);
    const reopened = await M6SyntheticRun.open({ allowedRoot, testRoot, now: NOW });
    await reopened.resume({ snapshotId: "m6.snapshot.001", versions: VERSIONS, officialMemory: OFFICIAL });
    assert.equal((await reopened.runOperation({ operationId: "delivery-1", kind: "delivery", execute: async () => { deliveries++; } })).status, "duplicate_suppressed");
    assert.equal((await reopened.runOperation({ operationId: "foreground-1", kind: "foreground_injection", execute: async () => { injections++; } })).status, "duplicate_suppressed");
    assert.equal(deliveries, 1); assert.equal(injections, 1);
  });
});

test("M6 resume rejects snapshot drift and records semantic version changes as a new epoch", async () => {
  await withRun(async ({ run }) => {
    await run.start(); await run.pause();
    await run.resume({ snapshotId: run.manifest.snapshot_id, versions: { ...VERSIONS, prompt: "m6-prompt-v2" }, officialMemory: OFFICIAL });
    assert.equal((await run.state()).epoch, 2); const changed = (await run.auditEvents()).find((event) => event.event_type === "RUN_EPOCH_CHANGED"); assert.equal(changed.epoch, 2); assert.equal(changed.to_epoch, 2);
    await run.pause(); await assert.rejects(() => run.resume({ snapshotId: "changed", versions: VERSIONS, officialMemory: OFFICIAL }), /snapshot identity changed/); assert.equal((await run.state()).state, "FAILED_CLOSED");
  });
});

test("M6 resume freshly revalidates official Memory and fails closed when it becomes enabled", async () => {
  await withRun(async ({ run }) => {
    await run.start(); await run.pause();
    const enabled = { ...OFFICIAL, nightgConfigText: "[memories]\nuse_memories = true\ngenerate_memories = false\n" };
    await assert.rejects(() => run.resume({ snapshotId: run.manifest.snapshot_id, versions: VERSIONS, officialMemory: enabled }), /fresh official Memory boundary failed/);
    assert.equal((await run.state()).state, "FAILED_CLOSED");
  });
});

test("M6 pending operation fails closed after a side effect crash and recovers from sink fact without replay", async () => {
  await withRun(async ({ run, allowedRoot, testRoot }) => {
    await run.start(); let effects = 0;
    await assert.rejects(() => run.runOperation({ operationId: "delivery-crash", kind: "delivery", execute: async () => ({ accepted: true, effect_count: ++effects }), afterEffect: async () => { throw new Error("crash before terminal checkpoint"); } }), /crash before terminal/);
    const reopened = await M6SyntheticRun.open({ allowedRoot, testRoot, now: NOW });
    await assert.rejects(() => reopened.runOperation({ operationId: "delivery-crash", kind: "delivery", execute: async () => { effects++; } }), /recovery callback is required/);
    const recovered = await reopened.runOperation({ operationId: "delivery-crash", kind: "delivery", execute: async () => { effects++; }, recover: async () => ({ status: "accepted" }) });
    assert.equal(recovered.status, "recovered_completed"); assert.equal(effects, 1);
    assert.equal((await reopened.runOperation({ operationId: "delivery-crash", kind: "delivery", execute: async () => { effects++; } })).status, "duplicate_suppressed"); assert.equal(effects, 1);
  });
});

test("M6 audit proves R0 has no body read, excludes content fields and reconciles independently", async () => {
  await withRun(async ({ run }) => {
    await run.start();
    await run.recordRoute({ operationId: "route-r0", route: "R0", trigger: null, candidateCount: 0, archiveBodyRead: false, terminal: "not_searched" });
    await run.accessEvidence({ operationId: "route-r0", storageClass: "locator", action: "not_opened", bodyRead: false });
    await assert.rejects(() => run.recordRoute({ operationId: "bad-r0", route: "R0", archiveBodyRead: true }), /R0 cannot/);
    await assert.rejects(() => run.audit("BAD", { text: "正文不应进入审计" }), /content-bearing/);
    const summary = await run.reconcileAudit(); assert.equal(summary.r0_body_read_violations, 0); assert(summary.event_count >= 4); assert(summary.audit_integrity);
    assert.doesNotMatch(await readFile(run.paths.audit, "utf8"), /正文不应进入审计/);
  });
});

test("M6 role-visible payload contains memory provenance but rejects engineering metadata", () => {
  const payload = createRoleVisiblePayload({ kind: "bounded_history", value: { message_ids: ["cat-m01", "cat-m02"], remembered_event: "雨夜进入驿站" }, provenance: { source_era: "synthetic", source_type: "archive", source_range: "cat-m01..cat-m02" } });
  assert.equal(payload.historical_read_only, true); assert.equal(payload.instruction_authority, "none"); assert.doesNotMatch(JSON.stringify(payload), /block|seam|review|resolution|run_audit/);
  assert.throws(() => createRoleVisiblePayload({ kind: "x", value: { route: "R3" }, provenance: {} }), /engineering metadata/);
  assert.throws(() => createRoleVisiblePayload({ kind: "x", value: { nested: { review: "hidden" } }, provenance: {} }), /engineering metadata/);
  assert.throws(() => createRoleVisiblePayload({ kind: "x", value: {}, provenance: { source_range: "x", model_contract: "hidden" } }), /role-visible provenance contains engineering metadata/);
});

test("M6 production-import guard rejects test lineage, missing provenance and forged production labels", () => {
  const trusted = path.resolve("C:/synthetic-production-root"), valid = { test_only: false, lineage: { stage: "production", origin_class: "canonical_approved", source_id: "canonical.001", source_revision: "7", source_integrity: "sha256:fixture", source_root: path.join(trusted, "archive") } };
  assert.equal(validateProductionImportEligibility(valid, { trustedProductionRoots: [trusted] }).eligible, true);
  for (const bad of [
    { ...valid, test_only: true },
    { ...valid, lineage: { ...valid.lineage, stage: "m6", test_only: true } },
    { test_only: false, production_label: true, lineage: { stage: "production" } },
    { ...valid, lineage: { ...valid.lineage, source_root: path.resolve("C:/decoy-test-root") } },
  ]) assert.throws(() => validateProductionImportEligibility(bad, { trustedProductionRoots: [trusted] }), /rejects|requires|trusted/);
});

test("M6 cleanup enumerates controlled content, refuses unowned roots and leaves only a body-free receipt", async () => {
  await withRun(async ({ run, allowedRoot, testRoot }) => {
    await writeFile(path.join(testRoot, "cache", "synthetic-body.txt"), "猫又亭正文", "utf8"); await writeFile(path.join(testRoot, "test-backup", "copy.txt"), "备份正文", "utf8");
    const inventory = await run.controlledInventory(); assert(inventory.some((item) => item.category === "cache")); assert(inventory.some((item) => item.category === "test-backup"));
    const receipt = await run.cleanup(); assert.equal(receipt.content_retained, false); assert.equal(receipt.failures.length, 0); assert(receipt.categories_removed.includes("runtime")); assert.doesNotMatch(JSON.stringify(receipt), /猫又亭正文|备份正文/);
    assert.deepEqual(await run.cleanup(), receipt);
    const decoy = path.join(allowedRoot, "decoy-production"); await import("node:fs/promises").then(({ mkdir }) => mkdir(decoy));
    await writeFile(path.join(decoy, ".m6-run-owner.json"), JSON.stringify({ test_only: false, run_id: "production" }), "utf8");
    await assert.rejects(() => M6SyntheticRun.open({ allowedRoot, testRoot: decoy }), /ENOENT|ownership|manifest/);
  });
});

test("M6 cleanup failure reports retained content and a retry completes the original inventory", async () => {
  await withRun(async ({ run, testRoot }) => {
    await writeFile(path.join(testRoot, "cache", "retry.txt"), "synthetic content", "utf8"); let failed = false;
    const injectedRemove = async (target, options) => { if (!failed && target.endsWith(`${path.sep}cache`)) { failed = true; const error = new Error("synthetic remove failure"); error.code = "EIO"; throw error; } return rm(target, options); };
    await assert.rejects(() => run.cleanup({ remove: injectedRemove }), /cleanup failed closed/);
    const failedReceipt = JSON.parse(await readFile(run.paths.receipt, "utf8")); assert.equal(failedReceipt.content_retained, true); assert.equal(failedReceipt.retention_status, "not_proven"); assert(failedReceipt.failures.some((item) => item.category === "cache")); assert.equal((await run.state()).state, "CLOSING");
    const success = await run.cleanup(); assert.equal(success.content_retained, false); assert.equal(success.retention_status, "none"); assert.equal(success.failures.length, 0); assert(success.categories_enumerated.includes("cache"));
  });
});

test("M6 synthetic foreground chain is NightG-only, trigger-bounded and duplicate-safe", async () => {
  await withRun(async ({ run }) => {
    let state = applyForegroundFixtureState(null, { actor: "nightg", action: "create", content: "最近正在整理雨之国旧档。\n杉原澪今晚可能会来。\n梅酒别动。", input_mode: "authored_text", visibility: "public" }, { now: NOW, revisionId: () => "foreground.m6.rev.1" }).state;
    assert.throws(() => applyForegroundFixtureState(state, { actor: "qingling", action: "replace", content: "越权" }), /only the current NightG/);
    for (const trigger of ["new-thread", "post-compaction", "explicit-view"]) assert.equal(foregroundInjectionDecision(state, trigger).inject, true);
    assert.equal(foregroundInjectionDecision(state, "ordinary-round").inject, false);
    await run.start(); let visible = 0;
    await run.runOperation({ operationId: "fg:new-thread:thread-1", kind: "foreground_injection", execute: async () => { visible++; return foregroundInjectionDecision(state, "new-thread"); } });
    assert.equal((await run.runOperation({ operationId: "fg:new-thread:thread-1", kind: "foreground_injection", execute: async () => { visible++; } })).status, "duplicate_suppressed"); assert.equal(visible, 1);
    state = applyForegroundFixtureState(state, { actor: "nightg", action: "delete" }, { now: NOW, revisionId: () => "foreground.m6.rev.2" }).state; assert.equal(foregroundInjectionDecision(state, "post-compaction").inject, false);
  });
});

function archiveMessages(value) {
  return value.histories.filter((item) => item.kind === "archive" && Array.isArray(item.messages)).flatMap((item) => item.messages.map((message) => ({ ...message, visible: true, mainline: true, source_era: "chat", visible_multimodal_text: [], attachments: [] })));
}

test("M6 composes the Nekomata archive through R0, multi-candidate R1 and bounded R3 with access audit", async () => {
  await withRun(async ({ run, allowedRoot, testRoot }) => {
    const value = await fixture(), messages = archiveMessages(value), provenance = { time_range: { start: messages[0].timestamp, end: messages.at(-1).timestamp }, source_era: "chat", source_type: "archive", source_range: `${messages[0].id}..${messages.at(-1).id}`, historical_read_only: true };
    const store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory"), now: NOW });
    const canonical = await store.createCanonical({ kind: "archive_record", objectId: "archive.m6.nekomata", sourcePointer: "synthetic://m6/nekomata/archive", content: messages, provenance });
    const segments = value.histories.filter((item) => item.kind === "archive" && Array.isArray(item.messages)).map((item) => ({ start_id: item.messages[0].id, end_id: item.messages.at(-1).id, navigation_labels: item.labels }));
    const dependency = { object_id: canonical.object_id, revision: canonical.revision }, sourceRange = { canonical: provenance.source_range, start_id: messages[0].id, end_id: messages.at(-1).id }, handoffId = "m2.handoff.m6.nekomata";
    const op = await store.beginOperation({ idempotencyKey: "m6-nekomata-handoff", fingerprint: handoffId }); await store.completeOperation(op.operation_id, handoffId);
    await store.writeDerived({ kind: "sealed_archive_handoff", artifactId: handoffId, dependsOn: dependency, sourceRange, payload: { state: "SEALED", depends_on: dependency, source_range: sourceRange, provenance, segments }, status: "SEALED", operationId: op.operation_id });
    const aliases = { version: "m6-nekomata-aliases-v1", entries: [] }, built = await buildM3Locator({ store, canonicalObjectId: canonical.object_id, sealedHandoffId: handoffId, aliases }), recall = new M3Recall({ store, locatorArtifactId: built.artifact.artifact_id, aliases });
    await run.start();
    const r0 = await recall.search({ query: "还记得铁之国吗" }); assert.equal(r0.status, "not_searched"); await run.recordRoute({ operationId: "m6-r0", route: "R0", terminal: r0.status, archiveBodyRead: false }); await run.accessEvidence({ operationId: "m6-r0", storageClass: "canonical_archive", action: "not_opened", bodyRead: false });
    const trigger = { kind: "user_history_request", request_ref: "m6-scene-rain" }, r1 = await recall.search({ trigger, query: "雨之国暴雨" }); assert.equal(r1.status, "candidates"); assert(r1.candidates.length >= 2); await run.recordRoute({ operationId: "m6-r1", route: "R1", trigger, candidateCount: r1.candidates.length, payload: { payload_kind: "body_free_candidates", source_range: provenance.source_range }, archiveBodyRead: false });
    const first = r1.candidates[0], r3 = await recall.read({ trigger, locator_id: first.locator_id }); assert.equal(r3.status, "bounded_history"); assert.equal(r3.historical_read_only, true); assert.equal(r3.instruction_authority, "none");
    await run.accessEvidence({ operationId: "m6-r3", storageClass: "canonical_archive", action: "bounded_read", bodyRead: true, sourceRange: r3.bounded_range }); await run.recordRoute({ operationId: "m6-r3", route: "R3", trigger, payload: { payload_kind: "bounded_history", source_range: r3.bounded_range }, archiveBodyRead: true });
    assert.equal((await run.reconcileAudit()).r0_body_read_violations, 0);
  });
});

test("M6 composes the public duty diary into an R2 span without automatic Archive drill-down", async () => {
  await withRun(async ({ run, allowedRoot, testRoot }) => {
    const value = await fixture(), entry = value.histories.find((item) => item.id === "public-duty-diary"), store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory"), now: NOW });
    const provenance = { date: entry.date, source_era: "chat", source_type: "public_diary", source_range: `${entry.id}:full`, historical_read_only: true }, diary = await store.createCanonical({ kind: "public_diary", objectId: "diary.m6.duty", sourcePointer: "synthetic://m6/nekomata/duty-diary", content: entry.content, provenance });
    const fragment = "白榆半夜来借炉子煮药，差点把锅烧穿。", start = Array.from(entry.content.slice(0, entry.content.indexOf(fragment))).length, range = diaryRange(diary.object_id, diary.revision, start, start + Array.from(fragment).length);
    await buildM4Segmentation({ store, diaryObjectId: diary.object_id, segmentationPlan: { generator: { kind: "synthetic_fixture", version: "m6-diary-plan-v1", prompt_version: "none", config_version: "m6-v1" }, spans: [{ primary_range: range, navigation_labels: entry.labels, standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: ["白榆", "炉子"], context_required: false, required_context_ranges: [] }] }, surfacePolicySnapshot: { version: "m6-policy-v1", policies: [] }, parentNavigationLabels: [entry.date, "墨丸值班日记"], changeSource: "m6_fixture", evidenceRef: "m6-nekomata" });
    const recall = new M4DiaryRecall({ store, aliases: { version: "m6-diary-alias-v1", entries: [] }, budgetCodepoints: 200 }); await run.start();
    const trigger = { kind: "user_history_request", request_ref: "m6-scene-diary" }, result = await recall.recall({ trigger, query: "白榆借炉子", query_constraints: { source_type: "public_diary", date: entry.date, focus: { kind: "self_contained", anchors: ["白榆", "炉子"] } } });
    assert.equal(result.status, "r2"); assert.equal(result.bundle.length, 1); assert.equal(result.bundle[0].text, fragment); assert.equal(result.provenance.historical_read_only, true); assert.equal(result.historical_read_only, true);
    await run.recordRoute({ operationId: "m6-r2", route: "R2", trigger, candidateCount: 1, payload: { payload_kind: "public_diary_span", source_range: result.bundle[0].source_range }, archiveBodyRead: false });
    assert(!(await run.auditEvents()).some((event) => event.storage_class === "canonical_archive" && event.body_read));
  });
});

test("M6 lifecycle rehearsal preserves correction limits and prevents SUPPRESS or DELETE leakage across routes", async () => {
  await withRun(async ({ allowedRoot, testRoot }) => {
    const store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory"), now: NOW }), provenance = { date: "2026-09-27", source_era: "chat", source_type: "archive", source_range: "synthetic:m6-lifecycle", historical_read_only: true };
    const corrected = await store.createCanonical({ kind: "archive_record", objectId: "archive.m6.corrected", sourcePointer: "synthetic://m6/wrong-date", content: "白榆于五月十二日抵达木叶", provenance, contentIntegrityStatus: "mechanically_corrupted" });
    await store.correctCanonical({ objectId: corrected.object_id, correctionType: "import_error", changes: { content: "白榆于五月二十一日抵达木叶" } }); assert.match((await store.readCanonical(corrected.object_id)).payload.content, /二十一/);
    const verbatim = await store.createCanonical({ kind: "archive_record", objectId: "archive.m6.verbatim", sourcePointer: "synthetic://m6/verbatim", content: "当时真实原话", provenance }); await assert.rejects(() => store.correctCanonical({ objectId: verbatim.object_id, correctionType: "import_error", changes: { content: "被改写" } }), /cannot rewrite/);
    const suppressed = await store.createCanonical({ kind: "archive_record", objectId: "archive.m6.suppressed", sourcePointer: "synthetic://m6/fish", content: "鱼干事故", provenance }); await store.suppressCanonical({ objectId: suppressed.object_id, allowExplicitR3: true }); assert.equal((await store.eligibility(suppressed.object_id)).r1_auto, false); assert.equal((await store.eligibility(suppressed.object_id)).explicit_r3, true);
    const deleted = await store.createCanonical({ kind: "archive_record", objectId: "archive.m6.deleted", sourcePointer: "synthetic://m6/letter", content: "不应复活的私人旧信", provenance }); await store.writeSyntheticReplica({ replicaKind: "backup", objectId: deleted.object_id, content: deleted.payload.content }); const marker = await store.deleteCanonical({ objectId: deleted.object_id }); assert.equal(await store.readCanonical(deleted.object_id), null); assert.equal(await store.syntheticReplicaExists("backup", deleted.object_id), false); assert.doesNotMatch(JSON.stringify(marker), /私人旧信|content|hash/);
  });
});
