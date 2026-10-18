import { integrityHash, validateDiaryDateScope, validateProvenance } from "./contracts.mjs";
import { normalizeAliasConfig, normalizeMechanicalText, validateHistoryTrigger } from "./m3-locator.mjs";

export const M4_VERSIONS = Object.freeze({ schema: "m4-diary-v1", search: "m4-diary-search-v1", cursor: "m4-diary-cursor-v1" });
const ATTRIBUTIONS = new Set(["self_contained", "single_anchor", "multi_anchor", "diary_overall", "unclear"]);
const POLICY_AUTHORITIES = new Set(["mechanical_rule", "nightg", "qingling", "confirmed_boundary"]);
const fail = (message) => { throw new Error(message); };
const object = (value, label) => value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`);
const requiredText = (value, label) => typeof value === "string" && value.trim() ? value : fail(`${label} is required`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const encode = (value) => Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
const token = (body) => encode({ version: M4_VERSIONS.cursor, ...body, checksum: integrityHash({ version: M4_VERSIONS.cursor, ...body }) });
function untoken(raw) { try { const parsed = JSON.parse(Buffer.from(requiredText(raw, "M4 cursor"), "base64url").toString("utf8")); const { checksum, ...body } = parsed; if (body.version !== M4_VERSIONS.cursor || checksum !== integrityHash(body)) fail("M4 cursor integrity failed"); return body; } catch (error) { if (error.message?.startsWith("M4 cursor")) throw error; fail("M4 cursor is invalid"); } }

export function diaryRange(diaryObjectId, revision, startCodepoint, endCodepointExclusive) {
  return { diary_object_id: requiredText(diaryObjectId, "diary object ID"), revision, start_codepoint: startCodepoint, end_codepoint_exclusive: endCodepointExclusive };
}

function validateRange(range, canonical, label = "diary range") {
  const value = object(range, label), chars = Array.from(canonical.payload.content);
  if (value.diary_object_id !== canonical.object_id || value.revision !== canonical.revision) fail(`${label} dependency is stale`);
  if (!Number.isInteger(value.start_codepoint) || !Number.isInteger(value.end_codepoint_exclusive) || value.start_codepoint < 0 || value.end_codepoint_exclusive <= value.start_codepoint || value.end_codepoint_exclusive > chars.length) fail(`${label} bounds are invalid`);
  return { range: structuredClone(value), text: chars.slice(value.start_codepoint, value.end_codepoint_exclusive).join("") };
}

function validateLabels(labels, label) {
  if (!Array.isArray(labels) || !labels.length || labels.some((value) => typeof value !== "string" || !value.trim() || [...value].length > 64)) fail(`${label} requires thin navigation labels`);
  return [...labels];
}

async function loadCanonicalDiary(store, diaryObjectId) {
  const id = requiredText(diaryObjectId, "diary object ID"), canonical = await store.readCanonical(id);
  if (!canonical || await store.canonicalKind(id) !== "public_diary") fail("current public diary is missing or deleted");
  if (typeof canonical.payload?.content !== "string") fail("M4 public diary content must be a string");
  const provenance = validateProvenance(canonical.payload?.provenance);
  if (provenance.source_type !== "public_diary") fail("M4 requires public_diary provenance");
  return { canonical, provenance };
}

async function writeSealed(store, { kind, artifactId, dependency, sourceRange, payload, processing }) {
  const existing = await store.readDerived(kind, artifactId);
  if (existing) { if (existing.status !== "SEALED" || !same(existing.payload, payload)) fail(`existing ${kind} differs from deterministic rebuild`); return { artifact: existing, replay: true }; }
  const fingerprint = integrityHash({ kind, artifact_id: artifactId, payload });
  const operation = await store.beginOperation({ idempotencyKey: `m4:${fingerprint}`, fingerprint });
  if (operation.status !== "completed") await store.completeOperation(operation.operation_id, artifactId);
  const artifact = await store.writeDerived({ kind, artifactId, dependsOn: dependency, sourceRange, payload, status: "SEALED", processing, operationId: operation.operation_id });
  return { artifact, replay: false };
}

export function parentDiaryLocatorId(diaryObjectId, revision) { return `m4.parent.${integrityHash({ diary_object_id: diaryObjectId, revision, schema: M4_VERSIONS.schema }).slice(0, 32)}`; }

export async function buildM4ParentLocator({ store, diaryObjectId, navigationLabels }) {
  const { canonical, provenance } = await loadCanonicalDiary(store, diaryObjectId), dependency = { object_id: canonical.object_id, revision: canonical.revision };
  const fullRange = diaryRange(canonical.object_id, canonical.revision, 0, Array.from(canonical.payload.content).length);
  const payload = { locator_scope: "parent", diary_object_id: canonical.object_id, span_id: null, depends_on: dependency, source_range: fullRange, navigation: validateLabels(navigationLabels, "parent locator"), provenance, historical_read_only: true, schema_version: M4_VERSIONS.schema };
  const artifactId = parentDiaryLocatorId(canonical.object_id, canonical.revision);
  return writeSealed(store, { kind: "diary_locator", artifactId, dependency, sourceRange: fullRange, payload, processing: { schema_version: M4_VERSIONS.schema, generator: "mechanical-parent" } });
}

function validatePolicySnapshot(input, canonical) {
  const snapshot = object(input ?? { version: "surface-policy-empty-v1", policies: [] }, "surface policy snapshot"), version = requiredText(snapshot.version, "surface policy version");
  if (!Array.isArray(snapshot.policies)) fail("surface policies must be an array");
  const policies = snapshot.policies.map((inputPolicy, index) => {
    const policy = object(inputPolicy, `surface policy ${index + 1}`), authority = object(policy.authority, `surface policy ${index + 1} authority`);
    if (policy.policy !== "no_auto_surface") fail("unknown surface policy");
    if (!POLICY_AUTHORITIES.has(authority.kind)) fail("surface policy authority is not allowed");
    return { range: validateRange(policy.range, canonical, `surface policy ${index + 1} range`).range, policy: policy.policy, authority: { kind: authority.kind, source_ref: requiredText(authority.source_ref, "policy source ref"), evidence_ref: requiredText(authority.evidence_ref, "policy evidence ref") } };
  });
  return { version, policies };
}

function validateSegmentationPlan(input, canonical) {
  const plan = object(input, "segmentation plan"), generator = object(plan.generator, "segmentation generator");
  if (!new Set(["synthetic_fixture", "real_diary_two_step_v1", "real_diary_dual_review_v1", "real_diary_manual_resolution_v1", "real_diary_final_projection_v1"]).has(generator.kind)) fail("M4 segmentation generator kind is invalid");
  for (const field of ["version", "config_version"]) requiredText(generator[field], `generator ${field}`);
  if (generator.kind === "synthetic_fixture") requiredText(generator.prompt_version, "generator prompt_version");
  let units = null;
  if (new Set(["real_diary_two_step_v1", "real_diary_dual_review_v1", "real_diary_manual_resolution_v1", "real_diary_final_projection_v1"]).has(generator.kind)) {
    const dual = generator.kind === "real_diary_dual_review_v1";
    const manual = generator.kind === "real_diary_manual_resolution_v1";
    const projection = generator.kind === "real_diary_final_projection_v1";
    if (projection) {
      if (generator.projection_rule !== "canonical_first_level_unit_union_v1" || !Array.isArray(generator.source_evidence_bindings) || !generator.source_evidence_bindings.length) fail("Diary projection requires accepted source evidence bindings");
      const available = new Set();
      for (const [index, inputBinding] of generator.source_evidence_bindings.entries()) {
        const binding = object(inputBinding, `projection evidence binding ${index + 1}`);
        for (const field of ["source_evidence_kind", "source_evidence_hash", "source_review_hash", "source_batch_id", "source_final_status", "evidence_ref"]) requiredText(binding[field], `projection evidence binding ${index + 1} ${field}`);
        for (const field of ["source_evidence_hash", "source_review_hash"]) if (!/^[a-f0-9]{64}$/.test(binding[field])) fail(`projection evidence binding ${index + 1} ${field} must be a SHA-256 hash`);
        if (!new Set(["PASS", "MANUAL_RESOLVED"]).has(binding.source_final_status) || !Array.isArray(binding.source_first_level_unit_ids) || !binding.source_first_level_unit_ids.length) fail("Diary projection source is not an accepted final");
        binding.source_first_level_unit_ids.forEach((id) => available.add(id));
      }
      if (!Array.isArray(generator.first_level_unit_ids) || !generator.first_level_unit_ids.length || generator.first_level_unit_ids.some((id) => !available.has(id))) fail("Diary projection units are outside source evidence");
    }
    for (const field of projection ? [] : manual ? ["batch_id", "canonical_input_fingerprint"] : dual ? ["primary_model", "segmentation_prompt_version", "batch_id", "canonical_input_fingerprint", "primary_output_hash", "review_rules_hash"] : ["primary_model", "reviewer_model", "segmentation_prompt_version", "review_prompt_version", "batch_id", "canonical_input_fingerprint", "primary_output_hash", "review_output_hash"]) requiredText(generator[field], `generator ${field}`);
    for (const field of projection ? [] : manual ? ["canonical_input_fingerprint"] : dual ? ["canonical_input_fingerprint", "primary_output_hash", "review_rules_hash"] : ["canonical_input_fingerprint", "primary_output_hash", "review_output_hash"]) if (!/^[a-f0-9]{64}$/.test(generator[field])) fail(`generator ${field} must be a SHA-256 hash`);
    if (dual) {
      const reviewers = object(generator.reviewers, "dual-review diary reviewers");
      for (const role of ["glm", "grok"]) {
        const reviewer = object(reviewers[role], `dual-review diary ${role}`);
        for (const field of ["model", "prompt_version", "raw_output_hash"]) requiredText(reviewer[field], `dual-review diary ${role} ${field}`);
        if (!/^[a-f0-9]{64}$/.test(reviewer.raw_output_hash)) fail(`dual-review diary ${role} raw_output_hash must be a SHA-256 hash`);
        if (reviewer.normalized_status !== "PASS") fail("dual-review diary evidence is not final DUAL_PASS");
      }
      if (generator.consensus_status !== "DUAL_PASS" || generator.final_status !== "PASS" || generator.navigation_labels_source !== "glm") fail("dual-review diary evidence is not final DUAL_PASS");
    }
    if (manual) {
      const source = object(generator.source_evidence, "manual diary source evidence"), resolution = object(generator.resolution, "manual diary resolution");
      if (source.schema_version !== "real-diary-manual-source-evidence-v1") fail("manual diary source evidence schema is invalid");
      for (const field of ["source_artifact_hash", "canonical_input_fingerprint", "review_rules_hash"]) { requiredText(source[field], `manual diary source ${field}`); if (!/^[a-f0-9]{64}$/.test(source[field])) fail(`manual diary source ${field} must be a SHA-256 hash`); }
      if (source.canonical_input_fingerprint !== generator.canonical_input_fingerprint) fail("manual diary source fingerprint differs from generator");
      if (resolution.schema_version !== "real-diary-manual-resolution-v1") fail("manual diary resolution schema is invalid");
      for (const field of ["resolution_id", "decision_authority", "prepared_by", "resolution_hash"]) requiredText(resolution[field], `manual diary resolution ${field}`);
      if (!/^[a-f0-9]{64}$/.test(resolution.resolution_hash)) fail("manual diary resolution hash must be a SHA-256 hash");
      if (!Number.isInteger(resolution.decision_count) || resolution.decision_count < 1) fail("manual diary resolution decision_count is invalid");
      const bindings = object(resolution.source_bindings, "manual diary source bindings");
      for (const field of ["source_artifact_hash", "primary_normalized_hash", "glm_normalized_hash", "grok_normalized_hash"]) { requiredText(bindings[field], `manual diary binding ${field}`); if (!/^[a-f0-9]{64}$/.test(bindings[field])) fail(`manual diary binding ${field} must be a SHA-256 hash`); }
      if (bindings.source_artifact_hash !== source.source_artifact_hash) fail("manual diary source artifact binding differs from source evidence");
      if (generator.final_status !== "MANUAL_RESOLVED" || generator.navigation_labels_source !== "glm") fail("manual diary evidence is not final MANUAL_RESOLVED");
    } else if (!projection && generator.final_status !== "PASS") fail("real diary evidence is not final");
    if (!Array.isArray(generator.first_level_unit_ids) || !generator.first_level_unit_ids.length || generator.first_level_unit_ids.some((id) => typeof id !== "string" || !id.trim())) fail("real diary evidence requires first-level unit identities");
    const expectedUnitIds = canonical.payload?.metadata?.diary_first_level_unit_ids;
    if (!Array.isArray(expectedUnitIds) || !expectedUnitIds.length || !same([...expectedUnitIds].sort(), [...new Set(generator.first_level_unit_ids)].sort())) fail("real diary plan does not cover the canonical first-level unit set");
    if (!Array.isArray(plan.first_level_units) || plan.first_level_units.length !== generator.first_level_unit_ids.length) fail("real diary plan requires the complete first-level unit set");
    units = new Map(plan.first_level_units.map((inputUnit, index) => {
      const unit = object(inputUnit, `first-level unit ${index + 1}`), unitId = requiredText(unit.unit_id, `first-level unit ${index + 1} ID`);
      const range = validateRange(unit.source_range, canonical, `first-level unit ${index + 1} range`).range;
      const dateScope = validateDiaryDateScope(unit.date_scope, `first-level unit ${index + 1} date_scope`);
      return [unitId, { unit_id: unitId, source_range: range, date_scope: dateScope }];
    }));
    if (units.size !== plan.first_level_units.length || !same([...units.keys()].sort(), [...new Set(generator.first_level_unit_ids)].sort())) fail("real diary unit identities do not match evidence");
    const orderedUnits = [...units.values()].sort((a, b) => a.source_range.start_codepoint - b.source_range.start_codepoint);
    for (let index = 1; index < orderedUnits.length; index++) if (orderedUnits[index].source_range.start_codepoint < orderedUnits[index - 1].source_range.end_codepoint_exclusive) fail("first-level diary units overlap");
    if (plan.coverage_review?.meaning_changing_residuals !== "covered") fail("real diary plan lacks meaning-changing residual coverage evidence");
  }
  if (!Array.isArray(plan.spans)) fail("segmentation spans must be an array");
  const spans = plan.spans.map((inputSpan, index) => {
    const span = object(inputSpan, `span ${index + 1}`), primary = validateRange(span.primary_range, canonical, `span ${index + 1} primary range`).range;
    if (typeof span.standalone_coherent !== "boolean" || !ATTRIBUTIONS.has(span.attribution_scope)) fail(`span ${index + 1} attribution contract is invalid`);
    if (!Array.isArray(span.attribution_anchors) || span.attribution_anchors.some((anchor) => typeof anchor !== "string" || !anchor.trim())) fail(`span ${index + 1} attribution anchors are invalid`);
    if (span.attribution_scope === "single_anchor" && span.attribution_anchors.length !== 1) fail("single_anchor requires exactly one anchor");
    if (span.attribution_scope === "multi_anchor" && span.attribution_anchors.length < 2) fail("multi_anchor requires at least two anchors");
    if (typeof span.context_required !== "boolean") fail(`span ${index + 1} context_required must be boolean`);
    const contextState = span.context_required ? span.context_state : "not_required", ranges = span.required_context_ranges ?? [];
    if (!Array.isArray(ranges)) fail(`span ${index + 1} context ranges must be an array`);
    if (span.context_required && contextState === "resolved" && !ranges.length) fail("resolved context requires exact ranges");
    if (span.context_required && contextState === "unresolved" && ranges.length) fail("unresolved context cannot contain ranges");
    if (span.context_required && !["resolved", "unresolved"].includes(contextState)) fail("required context state is invalid");
    if (!span.context_required && ranges.length) fail("context-free span cannot contain context ranges");
    const contexts = ranges.map((range, rangeIndex) => validateRange(range, canonical, `span ${index + 1} context ${rangeIndex + 1}`).range);
    if (!units) return { primary_range: primary, navigation_labels: validateLabels(span.navigation_labels, `span ${index + 1}`), standalone_coherent: span.standalone_coherent, attribution_scope: span.attribution_scope, attribution_anchors: [...span.attribution_anchors], context_required: span.context_required, context_state: contextState, required_context_ranges: contexts };
    const unitId = requiredText(span.source_unit_id, `span ${index + 1} source unit ID`), unit = units.get(unitId);
    if (!unit) fail(`span ${index + 1} source unit is unknown`);
    const insideUnit = (range) => range.start_codepoint >= unit.source_range.start_codepoint && range.end_codepoint_exclusive <= unit.source_range.end_codepoint_exclusive;
    if (!insideUnit(primary) || contexts.some((range) => !insideUnit(range))) fail(`span ${index + 1} crosses its first-level unit`);
    const dateScope = validateDiaryDateScope(span.date_scope, `span ${index + 1} date_scope`);
    if (!same(dateScope, unit.date_scope)) fail(`span ${index + 1} date_scope differs from its first-level unit`);
    return { source_unit_id: unitId, date_scope: dateScope, primary_range: primary, navigation_labels: validateLabels(span.navigation_labels, `span ${index + 1}`), standalone_coherent: span.standalone_coherent, attribution_scope: span.attribution_scope, attribution_anchors: [...span.attribution_anchors], context_required: span.context_required, context_state: contextState, required_context_ranges: contexts };
  }).sort((a, b) => a.primary_range.start_codepoint - b.primary_range.start_codepoint || a.primary_range.end_codepoint_exclusive - b.primary_range.end_codepoint_exclusive);
  for (let index = 1; index < spans.length; index++) if (spans[index].primary_range.start_codepoint < spans[index - 1].primary_range.end_codepoint_exclusive) fail("primary diary spans overlap");
  return { generator: structuredClone(generator), ...(units ? { first_level_units: [...units.values()], coverage_review: structuredClone(plan.coverage_review) } : {}), spans };
}

export async function buildM4Segmentation({ store, diaryObjectId, segmentationPlan, surfacePolicySnapshot, parentNavigationLabels, expectedPreviousSetId = null, changeSource = "synthetic_fixture", evidenceRef = "synthetic-m4" }) {
  const parent = await buildM4ParentLocator({ store, diaryObjectId, navigationLabels: parentNavigationLabels });
  const { canonical, provenance } = await loadCanonicalDiary(store, diaryObjectId), dependency = { object_id: canonical.object_id, revision: canonical.revision };
  const plan = validateSegmentationPlan(segmentationPlan, canonical), policy = validatePolicySnapshot(surfacePolicySnapshot, canonical);
  const segmentationSetId = `m4.set.${integrityHash({ dependency, plan, policy, schema: M4_VERSIONS.schema }).slice(0, 32)}`;
  const processing = { schema_version: M4_VERSIONS.schema, generator: plan.generator, policy_version: policy.version };
  const spanArtifacts = [];
  for (let index = 0; index < plan.spans.length; index++) {
    const span = plan.spans[index], spanId = `m4.span.${integrityHash({ segmentation_set_id: segmentationSetId, index, span }).slice(0, 32)}`;
    const dateScope = span.date_scope ?? (provenance.date ? { kind: "single_date", start: provenance.date, end: provenance.date, basis: "body_and_filename" } : null);
    const payload = { diary_object_id: canonical.object_id, span_id: spanId, segmentation_set_id: segmentationSetId, depends_on: dependency, source_range: span.primary_range, date: dateScope?.kind === "single_date" ? dateScope.start : null, date_range: dateScope?.kind === "source_date_range" ? { start: dateScope.start, end: dateScope.end } : null, date_precision: dateScope?.kind === "source_date_range" ? "source_heading_range" : "source_date", date_scope: dateScope, ...span, provenance, historical_read_only: true, schema_version: M4_VERSIONS.schema };
    spanArtifacts.push((await writeSealed(store, { kind: "diary_span", artifactId: spanId, dependency, sourceRange: span.primary_range, payload, processing })).artifact);
  }
  const navigation = spanArtifacts.map((artifact, sourceOrder) => { const span = artifact.payload; const body = { locator_id: `m4.spanloc.${integrityHash({ span_id: span.span_id, set: segmentationSetId }).slice(0, 32)}`, span_id: span.span_id, source_order: sourceOrder, primary_range: span.primary_range, date_scope: span.date_scope, navigation_labels: span.navigation_labels, standalone_coherent: span.standalone_coherent, attribution_scope: span.attribution_scope, attribution_anchors: span.attribution_anchors, context_required: span.context_required, context_state: span.context_state, required_context_ranges: span.required_context_ranges, historical_read_only: true }; return { ...body, integrity: integrityHash(body) }; });
  const indexPayload = { locator_scope: "span_index", diary_object_id: canonical.object_id, span_id: null, segmentation_set_id: segmentationSetId, depends_on: dependency, source_range: diaryRange(canonical.object_id, canonical.revision, 0, Array.from(canonical.payload.content).length), navigation, span_artifact_ids: spanArtifacts.map((artifact) => artifact.artifact_id), surface_policy_snapshot: policy, provenance, historical_read_only: true, schema_version: M4_VERSIONS.schema };
  indexPayload.index_fingerprint = integrityHash(indexPayload);
  const locatorId = `m4.index.${indexPayload.index_fingerprint.slice(0, 32)}`;
  const index = await writeSealed(store, { kind: "diary_locator", artifactId: locatorId, dependency, sourceRange: indexPayload.source_range, payload: indexPayload, processing });
  const binding = await store.activateDiarySegmentation({ diaryObjectId: canonical.object_id, canonicalRevision: canonical.revision, segmentationSetId, spanIndexLocatorId: locatorId, expectedPreviousSetId, changeSource, evidenceRef });
  return { parent: parent.artifact, spans: spanArtifacts, index: index.artifact, binding, segmentation_set_id: segmentationSetId, idempotent_replay: parent.replay && index.replay && binding.idempotent_replay };
}

function grams(value, size = 2) { const chars = [...value], out = new Set(); if (chars.length < size) return new Set(chars); for (let index = 0; index <= chars.length - size; index++) out.add(chars.slice(index, index + size).join("")); return out; }
function lexicalMatch(query, values, aliases, { canonical = false } = {}) {
  const q = normalizeMechanicalText(query); if (!q) return null; const normalized = values.map(normalizeMechanicalText).filter(Boolean), reasons = new Set(); let score = 0;
  if (normalized.includes(q)) { reasons.add(canonical ? "canonical_exact" : "exact_label"); score += 500; }
  else if (normalized.some((value) => value.includes(q) || (!canonical && q.includes(value)))) { reasons.add(canonical ? "canonical_substring" : "substring_match"); score += 250; }
  for (const alias of aliases.entries) if (q.includes(normalizeMechanicalText(alias.alias)) && normalized.some((value) => value.includes(normalizeMechanicalText(alias.canonical_token)))) { reasons.add("alias_match"); score += 400; }
  if (!reasons.size) { const qg = grams(q); let overlap = 0; for (const value of normalized) { let current = 0; for (const gram of qg) if (grams(value).has(gram)) current++; overlap = Math.max(overlap, current); } if (overlap) { reasons.add(canonical ? "canonical_ngram" : "ngram_match"); score += 100 + overlap; } }
  return reasons.size ? { score, reasons: [...reasons].sort() } : null;
}
function intersects(a, b) { return a.start_codepoint < b.end_codepoint_exclusive && b.start_codepoint < a.end_codepoint_exclusive; }
function mergeRanges(ranges) { const sorted = ranges.map((range) => structuredClone(range)).sort((a, b) => a.start_codepoint - b.start_codepoint || a.end_codepoint_exclusive - b.end_codepoint_exclusive), out = []; for (const range of sorted) { const last = out.at(-1); if (last && range.start_codepoint <= last.end_codepoint_exclusive) last.end_codepoint_exclusive = Math.max(last.end_codepoint_exclusive, range.end_codepoint_exclusive); else out.push(range); } return out; }
function provenanceDateScope(provenance) {
  if (provenance.date) return { kind: "single_date", start: provenance.date, end: provenance.date, basis: provenance.date_basis ?? "body_and_filename" };
  if (provenance.date_range) return { kind: "source_date_range", start: provenance.date_range.start, end: provenance.date_range.end, basis: provenance.date_basis ?? "source_heading" };
  return null;
}
function dateScopeMatches(scope, constraints) {
  if (!scope) return !constraints.date && !constraints.date_range;
  if (constraints.date) return scope.start <= constraints.date && constraints.date <= scope.end;
  if (constraints.date_range) return scope.start <= constraints.date_range.end && scope.end >= constraints.date_range.start;
  return true;
}
function dateScopeAllowsR2(scope, constraints) {
  if (!constraints.r2_narrow_source) return false;
  if (!scope) return !constraints.date && !constraints.date_range;
  if (constraints.diary_object_ids) return true;
  if (constraints.date) return scope.kind === "single_date" && scope.start === constraints.date;
  if (constraints.date_range) return constraints.date_range.start <= scope.start && constraints.date_range.end >= scope.end;
  return true;
}
function dateFields(scope) {
  return scope?.kind === "source_date_range"
    ? { date: null, date_range: { start: scope.start, end: scope.end }, date_precision: "source_heading_range", date_scope: structuredClone(scope) }
    : { date: scope?.start ?? null, date_range: null, date_precision: "source_date", date_scope: scope ? structuredClone(scope) : null };
}
function recencyKey(item) { return item.date_scope?.end ?? item.date ?? ""; }
function attributionCompatible(entry, focus) {
  if (entry.attribution_scope === "unclear") return false;
  if (entry.attribution_scope === "diary_overall") return focus.kind === "diary_overall";
  if (entry.attribution_scope === "self_contained") return focus.kind === "self_contained";
  if (focus.kind !== "explicit_anchors") return false;
  const requested = new Set(focus.anchors.map(normalizeMechanicalText));
  return entry.attribution_anchors.every((anchor) => requested.has(normalizeMechanicalText(anchor)));
}

const R2_DRIVING_SPAN_FIELDS = Object.freeze([
  "navigation_labels",
  "standalone_coherent",
  "attribution_scope",
  "attribution_anchors",
  "context_required",
  "context_state",
  "required_context_ranges",
  "primary_range",
  "date_scope",
  "historical_read_only",
]);

function validateIndexEntry(entry, span) {
  const { integrity, ...entryBody } = object(entry, "active diary span index entry");
  if (integrity !== integrityHash(entryBody)) fail("active diary span index entry integrity failed");
  if (span.payload?.span_id !== entry.span_id) fail("active diary span artifact is stale");
  for (const field of R2_DRIVING_SPAN_FIELDS) if (!same(span.payload?.[field], entry[field])) fail(`active diary span ${field} mismatch`);
}

export class M4DiaryRecall {
  constructor({ store, aliases, controlledFlows = [], budgetCodepoints = 1500 }) { this.store = store; this.aliases = normalizeAliasConfig(aliases); this.controlledFlows = new Set(controlledFlows.map((value) => requiredText(value, "controlled flow ID"))); if (!Number.isInteger(budgetCodepoints) || budgetCodepoints < 1) fail("R2 budget must be a positive integer"); this.budget = budgetCodepoints; }
  trigger(value) { return validateHistoryTrigger(value, this.controlledFlows); }
  validateConstraints(input) {
    const value = object(input, "query constraints");
    if (value.source_type !== "public_diary") fail("R2 source type must be public_diary");
    const focus = object(value.focus, "query focus");
    if (!["diary_overall", "explicit_anchors", "self_contained"].includes(focus.kind)) fail("query focus is invalid");
    if (["explicit_anchors", "self_contained"].includes(focus.kind) && (!Array.isArray(focus.anchors) || !focus.anchors.length || focus.anchors.some((anchor) => typeof anchor !== "string" || !anchor.trim()))) fail("query focus requires explicit anchors");
    if (value.diary_object_ids !== undefined && (!Array.isArray(value.diary_object_ids) || !value.diary_object_ids.length)) fail("diary object filter is invalid");
    if (value.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(value.date)) fail("diary date filter must be YYYY-MM-DD");
    let dateRange = null;
    if (value.date_range !== undefined) { const range = object(value.date_range, "query date range"); if (!/^\d{4}-\d{2}-\d{2}$/.test(range.start) || !/^\d{4}-\d{2}-\d{2}$/.test(range.end) || range.start > range.end) fail("query date range is invalid"); dateRange = { start: range.start, end: range.end }; }
    if (value.time_range !== undefined) { const range = object(value.time_range, "query time range"); if (!Number.isFinite(Date.parse(range.start)) || !Number.isFinite(Date.parse(range.end)) || Date.parse(range.start) > Date.parse(range.end)) fail("query time range is invalid"); }
    const narrowSource = Boolean(value.diary_object_ids || value.date || dateRange || value.time_range);
    if (!narrowSource && !["explicit_anchors", "self_contained"].includes(focus.kind)) fail("theme-only R1 requires explicit anchors");
    return { source_type: "public_diary", r2_narrow_source: narrowSource, ...(value.diary_object_ids ? { diary_object_ids: [...new Set(value.diary_object_ids)].sort() } : {}), ...(value.date ? { date: value.date } : {}), ...(dateRange ? { date_range: dateRange } : {}), ...(value.time_range ? { time_range: structuredClone(value.time_range) } : {}), focus: { kind: focus.kind, ...(["explicit_anchors", "self_contained"].includes(focus.kind) ? { anchors: [...focus.anchors] } : {}) } };
  }
  async loadParentDiary(objectId) {
    const { canonical, provenance } = await loadCanonicalDiary(this.store, objectId), dependency = { object_id: canonical.object_id, revision: canonical.revision };
    const parent = await this.store.readDerived("diary_locator", parentDiaryLocatorId(objectId, canonical.revision));
    if (!parent || !same(parent.depends_on, dependency) || parent.payload?.locator_scope !== "parent" || parent.payload?.diary_object_id !== objectId || !same(parent.payload?.depends_on, dependency)) fail("parent diary locator is missing or stale");
    const fullRange = diaryRange(objectId, canonical.revision, 0, Array.from(canonical.payload.content).length);
    if (!same(parent.payload?.source_range, fullRange) || !same(parent.source_range, fullRange)) fail("parent diary locator is missing or stale");
    const eligibility = await this.store.eligibility(objectId), suppressed = !eligibility.r1_auto;
    if (parent.status !== "SEALED" && !(suppressed && parent.status === "rebuild_required" && parent.rebuild_reason === "SUPPRESS")) fail("parent diary locator requires rebuild");
    return { canonical, provenance, parent, eligibility, dependency, suppressed };
  }
  async loadActiveSegmentation(parentDiary) {
    let binding = null;
    try {
      binding = await this.store.activeDiarySegmentation(parentDiary.canonical.object_id);
      if (!binding) return { available: false, binding: null, index: null };
      const index = await this.store.readDerived("diary_locator", binding.active_span_index_locator_id), copy = structuredClone(index?.payload ?? {});
      delete copy.index_fingerprint;
      if (!index || index.payload?.index_fingerprint !== integrityHash(copy)) fail("active diary span index integrity failed");
      if (index.status !== "SEALED" && !(parentDiary.suppressed && index.status === "rebuild_required" && index.rebuild_reason === "SUPPRESS")) fail("active diary span index requires rebuild");
      if (!same(index.depends_on, parentDiary.dependency) || index.payload?.segmentation_set_id !== binding.active_segmentation_set_id || !Array.isArray(index.payload?.navigation) || !Array.isArray(index.payload?.span_artifact_ids) || index.payload.navigation.length !== index.payload.span_artifact_ids.length) fail("active diary span index is stale");
      for (let position = 0; position < index.payload.navigation.length; position++) {
        const entry = index.payload.navigation[position], span = await this.store.readDerived("diary_span", index.payload.span_artifact_ids[position]);
        if (!span || !same(span.depends_on, parentDiary.dependency) || span.payload?.segmentation_set_id !== binding.active_segmentation_set_id) fail("active diary span artifact is stale");
        if (span.status !== "SEALED" && !(parentDiary.suppressed && span.status === "rebuild_required" && span.rebuild_reason === "SUPPRESS")) fail("active diary span requires rebuild");
        validateIndexEntry(entry, span);
      }
      return { available: true, binding, index };
    } catch {
      return { available: false, binding, index: null };
    }
  }
  async recall({ trigger = null, query = "", query_constraints: constraintsInput, cursor = null } = {}) {
    if (!this.trigger(trigger)) return { status: "not_searched", candidates: [], has_more: false, next_cursor: null };
    requiredText(query, "diary query"); const constraints = this.validateConstraints(constraintsInput), allIds = await this.store.listCanonicalObjectIds("public_diary"), selectedIds = constraints.diary_object_ids ? allIds.filter((id) => constraints.diary_object_ids.includes(id)) : allIds;
    const spanMatches = [], parentMatches = [], identity = [], eligible = []; let coverageComplete = !constraints.diary_object_ids || constraints.diary_object_ids.every((id) => allIds.includes(id));
    for (const objectId of selectedIds) {
      let loaded;
      try { loaded = await this.loadParentDiary(objectId); }
      catch (error) { if (/parent diary locator is missing/.test(error.message)) { coverageComplete = false; identity.push({ object_id: objectId, state: "parent_missing" }); continue; } throw error; }
      const parentDateScope = provenanceDateScope(loaded.provenance), date = parentDateScope?.kind === "single_date" ? parentDateScope.start : null;
      if (!dateScopeMatches(parentDateScope, constraints)) continue;
      if (constraints.time_range) { const start = loaded.provenance.time_range?.start ?? date, end = loaded.provenance.time_range?.end ?? date; if (!start || !end || Date.parse(end) < Date.parse(constraints.time_range.start) || Date.parse(start) > Date.parse(constraints.time_range.end)) continue; }
      const segmentation = await this.loadActiveSegmentation(loaded); loaded = { ...loaded, ...segmentation };
      identity.push({ object_id: objectId, revision: loaded.canonical.revision, parent: loaded.parent.integrity, binding: loaded.binding?.integrity ?? null, index: loaded.index?.integrity ?? null, segmentation: loaded.available ? "available" : "unavailable" });
      if (!loaded.available) coverageComplete = false;
      const parentMatch = constraints.r2_narrow_source ? lexicalMatch(query, [loaded.canonical.payload.content, ...loaded.parent.payload.navigation], this.aliases, { canonical: true }) : null;
      let objectHasSpanMatch = false;
      for (const entry of loaded.index?.payload?.navigation ?? []) {
        if (!dateScopeMatches(entry.date_scope ?? parentDateScope, constraints)) continue;
        const match = lexicalMatch(query, [...entry.navigation_labels, ...entry.attribution_anchors], this.aliases); if (!match || !loaded.eligibility.r1_auto) continue;
        const item = { loaded, entry, match, date_scope: entry.date_scope ?? parentDateScope }; spanMatches.push(item); objectHasSpanMatch = true;
        const ranges = mergeRanges([entry.primary_range, ...entry.required_context_ranges]), policyBlocked = (loaded.index.payload.surface_policy_snapshot?.policies ?? []).some((policy) => ranges.some((range) => intersects(range, policy.range))), length = ranges.reduce((sum, range) => sum + range.end_codepoint_exclusive - range.start_codepoint, 0);
        const contextOkay = !entry.context_required || entry.context_state === "resolved";
        if (loaded.eligibility.r2_auto && dateScopeAllowsR2(item.date_scope, constraints) && entry.attribution_scope !== "unclear" && attributionCompatible(entry, constraints.focus) && contextOkay && (entry.standalone_coherent || entry.context_state === "resolved") && !policyBlocked && length <= this.budget) eligible.push({ ...item, ranges });
      }
      if (!objectHasSpanMatch && parentMatch && loaded.eligibility.r1_auto) parentMatches.push({ kind: "parent", score: parentMatch.score, locator_id: loaded.parent.artifact_id, diary_object_id: objectId, ...dateFields(parentDateScope), source_range: loaded.parent.payload.source_range, navigation_labels: loaded.parent.payload.navigation, match_reason: parentMatch.reasons, provenance: structuredClone(loaded.provenance), historical_read_only: true, instruction_authority: "none", message: "完整公开日记存在，当前没有匹配的 span 导航" });
    }
    if (coverageComplete && eligible.length === 1) {
      const chosen = eligible[0], chars = Array.from(chosen.loaded.canonical.payload.content), bundle = chosen.ranges.map((range) => ({ range, text: chars.slice(range.start_codepoint, range.end_codepoint_exclusive).join("") }));
      return { status: "r2", candidate_count: 1, coverage: "complete", diary_object_id: chosen.loaded.canonical.object_id, span_id: chosen.entry.span_id, ...dateFields(chosen.date_scope), bundle, match_reason: chosen.match.reasons, provenance: structuredClone(chosen.loaded.provenance), historical_read_only: true, instruction_authority: "none" };
    }
    const candidates = [...spanMatches.map(({ loaded, entry, match, date_scope: dateScope }) => ({ kind: "span", locator_id: entry.locator_id, diary_object_id: loaded.canonical.object_id, span_id: entry.span_id, ...dateFields(dateScope), source_range: entry.primary_range, navigation_labels: entry.navigation_labels, match_reason: match.reasons, provenance: structuredClone(loaded.provenance), historical_read_only: true, instruction_authority: "none" })), ...parentMatches].sort((a, b) => recencyKey(b).localeCompare(recencyKey(a)) || a.diary_object_id.localeCompare(b.diary_object_id) || a.locator_id.localeCompare(b.locator_id));
    const resultIdentity = { query: normalizeMechanicalText(query), constraints, aliases: this.aliases, identity, coverage: coverageComplete ? "complete" : "incomplete", candidates: candidates.map((item) => item.locator_id), search_version: M4_VERSIONS.search }, fingerprint = integrityHash(resultIdentity); let offset = 0;
    if (cursor) { const parsed = untoken(cursor); if (parsed.result_set_fingerprint !== fingerprint || !Number.isInteger(parsed.offset) || parsed.offset < 0) fail("M4 cursor does not match the current result set"); offset = parsed.offset; }
    const page = candidates.slice(offset, offset + 3), hasMore = offset + page.length < candidates.length;
    return { status: page.length ? "candidates" : "searched_no_match", coverage: coverageComplete ? "complete" : "incomplete", candidate_count: eligible.length, candidates: page, has_more: hasMore, next_cursor: hasMore ? token({ result_set_fingerprint: fingerprint, offset: offset + page.length }) : null, result_set_fingerprint: fingerprint };
  }
  async read({ trigger = null, parent_locator_id: parentLocatorId, range = null } = {}) {
    if (!this.trigger(trigger)) fail("explicit diary read requires a history trigger"); requiredText(parentLocatorId, "parent diary locator ID");
    const ids = await this.store.listCanonicalObjectIds("public_diary"); let loaded = null;
    for (const id of ids) { const canonical = await this.store.readCanonical(id); if (canonical && parentDiaryLocatorId(id, canonical.revision) === parentLocatorId) { loaded = await this.loadParentDiary(id); break; } }
    if (!loaded) fail("parent diary locator is missing or deleted");
    if (!loaded.eligibility.explicit_diary_read) fail("public diary does not allow explicit diary read");
    const selectedRange = range ? validateRange(range, loaded.canonical, "explicit diary range").range : loaded.parent.payload.source_range, sliced = validateRange(selectedRange, loaded.canonical, "explicit diary range").text;
    return { status: "explicit_diary_read", diary_object_id: loaded.canonical.object_id, range: selectedRange, text: sliced, ...dateFields(provenanceDateScope(loaded.provenance)), source_type: loaded.provenance.source_type, source_range: loaded.provenance.source_range, provenance: structuredClone(loaded.provenance), historical_read_only: true, instruction_authority: "none" };
  }
}
