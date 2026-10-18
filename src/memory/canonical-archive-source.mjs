import { integrityHash, normalizeVisibleMainlineRecord, validateEnvelope, validateProvenance } from './contracts.mjs';

// Explicit formal-source entry. M2's existing synthetic-only entry stays unchanged.
// The maintainer supplies the approved snapshot identity, not the model or a search.
export function approvedCanonicalArchiveSource(envelope, approval) {
  const canonical = validateEnvelope(envelope);
  const fail = message => { throw new Error(message); };
  if (!approval || approval.origin_class !== 'canonical_approved' || approval.test_only !== false) fail('explicit approved canonical source identity required');
  if (canonical.source_pointer.startsWith('synthetic://')) fail('formal source rejects synthetic pointers');
  const metadata = canonical.payload?.metadata;
  if (metadata?.test_only !== false || metadata?.origin_class !== 'canonical_approved') fail('formal source rejects test or unapproved metadata');
  for (const key of ['object_id', 'revision', 'source_pointer']) {
    if (approval[key] !== canonical[key]) fail(`approved canonical ${key} mismatch`);
  }
  const provenance = validateProvenance(canonical.payload?.provenance);
  if (provenance.source_type !== 'archive' || provenance.source_era !== approval.source_era) fail('approved archive provenance mismatch');
  const raw = canonical.payload.content;
  if (!Array.isArray(raw) || !raw.length || raw.length !== approval.message_count || integrityHash(raw) !== approval.source_fingerprint || raw.at(-1)?.id !== approval.head) fail('approved canonical snapshot fingerprint, count or head mismatch');
  const seen = new Set();
  const messages = raw.map(message => {
    if (typeof message?.id !== 'string' || !message.id || seen.has(message.id)) fail('formal source message identity missing or duplicate');
    seen.add(message.id);
    const normalized = normalizeVisibleMainlineRecord(message);
    if (normalized.source_era !== provenance.source_era) fail('formal source message era mismatch');
    return { id: message.id, ...normalized };
  });
  return { object_id: canonical.object_id, revision: canonical.revision, source_pointer: canonical.source_pointer, provenance, messages };
}
