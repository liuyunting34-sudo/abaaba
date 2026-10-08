import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { M1MemoryStore } from '../src/memory/m1-store.mjs';
import { buildM3Locator } from '../src/memory/m3-locator.mjs';
import { integrityHash } from '../src/memory/contracts.mjs';
import { StagedLocatorStore, stageReplacement, replacementNavigation, activateLocators } from '../src/memory/archive-navigation-retag-apply.mjs';

test('retag stages a valid M3 replacement without active partial writes or source changes', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'archive403-apply-'));
  try {
    const dataRoot = path.join(root, 'memory'), store = await M1MemoryStore.create({ allowedRoot: root, dataRoot });
    const provenance = { source_era: 'chat', source_type: 'archive', source_range: 'synthetic:01..02', historical_read_only: true, date: '2026-10-08' };
    const messages = ['synthetic-01', 'synthetic-02'].map((id, i) => ({ id, role: i ? 'assistant' : 'user', text: 'synthetic only', source_era: 'chat', visible: true, mainline: true, attachments: [], visible_multimodal_text: [] }));
    const canonical = await store.createCanonical({ kind: 'archive_record', objectId: 'archive.synthetic.apply', sourcePointer: 'synthetic://apply', content: messages, provenance });
    const dependsOn = { object_id: canonical.object_id, revision: canonical.revision };
    const sourceRange = { canonical: provenance.source_range, start_id: messages[0].id, end_id: messages[1].id };
    const handoffId = 'm2.handoff.synthetic.apply';
    const op = await store.beginOperation({ idempotencyKey: 'synthetic-handoff-apply', fingerprint: 'synthetic' });
    await store.completeOperation(op.operation_id, handoffId);
    const handoff = await store.writeDerived({ kind: 'sealed_archive_handoff', artifactId: handoffId, dependsOn, sourceRange, status: 'SEALED', operationId: op.operation_id,
      payload: { state: 'SEALED', depends_on: dependsOn, source_range: sourceRange, segments: messages.map(m => ({ start_id: m.id, end_id: m.id, navigation_labels: ['old synthetic label'] })) } });
    const old = (await buildM3Locator({ store, canonicalObjectId: canonical.object_id, sealedHandoffId: handoffId })).artifact;
    const segments = old.payload.navigation.map((n, i) => ({ locator_id: n.locator_id, start_id: n.segment_start_id, end_id: n.segment_end_id, navigation_hash: integrityHash(n.navigation_labels), target: i === 0 }));
    const replacements = new Map([[segments[0].locator_id, { ...segments[0], navigation_labels: ['new synthetic label'] }]]);
    const pending = path.join(root, 'pending'); await mkdir(pending);
    const staged = new StagedLocatorStore({ allowedRoot: root, dataRoot }, pending);
    const built = await stageReplacement({ store: staged, source: { locator_artifact_id: old.artifact_id, locator_integrity: old.integrity, handoff_id: handoffId, handoff_integrity: handoff.integrity, depends_on: dependsOn }, segments, replacements });
    assert.notEqual(built.artifact.artifact_id, old.artifact_id);
    assert.deepEqual(await readdir(path.join(dataRoot, 'derived/sealed_locator')), [`${old.artifact_id}.json`]);
    assert.deepEqual(await store.readCanonical(canonical.object_id), canonical);
    assert.deepEqual(await store.readDerived('sealed_archive_handoff', handoffId), handoff);
    assert.throws(() => replacementNavigation(old, segments, new Map()), /Expected values/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('both source eras switch together; a failed reopen restores the old active directory', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'archive403-swap-'));
  try {
    const active = path.join(root, 'active'), pending = path.join(root, 'pending'), retired = path.join(root, 'retired');
    await mkdir(active); await mkdir(pending);
    for (const era of ['chat', 'codex']) { await writeFile(path.join(active, `${era}.old`), 'old'); await writeFile(path.join(pending, `${era}.new`), 'new'); }
    const oldFiles = ['chat.old', 'codex.old'];
    await assert.rejects(() => activateLocators({ active, pending, retired, oldFiles, verify: async () => { throw Error('synthetic reopen failure'); } }), /synthetic reopen/);
    assert.deepEqual((await readdir(active)).sort(), oldFiles);
    await activateLocators({ active, pending, retired, oldFiles, verify: async () => { assert.deepEqual((await readdir(active)).sort(), ['chat.new', 'codex.new']); } });
    assert.equal(await readFile(path.join(active, 'chat.new'), 'utf8'), 'new');
    await assert.rejects(() => readdir(retired), { code: 'ENOENT' });
  } finally { await rm(root, { recursive: true, force: true }); }
});
