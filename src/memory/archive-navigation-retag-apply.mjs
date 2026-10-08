import { mkdir, readFile, readdir, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { M1MemoryStore } from './m1-store.mjs';
import { buildM3Locator, M3Recall } from './m3-locator.mjs';
import { integrityHash, validateProvenance } from './contracts.mjs';

// Use the accepted M3 builder and M1 operation contract, but stage ONLY the
// derived locators. No canonical/handoff copy and no active partial write.
export class StagedLocatorStore extends M1MemoryStore {
  constructor(options, directory) { super(options); this.directory = directory; this.pending = new Map(); }
  async readDerived(kind, id) {
    if (kind === 'sealed_locator' && this.pending.has(id)) {
      const value = JSON.parse(await readFile(path.join(this.directory, `${id}.json`), 'utf8'));
      const { integrity, ...body } = value;
      assert.equal(integrityHash(body), integrity, 'staged derived integrity');
      return value;
    }
    return super.readDerived(kind, id);
  }
  async writeDerived({ kind, artifactId, dependsOn, sourceRange, payload, status, processing, operationId }) {
    assert.equal(kind, 'sealed_locator'); assert.equal(status, 'SEALED');
    assert.match(artifactId, /^m3\.index\.[a-f0-9]{32}$/);
    await this.assertArtifactFinalizable(operationId, status);
    const canonical = await this.readCanonical(dependsOn.object_id);
    assert(canonical && canonical.revision === dependsOn.revision, 'current canonical dependency');
    assert((await this.eligibility(dependsOn.object_id)).r1_auto, 'eligible canonical dependency');
    const artifact = { artifact_id: artifactId, kind, classification: 'derived', status,
      depends_on: { object_id: dependsOn.object_id, revision: dependsOn.revision },
      source_range: sourceRange ?? null, provenance: validateProvenance(canonical.payload.provenance),
      payload: structuredClone(payload), processing: structuredClone(processing) };
    artifact.integrity = integrityHash(artifact);
    await writeFile(path.join(this.directory, `${artifactId}.json`), JSON.stringify(artifact, null, 2) + '\n', { flag: 'wx' });
    this.pending.set(artifactId, true);
    return artifact;
  }
}

export function replacementNavigation(old, segments, replacements) {
  assert.equal(old.payload.navigation.length, segments.length);
  return old.payload.navigation.map((entry, i) => {
    const segment = segments[i];
    assert.equal(entry.locator_id, segment.locator_id);
    assert.equal(entry.segment_start_id, segment.start_id); assert.equal(entry.segment_end_id, segment.end_id);
    assert.equal(integrityHash(entry.navigation_labels), segment.navigation_hash);
    const answer = replacements.get(entry.locator_id);
    assert.equal(Boolean(answer), segment.target);
    if (answer) { assert.equal(answer.start_id, segment.start_id); assert.equal(answer.end_id, segment.end_id); }
    return { start_id: segment.start_id, end_id: segment.end_id,
      navigation_labels: structuredClone(answer ? answer.navigation_labels : entry.navigation_labels) };
  });
}

export function assertReplacement(old, next, segments, replacements) {
  assert.equal(next.payload.navigation.length, old.payload.navigation.length);
  for (let i = 0; i < segments.length; i++) {
    const { navigation_labels: beforeLabels, integrity: beforeIntegrity, ...before } = old.payload.navigation[i];
    const { navigation_labels: afterLabels, integrity: afterIntegrity, ...after } = next.payload.navigation[i];
    assert.deepEqual(after, before, 'all non-navigation entry fields must be unchanged');
    assert.deepEqual(afterLabels, segments[i].target ? replacements.get(before.locator_id).navigation_labels : beforeLabels);
  }
}

export async function stageReplacement({ store, source, segments, replacements }) {
  const old = await store.readDerived('sealed_locator', source.locator_artifact_id);
  assert.equal(old.integrity, source.locator_integrity, 'accepted locator identity');
  const handoff = await store.readDerived('sealed_archive_handoff', source.handoff_id);
  assert.equal(handoff.integrity, source.handoff_integrity, 'accepted handoff identity');
  assert.deepEqual(old.depends_on, source.depends_on);
  const aliases = { version: old.payload.alias_version, entries: [] };
  const { artifact } = await buildM3Locator({ store, canonicalObjectId: source.depends_on.object_id,
    sealedHandoffId: source.handoff_id, aliases,
    currentNavigation: replacementNavigation(old, segments, replacements) });
  assert.notEqual(artifact.artifact_id, old.artifact_id, 'replacement requires a new artifact');
  assertReplacement(old, artifact, segments, replacements);
  await new M3Recall({ store, locatorArtifactId: artifact.artifact_id, aliases }).load();
  return { old, artifact };
}

// Caller has stopped the relevant provider. Roll back the directory swap if
// reopening the new current provider fails. Both eras become visible together.
export async function activateLocators({ active, pending, retired, oldFiles, verify, move = rename }) {
  assert.deepEqual((await readdir(active)).sort(), [...oldFiles].sort(), 'unexpected active file: STOP');
  await move(active, retired);
  try { await move(pending, active); }
  catch (error) { await move(retired, active); throw error; }
  try { await verify(); }
  catch (error) { await move(active, pending); await move(retired, active); throw error; }
  for (const name of oldFiles) await unlink(path.join(retired, name));
  await rmdir(retired);
}

export async function createPending(directory) { await mkdir(directory); }
