import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnvelope, integrityHash } from '../src/memory/contracts.mjs';
import { archiveSource } from '../src/memory/m2-archive.mjs';
import { approvedCanonicalArchiveSource } from '../src/memory/canonical-archive-source.mjs';

function fixture({ pointer = 'canonical://approved-fixture', testOnly = false } = {}) {
  const content = [{ id: 'fixture-user-001', role: 'user', text: 'SYNTHETIC TEST MESSAGE', visible: true, mainline: true, source_era: 'codex' }, { id: 'fixture-assistant-002', role: 'assistant', text: 'SYNTHETIC TEST REPLY', visible: true, mainline: true, source_era: 'codex' }];
  const envelope = makeEnvelope({ objectId: 'archive.fixture.001', sourcePointer: pointer, effectiveAt: '2026-10-18T00:00:00Z', payload: { content, provenance: { date: '2026-10-18', source_era: 'codex', source_type: 'archive', source_range: 'fixture', historical_read_only: true }, metadata: { origin_class: 'canonical_approved', test_only: testOnly } } });
  const approval = { origin_class: 'canonical_approved', test_only: false, object_id: envelope.object_id, revision: envelope.revision, source_pointer: pointer, source_era: 'codex', message_count: content.length, source_fingerprint: integrityHash(content), head: content.at(-1).id };
  return { envelope, approval };
}

test('formal entry accepts exact approved fixture while old synthetic guard remains', () => {
  const { envelope, approval } = fixture();
  assert.equal(approvedCanonicalArchiveSource(envelope, approval).messages.length, 2);
  assert.throws(() => archiveSource(envelope), /synthetic/);
});
test('formal entry refuses test provenance, synthetic pointers and absent approval', () => {
  const testCopy = fixture({ testOnly: true });
  assert.throws(() => approvedCanonicalArchiveSource(testCopy.envelope, testCopy.approval), /test or unapproved/);
  const synthetic = fixture({ pointer: 'synthetic://fixture' });
  assert.throws(() => approvedCanonicalArchiveSource(synthetic.envelope, synthetic.approval), /synthetic pointers/);
  const approved = fixture();
  assert.throws(() => approvedCanonicalArchiveSource(approved.envelope), /explicit approved/);
});
test('formal entry refuses changed content identity, owner, count or cutoff', () => {
  const { envelope, approval } = fixture();
  for (const change of [{ source_fingerprint: 'wrong' }, { message_count: 1 }, { head: 'wrong' }, { object_id: 'wrong' }, { source_pointer: 'canonical://other' }, { source_era: 'chat' }]) {
    assert.throws(() => approvedCanonicalArchiveSource(envelope, { ...approval, ...change }));
  }
});
