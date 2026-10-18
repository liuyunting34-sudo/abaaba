import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { M1MemoryStore } from '../src/memory/m1-store.mjs';

// Restored with the already accepted source-advance method, not a new contract.
test('public diary source advance preserves revisions and invalidates old span binding', async () => {
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), 'diary-source-advance-'));
  try {
    const store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(allowedRoot, 'memory') });
    const provenance = { date: '2026-10-01', source_era: 'diary', source_type: 'public_diary', source_range: '[0,3)', historical_read_only: true };
    const diary = await store.createCanonical({ kind: 'public_diary', objectId: 'diary.synthetic.advance', sourcePointer: 'synthetic://diary/r1', content: '第一版', provenance });
    const op = await store.beginOperation({ idempotencyKey: 'diary-source-advance-r1', fingerprint: 'r1' });
    await store.completeOperation(op.operation_id, diary.object_id);
    const locator = await store.writeDerived({ kind: 'diary_locator', artifactId: 'diary.locator.advance.r1', dependsOn: { object_id: diary.object_id, revision: 1 }, payload: { locator_scope: 'span_index', segmentation_set_id: 'diary.segmentation.advance.r1' }, status: 'SEALED', operationId: op.operation_id });
    await store.activateDiarySegmentation({ diaryObjectId: diary.object_id, canonicalRevision: 1, segmentationSetId: 'diary.segmentation.advance.r1', spanIndexLocatorId: locator.artifact_id, changeSource: 'test', evidenceRef: 'r1' });
    const advance = extra => store.advancePublicDiaryCanonical({ objectId: diary.object_id, expectedCurrentRevision: 1, sourcePointer: 'synthetic://diary/r2', content: '第一版\n追加', provenance, ...extra });
    await assert.rejects(() => advance({ contentIntegrityStatus: 'changed' }), /cannot change/);
    const r2 = await advance();
    assert.equal(r2.revision, 2); assert.equal(r2.parent_revision, 1); assert.equal(r2.supersedes_revision, 1);
    assert.equal((await store.readCanonical(diary.object_id, 1)).payload.content, '第一版');
    assert.deepEqual(r2.source_advance, { change_kind: 'source_advance' }); assert.equal(Object.hasOwn(r2, 'correction'), false);
    assert.equal((await store.readDerived('diary_locator', locator.artifact_id)).status, 'rebuild_required');
    await assert.rejects(() => store.activeDiarySegmentation(diary.object_id), /stale/);
    await assert.rejects(() => advance(), /CAS mismatch/);
  } finally { await rm(allowedRoot, { recursive: true, force: true }); }
});
