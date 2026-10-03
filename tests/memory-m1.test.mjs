import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { initMemoryDataRoot, resolveMemoryDataRoot } from "../src/memory/data-root.mjs";
import { CANONICAL_KINDS, DERIVED_KINDS, CURRENT_CONVERSATION_PRIORITY, FOREGROUND_SOURCE_LABEL, applyForegroundFixtureState, classifyMemoryObject, disableForegroundFixture, foregroundInjectionDecision, integrityHash, makeEnvelope, normalizeVisibleMainlineRecord, validateM1Object, validateProvenance, verifyIntegrity } from "../src/memory/contracts.mjs";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { parseOfficialMemoryConfig, validateOfficialMemoryBoundary } from "../src/memory/official-memory.mjs";

const NOW = () => new Date("2026-09-24T10:00:00.000Z");
const provenance = { date: "2026-09-24", source_era: "codex", source_type: "archive", source_range: "synthetic:msg-1..msg-2", historical_read_only: true };
async function withStore(fn) { const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m1-")); const dataRoot = path.join(allowedRoot, "memory-data"); try { await fn({ store: await M1MemoryStore.create({ allowedRoot, dataRoot, now: NOW }), dataRoot }); } finally { await rm(allowedRoot, { recursive: true, force: true }); } }
const canonical = (store, id, extra = {}) => store.createCanonical({ kind: "archive_record", objectId: id, sourcePointer: `synthetic://visible/${id}`, content: `正文:${id}`, provenance, ...extra });

test("M1 data root is explicit, isolated and fail-closed", async () => {
  assert.throws(() => resolveMemoryDataRoot({ allowedRoot: "/tmp/x" }), /explicitly configured/);
  assert.throws(() => resolveMemoryDataRoot({ dataRoot: "/tmp/outside", allowedRoot: "/tmp/x" }), /escapes/);
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m1-root-")); try { const dataRoot = path.join(allowedRoot, "synthetic-memory"); const x = await initMemoryDataRoot({ allowedRoot, dataRoot }); assert.equal(x.dataRoot, path.resolve(dataRoot)); assert.notEqual(x.dataRoot, process.cwd()); assert.match(x.layout.canonical.archive, /^canonical\//); assert.match(x.layout.derived.root, /^derived/); } finally { await rm(allowedRoot, { recursive: true, force: true }); }
});

test("M1 canonical/derived are distinct and derived is rebuildable", async () => {
  assert.equal(classifyMemoryObject("archive_record"), "canonical"); assert.equal(classifyMemoryObject("archive_block"), "derived"); assert(CANONICAL_KINDS.has("foreground_current")); assert(DERIVED_KINDS.has("sealed_locator"));
  await withStore(async ({ store }) => { const record = await canonical(store, "archive.synthetic.001"); const d = await store.writeDerived({ kind: "archive_block", artifactId: "block.synthetic.001", dependsOn: { object_id: record.object_id, revision: 1 }, sourceRange: "msg-1", payload: { navigation: "纸船" } }); await assert.rejects(() => store.writeDerived({ kind: "archive_record", artifactId: "bad.synthetic.001", dependsOn: { object_id: record.object_id, revision: 1 }, payload: {} }), /refuses canonical/); await store.deleteDerived("archive_block", d.artifact_id); assert.equal((await store.readCanonical(record.object_id)).payload.content, "正文:archive.synthetic.001"); const rebuilt = await store.writeDerived({ kind: "archive_block", artifactId: "block.synthetic.rebuilt", dependsOn: { object_id: record.object_id, revision: 1 }, payload: {}, processing: { schema_version: "m1", prompt_version: "none", model_version: "none" } }); assert.deepEqual(rebuilt.processing, { schema_version: "m1", prompt_version: "none", model_version: "none" }); assert.deepEqual(rebuilt.provenance, provenance); });
});

test("M1 provenance stays source-aware and historical-read-only", () => { assert.deepEqual(validateProvenance(provenance), provenance); assert.throws(() => validateProvenance({ ...provenance, historical_read_only: false }), /must be true/); assert.throws(() => validateProvenance({ ...provenance, source_era: "" }), /source_era/); });

test("M1 stable identity separates revision and integrity catches tamper", () => { const e = makeEnvelope({ objectId: "archive.synthetic.002", sourcePointer: "synthetic://visible/2", effectiveAt: NOW().toISOString(), payload: { content: "原文" } }); const { integrity, ...body } = e; assert(verifyIntegrity(body, integrity)); assert(!verifyIntegrity({ ...body, payload: { content: "篡改" } }, integrity)); assert.equal(integrity, integrityHash(body)); });

test("M1 visible-mainline ingress excludes internal and injected paths", () => { const ok = normalizeVisibleMainlineRecord({ role: "assistant", visible: true, mainline: true, source_era: "codex", text: "双方都看得见", visible_multimodal_text: ["可见文字"], attachments: [{ id: "att-visible-001" }] }); assert.equal(ok.role, "assistant"); for (const bad of [{ role: "system" }, { role: "developer" }, { role: "assistant", hidden_reasoning: true }, { role: "assistant", tool_internal: true }, { role: "assistant", official_memory: true }, { role: "assistant", abandoned_branch: true }]) assert.throws(() => normalizeVisibleMainlineRecord({ visible: true, mainline: true, source_era: "chat", text: "x", ...bad })); assert.throws(() => normalizeVisibleMainlineRecord({ role: "user", visible: true, mainline: false, source_era: "chat", text: "branch" }), /non-mainline/); });

test("M1 validators cover the required object surface", () => { const fixtures = { archive_record: { provenance, content: "正文" }, archive_block: { depends_on: {}, source_range: "1..2", status: "candidate" }, candidate_revision: { depends_on: {}, candidate_status: "PENDING" }, seam_artifact: { left_block: "a", right_block: "b", decision: "KEEP_SPLIT" }, sealed_locator: { depends_on: {}, navigation: [] }, diary_span: { diary_object_id: "d", source_range: "0..1", context_required: false }, diary_locator: { diary_object_id: "d", span_id: "s", navigation: [] }, incidental_review_set: { depends_on: {}, sealed_handoff_id: "h", decisions: [] }, incidental_candidate: { depends_on: {}, sealed_handoff_id: "h", review_set_id: "r", primary_range: {} }, agents_update_proposal: { current_revision: 1, proposed_text: "新", basis: "依据", source_pointer: "s", status: "pending" }, foreground_current: { page_id: "f", revision: "r", visibility: "public", content: "眼前" }, foreground_revision: { page_id: "f", revision: "r", visibility: "public", content: "眼前", revision_time: NOW().toISOString(), author: "nightg" }, foreground_history: { page_id: "f", revisions: [] }, foreground_write_operation: { page_id: "f", action: "replace", actor: "nightg" }, foreground_archive_marker: { page_id: "f", revision: "r", archived_at: NOW().toISOString() }, lifecycle_state: { object_id: "a", state: "active" }, suppression_scope: { object_id: "a", allow_explicit_r3: true, allow_explicit_diary_read: false }, deletion_marker: { marker_id: "delete.synthetic.001", object_id: "archive.synthetic.001", deleted_at: NOW().toISOString(), source_identity: "abc" }, operation_checkpoint: { operation_id: "operation.synthetic.001", status: "running", checkpoint: {} }, diary_segmentation_binding: { diary_object_id: "d", canonical_revision: 1, active_segmentation_set_id: "set", active_span_index_locator_id: "locator", status: "active" }, incidental_review_binding: { archive_object_id: "a", canonical_revision: 1, sealed_handoff_id: "h", active_review_set_id: "r", status: "active" }, incidental_event: { event_id: "e", event_type: "CLAIMED", opportunity_id: "o" }, r3_source_open_receipt: { receipt_id: "receipt-001", delivery_id: "d", candidate_id: "c", canonical_revision: 1, sealed_handoff_id: "h", read_success: true } }; for (const [kind, value] of Object.entries(fixtures)) assert.doesNotThrow(() => validateM1Object(kind, value)); assert.throws(() => validateM1Object("archive_block", { status: "candidate" }), /requires depends_on/); });

test("M1 operation replay does not duplicate canonical truth", async () => { await withStore(async ({ store }) => { const op = await store.beginOperation({ idempotencyKey: "canonical-op-001", fingerprint: "fp-canonical" }); const input = { kind: "archive_record", objectId: "archive.synthetic.operation", sourcePointer: "synthetic://visible/op", content: "只写一次", provenance }; const first = await store.commitCanonicalOperation(op.operation_id, input); const replay = await store.beginOperation({ idempotencyKey: "canonical-op-001", fingerprint: "fp-canonical" }); const second = await store.commitCanonicalOperation(replay.operation_id, input); assert(!first.idempotent_replay); assert(second.idempotent_replay); assert.equal(second.canonical.object_id, first.canonical.object_id); assert.deepEqual(await store.listCanonicalRevisions(input.objectId), [1]); }); });

test("M1 checkpoints resume and unfinished artifacts cannot claim final state", async () => { await withStore(async ({ store }) => { const first = await store.beginOperation({ idempotencyKey: "synthetic-op-001", fingerprint: "fp-001" }); assert.deepEqual((await store.checkpointOperation(first.operation_id, { confirmed: ["x"] })).checkpoint.confirmed, ["x"]); assert((await store.beginOperation({ idempotencyKey: "synthetic-op-001", fingerprint: "fp-001" })).idempotent_replay); await assert.rejects(() => store.beginOperation({ idempotencyKey: "synthetic-op-001", fingerprint: "different" }), /conflict/); await assert.rejects(() => store.assertArtifactFinalizable(first.operation_id, "SEALED"), /unfinished/); await store.completeOperation(first.operation_id, "x"); assert(await store.assertArtifactFinalizable(first.operation_id, "SEALED")); }); });

test("M1 CORRECT is mechanical only and preserves revision history", async () => { await withStore(async ({ store }) => { await canonical(store, "archive.synthetic.correct", { content: "当时真的说过", contentIntegrityStatus: "verbatim_confirmed" }); await assert.rejects(() => store.correctCanonical({ objectId: "archive.synthetic.correct", correctionType: "import_error", changes: { content: "后来更喜欢" } }), /cannot rewrite/); const corrected = await store.correctCanonical({ objectId: "archive.synthetic.correct", correctionType: "source_era_error", changes: { provenance: { ...provenance, source_era: "web" } }, evidence: "synthetic manifest" }); assert.equal(corrected.revision, 2); assert.deepEqual(await store.listCanonicalRevisions("archive.synthetic.correct"), [1, 2]); assert.equal((await store.readCanonical("archive.synthetic.correct", 1)).payload.provenance.source_era, "codex"); }); });

test("M1 public diary source advance preserves lineage and invalidates old derived state", async () => {
  await withStore(async ({ store }) => {
    const diaryProvenance = { date: "2026-10-01", source_era: "diary", source_type: "public_diary", source_range: "[0,4)", historical_read_only: true };
    const diary = await store.createCanonical({ kind: "public_diary", objectId: "diary.synthetic.advance", sourcePointer: "synthetic://diary/r1", content: "第一版", provenance: diaryProvenance, metadata: { source_hash: "r1" } });
    const op = await store.beginOperation({ idempotencyKey: "diary-advance-r1", fingerprint: "r1" }); await store.completeOperation(op.operation_id, diary.object_id);
    const locator = await store.writeDerived({ kind: "diary_locator", artifactId: "diary.locator.advance.r1", dependsOn: { object_id: diary.object_id, revision: 1 }, payload: { locator_scope: "span_index", segmentation_set_id: "diary.segmentation.advance.r1" }, status: "SEALED", operationId: op.operation_id });
    await store.activateDiarySegmentation({ diaryObjectId: diary.object_id, canonicalRevision: 1, segmentationSetId: "diary.segmentation.advance.r1", spanIndexLocatorId: locator.artifact_id, changeSource: "test", evidenceRef: "r1" });
    const r2 = await store.advancePublicDiaryCanonical({ objectId: diary.object_id, expectedCurrentRevision: 1, sourcePointer: "synthetic://diary/r2", content: "第一版\n追加", provenance: { ...diaryProvenance, source_range: "[0,7)" }, metadata: { source_hash: "r2" } });
    assert.equal(r2.object_id, diary.object_id); assert.equal(r2.revision, 2); assert.equal(r2.parent_revision, 1); assert.equal(r2.supersedes_revision, 1);
    assert.deepEqual(r2.source_advance, { change_kind: "source_advance" }); assert.equal(Object.hasOwn(r2, "correction"), false); assert.equal(r2.payload.content_integrity_status, diary.payload.content_integrity_status);
    assert.equal((await store.readDerived("diary_locator", locator.artifact_id)).status, "rebuild_required");
    await assert.rejects(() => store.activeDiarySegmentation(diary.object_id), /stale/);
    await assert.rejects(() => store.advancePublicDiaryCanonical({ objectId: diary.object_id, expectedCurrentRevision: 1, sourcePointer: "synthetic://diary/r3", content: "x", provenance: diaryProvenance }), /CAS mismatch/);
    await assert.rejects(() => store.advancePublicDiaryCanonical({ objectId: "archive.synthetic.advance", expectedCurrentRevision: 1, sourcePointer: "synthetic://archive/r2", content: "x", provenance }), /active public diary/);
  });
});

test("M1 SUPPRESS keeps canonical but removes automatic eligibility", async () => { await withStore(async ({ store }) => { await canonical(store, "archive.synthetic.suppress"); await store.writeDerived({ kind: "sealed_locator", artifactId: "locator.synthetic.suppress", dependsOn: { object_id: "archive.synthetic.suppress", revision: 1 }, payload: {}, status: "candidate" }); await store.suppressCanonical({ objectId: "archive.synthetic.suppress", allowExplicitR3: true }); assert((await store.readCanonical("archive.synthetic.suppress"))); assert.deepEqual(await store.eligibility("archive.synthetic.suppress"), { r1_auto: false, r2_auto: false, r3_auto: false, incidental_auto: false, explicit_r3: true, explicit_diary_read: false }); assert.equal((await store.readDerived("sealed_locator", "locator.synthetic.suppress")).status, "rebuild_required"); }); });

test("M1 DELETE propagates to synthetic replicas and marker is non-reversible", async () => { await withStore(async ({ store, dataRoot }) => { const record = await canonical(store, "archive.synthetic.delete", { content: "DELETE_SENTINEL_正文" }); await store.writeDerived({ kind: "sealed_locator", artifactId: "locator.synthetic.delete", dependsOn: { object_id: record.object_id, revision: 1 }, payload: { navigation: ["DELETE_SENTINEL"] }, status: "candidate" }); await store.writeSyntheticReplica({ replicaKind: "backup", objectId: record.object_id, content: "DELETE_SENTINEL_备份" }); await store.writeSyntheticReplica({ replicaKind: "historical-copy", objectId: record.object_id, content: "DELETE_SENTINEL_历史" }); const marker = await store.deleteCanonical({ objectId: record.object_id }); assert.equal(await store.readCanonical(record.object_id), null); assert.equal(await store.readDerived("sealed_locator", "locator.synthetic.delete"), null); assert.equal(await store.syntheticReplicaExists("backup", record.object_id), false); assert.equal(await store.syntheticReplicaExists("historical-copy", record.object_id), false); assert(await store.isReimportBlocked({ objectId: record.object_id, sourcePointer: `synthetic://visible/${record.object_id}` })); const text = await readFile(path.join(dataRoot, "control", "deletion-markers", `${record.object_id}.json`), "utf8"); assert.doesNotMatch(text, /DELETE_SENTINEL|正文|备份|历史|summary|snippet|content_hash/); assert.deepEqual(Object.keys(marker).sort(), ["deleted_at", "marker_id", "object_id", "source_identity"]); }); });

test("M1 AGENTS proposal cannot silently mutate CURRENT", async () => { await withStore(async ({ store }) => { await store.createCanonical({ kind: "agents_current", objectId: "agents.synthetic.current", sourcePointer: "synthetic://agents/v1", content: "旧 CURRENT" }); const p = await store.createAgentsProposal({ currentObjectId: "agents.synthetic.current", proposedText: "新 CURRENT", basis: "明确新协商", sourcePointer: "synthetic://agents/proposal" }); assert.equal((await store.readCanonical("agents.synthetic.current")).payload.content, "旧 CURRENT"); await assert.rejects(() => store.applyAgentsProposal({ proposalId: p.proposal_id, authority: "background-classifier" }), /formal AGENTS write authority/); await store.applyAgentsProposal({ proposalId: p.proposal_id, authority: "fixture-authorized-write" }); assert.equal((await store.readCanonical("agents.synthetic.current")).payload.content, "新 CURRENT"); }); });

test("M1 foreground page is NightG-only, public and soft-limited", () => { const revisions = ["foreground.rev.001", "foreground.rev.002", "foreground.rev.003"]; const revisionId = () => revisions.shift(); let r = applyForegroundFixtureState(null, { actor: "nightg", action: "create", content: "先留在眼前", input_mode: "authored_text", visibility: "public" }, { now: NOW, revisionId }); const long = "熊".repeat(801); r = applyForegroundFixtureState(r.state, { actor: "nightg", action: "replace", content: long, input_mode: "authored_text" }, { now: NOW, revisionId }); assert.match(r.warning, /软上限/); assert.equal(r.state.current.content, long); assert.equal(r.state.history[0].content, "先留在眼前"); assert.throws(() => applyForegroundFixtureState(r.state, { actor: "qingling", action: "replace", content: "不允许" }), /only the current NightG/); assert.throws(() => applyForegroundFixtureState(r.state, { actor: "nightg", action: "replace", content: "私密", visibility: "private" }), /private or hidden/); assert.throws(() => applyForegroundFixtureState(r.state, { actor: "nightg", action: "replace", content: "自动总结", chat_summary: "从聊天提炼" }), /no chat-derived/); const deleted = applyForegroundFixtureState(r.state, { actor: "nightg", action: "delete" }, { now: NOW, revisionId }).state; assert.equal(deleted.current, null); });

test("M1 foreground attention contract has exactly three allowed triggers", () => { const active = { page_id: "foreground.synthetic.001", enabled: true, current: { revision: "foreground.rev.001", content: "只在允许时机带回" }, history: [] }; for (const trigger of ["new-thread", "post-compaction", "explicit-view"]) { const d = foregroundInjectionDecision(active, trigger); assert(d.inject); assert.equal(d.payload.source_label, FOREGROUND_SOURCE_LABEL); assert.equal(d.priority, CURRENT_CONVERSATION_PRIORITY); } assert.deepEqual(foregroundInjectionDecision(active, "ordinary-round"), { inject: false, reason: "trigger_not_allowed", priority: CURRENT_CONVERSATION_PRIORITY }); assert.equal(foregroundInjectionDecision({ ...active, current: null }, "new-thread").inject, false); assert.equal(foregroundInjectionDecision(disableForegroundFixture(active), "post-compaction").inject, false); });

test("M1 official Memory contract requires explicit off, Qichi separation, fallback check and rollback", () => { const config = `[memories]\nuse_memories = false\ngenerate_memories = false\n`; assert.deepEqual(parseOfficialMemoryConfig(config), { use_memories: false, generate_memories: false }); const summary = validateOfficialMemoryBoundary({ nightgConfigPath: "C:/synthetic/nightg/.codex/config.toml", nightgConfigText: config, qichiEvidence: { official_memory_available: true, scope_separate_from_nightg: true }, hiddenFallbackEvidence: { checked: true, fallback_found: false }, rollbackSteps: ["restore reviewed previous config"] }); assert(summary.nightg_official_memory_disabled); assert.throws(() => validateOfficialMemoryBoundary({ nightgConfigPath: "x", nightgConfigText: config, qichiEvidence: { official_memory_available: true, scope_separate_from_nightg: true }, hiddenFallbackEvidence: { checked: false, fallback_found: false }, rollbackSteps: ["rollback"] }), /hidden fallback/); });

test("M1 deletion tombstone blocks the same source even when a backfill chooses a new object ID", async () => {
  await withStore(async ({ store }) => {
    const sourcePointer = "synthetic://visible/source-to-delete";
    await canonical(store, "archive.synthetic.deleted-original", { sourcePointer, content: "REMOVE_ME" });
    await store.deleteCanonical({ objectId: "archive.synthetic.deleted-original" });
    assert(await store.isReimportBlocked({ objectId: "archive.synthetic.new-id", sourcePointer }));
    await assert.rejects(
      () => canonical(store, "archive.synthetic.new-id", { sourcePointer, content: "REMOVE_ME" }),
      /deletion marker/,
    );
    await assert.rejects(
      () => store.writeSyntheticReplica({ replicaKind: "backup", objectId: "archive.synthetic.deleted-original", content: "REMOVE_ME" }),
      /active canonical/,
    );
  });
});

test("M1 interrupted DELETE can resume cleanup without the removed canonical body", async () => {
  await withStore(async ({ store, dataRoot }) => {
    const objectId = "archive.synthetic.delete-resume";
    await canonical(store, objectId, { content: "REMOVE_AFTER_INTERRUPTION" });
    const marker = await store.deleteCanonical({ objectId });
    const indexPath = path.join(dataRoot, "control", "object-index", `${objectId}.json`);
    const index = JSON.parse(await readFile(indexPath, "utf8"));
    await writeFile(indexPath, JSON.stringify({ ...index, state: "deleting" }));
    const backupPath = path.join(dataRoot, "synthetic-replicas", "backup", `${objectId}.json`);
    await writeFile(backupPath, JSON.stringify({ object_id: objectId, content: "REMOVE_AFTER_INTERRUPTION" }));
    assert.deepEqual(await store.deleteCanonical({ objectId }), marker);
    assert.equal(await store.syntheticReplicaExists("backup", objectId), false);
    assert.equal(JSON.parse(await readFile(indexPath, "utf8")).state, "deleted");
  });
});

test("M1 data root rejects a link that leaves its allowed boundary", async () => {
  const sandbox = await mkdtemp(path.join(os.tmpdir(), "nightg-m1-link-"));
  try {
    const allowedRoot = path.join(sandbox, "allowed");
    const outside = path.join(sandbox, "outside");
    await initMemoryDataRoot({ allowedRoot: sandbox, dataRoot: allowedRoot });
    await initMemoryDataRoot({ allowedRoot: sandbox, dataRoot: outside });
    await symlink(outside, path.join(allowedRoot, "escape"), process.platform === "win32" ? "junction" : "dir");
    await assert.rejects(() => initMemoryDataRoot({ allowedRoot, dataRoot: path.join(allowedRoot, "escape", "memory") }), /escapes.*link/);
  } finally {
    await rm(sandbox, { recursive: true, force: true });
  }
});

test("M1 operation replay cannot adopt an unrelated canonical object", async () => {
  await withStore(async ({ store }) => {
    const existing = await canonical(store, "archive.synthetic.unrelated", { content: "unrelated" });
    const op = await store.beginOperation({ idempotencyKey: "operation-binding-001", fingerprint: "fp-binding" });
    await assert.rejects(
      () => store.commitCanonicalOperation(op.operation_id, {
        kind: "archive_record", objectId: existing.object_id,
        sourcePointer: existing.source_pointer, content: "different", provenance,
      }),
      /already exists outside this operation/,
    );
  });
});

test("M1 completed operation rejects a changed replay input", async () => {
  await withStore(async ({ store }) => {
    const op = await store.beginOperation({ idempotencyKey: "operation-replay-input-001", fingerprint: "fp-replay" });
    const input = { kind: "archive_record", objectId: "archive.synthetic.replay-input", sourcePointer: "synthetic://visible/replay-input", content: "first", provenance };
    await store.commitCanonicalOperation(op.operation_id, input);
    await assert.rejects(() => store.commitCanonicalOperation(op.operation_id, { ...input, content: "second" }), /input changed on replay/);
    assert.equal((await store.readCanonical(input.objectId)).payload.content, "first");
  });
});

test("M1 CORRECT cannot turn confirmed speech into editable corrupted text", async () => {
  await withStore(async ({ store }) => {
    await canonical(store, "archive.synthetic.confirmed", { content: "真实原话" });
    await assert.rejects(
      () => store.correctCanonical({ objectId: "archive.synthetic.confirmed", correctionType: "import_error", changes: { content_integrity_status: "mechanically_corrupted" } }),
      /cannot change historical content integrity status/,
    );
  });
});

test("M1 historical canonical entries cannot create a provenance-free derived chain", async () => {
  await withStore(async ({ store }) => {
    await assert.rejects(
      () => store.createCanonical({ kind: "archive_record", objectId: "archive.synthetic.no-provenance", sourcePointer: "synthetic://visible/no-provenance", content: "synthetic text" }),
      /requires provenance/,
    );
    await assert.rejects(
      () => store.createCanonical({ kind: "public_diary", objectId: "diary.synthetic.no-provenance", sourcePointer: "synthetic://diary/no-provenance", content: "synthetic diary" }),
      /requires provenance/,
    );
  });
});

test("M1 derived writer rejects stale revisions, suppressed sources and unconfirmed final state", async () => {
  await withStore(async ({ store }) => {
    await canonical(store, "archive.synthetic.derived-gate");
    const dependency = { object_id: "archive.synthetic.derived-gate", revision: 1 };
    await assert.rejects(() => store.writeDerived({ kind: "sealed_locator", dependsOn: dependency, payload: {}, status: "SEALED" }), /completed operation/);
    const op = await store.beginOperation({ idempotencyKey: "derived-finalization-001", fingerprint: "derived" });
    await assert.rejects(() => store.writeDerived({ kind: "sealed_locator", dependsOn: dependency, payload: {}, status: "SEALED", operationId: op.operation_id }), /unfinished operation/);
    await store.completeOperation(op.operation_id, dependency.object_id);
    const final = await store.writeDerived({ kind: "sealed_locator", artifactId: "locator.synthetic.final", dependsOn: dependency, payload: {}, status: "SEALED", operationId: op.operation_id });
    assert.equal(final.status, "SEALED");
    await store.correctCanonical({ objectId: dependency.object_id, correctionType: "source_era_error", changes: { provenance: { ...provenance, source_era: "web" } } });
    await assert.rejects(() => store.writeDerived({ kind: "archive_block", dependsOn: dependency, payload: {} }), /current canonical revision/);
    await store.suppressCanonical({ objectId: dependency.object_id });
    await assert.rejects(() => store.writeDerived({ kind: "archive_block", dependsOn: { ...dependency, revision: 2 }, payload: {} }), /suppressed canonical/);
  });
});
