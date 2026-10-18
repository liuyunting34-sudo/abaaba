import test from 'node:test';
import assert from 'node:assert/strict';
import { integrityHash, normalizeVisibleMainlineRecord } from '../src/memory/contracts.mjs';
import { packArchiveMessageRange, validateAppendStableMechanicalBlocks } from '../src/memory/m2-archive.mjs';

function setup() {
  const messages = Array.from({ length: 14 }, (_, i) => ({ id: `fixture-${i}`, ...normalizeVisibleMainlineRecord({ role: i % 2 ? 'assistant' : 'user', text: 'FAKE', visible: true, mainline: true, source_era: 'codex' }) }));
  const source = { object_id: 'archive.fixture', revision: 1, provenance: { source_type: 'archive', source_era: 'codex', source_range: 'fixture', date: '2026-10-18', historical_read_only: true }, messages };
  const options = { target_body_chars: 8, halo_body_chars: 4, packing_version: 'm2-packing-v2', boundary_mode: 'complete_exchange' };
  const early = packArchiveMessageRange({ ...source, messages: messages.slice(0, 12) }, options).slice(0, 4);
  const released = early.at(-1).core.message_ids.at(-1);
  const start = messages.findIndex(m => m.id === released) + 1;
  const later = packArchiveMessageRange(source, options, { start_index: start, end_index: messages.length });
  const blocks = [...early, ...later].map((block, ordinal) => ({ ...block, ordinal }));
  const candidates = blocks.map((block, i) => ({ revision_id: `revision-${i}` }));
  const evidence = blocks.map((block, ordinal) => ({ package_id: `PKG-${ordinal}`, ordinal, source_object_id: source.object_id, source_fingerprint: integrityHash(messages.slice(0, ordinal < early.length ? 12 : 14)), source_message_count: ordinal < early.length ? 12 : 14, block_id: block.block_id, candidate_revision_id: candidates[ordinal].revision_id }));
  return { source, blocks, candidates, evidence, options };
}
const check = x => validateAppendStableMechanicalBlocks(x.source, x.blocks, x.candidates, x.evidence, x.options);
test('exact scan identity may cover more than released packages, without changing frozen CORE/halo', () => assert.equal(check(setup()), true));
test('legacy no-count behavior stays strict; guessing a different count does not pass', () => {
  const x = setup(); for (const e of x.evidence) delete e.source_message_count;
  assert.throws(() => check(x), /fingerprint mismatch/);
  const y = setup(); for (const e of y.evidence) e.source_message_count = 14;
  assert.throws(() => check(y), /fingerprint mismatch/);
});
test('partial-scan support still rejects changed halo, source content and omitted CORE', () => {
  const halo = setup(); halo.blocks[0].right_halo.end_id = 'wrong'; assert.throws(() => check(halo), /halo/);
  const content = setup(); content.source.messages[0].text = 'TAMPER'; assert.throws(() => check(content), /fingerprint mismatch/);
  const omitted = setup(); omitted.blocks.splice(1, 1); assert.throws(() => check(omitted), /omission|order/i);
});
test('scan count cannot exceed source, precede released CORE or vary within epoch', () => {
  for (const count of [0, 6, 99, 1.5, null]) { const x = setup(); for (const e of x.evidence.slice(0, 4)) e.source_message_count = count; assert.throws(() => check(x), /count/); }
  const inconsistent = setup(); inconsistent.evidence[0].source_message_count = 10; assert.throws(() => check(inconsistent), /inconsistent/);
});
