import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { initMemoryDataRoot, MEMORY_DATA_LAYOUT, resolveInsideMemoryRoot } from "./data-root.mjs";
import { CANONICAL_KINDS, DERIVED_KINDS, integrityHash, makeEnvelope, validateDeletionMarker, validateEnvelope, validateProvenance } from "./contracts.mjs";

const CORRECTIONS = new Set(["parse_error", "speaker_attribution_error", "source_era_error", "source_pointer_error", "import_error"]);
const R3_RECEIPT_AUTHORITIES = new WeakMap();
export function createR3SourceOpenReceiptAuthority() { const authority = Object.freeze({ kind: "r3_source_open_receipt_authority" }); R3_RECEIPT_AUTHORITIES.set(authority, randomUUID()); return authority; }
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{7,127}$/;
const safeId = (v, label = "ID") => { const s = String(v ?? ""); if (!ID_RE.test(s)) throw new Error(`invalid ${label}`); return s; };
const exists = async (p) => { try { await stat(p); return true; } catch (e) { if (e.code === "ENOENT") return false; throw e; } };
const readJson = async (p, fallback = null) => { try { return JSON.parse(await readFile(p, "utf8")); } catch (e) { if (e.code === "ENOENT") return fallback; throw e; } };
async function atomicJson(file, value) { await mkdir(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`; await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" }); await rename(tmp, file); }
async function exclusiveJson(file, value) { await mkdir(path.dirname(file), { recursive: true }); try { await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" }); return true; } catch (error) { if (error.code === "EEXIST") return false; throw error; } }
function incidentalReplayEquivalent(left, right) { const volatile = new Set(["claimed_at", "delivered_at", "failed_at"]), normalize = (value) => Object.fromEntries(Object.entries(value).filter(([key]) => !volatile.has(key))); return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right)); }
const opId = (key) => createHash("sha256").update(`operation:${key}`).digest("hex");
const sourceIdentity = (sourcePointer) => createHash("sha256").update(`source:${sourcePointer}`).digest("hex");
function bucket(kind) {
  const c = MEMORY_DATA_LAYOUT.canonical;
  return ({ archive_record: c.archive, public_diary: c.publicDiary, agents_current: c.agentsCurrent, agents_history: c.agentsHistory, foreground_current: c.foregroundCurrent, foreground_revision: c.foregroundHistory, foreground_history: c.foregroundHistory })[kind] ?? (() => { throw new Error(`unsupported canonical kind: ${kind}`); })();
}

export class M1MemoryStore {
  constructor({ dataRoot, allowedRoot, now = () => new Date() }) { this.dataRoot = dataRoot; this.allowedRoot = allowedRoot; this.now = now; }
  static async create(options) { const root = await initMemoryDataRoot(options); return new M1MemoryStore({ ...root, now: options.now }); }
  static async createWithR3SourceOpenReceiptIssuer(options, authority) {
    const secret = R3_RECEIPT_AUTHORITIES.get(authority); if (!secret) throw new Error("valid R3 source-open receipt authority is required");
    const root = await initMemoryDataRoot(options), store = new M1MemoryStore({ ...root, now: options.now });
    const claimPath = store.#inside(`${MEMORY_DATA_LAYOUT.control.r3SourceOpenReceipts}/.issuer-claim.json`), claim = { authority_hash: integrityHash(secret) }, claimed = await exclusiveJson(claimPath, claim);
    if (!claimed) { const existing = await readJson(claimPath); if (existing?.authority_hash !== claim.authority_hash) throw new Error("R3 source-open receipt issuer authority mismatch"); }
    const sourceOpenReceiptIssuer = Object.freeze({ issue: (receipt) => store.#issueR3SourceOpenReceipt(receipt) });
    return { store, sourceOpenReceiptIssuer };
  }
  #inside(rel) { return resolveInsideMemoryRoot(this.dataRoot, rel); }
  #index(id) { return this.#inside(`${MEMORY_DATA_LAYOUT.control.objectIndex}/${safeId(id, "object ID")}.json`); }
  #life(id) { return this.#inside(`${MEMORY_DATA_LAYOUT.control.lifecycle}/${safeId(id, "object ID")}.json`); }
  #diaryBinding(id) { return this.#inside(`${MEMORY_DATA_LAYOUT.control.diaryActiveSegmentation}/${safeId(id, "object ID")}.json`); }
  #incidentalBinding(id) { return this.#inside(`${MEMORY_DATA_LAYOUT.control.incidentalActiveReview}/${safeId(id, "object ID")}.json`); }
  #incidentalBindingLock(id) { return this.#inside(`${MEMORY_DATA_LAYOUT.control.incidentalActiveReview}/${safeId(id, "object ID")}.lock`); }
  #incidentalEvent(id) { return this.#inside(`${MEMORY_DATA_LAYOUT.control.incidentalEvents}/${safeId(id, "incidental event ID")}.json`); }
  #r3SourceOpenReceipt(id) { return this.#inside(`${MEMORY_DATA_LAYOUT.control.r3SourceOpenReceipts}/${safeId(id, "R3 source-open receipt ID")}.json`); }
  #dir(kind, id) { return this.#inside(`${bucket(kind)}/${safeId(id, "object ID")}`); }
  #rev(kind, id, revision) { return path.join(this.#dir(kind, id), `r${revision}.json`); }

  async createCanonical({ kind, objectId = randomUUID(), sourcePointer, content, provenance, metadata = {}, contentIntegrityStatus = "verbatim_confirmed" }) {
    if (!CANONICAL_KINDS.has(kind)) throw new Error("only canonical kinds may be written through createCanonical");
    safeId(objectId, "object ID");
    if (["archive_record", "public_diary"].includes(kind) && !provenance) throw new Error("historical canonical object requires provenance");
    if (await this.isReimportBlocked({ sourcePointer })) throw new Error("source is blocked by a deletion marker");
    if (await exists(this.#index(objectId))) throw new Error("canonical object already exists");
    if (provenance) validateProvenance(provenance);
    const envelope = makeEnvelope({ objectId, sourcePointer, effectiveAt: this.now().toISOString(), payload: { content, provenance: provenance ? structuredClone(provenance) : null, metadata: structuredClone(metadata), content_integrity_status: contentIntegrityStatus } });
    await atomicJson(this.#rev(kind, objectId, 1), envelope);
    await atomicJson(this.#index(objectId), { object_id: objectId, kind, classification: "canonical", current_revision: 1, state: "active", relative_dir: path.relative(this.dataRoot, this.#dir(kind, objectId)) });
    return structuredClone(envelope);
  }
  async readCanonical(objectId, revision = null) {
    const index = await readJson(this.#index(objectId)); if (!index || index.state !== "active") return null;
    const value = await readJson(this.#rev(index.kind, objectId, revision ?? index.current_revision)); return value ? validateEnvelope(value) : null;
  }
  async listCanonicalRevisions(objectId) {
    const index = await readJson(this.#index(objectId)); if (!index) return [];
    const files = await readdir(this.#dir(index.kind, objectId)).catch((e) => e.code === "ENOENT" ? [] : Promise.reject(e));
    return files.filter((n) => /^r\d+\.json$/.test(n)).map((n) => Number(n.slice(1, -5))).sort((a, b) => a - b);
  }
  async canonicalKind(objectId) { const index = await readJson(this.#index(objectId)); return index?.state === "active" ? index.kind : null; }
  async listCanonicalObjectIds(kind) {
    if (!CANONICAL_KINDS.has(kind)) throw new Error("unknown canonical kind");
    const root = this.#inside(MEMORY_DATA_LAYOUT.control.objectIndex), out = [];
    for (const file of await readdir(root)) {
      if (!file.endsWith(".json")) continue;
      const index = await readJson(path.join(root, file));
      if (index?.state === "active" && index.kind === kind) out.push(index.object_id);
    }
    return out.sort();
  }

  async writeDerived({ kind, artifactId = randomUUID(), dependsOn, sourceRange, payload, status = "candidate", processing = {}, operationId = null }) {
    if (!DERIVED_KINDS.has(kind)) throw new Error("derived writer refuses canonical/control kinds"); safeId(artifactId, "artifact ID");
    if (!dependsOn) throw new Error("derived artifact dependency is not an active canonical revision");
    if (["final", "SEALED"].includes(status)) {
      if (!operationId) throw new Error("final artifact requires a completed operation");
      await this.assertArtifactFinalizable(operationId, status);
    }
    const index = await readJson(this.#index(dependsOn.object_id));
    if (!index || index.state !== "active" || index.current_revision !== dependsOn.revision) throw new Error("derived artifact dependency is not the current canonical revision");
    if ((await readJson(this.#life(dependsOn.object_id)))?.state === "suppressed") throw new Error("suppressed canonical cannot produce automatic derived artifacts");
    const canonical = await this.readCanonical(dependsOn.object_id, dependsOn.revision);
    if (!canonical) throw new Error("derived artifact dependency is not an active canonical revision");
    if (!canonical.payload.provenance) throw new Error("historical derived artifact requires source provenance");
    const artifact = { artifact_id: artifactId, kind, classification: "derived", status, depends_on: { object_id: dependsOn.object_id, revision: dependsOn.revision }, source_range: sourceRange ?? null, provenance: canonical.payload.provenance ? validateProvenance(canonical.payload.provenance) : null, payload: structuredClone(payload), processing: structuredClone(processing) };
    artifact.integrity = integrityHash(artifact);
    await atomicJson(this.#inside(`${MEMORY_DATA_LAYOUT.derived.root}/${kind}/${artifactId}.json`), artifact); return structuredClone(artifact);
  }
  async readDerived(kind, artifactId) { if (!DERIVED_KINDS.has(kind)) throw new Error("unknown derived kind"); const value = await readJson(this.#inside(`${MEMORY_DATA_LAYOUT.derived.root}/${kind}/${safeId(artifactId, "artifact ID")}.json`)); if (!value) return null; const { integrity, ...body } = value; if (integrityHash(body) !== integrity) throw new Error("derived integrity check failed"); return value; }
  async deleteDerived(kind, artifactId) { if (!DERIVED_KINDS.has(kind)) throw new Error("unknown derived kind"); await rm(this.#inside(`${MEMORY_DATA_LAYOUT.derived.root}/${kind}/${safeId(artifactId, "artifact ID")}.json`), { force: true }); }
  async #dependentDerived(objectId) {
    const root = this.#inside(MEMORY_DATA_LAYOUT.derived.root); const out = [];
    for (const d of await readdir(root, { withFileTypes: true })) if (d.isDirectory()) for (const f of await readdir(path.join(root, d.name))) if (f.endsWith(".json")) { const p = path.join(root, d.name, f); const v = await readJson(p); if (v?.depends_on?.object_id === objectId) out.push({ path: p, value: v }); }
    return out;
  }
  async markDerivedForRebuild(objectId, reason) { const found = await this.#dependentDerived(objectId); for (const e of found) { const next = { ...e.value, status: "rebuild_required", rebuild_reason: reason, invalidated_at: this.now().toISOString() }; const { integrity: _old, ...body } = next; next.integrity = integrityHash(body); await atomicJson(e.path, next); } return found.length; }

  async correctCanonical({ objectId, correctionType, changes, evidence = null }) {
    if (!CORRECTIONS.has(correctionType)) throw new Error("CORRECT only accepts mechanical correction types");
    const index = await readJson(this.#index(objectId)); if (!index || index.state !== "active") throw new Error("canonical object is not active");
    const current = await this.readCanonical(objectId);
    if (Object.hasOwn(changes ?? {}, "content") && current.payload.content_integrity_status !== "mechanically_corrupted") throw new Error("CORRECT cannot rewrite a verbatim-confirmed historical utterance");
    const payload = structuredClone(current.payload);
    if (Object.hasOwn(changes ?? {}, "content")) payload.content = changes.content;
    if (changes?.provenance) payload.provenance = validateProvenance(changes.provenance);
    if (changes?.metadata) payload.metadata = { ...payload.metadata, ...structuredClone(changes.metadata) };
    if (changes?.content_integrity_status && changes.content_integrity_status !== payload.content_integrity_status) throw new Error("CORRECT cannot change historical content integrity status");
    const revision = current.revision + 1;
    const next = makeEnvelope({ objectId, schemaVersion: current.schema_version, revision, sourcePointer: changes?.source_pointer ?? current.source_pointer, effectiveAt: this.now().toISOString(), payload, parentRevision: current.revision, supersedesRevision: current.revision });
    next.correction = { type: correctionType, evidence }; const { integrity: _old, ...body } = next; next.integrity = integrityHash(body);
    await atomicJson(this.#rev(index.kind, objectId, revision), next); await atomicJson(this.#index(objectId), { ...index, current_revision: revision }); await this.markDerivedForRebuild(objectId, `CORRECT:${correctionType}`);
    const binding = await readJson(this.#diaryBinding(objectId));
    if (binding) { const stale = { ...binding, status: "stale", stale_reason: `CORRECT:${correctionType}`, invalidated_at: this.now().toISOString() }; const { integrity: _bindingIntegrity, ...bindingBody } = stale; stale.integrity = integrityHash(bindingBody); await atomicJson(this.#diaryBinding(objectId), stale); }
    const incidentalBinding = await readJson(this.#incidentalBinding(objectId));
    if (incidentalBinding) { const stale = { ...incidentalBinding, status: "stale", stale_reason: `CORRECT:${correctionType}`, invalidated_at: this.now().toISOString() }; const { integrity: _incidentalIntegrity, ...incidentalBody } = stale; stale.integrity = integrityHash(incidentalBody); await atomicJson(this.#incidentalBinding(objectId), stale); }
    return structuredClone(next);
  }
  async advancePublicDiaryCanonical({ objectId, expectedCurrentRevision, sourcePointer, content, provenance, metadata = {}, contentIntegrityStatus }) {
    const index = await readJson(this.#index(objectId));
    if (!index || index.state !== "active" || index.kind !== "public_diary") throw new Error("source advance requires an active public diary");
    if (!Number.isInteger(expectedCurrentRevision) || expectedCurrentRevision < 1 || index.current_revision !== expectedCurrentRevision) throw new Error("public diary source advance revision CAS mismatch");
    if (typeof sourcePointer !== "string" || !sourcePointer.trim()) throw new Error("public diary source advance requires an explicit source pointer");
    if (typeof content !== "string") throw new Error("public diary source advance requires explicit content");
    const validatedProvenance = validateProvenance(provenance);
    const current = await this.readCanonical(objectId, expectedCurrentRevision);
    const integrityStatus = contentIntegrityStatus ?? current.payload.content_integrity_status;
    if (integrityStatus !== current.payload.content_integrity_status) throw new Error("public diary source advance cannot change content integrity status");
    const revision = expectedCurrentRevision + 1;
    const next = makeEnvelope({
      objectId,
      schemaVersion: current.schema_version,
      revision,
      sourcePointer,
      effectiveAt: this.now().toISOString(),
      payload: { content, provenance: validatedProvenance, metadata: structuredClone(metadata), content_integrity_status: integrityStatus },
      parentRevision: expectedCurrentRevision,
      supersedesRevision: expectedCurrentRevision,
    });
    next.source_advance = { change_kind: "source_advance" };
    const { integrity: _old, ...body } = next; next.integrity = integrityHash(body);
    await atomicJson(this.#rev(index.kind, objectId, revision), next);
    await atomicJson(this.#index(objectId), { ...index, current_revision: revision });
    await this.markDerivedForRebuild(objectId, "SOURCE_ADVANCE");
    const binding = await readJson(this.#diaryBinding(objectId));
    if (binding) {
      const stale = { ...binding, status: "stale", stale_reason: "SOURCE_ADVANCE", invalidated_at: this.now().toISOString() };
      const { integrity: _bindingIntegrity, ...bindingBody } = stale; stale.integrity = integrityHash(bindingBody);
      await atomicJson(this.#diaryBinding(objectId), stale);
    }
    return structuredClone(next);
  }
  async suppressCanonical({ objectId, allowExplicitR3 = false, allowExplicitDiaryRead = false, reason = null }) {
    if (!await this.readCanonical(objectId)) throw new Error("canonical object is not active");
    const lifecycle = { object_id: objectId, state: "suppressed", suppressed_at: this.now().toISOString(), scope: { r1_auto: false, r2_auto: false, r3_auto: false, incidental_auto: false, explicit_r3: allowExplicitR3 === true, explicit_diary_read: allowExplicitDiaryRead === true }, reason };
    await atomicJson(this.#life(objectId), lifecycle); await this.markDerivedForRebuild(objectId, "SUPPRESS"); return lifecycle;
  }
  async eligibility(objectId) {
    const index = await readJson(this.#index(objectId)); if (!index || index.state === "deleted") return { r1_auto: false, r2_auto: false, r3_auto: false, incidental_auto: false, explicit_r3: false, explicit_diary_read: false };
    const lifecycle = await readJson(this.#life(objectId)); return lifecycle?.state === "suppressed" ? structuredClone(lifecycle.scope) : { r1_auto: true, r2_auto: true, r3_auto: true, incidental_auto: true, explicit_r3: true, explicit_diary_read: true };
  }

  async activateDiarySegmentation({ diaryObjectId, canonicalRevision, segmentationSetId, spanIndexLocatorId, expectedPreviousSetId = null, changeSource, evidenceRef }) {
    const objectId = safeId(diaryObjectId, "diary object ID"), setId = safeId(segmentationSetId, "segmentation set ID"), locatorId = safeId(spanIndexLocatorId, "span index locator ID");
    const index = await readJson(this.#index(objectId));
    if (!index || index.state !== "active" || index.kind !== "public_diary" || index.current_revision !== canonicalRevision) throw new Error("active diary binding requires the current public diary revision");
    if ((await readJson(this.#life(objectId)))?.state === "suppressed") throw new Error("suppressed diary cannot activate a segmentation set");
    const locator = await this.readDerived("diary_locator", locatorId);
    if (!locator || locator.status !== "SEALED" || locator.depends_on.object_id !== objectId || locator.depends_on.revision !== canonicalRevision || locator.payload?.locator_scope !== "span_index" || locator.payload?.segmentation_set_id !== setId) throw new Error("active diary binding requires a matching SEALED span index");
    if (typeof changeSource !== "string" || !changeSource.trim() || typeof evidenceRef !== "string" || !evidenceRef.trim()) throw new Error("active diary binding requires change source and evidence ref");
    const current = await readJson(this.#diaryBinding(objectId));
    if (current?.status === "active" && current.active_segmentation_set_id === setId && current.active_span_index_locator_id === locatorId && current.canonical_revision === canonicalRevision) return { ...structuredClone(current), idempotent_replay: true };
    const currentSet = current?.active_segmentation_set_id ?? null;
    if (currentSet !== expectedPreviousSetId) throw new Error("active diary segmentation CAS mismatch");
    const body = { kind: "diary_segmentation_binding", diary_object_id: objectId, canonical_revision: canonicalRevision, active_segmentation_set_id: setId, active_span_index_locator_id: locatorId, previous_active_set_id: currentSet, activated_at: this.now().toISOString(), change_source: changeSource, evidence_ref: evidenceRef, status: "active" };
    const binding = { ...body, integrity: integrityHash(body) };
    await atomicJson(this.#diaryBinding(objectId), binding); return { ...structuredClone(binding), idempotent_replay: false };
  }
  async activeDiarySegmentation(diaryObjectId) {
    const objectId = safeId(diaryObjectId, "diary object ID"), binding = await readJson(this.#diaryBinding(objectId));
    if (!binding) return null;
    const { integrity, ...body } = binding; if (integrityHash(body) !== integrity) throw new Error("diary active binding integrity failed");
    if (binding.status !== "active") throw new Error("diary active binding is stale");
    const index = await readJson(this.#index(objectId));
    if (!index || index.state !== "active" || index.kind !== "public_diary" || index.current_revision !== binding.canonical_revision) throw new Error("diary active binding revision is stale");
    const locator = await this.readDerived("diary_locator", binding.active_span_index_locator_id);
    if (!locator || locator.depends_on.object_id !== objectId || locator.depends_on.revision !== binding.canonical_revision || locator.payload?.segmentation_set_id !== binding.active_segmentation_set_id) throw new Error("diary active binding target is stale");
    return structuredClone(binding);
  }
  async listActiveDiarySegmentations() {
    const root = this.#inside(MEMORY_DATA_LAYOUT.control.diaryActiveSegmentation), out = [];
    for (const file of await readdir(root)) {
      if (!file.endsWith(".json")) continue;
      const value = await this.activeDiarySegmentation(file.slice(0, -5));
      if (value) out.push(value);
    }
    return out.sort((a, b) => a.diary_object_id.localeCompare(b.diary_object_id));
  }

  async activateIncidentalReviewSet({ archiveObjectId, canonicalRevision, sealedHandoffId, reviewSetId, expectedPreviousReviewSetId = null, changeSource, evidenceRef }) {
    const objectId = safeId(archiveObjectId, "archive object ID"), handoffId = safeId(sealedHandoffId, "SEALED handoff ID"), setId = safeId(reviewSetId, "review set ID");
    const index = await readJson(this.#index(objectId));
    if (!index || index.state !== "active" || index.kind !== "archive_record" || index.current_revision !== canonicalRevision) throw new Error("active incidental binding requires the current archive revision");
    if ((await readJson(this.#life(objectId)))?.state === "suppressed") throw new Error("suppressed archive cannot activate an incidental review set");
    const handoff = await this.readDerived("sealed_archive_handoff", handoffId), reviewSet = await this.readDerived("incidental_review_set", setId);
    if (!handoff || handoff.status !== "SEALED" || handoff.depends_on.object_id !== objectId || handoff.depends_on.revision !== canonicalRevision) throw new Error("active incidental binding requires a current SEALED handoff");
    if (!reviewSet || reviewSet.status !== "SEALED" || reviewSet.depends_on.object_id !== objectId || reviewSet.depends_on.revision !== canonicalRevision || reviewSet.payload?.sealed_handoff_id !== handoffId) throw new Error("active incidental binding requires a matching SEALED review set");
    if (typeof changeSource !== "string" || !changeSource.trim() || typeof evidenceRef !== "string" || !evidenceRef.trim()) throw new Error("active incidental binding requires change source and evidence ref");
    const lockPath = this.#incidentalBindingLock(objectId), lockBody = { owner: randomUUID(), acquired_at: this.now().toISOString() };
    if (!await exclusiveJson(lockPath, lockBody)) throw new Error("active incidental review-set CAS conflict; retry required");
    try {
      const current = await readJson(this.#incidentalBinding(objectId));
      if (current?.status === "active" && current.active_review_set_id === setId && current.sealed_handoff_id === handoffId && current.canonical_revision === canonicalRevision) return { ...structuredClone(current), idempotent_replay: true };
      const previous = current?.active_review_set_id ?? null;
      if (previous !== expectedPreviousReviewSetId) throw new Error("active incidental review-set CAS mismatch; retry required");
      const body = { kind: "incidental_review_binding", archive_object_id: objectId, canonical_revision: canonicalRevision, sealed_handoff_id: handoffId, active_review_set_id: setId, previous_active_review_set_id: previous, activated_at: this.now().toISOString(), change_source: changeSource, evidence_ref: evidenceRef, status: "active" };
      const binding = { ...body, integrity: integrityHash(body) }; await atomicJson(this.#incidentalBinding(objectId), binding); return { ...structuredClone(binding), idempotent_replay: false };
    } finally { await rm(lockPath, { force: true }); }
  }
  async activeIncidentalReviewSet(archiveObjectId) {
    const objectId = safeId(archiveObjectId, "archive object ID"), binding = await readJson(this.#incidentalBinding(objectId));
    if (!binding) return null;
    const { integrity, ...body } = binding; if (integrityHash(body) !== integrity) throw new Error("incidental active binding integrity failed");
    if (binding.status !== "active") throw new Error("incidental active binding is stale");
    const index = await readJson(this.#index(objectId));
    if (!index || index.state !== "active" || index.kind !== "archive_record" || index.current_revision !== binding.canonical_revision) throw new Error("incidental active binding revision is stale");
    const reviewSet = await this.readDerived("incidental_review_set", binding.active_review_set_id);
    if (!reviewSet || reviewSet.status !== "SEALED" || reviewSet.depends_on.object_id !== objectId || reviewSet.depends_on.revision !== binding.canonical_revision || reviewSet.payload?.sealed_handoff_id !== binding.sealed_handoff_id) throw new Error("incidental active binding target is stale");
    return structuredClone(binding);
  }
  async listActiveIncidentalReviewSets() {
    const root = this.#inside(MEMORY_DATA_LAYOUT.control.incidentalActiveReview), out = [];
    for (const file of await readdir(root)) { if (!file.endsWith(".json")) continue; try { const value = await this.activeIncidentalReviewSet(file.slice(0, -5)); if (value) out.push(value); } catch { /* stale bindings are not active runtime inputs */ } }
    return out.sort((a, b) => a.archive_object_id.localeCompare(b.archive_object_id));
  }
  async appendIncidentalEvent({ eventId, event }) {
    const id = safeId(eventId, "incidental event ID"), body = { ...structuredClone(event), kind: "incidental_event", event_id: id };
    if (typeof body.event_type !== "string" || !body.event_type || typeof body.opportunity_id !== "string" || !body.opportunity_id) throw new Error("incidental event requires type and opportunity ID");
    const value = { ...body, integrity: integrityHash(body) }, target = this.#incidentalEvent(id), created = await exclusiveJson(target, value);
    if (created) return { ...structuredClone(value), idempotent_replay: false };
    const prior = await readJson(target), { integrity, ...priorBody } = prior ?? {};
    if (integrityHash(priorBody) !== integrity || !incidentalReplayEquivalent(priorBody, body)) throw new Error("incidental event idempotency conflict");
    return { ...structuredClone(prior), idempotent_replay: true };
  }
  async incidentalEvent(eventId) {
    const value = await readJson(this.#incidentalEvent(eventId)); if (!value) return null; const { integrity, ...body } = value; if (integrityHash(body) !== integrity) throw new Error("incidental event integrity failed"); return structuredClone(value);
  }
  async listIncidentalEvents() {
    const root = this.#inside(MEMORY_DATA_LAYOUT.control.incidentalEvents), out = [];
    for (const file of await readdir(root)) { if (!file.endsWith(".json")) continue; const value = await this.incidentalEvent(file.slice(0, -5)); if (value) out.push(value); }
    return out.sort((a, b) => a.event_id.localeCompare(b.event_id));
  }

  async #issueR3SourceOpenReceipt(receipt) {
    const bodyInput = structuredClone(receipt), receiptId = `m3.receipt.${integrityHash(bodyInput).slice(0, 40)}`, body = { ...bodyInput, kind: "r3_source_open_receipt", receipt_id: receiptId }, value = { ...body, integrity: integrityHash(body) }, target = this.#r3SourceOpenReceipt(receiptId), created = await exclusiveJson(target, value);
    if (created) return { receipt_id: receiptId };
    const prior = await readJson(target), { integrity, ...priorBody } = prior ?? {};
    if (integrityHash(priorBody) !== integrity || JSON.stringify(priorBody) !== JSON.stringify(body)) throw new Error("R3 source-open receipt idempotency conflict");
    return { receipt_id: receiptId };
  }
  async r3SourceOpenReceipt(receiptId) {
    const value = await readJson(this.#r3SourceOpenReceipt(receiptId)); if (!value) return null; const { integrity, ...body } = value; if (integrityHash(body) !== integrity) throw new Error("R3 source-open receipt integrity failed"); return structuredClone(value);
  }

  async writeSyntheticReplica({ replicaKind, objectId, content }) { const k = replicaKind === "backup" ? "backup" : replicaKind === "historical-copy" ? "historicalCopy" : null; if (!k) throw new Error("unsupported synthetic replica kind"); if (!await this.readCanonical(objectId)) throw new Error("synthetic replica requires an active canonical object"); const target = this.#inside(`${MEMORY_DATA_LAYOUT.syntheticReplicas[k]}/${safeId(objectId, "object ID")}.json`); await atomicJson(target, { object_id: objectId, content, synthetic_replica: replicaKind }); return target; }
  async syntheticReplicaExists(replicaKind, objectId) { const k = replicaKind === "backup" ? "backup" : replicaKind === "historical-copy" ? "historicalCopy" : null; if (!k) throw new Error("unsupported synthetic replica kind"); return exists(this.#inside(`${MEMORY_DATA_LAYOUT.syntheticReplicas[k]}/${safeId(objectId, "object ID")}.json`)); }
  async deleteCanonical({ objectId }) {
    const index = await readJson(this.#index(objectId)); if (!index || !["active", "deleting"].includes(index.state)) throw new Error("canonical object is not active or pending deletion");
    let marker = await this.deletionMarker(objectId);
    if (index.state === "active") {
      const current = await this.readCanonical(objectId);
      marker = validateDeletionMarker({ marker_id: randomUUID(), object_id: objectId, deleted_at: this.now().toISOString(), source_identity: sourceIdentity(current.source_pointer) });
      await atomicJson(this.#inside(`${MEMORY_DATA_LAYOUT.control.deletionMarkers}/${objectId}.json`), marker);
      await atomicJson(this.#index(objectId), { ...index, state: "deleting", deletion_marker: marker.marker_id });
    }
    if (!marker) throw new Error("pending deletion has no marker");
    await rm(this.#dir(index.kind, objectId), { recursive: true, force: true }); for (const e of await this.#dependentDerived(objectId)) await rm(e.path, { force: true });
    for (const k of ["backup", "historicalCopy"]) await rm(this.#inside(`${MEMORY_DATA_LAYOUT.syntheticReplicas[k]}/${objectId}.json`), { force: true });
    await rm(this.#diaryBinding(objectId), { force: true });
    await rm(this.#incidentalBinding(objectId), { force: true });
    await atomicJson(this.#index(objectId), { object_id: objectId, kind: index.kind, classification: "canonical", state: "deleted", deletion_marker: marker.marker_id }); await atomicJson(this.#life(objectId), { object_id: objectId, state: "deleted", deleted_at: marker.deleted_at }); return marker;
  }
  async deletionMarker(objectId) { return readJson(this.#inside(`${MEMORY_DATA_LAYOUT.control.deletionMarkers}/${safeId(objectId, "object ID")}.json`)); }
  async isReimportBlocked({ sourcePointer }) {
    if (typeof sourcePointer !== "string" || !sourcePointer.trim()) throw new Error("source pointer is required");
    const root = this.#inside(MEMORY_DATA_LAYOUT.control.deletionMarkers);
    for (const file of await readdir(root)) {
      if (!file.endsWith(".json")) continue;
      const marker = await readJson(path.join(root, file));
      if (marker?.source_identity === sourceIdentity(sourcePointer)) return true;
    }
    return false;
  }

  async beginOperation({ idempotencyKey, fingerprint }) {
    const key = String(idempotencyKey ?? ""); if (key.length < 8) throw new Error("idempotency key is too short"); const id = opId(key); const target = this.#inside(`${MEMORY_DATA_LAYOUT.control.operations}/${id}.json`); const prior = await readJson(target);
    if (prior) { if (prior.fingerprint !== fingerprint) throw new Error("idempotency conflict"); return { ...prior, idempotent_replay: true }; }
    const op = { operation_id: id, idempotency_key_hash: createHash("sha256").update(key).digest("hex"), fingerprint, status: "running", checkpoint: null, result_ref: null, started_at: this.now().toISOString() }; await atomicJson(target, op); return { ...op, idempotent_replay: false };
  }
  async commitCanonicalOperation(operationIdValue, canonicalInput) {
    const id = safeId(operationIdValue, "operation ID"); const op = await this.operation(id); if (!op) throw new Error("operation does not exist");
    const objectId = safeId(canonicalInput?.objectId, "object ID");
    const inputFingerprint = integrityHash(canonicalInput);
    if (op.result_ref && (op.result_ref !== objectId || op.input_fingerprint !== inputFingerprint)) throw new Error("operation input changed on replay");
    if (op.status === "completed") { const existing = op.result_ref ? await this.readCanonical(op.result_ref) : null; if (!existing) throw new Error("completed operation result is missing"); return { canonical: existing, idempotent_replay: true }; }
    const existing = await this.readCanonical(objectId);
    if (existing && !op.result_ref) throw new Error("canonical object already exists outside this operation");
    if (!op.result_ref) {
      await atomicJson(this.#inside(`${MEMORY_DATA_LAYOUT.control.operations}/${id}.json`), { ...op, result_ref: objectId, input_fingerprint: inputFingerprint });
    }
    if (existing && (existing.source_pointer !== canonicalInput.sourcePointer || existing.payload.content !== canonicalInput.content)) throw new Error("bound canonical result does not match operation input");
    const canonical = existing ?? await this.createCanonical(canonicalInput); await this.completeOperation(id, objectId); return { canonical, idempotent_replay: Boolean(existing) };
  }
  async checkpointOperation(operationIdValue, checkpoint) { const id = safeId(operationIdValue, "operation ID"); const target = this.#inside(`${MEMORY_DATA_LAYOUT.control.operations}/${id}.json`); const op = await readJson(target); if (!op) throw new Error("operation does not exist"); if (op.status === "completed") throw new Error("completed operation cannot be checkpointed"); const next = { ...op, status: "running", checkpoint: structuredClone(checkpoint), checkpointed_at: this.now().toISOString() }; await atomicJson(target, next); return next; }
  async completeOperation(operationIdValue, resultRef) { const id = safeId(operationIdValue, "operation ID"); const target = this.#inside(`${MEMORY_DATA_LAYOUT.control.operations}/${id}.json`); const op = await readJson(target); if (!op) throw new Error("operation does not exist"); const next = { ...op, status: "completed", result_ref: resultRef, completed_at: this.now().toISOString() }; await atomicJson(target, next); return next; }
  async operation(operationIdValue) { return readJson(this.#inside(`${MEMORY_DATA_LAYOUT.control.operations}/${safeId(operationIdValue, "operation ID")}.json`)); }
  async assertArtifactFinalizable(operationIdValue, requestedState) { const op = await this.operation(operationIdValue); if (!op || op.status !== "completed") throw new Error("unfinished operation cannot produce a final or SEALED artifact"); if (!["final", "SEALED"].includes(requestedState)) throw new Error("unsupported final state"); return true; }

  async createAgentsProposal({ currentObjectId, proposedText, basis, sourcePointer }) {
    const current = await this.readCanonical(currentObjectId); const index = await readJson(this.#index(currentObjectId)); if (!current || index?.kind !== "agents_current") throw new Error("AGENTS current object is not active");
    const proposal = { proposal_id: randomUUID(), kind: "agents_update_proposal", current_object_id: currentObjectId, current_revision: current.revision, proposed_text: String(proposedText ?? ""), basis: String(basis ?? ""), source_pointer: String(sourcePointer ?? ""), status: "pending", created_at: this.now().toISOString() };
    if (!proposal.proposed_text.trim() || !proposal.basis.trim() || !proposal.source_pointer.trim()) throw new Error("proposal fields are required"); await atomicJson(this.#inside(`${MEMORY_DATA_LAYOUT.control.proposals}/${proposal.proposal_id}.json`), proposal); return proposal;
  }
  async applyAgentsProposal({ proposalId, authority }) {
    if (authority !== "fixture-authorized-write") throw new Error("formal AGENTS write authority is required"); const file = this.#inside(`${MEMORY_DATA_LAYOUT.control.proposals}/${safeId(proposalId, "proposal ID")}.json`); const proposal = await readJson(file); if (!proposal || proposal.status !== "pending") throw new Error("proposal is not pending");
    const index = await readJson(this.#index(proposal.current_object_id)); const current = await this.readCanonical(proposal.current_object_id); if (!index || index.kind !== "agents_current" || !current || current.revision !== proposal.current_revision) throw new Error("AGENTS current changed since proposal creation");
    const revision = current.revision + 1; const next = makeEnvelope({ objectId: current.object_id, schemaVersion: current.schema_version, revision, sourcePointer: proposal.source_pointer, effectiveAt: this.now().toISOString(), payload: { ...current.payload, content: proposal.proposed_text, metadata: { ...current.payload.metadata, update_basis: proposal.basis } }, parentRevision: current.revision, supersedesRevision: current.revision });
    await atomicJson(this.#rev(index.kind, current.object_id, revision), next); await atomicJson(this.#index(current.object_id), { ...index, current_revision: revision }); await atomicJson(file, { ...proposal, status: "accepted", applied_revision: revision, applied_at: this.now().toISOString() }); return next;
  }
}
