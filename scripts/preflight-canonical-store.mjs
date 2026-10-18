import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeEnvelope, integrityHash } from '../src/memory/contracts.mjs';
import { approvedCanonicalArchiveSource } from '../src/memory/canonical-archive-source.mjs';
import { assertSealable } from '../src/memory/m2-archive.mjs';
import { createHash } from 'node:crypto';
import { stableJson } from '../src/memory/contracts.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspaceArg = process.argv.find(x => x.startsWith('--workspace-root='));
if (!workspaceArg) throw Error('explicit --workspace-root required');
const workspace = path.resolve(workspaceArg.slice(17));
const read = async file => JSON.parse(await readFile(file, 'utf8'));
export const historicalRecord = name => JSON.parse(execFileSync('git', ['show', `origin/qichi/archive-ingress-v2-20260927:docs/memory/${name}`], { cwd: repo, encoding: 'utf8', windowsHide: true }));
const allowlists = [historicalRecord('Final_Anomaly_manual_semantic_final_allowlist_20261001.json'), historicalRecord('M7_pre_cutover_Codex_delta_manual_final_allowlist_20261003.json')];
export function resolveSnapshotCounts(messages, fingerprints) {
  const wanted = new Set(fingerprints), found = new Map(), stream = createHash('sha256').update('[');
  for (let index = 0; index < messages.length; index++) {
    if (index) stream.update(',');
    stream.update(stableJson(messages[index]));
    const fingerprint = stream.copy().update(']').digest('hex');
    if (wanted.has(fingerprint)) {
      if (found.has(fingerprint)) throw Error('ambiguous historical snapshot fingerprint');
      found.set(fingerprint, index + 1);
    }
  }
  if (found.size !== wanted.size) throw Error('historical snapshot fingerprint is not an exact current prefix');
  return found;
}
export async function preflightArchive(id) {
  const dir = path.join(workspace, '.local/m2-provisional/sources', id, 'm2-provisional');
  const state = await read(path.join(dir, 'state.json')), snapshot = await read(path.join(dir, 'snapshot.json'));
  for (const value of [state, snapshot]) {
    const { integrity, ...body } = value;
    if (integrity !== integrityHash(body)) throw Error(`${id}: staging integrity failure`);
  }
  const packages = state.packages;
  if (packages.some(p => p.status !== 'provisional-complete')) throw Error(`${id}: incomplete preprocessing`);
  const metadata = { origin_class: 'canonical_approved', test_only: false, logical_source_id: id };
  const canonical = makeEnvelope({ objectId: packages[0].block.depends_on.object_id, sourcePointer: path.join(dir, 'snapshot.json'), effectiveAt: new Date().toISOString(), payload: { content: snapshot.messages, provenance: packages[0].block.provenance, metadata } });
  const approval = { origin_class: 'canonical_approved', test_only: false, object_id: canonical.object_id, revision: canonical.revision, source_pointer: canonical.source_pointer, source_era: snapshot.source_era, message_count: snapshot.messages.length, source_fingerprint: integrityHash(snapshot.messages), head: snapshot.messages.at(-1).id };
  const source = approvedCanonicalArchiveSource(canonical, approval);
  const resolutions = { boundaries: Object.fromEntries(packages.filter(p => p.resolutions.boundary).map(p => [p.candidate.revision_id, p.resolutions.boundary])), seams: Object.fromEntries(packages.filter(p => p.resolutions.seam).map(p => [p.seam.seam_id, p.resolutions.seam])) };
  const counts = id.includes('codex') ? resolveSnapshotCounts(snapshot.messages, packages.map(p => p.source_fingerprint)) : null;
  const handoff = assertSealable({ source, blocks: packages.map(p => p.block), candidates: packages.map(p => p.candidate), reviews: packages.map(p => p.review), seams: packages.slice(1).map(p => p.seam), operation: { status: 'completed', result_ref: source.object_id }, packingOptions: packages[0].block.processing,
    appendStableEvidence: counts ? packages.map((p, ordinal) => ({ package_id: p.package_id, ordinal, source_object_id: p.block.depends_on.object_id, source_fingerprint: p.source_fingerprint, source_message_count: counts.get(p.source_fingerprint), block_id: p.block.block_id, candidate_revision_id: p.candidate.revision_id })) : null,
    appendStableSourceMessages: id.includes('codex') ? snapshot.messages : null,
    resolutions, manualSemanticFinals: Object.fromEntries(packages.filter(p => p.manual_semantic_final).map(p => [p.candidate.revision_id, p.manual_semantic_final])),
    manualSemanticSeamFinals: Object.fromEntries(packages.flatMap((p, i) => i && p.manual_semantic_seam_final ? [[`${packages[i - 1].candidate.revision_id}:${p.candidate.revision_id}`, p.manual_semantic_seam_final]] : [])),
    manualFinalAllowlist: { packages: allowlists.flatMap(x => x.packages), seams: allowlists.flatMap(x => x.seams) } });
  return { state, snapshot, source, approval, handoff };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const id of ['nightg-chat-era-visible-v2', 'nightg-codex-era-visible-v1']) {
    try {
      const result = await preflightArchive(id);
      console.log(JSON.stringify({ source: id, gate: 'SEALED', messages: result.source.messages.length, segments: result.handoff.segments.length, writes: 0, models: 0 }));
    } catch (error) {
      console.error(JSON.stringify({ source: id, gate: 'STOP', error: error.message, writes: 0, models: 0 }));
      process.exitCode = 1;
      break;
    }
  }
}
