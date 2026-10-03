import { integrityHash, normalizeVisibleMainlineRecord, validateProvenance } from "./contracts.mjs";
import { archiveSource } from "./m2-archive.mjs";

export const M5_VERSIONS = Object.freeze({ schema: "m5-incidental-v1", range: "m5-archive-text-range-v1", review: "m5-review-set-v1", runtime: "m5-runtime-v1" });
const EXCLUDE_GATES = new Set(["context_dependent", "high_pressure", "health_sensitive", "old_instruction_like", "private_or_not_surfaceable", "too_large_or_unbounded", "uncertain", "human_excluded"]);
const TIMING_DEFER = new Set(["work", "tool_running", "pending_approval", "serious_issue", "obvious_dispute", "health_discomfort", "history_verification", "uncertain"]);
const ALLOWED_AUTHORITY = Object.freeze({ nightg: new Set(["own_content", "jointly_shared_content", "nightg_private_attention_control"]), qingling: new Set(["own_content", "jointly_shared_content"]) });
const TIMING_FORBIDDEN_FIELDS = new Set(["candidate", "candidate_id", "candidate_ids", "bucket", "bucket_key", "fragment", "archive", "archive_text", "archive_object_id", "review_set", "review_set_id", "history_ref", "historical_locator", "locator_id", "sealed_handoff_id"]);
const fail = (message) => { throw new Error(message); };
const object = (value, label) => value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`);
const text = (value, label) => typeof value === "string" && value.trim() ? value : fail(`${label} is required`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const strictKeys = (value, allowed, label) => { for (const key of Object.keys(value)) if (!allowed.has(key)) fail(`${label} contains forbidden field: ${key}`); };
const dependency = (canonical) => ({ object_id: canonical.object_id, revision: canonical.revision });
function rejectForbiddenTimingFields(value) { if (!value || typeof value !== "object") return; for (const [key, child] of Object.entries(value)) { if (TIMING_FORBIDDEN_FIELDS.has(key)) fail(`timing input contains forbidden field: ${key}`); rejectForbiddenTimingFields(child); } }

function fieldText(message, field) {
  if (field === "text") return message.text;
  const match = /^visible_multimodal_text\[(\d+)]$/.exec(field);
  if (!match) fail("ArchiveTextRange field is invalid");
  const value = message.visible_multimodal_text?.[Number(match[1])];
  if (typeof value !== "string") fail("ArchiveTextRange field is missing");
  return value;
}

export function archiveTextRange({ objectId, revision, sealedHandoffId, segmentStartId, segmentEndId, messageId, field, startCodepoint, endCodepointExclusive, fieldContent }) {
  const content = String(fieldContent ?? "");
  return { object_id: text(objectId, "archive object ID"), revision, sealed_handoff_id: text(sealedHandoffId, "SEALED handoff ID"), segment_start_id: text(segmentStartId, "segment start ID"), segment_end_id: text(segmentEndId, "segment end ID"), message_id: text(messageId, "message ID"), field: text(field, "message field"), start_codepoint: startCodepoint, end_codepoint_exclusive: endCodepointExclusive, content_integrity: integrityHash(content) };
}

function validateTextRange(input, loaded, label = "ArchiveTextRange") {
  const range = object(input, label), message = loaded.messageById.get(range.message_id);
  if (range.object_id !== loaded.canonical.object_id || range.revision !== loaded.canonical.revision || range.sealed_handoff_id !== loaded.handoff.artifact_id) fail(`${label} dependency is stale`);
  if (!message) fail(`${label} message is missing`);
  const segment = loaded.segmentByMessage.get(range.message_id);
  if (!segment || range.segment_start_id !== segment.start_id || range.segment_end_id !== segment.end_id) fail(`${label} segment identity is stale`);
  const value = fieldText(message, range.field), chars = Array.from(value);
  if (range.content_integrity !== integrityHash(value)) fail(`${label} content integrity failed`);
  if (!Number.isInteger(range.start_codepoint) || !Number.isInteger(range.end_codepoint_exclusive) || range.start_codepoint < 0 || range.end_codepoint_exclusive <= range.start_codepoint || range.end_codepoint_exclusive > chars.length) fail(`${label} bounds are invalid`);
  return { range: structuredClone(range), text: chars.slice(range.start_codepoint, range.end_codepoint_exclusive).join(""), message };
}

function fullFieldRanges(loaded, message, segment) {
  const values = [["text", message.text], ...(message.visible_multimodal_text ?? []).map((value, index) => [`visible_multimodal_text[${index}]`, value])];
  return values.filter(([, value]) => Array.from(value).length).map(([field, value]) => archiveTextRange({ objectId: loaded.canonical.object_id, revision: loaded.canonical.revision, sealedHandoffId: loaded.handoff.artifact_id, segmentStartId: segment.start_id, segmentEndId: segment.end_id, messageId: message.id, field, startCodepoint: 0, endCodepointExclusive: Array.from(value).length, fieldContent: value }));
}

async function loadArchive(store, archiveObjectId, sealedHandoffId, { requireAutomatic = false } = {}) {
  const canonical = await store.readCanonical(text(archiveObjectId, "archive object ID"));
  if (!canonical || await store.canonicalKind(canonical.object_id) !== "archive_record") fail("current canonical Archive is missing or deleted");
  const validatedSource = archiveSource(canonical), source = { ...validatedSource, messages: validatedSource.messages.map((message, index) => ({ ...message, timestamp: typeof canonical.payload.content[index]?.timestamp === "string" ? canonical.payload.content[index].timestamp : null })) }, provenance = validateProvenance(canonical.payload.provenance), eligibility = await store.eligibility(canonical.object_id);
  if (requireAutomatic && !eligibility.incidental_auto) fail("Archive is not eligible for incidental auto resurfacing");
  const handoff = await store.readDerived("sealed_archive_handoff", text(sealedHandoffId, "SEALED handoff ID")), suppressedHandoff = !requireAutomatic && !eligibility.r1_auto && handoff?.status === "rebuild_required" && handoff.rebuild_reason === "SUPPRESS";
  if (!handoff || (handoff.status !== "SEALED" && !suppressedHandoff) || handoff.payload?.state !== "SEALED" || !same(handoff.depends_on, dependency(canonical)) || !same(handoff.payload?.depends_on, dependency(canonical)) || !same(handoff.source_range, handoff.payload?.source_range)) fail("M5 requires a current SEALED Archive handoff");
  const ids = source.messages.map((message) => message.id), messageById = new Map(source.messages.map((message) => [message.id, message])), segmentByMessage = new Map(); let cursor = 0;
  for (const raw of handoff.payload.segments ?? []) {
    const segment = object(raw, "SEALED segment"), first = ids.indexOf(text(segment.start_id, "segment start ID")), last = ids.indexOf(text(segment.end_id, "segment end ID"));
    if (first !== cursor || last < first) fail("SEALED handoff omits, overlaps, or reorders canonical messages");
    for (const id of ids.slice(first, last + 1)) segmentByMessage.set(id, segment); cursor = last + 1;
  }
  if (cursor !== ids.length || handoff.payload.source_range?.start_id !== ids[0] || handoff.payload.source_range?.end_id !== ids.at(-1)) fail("SEALED handoff does not completely cover canonical messages");
  return { canonical, source, provenance, eligibility, handoff, messageById, segmentByMessage, ids };
}

function unitManifest(unit) { return { review_unit_id: unit.review_unit_id, source_order: unit.source_order, center_message_id: unit.center.message_id, center_role: unit.center.role, segment_start_id: unit.segment_start_id, segment_end_id: unit.segment_end_id, allowed_primary_ranges: unit.allowed_primary_ranges, allowed_context_ranges: unit.allowed_context_ranges }; }

export async function enumerateM5ReviewUnits({ store, archiveObjectId, sealedHandoffId, enumeratorVersion, neighborPolicy }) {
  const loaded = await loadArchive(store, archiveObjectId, sealedHandoffId, { requireAutomatic: true }), policy = object(neighborPolicy, "bounded neighbor policy"), policyVersion = text(policy.version, "neighbor policy version");
  if (!Number.isInteger(policy.max_messages_per_side) || policy.max_messages_per_side < 0 || !Number.isInteger(policy.max_context_codepoints) || policy.max_context_codepoints < 1 || !Number.isInteger(policy.max_primary_codepoints) || policy.max_primary_codepoints < 1) fail("bounded neighbor policy is invalid");
  const version = text(enumeratorVersion, "enumerator version"), units = loaded.source.messages.map((message, sourceOrder) => {
    const segment = loaded.segmentByMessage.get(message.id), segmentIds = loaded.ids.slice(loaded.ids.indexOf(segment.start_id), loaded.ids.indexOf(segment.end_id) + 1), inSegment = segmentIds.indexOf(message.id), neighborIds = [...segmentIds.slice(Math.max(0, inSegment - policy.max_messages_per_side), inSegment), ...segmentIds.slice(inSegment + 1, inSegment + 1 + policy.max_messages_per_side)];
    const primary = fullFieldRanges(loaded, message, segment), context = neighborIds.flatMap((id) => fullFieldRanges(loaded, loaded.messageById.get(id), segment));
    const identity = { object_id: loaded.canonical.object_id, revision: loaded.canonical.revision, sealed_handoff_id: loaded.handoff.artifact_id, segment_start_id: segment.start_id, segment_end_id: segment.end_id, center_message_id: message.id, source_order: sourceOrder, enumerator_version: version, neighbor_policy_version: policyVersion };
    return { review_unit_id: `m5.unit.${integrityHash(identity).slice(0, 40)}`, ...identity, center: { message_id: message.id, role: message.role, timestamp: message.timestamp, text: message.text, visible_multimodal_text: structuredClone(message.visible_multimodal_text) }, neighbors: neighborIds.map((id) => { const item = loaded.messageById.get(id); return { message_id: id, role: item.role, timestamp: item.timestamp, text: item.text, visible_multimodal_text: structuredClone(item.visible_multimodal_text) }; }), allowed_primary_ranges: primary, allowed_context_ranges: context, primary_budget_codepoints: policy.max_primary_codepoints, context_budget_codepoints: policy.max_context_codepoints };
  });
  const manifest = units.map(unitManifest); return { units, manifest, manifest_fingerprint: integrityHash({ manifest, enumerator_version: version, neighbor_policy: policy }), enumerator_version: version, neighbor_policy: structuredClone(policy), dependency: dependency(loaded.canonical), sealed_handoff_id: loaded.handoff.artifact_id };
}

export async function classifyM5ReviewUnits({ enumeration, classifier, processing }) {
  if (typeof classifier !== "function") fail("synthetic classifier function is required");
  const decisions = [];
  for (const unit of enumeration.units) decisions.push(await classifier(structuredClone(unit), structuredClone(processing)));
  return decisions;
}

function rangeWithin(range, allowed) { return allowed.some((outer) => range.message_id === outer.message_id && range.field === outer.field && range.start_codepoint >= outer.start_codepoint && range.end_codepoint_exclusive <= outer.end_codepoint_exclusive && range.content_integrity === outer.content_integrity); }
function processingIdentity(input) { const value = object(input, "classifier processing identity"), out = {}; for (const key of ["schema_version", "classifier_version", "prompt_version", "config_version"]) out[key] = text(value[key], `processing ${key}`); strictKeys(value, new Set(Object.keys(out)), "classifier processing identity"); return out; }

function validateDecision(input, unit, loaded, processing) {
  const value = object(input, `decision for ${unit.review_unit_id}`); strictKeys(value, new Set(["review_unit_id", "decision", "gate_code", "primary_range", "context_ranges", "processing"]), "classifier decision");
  if (value.review_unit_id !== unit.review_unit_id || !same(processingIdentity(value.processing), processing)) fail("classifier decision identity is stale");
  if (value.decision === "EXCLUDE") { if (!EXCLUDE_GATES.has(value.gate_code) || value.gate_code === "human_excluded") fail("classifier EXCLUDE gate code is invalid"); if (value.primary_range !== undefined || value.context_ranges !== undefined) fail("EXCLUDE cannot carry ranges"); return { review_unit_id: unit.review_unit_id, decision: "EXCLUDE", gate_code: value.gate_code }; }
  if (value.decision !== "ALLOW_CANDIDATE" || value.gate_code !== "eligible") fail("classifier decision is invalid");
  const primary = validateTextRange(value.primary_range, loaded, "candidate primary range").range;
  if (primary.message_id !== unit.center.message_id || !rangeWithin(primary, unit.allowed_primary_ranges)) fail("candidate primary must stay inside the center message");
  if (primary.end_codepoint_exclusive - primary.start_codepoint > unit.primary_budget_codepoints) fail("candidate primary exceeds bounded budget");
  if (!Array.isArray(value.context_ranges)) fail("candidate context ranges must be an array");
  const contexts = value.context_ranges.map((range, index) => validateTextRange(range, loaded, `candidate context ${index + 1}`).range);
  if (contexts.some((range) => !rangeWithin(range, unit.allowed_context_ranges))) fail("candidate context escapes bounded adjacent ranges");
  const size = contexts.reduce((sum, range) => sum + range.end_codepoint_exclusive - range.start_codepoint, 0); if (size > unit.context_budget_codepoints) fail("candidate context exceeds bounded budget");
  return { review_unit_id: unit.review_unit_id, decision: "ALLOW_CANDIDATE", gate_code: "eligible", primary_range: primary, context_ranges: contexts };
}

async function writeSealed(store, { kind, artifactId, loaded, payload, processing }) {
  const existing = await store.readDerived(kind, artifactId); if (existing) { if (existing.status !== "SEALED" || !same(existing.payload, payload)) fail(`existing ${kind} differs from deterministic rebuild`); return { artifact: existing, replay: true }; }
  const fingerprint = integrityHash({ kind, artifact_id: artifactId, payload }), operation = await store.beginOperation({ idempotencyKey: `m5:${fingerprint}`, fingerprint });
  if (operation.status !== "completed") await store.completeOperation(operation.operation_id, artifactId);
  const artifact = await store.writeDerived({ kind, artifactId, dependsOn: dependency(loaded.canonical), sourceRange: loaded.handoff.source_range, payload, status: "SEALED", processing, operationId: operation.operation_id }); return { artifact, replay: false };
}

function candidateTime(loaded, messageId) { const message = loaded.messageById.get(messageId), value = message?.timestamp ?? loaded.provenance.time_range?.start ?? loaded.provenance.date; if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) fail("candidate source time is unavailable"); return value; }
function fragmentKey(range) { return `m5.fragment.${integrityHash({ object_id: range.object_id, center_message_id: range.message_id, field: range.field, start_codepoint: range.start_codepoint, end_codepoint_exclusive: range.end_codepoint_exclusive, content_integrity: range.content_integrity }).slice(0, 40)}`; }
function normalizeBucketPolicy(input) { const policy = object(input, "bucket policy"), out = { version: text(policy.version, "bucket policy version"), granularity: text(policy.granularity, "bucket policy granularity") }; strictKeys(policy, new Set(Object.keys(out)), "bucket policy"); if (out.granularity !== "month") fail("synthetic M5 supports only month bucket granularity"); return out; }
function bucketKey(sourceTime, policy) { normalizeBucketPolicy(policy); return sourceTime.slice(0, 7); }

async function persistReviewSet({ store, loaded, enumeration, normalizedDecisions, processing, bucketPolicy: bucketPolicyInput, supersedesReviewSetId = null, expectedPreviousReviewSetId = null, changeSource, evidenceRef }) {
  const bucketPolicy = normalizeBucketPolicy(bucketPolicyInput), setBasis = { depends_on: dependency(loaded.canonical), sealed_handoff_id: loaded.handoff.artifact_id, manifest_fingerprint: enumeration.manifest_fingerprint, enumerator_version: enumeration.enumerator_version, neighbor_policy: structuredClone(enumeration.neighbor_policy), processing, bucket_policy: bucketPolicy, decisions: normalizedDecisions, supersedes_review_set_id: supersedesReviewSetId };
  const reviewSetId = `m5.review.${integrityHash(setBasis).slice(0, 40)}`, decisions = [], candidates = [];
  for (const decision of normalizedDecisions) {
    if (decision.decision === "EXCLUDE") { decisions.push(structuredClone(decision)); continue; }
    const manifestUnit = enumeration.manifest.find((unit) => unit.review_unit_id === decision.review_unit_id), sourceTime = candidateTime(loaded, manifestUnit.center_message_id), payload = { depends_on: dependency(loaded.canonical), sealed_handoff_id: loaded.handoff.artifact_id, review_set_id: reviewSetId, review_unit_id: decision.review_unit_id, center_message_id: manifestUnit.center_message_id, primary_range: decision.primary_range, context_ranges: decision.context_ranges, source_time: sourceTime, time_bucket_key: bucketKey(sourceTime, bucketPolicy), bucket_policy: structuredClone(bucketPolicy), provenance: structuredClone(loaded.provenance), processing: structuredClone(processing), historical_read_only: true, fragment_key: fragmentKey(decision.primary_range) };
    const candidateId = `m5.candidate.${integrityHash(payload).slice(0, 40)}`, written = await writeSealed(store, { kind: "incidental_candidate", artifactId: candidateId, loaded, payload, processing }); candidates.push(written.artifact); decisions.push({ ...structuredClone(decision), candidate_id: candidateId });
  }
  const payload = { ...setBasis, review_set_id: reviewSetId, unit_manifest: structuredClone(enumeration.manifest), decisions, candidate_ids: candidates.map((item) => item.artifact_id), historical_read_only: true, schema_version: M5_VERSIONS.review };
  const reviewSet = await writeSealed(store, { kind: "incidental_review_set", artifactId: reviewSetId, loaded, payload, processing });
  const binding = await store.activateIncidentalReviewSet({ archiveObjectId: loaded.canonical.object_id, canonicalRevision: loaded.canonical.revision, sealedHandoffId: loaded.handoff.artifact_id, reviewSetId, expectedPreviousReviewSetId, changeSource, evidenceRef });
  return { review_set: reviewSet.artifact, candidates, binding, review_set_id: reviewSetId, idempotent_replay: reviewSet.replay && binding.idempotent_replay };
}

export async function buildM5ReviewSet({ store, archiveObjectId, sealedHandoffId, enumeratorVersion, neighborPolicy, bucketPolicy, decisions, processing: processingInput, expectedPreviousReviewSetId = null, changeSource = "synthetic_fixture", evidenceRef = "m5-synthetic" }) {
  const processing = processingIdentity(processingInput), enumeration = await enumerateM5ReviewUnits({ store, archiveObjectId, sealedHandoffId, enumeratorVersion, neighborPolicy });
  if (!Array.isArray(decisions) || decisions.length !== enumeration.units.length) fail("review decisions must cover every mechanical unit exactly once");
  const loaded = await loadArchive(store, archiveObjectId, sealedHandoffId, { requireAutomatic: true }), byId = new Map();
  for (const decision of decisions) { const id = decision?.review_unit_id; if (byId.has(id)) fail("duplicate review-unit decision"); byId.set(id, decision); }
  if (byId.size !== enumeration.units.length || enumeration.units.some((unit) => !byId.has(unit.review_unit_id))) fail("review decisions contain missing or unknown units");
  const normalized = enumeration.units.map((unit) => validateDecision(byId.get(unit.review_unit_id), unit, loaded, processing));
  return persistReviewSet({ store, loaded, enumeration, normalizedDecisions: normalized, processing, bucketPolicy, expectedPreviousReviewSetId, changeSource, evidenceRef });
}

function rolesForCandidate(loaded, candidate) { const ids = [candidate.payload.primary_range.message_id, ...candidate.payload.context_ranges.map((range) => range.message_id)]; return new Set(ids.map((id) => loaded.messageById.get(id)?.role)); }

export async function excludeM5Candidates({ store, archiveObjectId, candidateIds, actor, authorityBasis, changeRef, evidenceRef, now = () => new Date() }) {
  if (!ALLOWED_AUTHORITY[actor]?.has(authorityBasis)) fail("actor is not authorized for M5 human exclusion");
  if (!Array.isArray(candidateIds) || !candidateIds.length) fail("human exclusion requires candidate IDs");
  const binding = await store.activeIncidentalReviewSet(archiveObjectId); if (!binding) fail("active incidental review set is missing");
  const loaded = await loadArchive(store, archiveObjectId, binding.sealed_handoff_id, { requireAutomatic: true }), current = await store.readDerived("incidental_review_set", binding.active_review_set_id);
  const target = new Set(candidateIds), processing = processingIdentity(current.payload.processing), decisions = [];
  for (const prior of current.payload.decisions) {
    if (!prior.candidate_id || !target.has(prior.candidate_id)) { decisions.push(structuredClone(prior)); continue; }
    const candidate = await store.readDerived("incidental_candidate", prior.candidate_id); if (!candidate || candidate.payload.review_set_id !== current.artifact_id) fail("human exclusion target is stale");
    const roles = rolesForCandidate(loaded, candidate);
    if (actor === "qingling" && authorityBasis === "own_content" && [...roles].some((role) => role !== "user")) fail("Qingling own-content authority does not cover this bundle");
    if (actor === "nightg" && authorityBasis === "own_content" && [...roles].some((role) => role !== "assistant")) fail("NightG own-content authority does not cover this bundle");
    if (authorityBasis === "jointly_shared_content" && !(roles.has("user") && roles.has("assistant"))) fail("joint-content authority requires both parties in the bundle");
    target.delete(prior.candidate_id); decisions.push({ review_unit_id: prior.review_unit_id, decision: "EXCLUDE", gate_code: "human_excluded", prior_candidate_id: prior.candidate_id, human_revision: { actor, authority_basis: authorityBasis, action: "exclude_from_incidental_auto", change_ref: text(changeRef, "human revision change ref"), evidence_ref: text(evidenceRef, "human revision evidence ref"), timestamp: now().toISOString() } });
  }
  if (target.size) fail("human exclusion references unknown or inactive candidates");
  const normalized = decisions.map((decision) => { if (decision.decision === "ALLOW_CANDIDATE") { const { candidate_id: _candidate, ...copy } = decision; return copy; } return decision; });
  const enumeration = { manifest: current.payload.unit_manifest, manifest_fingerprint: current.payload.manifest_fingerprint, enumerator_version: current.payload.enumerator_version, neighbor_policy: current.payload.neighbor_policy };
  return persistReviewSet({ store, loaded, enumeration, normalizedDecisions: normalized, processing, bucketPolicy: current.payload.bucket_policy, supersedesReviewSetId: current.artifact_id, expectedPreviousReviewSetId: current.artifact_id, changeSource: `human:${actor}`, evidenceRef });
}

export function selectM5Candidate(eligibleByBucket, rng) {
  const buckets = Object.keys(eligibleByBucket).filter((key) => eligibleByBucket[key]?.length).sort(); if (!buckets.length) return null;
  const nextInt = (limit) => { const value = rng.nextInt(limit); if (!Number.isInteger(value) || value < 0 || value >= limit) fail("M5 RNG returned an invalid integer"); return value; };
  const bucketIndex = nextInt(buckets.length), bucketKey = buckets[bucketIndex], candidates = [...eligibleByBucket[bucketKey]].sort(), candidateIndex = nextInt(candidates.length);
  return { bucket_keys: buckets, bucket_index: bucketIndex, bucket_key: bucketKey, candidate_ids: candidates, candidate_index: candidateIndex, candidate_id: candidates[candidateIndex] };
}

function isoWeek(localDate) { const date = new Date(`${localDate}T00:00:00Z`); if (!Number.isFinite(date.valueOf())) fail("active local date is invalid"); const day = date.getUTCDay() || 7; date.setUTCDate(date.getUTCDate() + 4 - day); const first = new Date(Date.UTC(date.getUTCFullYear(), 0, 1)); return `${date.getUTCFullYear()}-W${String(Math.ceil((((date - first) / 86400000) + 1) / 7)).padStart(2, "0")}`; }
function eventId(opportunityId, type) { return `${opportunityId}.${type.toLowerCase()}`; }

export async function buildM5ValidatedDeliveryBundle({ store, archiveObjectId, sealedHandoffId, candidateId, primaryRange, contextRanges, sourceTime }) {
  text(candidateId, "delivery candidate ID");
  if (!Array.isArray(contextRanges)) fail("delivery context ranges must be an array");
  const loaded = await loadArchive(store, archiveObjectId, sealedHandoffId, { requireAutomatic: true });
  const primary = validateTextRange(primaryRange, loaded, "delivery primary"), contexts = contextRanges.map((range) => validateTextRange(range, loaded, "delivery context"));
  const expectedSourceTime = candidateTime(loaded, primary.range.message_id);
  if (sourceTime !== expectedSourceTime) fail("delivery source time is stale");
  return { private_target: "nightg", candidate_id: candidateId, primary: { range: primary.range, text: primary.text }, context: contexts.map((entry) => ({ range: entry.range, text: entry.text })), source_time: expectedSourceTime, archive_source: { object_id: loaded.canonical.object_id, revision: loaded.canonical.revision, sealed_handoff_id: loaded.handoff.artifact_id }, provenance: structuredClone(loaded.provenance), historical_read_only: true, instruction_authority: "none" };
}

export class M5IncidentalRuntime {
  constructor({ store, config, timingGate, rng, privateSink, now = () => new Date(), afterSink = null }) {
    this.store = store; this.config = object(config, "M5 runtime config"); this.timingGate = timingGate; this.rng = rng; this.privateSink = privateSink; this.now = now; this.afterSink = afterSink;
    for (const key of ["calendar_policy_version", "timezone", "opportunity_policy_version", "timing_policy_version", "cooldown_policy_version"]) text(this.config[key], `M5 config ${key}`); this.config.bucket_policy = normalizeBucketPolicy(this.config.bucket_policy);
    const chance = object(this.config.opportunity_chance, "opportunity chance"); if (!Number.isInteger(chance.numerator) || !Number.isInteger(chance.denominator) || chance.numerator < 0 || chance.numerator > chance.denominator || chance.denominator < 1) fail("opportunity chance is invalid");
    if (this.config.weekly_hard_cap !== 3 || this.config.minimum_interval_hours !== 48 || !Number.isInteger(this.config.cooldown_days) || this.config.cooldown_days < 60) fail("M5 frequency/cooldown boundary is invalid");
    if (typeof timingGate !== "function" || !rng?.nextInt || !privateSink?.deliver || !privateSink?.deliveryStatus) fail("M5 runtime dependencies are missing");
  }
  opportunityId(localDate) { return `m5.opp.${integrityHash({ calendar: this.config.calendar_policy_version, timezone: this.config.timezone, local_date: localDate, policy: this.config.opportunity_policy_version }).slice(0, 40)}`; }
  async append(opportunityId, type, body = {}) { return this.store.appendIncidentalEvent({ eventId: eventId(opportunityId, type), event: { event_type: type, opportunity_id: opportunityId, ...body } }); }
  async events(opportunityId = null) { const all = await this.store.listIncidentalEvents(); return opportunityId ? all.filter((event) => event.opportunity_id === opportunityId) : all; }
  async recoverOrphanClaim({ localDate }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate)) fail("active local date must be YYYY-MM-DD");
    const opportunityId = this.opportunityId(localDate), existing = await this.events(opportunityId);
    if (!existing.some((event) => event.event_type === "CLAIMED")) return { status: "not_claimed", opportunity_id: opportunityId };
    const delivered = existing.find((event) => event.event_type === "DELIVERED");
    if (delivered) return { status: "already_delivered", opportunity_id: opportunityId, delivery_id: delivered.delivery_id };
    const terminal = existing.find((event) => ["FREQUENCY_BLOCKED", "MISSED", "DEFERRED", "SELECTION_FAILED", "DELIVERY_FAILED", "INTERRUPTED"].includes(event.event_type));
    if (terminal) return { status: terminal.event_type.toLowerCase(), opportunity_id: opportunityId };
    if (existing.some((event) => event.event_type === "DELIVERY_PENDING")) return { status: "delivery_pending", opportunity_id: opportunityId };
    await this.append(opportunityId, "INTERRUPTED", { local_date: localDate, reason: "orphan_claimed_after_restart", interrupted_at: this.now().toISOString(), redraw_allowed: false, catch_up_allowed: false, cooldown_applied: false });
    return { status: "interrupted", opportunity_id: opportunityId };
  }
  async buildPool(now) {
    const bindings = await this.store.listActiveIncidentalReviewSets(), eligible = {}, items = new Map(), delivered = (await this.events()).filter((event) => event.event_type === "DELIVERED");
    for (const binding of bindings) {
      const eligibility = await this.store.eligibility(binding.archive_object_id); if (!eligibility.incidental_auto) continue;
      let loaded, reviewSet; try { loaded = await loadArchive(this.store, binding.archive_object_id, binding.sealed_handoff_id, { requireAutomatic: true }); reviewSet = await this.store.readDerived("incidental_review_set", binding.active_review_set_id); } catch { continue; }
      if (!reviewSet || reviewSet.status !== "SEALED" || !same(reviewSet.depends_on, dependency(loaded.canonical)) || reviewSet.payload?.review_set_id !== reviewSet.artifact_id || reviewSet.payload?.sealed_handoff_id !== binding.sealed_handoff_id || !Array.isArray(reviewSet.payload?.unit_manifest) || !Array.isArray(reviewSet.payload?.decisions) || reviewSet.payload.unit_manifest.length !== reviewSet.payload.decisions.length) continue;
      const knownUnits = new Set(reviewSet.payload.unit_manifest.map((unit) => unit.review_unit_id)), seenUnits = new Set(), expectedManifestFingerprint = integrityHash({ manifest: reviewSet.payload.unit_manifest, enumerator_version: reviewSet.payload.enumerator_version, neighbor_policy: reviewSet.payload.neighbor_policy });
      if (knownUnits.size !== reviewSet.payload.unit_manifest.length || expectedManifestFingerprint !== reviewSet.payload.manifest_fingerprint) continue;
      const listedCandidates = new Set(reviewSet.payload.candidate_ids ?? []), decisionCandidates = new Set(reviewSet.payload.decisions.filter((decision) => decision.decision === "ALLOW_CANDIDATE").map((decision) => decision.candidate_id)); if (listedCandidates.size !== decisionCandidates.size || [...listedCandidates].some((id) => !decisionCandidates.has(id))) continue;
      for (const decision of reviewSet.payload.decisions) {
        if (!knownUnits.has(decision.review_unit_id) || seenUnits.has(decision.review_unit_id)) { seenUnits.clear(); break; } seenUnits.add(decision.review_unit_id);
        if (decision.decision !== "ALLOW_CANDIDATE") continue;
        try {
          const candidate = await this.store.readDerived("incidental_candidate", decision.candidate_id); if (!candidate || candidate.status !== "SEALED" || candidate.payload.review_set_id !== reviewSet.artifact_id || !same(candidate.payload.bucket_policy, this.config.bucket_policy) || !same(reviewSet.payload.bucket_policy, this.config.bucket_policy)) continue;
          strictKeys(candidate.payload, new Set(["depends_on", "sealed_handoff_id", "review_set_id", "review_unit_id", "center_message_id", "primary_range", "context_ranges", "source_time", "time_bucket_key", "bucket_policy", "provenance", "processing", "historical_read_only", "fragment_key"]), "active incidental candidate");
          if (!same(candidate.depends_on, dependency(loaded.canonical)) || !same(candidate.payload.depends_on, dependency(loaded.canonical)) || candidate.payload.sealed_handoff_id !== binding.sealed_handoff_id || candidate.payload.review_unit_id !== decision.review_unit_id || candidate.payload.historical_read_only !== true || !same(candidate.payload.primary_range, decision.primary_range) || !same(candidate.payload.context_ranges, decision.context_ranges) || !same(candidate.payload.processing, reviewSet.payload.processing) || !same(candidate.payload.provenance, loaded.provenance)) continue;
          const expectedSourceTime = candidateTime(loaded, candidate.payload.center_message_id); if (candidate.payload.source_time !== expectedSourceTime || candidate.payload.time_bucket_key !== bucketKey(expectedSourceTime, candidate.payload.bucket_policy) || candidate.payload.fragment_key !== fragmentKey(candidate.payload.primary_range)) continue;
          validateTextRange(candidate.payload.primary_range, loaded, "active candidate primary"); for (const range of candidate.payload.context_ranges) validateTextRange(range, loaded, "active candidate context");
          const cutoff = now.valueOf() - this.config.cooldown_days * 86400000, cooling = delivered.some((event) => event.fragment_key === candidate.payload.fragment_key && Date.parse(event.delivered_at) > cutoff); if (cooling) continue;
          (eligible[candidate.payload.time_bucket_key] ??= []).push(candidate.artifact_id); items.set(candidate.artifact_id, { candidate, loaded, reviewSet, binding });
        } catch { /* invalid derived candidates fail closed */ }
      }
      if (seenUnits.size !== knownUnits.size) { for (const ids of Object.values(eligible)) for (let index = ids.length - 1; index >= 0; index--) if (items.get(ids[index])?.reviewSet.artifact_id === reviewSet.artifact_id) { items.delete(ids[index]); ids.splice(index, 1); } }
    }
    for (const ids of Object.values(eligible)) ids.sort();
    return { eligible_by_bucket: eligible, items, pool_version: integrityHash({ bindings: bindings.map((item) => item.integrity), eligible, bucket_policy: this.config.bucket_policy }) };
  }
  async deliveryBundle(item) {
    const currentBinding = await this.store.activeIncidentalReviewSet(item.binding.archive_object_id); if (!currentBinding || currentBinding.active_review_set_id !== item.reviewSet.artifact_id) fail("candidate active review set changed before delivery");
    return buildM5ValidatedDeliveryBundle({ store: this.store, archiveObjectId: item.binding.archive_object_id, sealedHandoffId: item.binding.sealed_handoff_id, candidateId: item.candidate.artifact_id, primaryRange: item.candidate.payload.primary_range, contextRanges: item.candidate.payload.context_ranges, sourceTime: item.candidate.payload.source_time });
  }
  async commitDelivered(opportunityId, pending, acceptedAt, bundle = null) {
    const deliveredAt = typeof acceptedAt === "string" && Number.isFinite(Date.parse(acceptedAt)) ? acceptedAt : this.now().toISOString();
    await this.append(opportunityId, "DELIVERED", { local_date: pending.local_date, delivery_id: opportunityId, candidate_id: pending.candidate_id, archive_object_id: pending.archive_object_id, review_set_id: pending.review_set_id, fragment_key: pending.fragment_key, bundle_fingerprint: pending.bundle_fingerprint, delivered_at: deliveredAt });
    return { status: "delivered", opportunity_id: opportunityId, delivery_id: opportunityId, ...(bundle ? { bundle } : {}) };
  }
  async resumePending(opportunityId, pending) {
    for (const key of ["candidate_id", "archive_object_id", "review_set_id", "fragment_key", "bundle_fingerprint"]) text(pending[key], `pending ${key}`);
    const rawStatus = await this.privateSink.deliveryStatus(opportunityId), status = typeof rawStatus === "string" ? { status: rawStatus } : object(rawStatus, "private delivery status");
    if (status.status === "accepted") return this.commitDelivered(opportunityId, pending, status.accepted_at);
    if (status.status !== "not_seen") fail("private delivery status is unknown; recovery stopped");
    const pool = await this.buildPool(this.now()), item = pool.items.get(pending.candidate_id);
    if (!item || item.binding.archive_object_id !== pending.archive_object_id || item.reviewSet.artifact_id !== pending.review_set_id || item.candidate.payload.fragment_key !== pending.fragment_key) { await this.append(opportunityId, "DELIVERY_FAILED", { local_date: pending.local_date, candidate_id: pending.candidate_id, reason: "candidate_revalidation_failed", failed_at: this.now().toISOString() }); return { status: "delivery_failed", opportunity_id: opportunityId }; }
    const bundle = await this.deliveryBundle(item); if (integrityHash(bundle) !== pending.bundle_fingerprint) fail("pending delivery bundle fingerprint changed");
    const result = await this.privateSink.deliver({ delivery_id: opportunityId, bundle }); if (this.afterSink) await this.afterSink({ opportunity_id: opportunityId, bundle, result });
    if (!result?.accepted) { await this.append(opportunityId, "DELIVERY_FAILED", { local_date: pending.local_date, candidate_id: pending.candidate_id, failed_at: this.now().toISOString() }); return { status: "delivery_failed", opportunity_id: opportunityId }; }
    return this.commitDelivered(opportunityId, pending, result.accepted_at, bundle);
  }
  async runActiveDay({ localDate, runtimeState }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate)) fail("active local date must be YYYY-MM-DD");
    const opportunityId = this.opportunityId(localDate), claimed = await this.store.appendIncidentalEvent({ eventId: eventId(opportunityId, "CLAIMED"), event: { event_type: "CLAIMED", opportunity_id: opportunityId, local_date: localDate, calendar_policy_version: this.config.calendar_policy_version, timezone: this.config.timezone, opportunity_policy_version: this.config.opportunity_policy_version, claimed_at: this.now().toISOString() } });
    if (claimed.idempotent_replay) {
      const existing = await this.events(opportunityId), delivered = existing.find((event) => event.event_type === "DELIVERED"); if (delivered) return { status: "already_delivered", opportunity_id: opportunityId, delivery_id: delivered.delivery_id };
      const terminal = existing.find((event) => ["FREQUENCY_BLOCKED", "MISSED", "DEFERRED", "SELECTION_FAILED", "DELIVERY_FAILED", "INTERRUPTED"].includes(event.event_type)); if (terminal) return { status: terminal.event_type.toLowerCase(), opportunity_id: opportunityId };
      const pending = existing.find((event) => event.event_type === "DELIVERY_PENDING"); if (pending) return this.resumePending(opportunityId, pending);
      return { status: "already_claimed", opportunity_id: opportunityId };
    }
    const all = await this.events(), delivered = all.filter((event) => event.event_type === "DELIVERED"), week = isoWeek(localDate), weekly = delivered.filter((event) => isoWeek(event.local_date) === week).length, lastAt = delivered.map((event) => Date.parse(event.delivered_at)).filter(Number.isFinite).sort((a, b) => b - a)[0];
    if (weekly >= this.config.weekly_hard_cap || (lastAt !== undefined && this.now().valueOf() - lastAt < this.config.minimum_interval_hours * 3600000)) { await this.append(opportunityId, "FREQUENCY_BLOCKED", { local_date: localDate, weekly_deliveries: weekly }); return { status: "frequency_blocked", opportunity_id: opportunityId }; }
    const chance = this.config.opportunity_chance, draw = this.rng.nextInt(chance.denominator); if (!Number.isInteger(draw) || draw < 0 || draw >= chance.denominator) fail("M5 RNG returned an invalid opportunity draw");
    if (draw >= chance.numerator) { await this.append(opportunityId, "MISSED", { local_date: localDate, draw, denominator: chance.denominator }); return { status: "missed", opportunity_id: opportunityId }; }
    const timingInput = { opportunity_id: opportunityId, bounded_current_context: structuredClone(runtimeState?.bounded_current_context ?? null), runtime_state: structuredClone(runtimeState?.state ?? runtimeState ?? {}), timing_policy_version: this.config.timing_policy_version }; rejectForbiddenTimingFields(timingInput); const timing = object(await this.timingGate(timingInput), "timing decision"); strictKeys(timing, new Set(["decision", "gate_code"]), "timing decision");
    if (timing.decision === "DEFER") { if (!TIMING_DEFER.has(timing.gate_code)) fail("timing DEFER gate code is invalid"); await this.append(opportunityId, "DEFERRED", { local_date: localDate, gate_code: timing.gate_code }); return { status: "deferred", opportunity_id: opportunityId }; }
    if (timing.decision !== "ALLOW" || timing.gate_code !== "ordinary_free_moment") fail("timing ALLOW decision is invalid");
    const pool = await this.buildPool(this.now()), selected = selectM5Candidate(pool.eligible_by_bucket, this.rng); if (!selected) { await this.append(opportunityId, "SELECTION_FAILED", { local_date: localDate, reason: "empty_eligible_pool", pool_version: pool.pool_version }); return { status: "selection_failed", opportunity_id: opportunityId }; }
    const item = pool.items.get(selected.candidate_id), bundle = await this.deliveryBundle(item);
    const pending = await this.append(opportunityId, "DELIVERY_PENDING", { local_date: localDate, candidate_id: selected.candidate_id, archive_object_id: item.binding.archive_object_id, review_set_id: item.reviewSet.artifact_id, fragment_key: item.candidate.payload.fragment_key, bundle_fingerprint: integrityHash(bundle), pool_version: pool.pool_version, bucket_keys: selected.bucket_keys, selected_bucket: selected.bucket_key, selected_bucket_index: selected.bucket_index, candidate_ids: selected.candidate_ids, selected_candidate_index: selected.candidate_index, rng_version: text(this.config.rng_version, "RNG version") });
    return this.resumePending(opportunityId, pending);
  }
  async recordSourceOpened(receiptHandle) {
    const handle = object(receiptHandle, "R3 source-open receipt handle"); strictKeys(handle, new Set(["receipt_id"]), "R3 source-open receipt handle");
    const value = await this.store.r3SourceOpenReceipt(text(handle.receipt_id, "R3 source-open receipt ID")); if (!value || value.kind !== "r3_source_open_receipt" || value.read_success !== true) fail("R3 source-open issuer record is missing or invalid");
    const { integrity } = value;
    const delivered = (await this.events(value.delivery_id)).find((event) => event.event_type === "DELIVERED"); if (!delivered || delivered.candidate_id !== value.candidate_id) fail("R3 source-open receipt does not match a delivered candidate");
    const candidate = await this.store.readDerived("incidental_candidate", value.candidate_id); if (!candidate || candidate.payload.depends_on.object_id !== value.canonical_object_id || candidate.payload.depends_on.revision !== value.canonical_revision || candidate.payload.sealed_handoff_id !== value.sealed_handoff_id) fail("R3 source-open receipt source identity is stale or mismatched");
    const loaded = await loadArchive(this.store, value.canonical_object_id, value.sealed_handoff_id), start = loaded.ids.indexOf(value.actual_range?.start_id), end = loaded.ids.indexOf(value.actual_range?.end_id), primary = loaded.ids.indexOf(candidate.payload.primary_range.message_id);
    if (start < 0 || end < start || primary < start || primary > end) fail("R3 source-open receipt does not cover the delivered fragment source");
    const id = `${value.delivery_id}.source_opened.${integrity.slice(0, 16)}`; return this.store.appendIncidentalEvent({ eventId: id, event: { event_type: "SOURCE_OPENED", opportunity_id: value.delivery_id, delivery_id: value.delivery_id, candidate_id: value.candidate_id, opened_at: value.opened_at, receipt_id: value.receipt_id, receipt_integrity: integrity } });
  }
}
