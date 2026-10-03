import { integrityHash, validateDiaryDateScope } from "./contracts.mjs";
import { validateRealDiaryEvidence } from "./diary-real.mjs";

const fail = (message) => { throw new Error(message); };
const object = (value, label) => value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`);
const text = (value, label) => typeof value === "string" && value.trim() ? value : fail(`${label} is required`);
function exactKeys(value, allowed, label) {
  for (const key of Object.keys(value)) if (!allowed.has(key)) fail(`${label} contains unknown field: ${key}`);
}
const graphemeSegmenter = new Intl.Segmenter("und", { granularity: "grapheme" });
function graphemeBoundaries(value) {
  const boundaries = new Set([0]); let codepoints = 0;
  for (const segment of graphemeSegmenter.segment(value)) { codepoints += Array.from(segment.segment).length; boundaries.add(codepoints); }
  return boundaries;
}

export function renderDiaryUnitForModel({ canonicalContent, unit }) {
  const all = Array.from(canonicalContent), start = unit.source_range.start_codepoint, end = unit.source_range.end_codepoint_exclusive, selected = all.slice(start, end).join("");
  const blocks = []; let cursor = start;
  for (const [index, part] of selected.split(/(?<=\n)/u).entries()) {
    const length = Array.from(part).length, id = `L${String(index + 1).padStart(5, "0")}`;
    blocks.push({ id, start_codepoint: cursor, end_codepoint_exclusive: cursor + length, text: part }); cursor += length;
  }
  if (!blocks.length || cursor !== end) fail("rendered diary unit does not preserve its exact codepoint range");
  return { unit_id: unit.unit_id, diary_object_id: unit.diary_object_id, canonical_revision: unit.canonical_revision, date_scope: validateDiaryDateScope(unit.date_scope), source_range: structuredClone(unit.source_range), blocks };
}

function codepointFromPosition(renderedUnit, input, label) {
  const position = object(input, label); exactKeys(position, new Set(["marker", "offset"]), label);
  const block = renderedUnit.blocks.find((item) => item.id === position.marker), length = block ? Array.from(block.text).length : -1;
  if (!block || !Number.isInteger(position.offset) || position.offset < 0 || position.offset > length) fail(`${label} is outside the marked line`);
  if (!graphemeBoundaries(block.text).has(position.offset)) fail(`${label} must be a Unicode grapheme boundary`);
  return block.start_codepoint + position.offset;
}

function rangeFromPositions(renderedUnit, start, end, label) {
  const startCodepoint = codepointFromPosition(renderedUnit, start, `${label} start`), endCodepoint = codepointFromPosition(renderedUnit, end, `${label} end`);
  if (endCodepoint <= startCodepoint || startCodepoint < renderedUnit.source_range.start_codepoint || endCodepoint > renderedUnit.source_range.end_codepoint_exclusive) fail(`${label} bounds are invalid`);
  return { diary_object_id: renderedUnit.diary_object_id, revision: renderedUnit.canonical_revision, start_codepoint: startCodepoint, end_codepoint_exclusive: endCodepoint };
}

function validatePrimarySpan(input, renderedUnit, index) {
  const span = object(input, `primary span ${index + 1}`);
  exactKeys(span, new Set(["start", "end", "standalone_coherent", "attribution_scope", "attribution_anchors", "context_required", "context_state", "required_context"]), `primary span ${index + 1}`);
  if (typeof span.standalone_coherent !== "boolean") fail("primary span standalone_coherent must be boolean");
  if (!["self_contained", "single_anchor", "multi_anchor", "diary_overall", "unclear"].includes(span.attribution_scope)) fail("primary span attribution_scope is invalid");
  if (!Array.isArray(span.attribution_anchors) || span.attribution_anchors.some((item) => typeof item !== "string" || !item.trim())) fail("primary span attribution_anchors are invalid");
  if (span.attribution_scope === "single_anchor" && span.attribution_anchors.length !== 1) fail("single_anchor requires one anchor");
  if (span.attribution_scope === "multi_anchor" && span.attribution_anchors.length < 2) fail("multi_anchor requires multiple anchors");
  if (typeof span.context_required !== "boolean") fail("primary span context_required must be boolean");
  if (!Object.hasOwn(span, "context_state") || !new Set(["not_required", "resolved", "unresolved"]).has(span.context_state)) fail("primary span context_state is invalid");
  const contextState = span.context_state, context = span.required_context ?? [];
  if (!Array.isArray(context)) fail("primary span required_context must be an array");
  if (!span.context_required && contextState !== "not_required") fail("context-free span requires context_state not_required");
  if (!span.context_required && context.length) fail("not_required context must not contain ranges");
  if (span.context_required && contextState === "not_required") fail("required context cannot use context_state not_required");
  if (span.context_required && contextState === "resolved" && !context.length) fail("resolved context requires marker ranges");
  if (span.context_required && contextState === "unresolved" && context.length) fail("unresolved context must not guess ranges");
  const primaryRange = rangeFromPositions(renderedUnit, span.start, span.end, `primary span ${index + 1}`);
  return { primary_range: primaryRange, standalone_coherent: span.standalone_coherent, attribution_scope: span.attribution_scope, attribution_anchors: [...span.attribution_anchors], context_required: span.context_required, context_state: contextState, required_context_ranges: context.map((range, rangeIndex) => { const value = object(range, `primary span ${index + 1} context ${rangeIndex + 1}`); exactKeys(value, new Set(["start", "end"]), `primary span ${index + 1} context ${rangeIndex + 1}`); return rangeFromPositions(renderedUnit, value.start, value.end, `primary span ${index + 1} context ${rangeIndex + 1}`); }) };
}

export function validateDiaryPrimaryOutput(input, renderedUnits, batchId) {
  const value = object(input, "Diary primary output");
  exactKeys(value, new Set(["batch_id", "units"]), "Diary primary output");
  if (value.batch_id !== batchId || !Array.isArray(value.units) || value.units.length !== renderedUnits.length) fail("Diary primary output does not match the batch");
  const byId = new Map(renderedUnits.map((unit) => [unit.unit_id, unit]));
  const units = value.units.map((inputUnit) => {
    const unit = object(inputUnit, "Diary primary unit"); exactKeys(unit, new Set(["unit_id", "date_scope", "spans"]), "Diary primary unit"); const rendered = byId.get(unit.unit_id); if (!rendered) fail("Diary primary output has an unknown unit");
    if (JSON.stringify(validateDiaryDateScope(unit.date_scope)) !== JSON.stringify(rendered.date_scope)) fail("Diary primary output changed date_scope");
    if (!Array.isArray(unit.spans)) fail("Diary primary unit spans must be an array");
    const spans = unit.spans.map((span, index) => validatePrimarySpan(span, rendered, index)).sort((a, b) => a.primary_range.start_codepoint - b.primary_range.start_codepoint);
    for (let index = 1; index < spans.length; index++) if (spans[index].primary_range.start_codepoint < spans[index - 1].primary_range.end_codepoint_exclusive) fail("Diary primary spans overlap");
    return { unit_id: unit.unit_id, date_scope: structuredClone(rendered.date_scope), spans };
  });
  if (new Set(units.map((unit) => unit.unit_id)).size !== renderedUnits.length) fail("Diary primary output repeats a unit");
  return { batch_id: batchId, units };
}

export function validateDiaryReviewOutput(input, primary, batchId) {
  const value = object(input, "Diary review output");
  exactKeys(value, new Set(["batch_id", "status", "units", "flags"]), "Diary review output");
  if (value.batch_id !== batchId || !new Set(["PASS", "FLAGGED"]).has(value.status)) fail("Diary review status is invalid");
  if (!Array.isArray(value.units) || value.units.length !== primary.units.length) fail("Diary review units do not match primary output");
  const primaryById = new Map(primary.units.map((unit) => [unit.unit_id, unit]));
  const units = value.units.map((inputUnit) => {
    const unit = object(inputUnit, "Diary review unit"); exactKeys(unit, new Set(["unit_id", "spans"]), "Diary review unit"); const original = primaryById.get(unit.unit_id); if (!original) fail("Diary review has an unknown unit");
    if (!Array.isArray(unit.spans) || unit.spans.length !== original.spans.length) fail("Diary review span count differs from primary output");
    const spans = unit.spans.map((span, index) => {
      const reviewed = object(span, `Diary review span ${index + 1}`), labels = reviewed.navigation_labels;
      exactKeys(reviewed, new Set(["candidate_hash", "navigation_labels"]), `Diary review span ${index + 1}`);
      if (!Array.isArray(labels) || !labels.length || labels.some((label) => typeof label !== "string" || !label.trim() || Array.from(label).length > 64)) fail("Diary review requires thin navigation labels");
      if (reviewed.candidate_hash !== integrityHash(original.spans[index])) fail("Diary review candidate identity is stale");
      return { ...structuredClone(original.spans[index]), navigation_labels: [...labels] };
    });
    return { unit_id: unit.unit_id, date_scope: original.date_scope, spans };
  });
  const reviewUnitIds = units.map((unit) => unit.unit_id), primaryUnitIds = primary.units.map((unit) => unit.unit_id);
  if (new Set(reviewUnitIds).size !== reviewUnitIds.length) fail("Diary review repeats a unit");
  if (JSON.stringify([...reviewUnitIds].sort()) !== JSON.stringify([...primaryUnitIds].sort())) fail("Diary review unit set differs from primary output");
  const flags = value.flags ?? []; if (!Array.isArray(flags)) fail("Diary review flags must be an array");
  const normalizedFlags = flags.map((inputFlag, index) => {
    const flag = object(inputFlag, `Diary review flag ${index + 1}`); exactKeys(flag, new Set(["unit_id", "span_index", "issue", "suggestion"]), `Diary review flag ${index + 1}`);
    const unitId = text(flag.unit_id, "Diary review flag unit_id"), target = primaryById.get(unitId); if (!target) fail("Diary review flag unit_id is unknown");
    if (flag.span_index !== null && (!Number.isInteger(flag.span_index) || flag.span_index < 0 || flag.span_index >= target.spans.length)) fail("Diary review flag span_index is invalid");
    text(flag.issue, "Diary review flag issue"); text(flag.suggestion, "Diary review flag suggestion"); return structuredClone(flag);
  });
  if (value.status === "PASS" && flags.length) fail("PASS review cannot contain flags");
  if (value.status === "FLAGGED" && !flags.length) fail("FLAGGED review requires local disagreement evidence");
  return { batch_id: batchId, status: value.status, units, flags: normalizedFlags };
}

export function buildDiaryReviewInput(primary) {
  return { batch_id: primary.batch_id, units: primary.units.map((unit) => ({ unit_id: unit.unit_id, date_scope: unit.date_scope, spans: unit.spans.map((span) => ({ candidate_hash: integrityHash(span), ...span })) })) };
}

export function buildDiaryDualReviewEvidence({ primary, glmReview, grokReview, identity }) {
  const meta = object(identity, "Diary dual-review identity");
  if (glmReview?.batch_id !== primary?.batch_id || grokReview?.batch_id !== primary?.batch_id) fail("Diary dual reviewers must bind the same primary batch");
  const dualPass = glmReview.status === "PASS" && grokReview.status === "PASS";
  const evidence = validateRealDiaryEvidence({
    kind: "real_diary_dual_review_v1",
    version: text(meta.version, "Diary dual-review version"),
    config_version: text(meta.config_version, "Diary dual-review config version"),
    primary_model: text(meta.primary_model, "Diary primary model"),
    segmentation_prompt_version: text(meta.segmentation_prompt_version, "Diary segmentation prompt version"),
    batch_id: primary.batch_id,
    canonical_input_fingerprint: text(meta.canonical_input_fingerprint, "Diary canonical input fingerprint"),
    first_level_unit_ids: primary.units.map((unit) => unit.unit_id),
    primary_output_hash: text(meta.primary_output_hash, "Diary primary output hash"),
    review_rules_hash: text(meta.review_rules_hash, "Diary review rules hash"),
    reviewers: {
      glm: { model: text(meta.glm_model, "Diary GLM model"), prompt_version: text(meta.review_prompt_version, "Diary review prompt version"), raw_output_hash: text(meta.glm_output_hash, "Diary GLM output hash"), normalized_status: glmReview.status },
      grok: { model: text(meta.grok_model, "Diary Grok model"), prompt_version: text(meta.review_prompt_version, "Diary review prompt version"), raw_output_hash: text(meta.grok_output_hash, "Diary Grok output hash"), normalized_status: grokReview.status },
    },
    consensus_status: dualPass ? "DUAL_PASS" : "MANUAL_REVIEW_REQUIRED",
    final_status: dualPass ? "PASS" : "PENDING_MANUAL_REVIEW",
    ...(dualPass ? { navigation_labels_source: "glm" } : {}),
  });
  return { consensus_status: evidence.consensus_status, evidence, formal_review: dualPass ? structuredClone(glmReview) : null };
}

function validateManualSourceEvidence(input, primary, glmReview, grokReview) {
  const value = object(input, "Diary manual source evidence");
  exactKeys(value, new Set(["schema_version", "source_schema_version", "source_artifact_hash", "evidence_class", "retroactive_formal_evidence", "canonical_input_fingerprint", "models", "prompt_versions", "review_rules_hash", "raw_output_hashes"]), "Diary manual source evidence");
  if (value.schema_version !== "real-diary-manual-source-evidence-v1") fail("Diary manual source evidence schema is invalid");
  for (const field of ["source_schema_version", "evidence_class", "canonical_input_fingerprint", "review_rules_hash", "source_artifact_hash"]) text(value[field], `Diary manual source evidence ${field}`);
  for (const field of ["source_artifact_hash", "canonical_input_fingerprint", "review_rules_hash"]) if (!/^[a-f0-9]{64}$/.test(value[field])) fail(`Diary manual source evidence ${field} must be a SHA-256 hash`);
  if (typeof value.retroactive_formal_evidence !== "boolean") fail("Diary manual source evidence retroactive_formal_evidence must be boolean");
  const models = object(value.models, "Diary manual source models"), prompts = object(value.prompt_versions, "Diary manual prompt versions"), raw = object(value.raw_output_hashes, "Diary manual raw output hashes");
  exactKeys(models, new Set(["primary", "glm", "grok"]), "Diary manual source models");
  exactKeys(prompts, new Set(["primary", "review"]), "Diary manual prompt versions");
  exactKeys(raw, new Set(["primary", "glm", "grok"]), "Diary manual raw output hashes");
  for (const role of ["primary", "glm", "grok"]) { text(models[role], `Diary manual ${role} model`); text(raw[role], `Diary manual ${role} raw output hash`); if (!/^[a-f0-9]{64}$/.test(raw[role])) fail(`Diary manual ${role} raw output hash must be a SHA-256 hash`); }
  for (const role of ["primary", "review"]) text(prompts[role], `Diary manual ${role} prompt version`);
  if (primary.batch_id !== glmReview.batch_id || primary.batch_id !== grokReview.batch_id) fail("Diary manual reviewers must bind the same primary batch");
  return structuredClone(value);
}

function reviewBaseMatchesPrimary(primary, review, role) {
  const byId = new Map(primary.units.map((unit) => [unit.unit_id, unit]));
  for (const unit of review.units) {
    const original = byId.get(unit.unit_id); if (!original || unit.spans.length !== original.spans.length) fail(`Diary manual ${role} review differs from primary`);
    unit.spans.forEach((span, index) => { const { navigation_labels: _labels, ...base } = span; if (integrityHash(base) !== integrityHash(original.spans[index])) fail(`Diary manual ${role} review candidate is stale`); });
  }
}

export function buildDiaryManualResolution({ primary, glmReview, grokReview, renderedUnits, sourceEvidence, resolution }) {
  if (!primary?.batch_id || !Array.isArray(primary.units) || !Array.isArray(renderedUnits)) fail("Diary manual resolution requires normalized primary and rendered units");
  if (!new Set([glmReview?.status, grokReview?.status]).has("FLAGGED")) fail("Diary manual resolution requires reviewer disagreement");
  reviewBaseMatchesPrimary(primary, glmReview, "GLM"); reviewBaseMatchesPrimary(primary, grokReview, "Grok");
  const source = validateManualSourceEvidence(sourceEvidence, primary, glmReview, grokReview), value = object(resolution, "Diary manual resolution");
  exactKeys(value, new Set(["schema_version", "resolution_id", "decision_authority", "prepared_by", "decisions"]), "Diary manual resolution");
  if (value.schema_version !== "real-diary-manual-resolution-v1") fail("Diary manual resolution schema is invalid");
  const resolutionId = text(value.resolution_id, "Diary manual resolution ID"), decisionAuthority = text(value.decision_authority, "Diary manual decision authority"), preparedBy = text(value.prepared_by, "Diary manual prepared_by");
  if (!Array.isArray(value.decisions)) fail("Diary manual decisions must be an array");
  const reviewByRole = { glm: glmReview, grok: grokReview }, flagKeys = [];
  for (const role of ["glm", "grok"]) reviewByRole[role].flags.forEach((_flag, index) => flagKeys.push(`${role}:${index}`));
  const renderedById = new Map(renderedUnits.map((unit) => [unit.unit_id, unit])), primaryById = new Map(primary.units.map((unit) => [unit.unit_id, structuredClone(unit)])), seen = new Set();
  for (const [index, inputDecision] of value.decisions.entries()) {
    const decision = object(inputDecision, `Diary manual decision ${index + 1}`);
    exactKeys(decision, new Set(["reviewer", "flag_index", "disposition", "reason_code", "action"]), `Diary manual decision ${index + 1}`);
    if (!new Set(["glm", "grok"]).has(decision.reviewer) || !Number.isInteger(decision.flag_index) || decision.flag_index < 0) fail("Diary manual decision flag reference is invalid");
    const key = `${decision.reviewer}:${decision.flag_index}`, flag = reviewByRole[decision.reviewer]?.flags?.[decision.flag_index];
    if (!flag || seen.has(key)) fail("Diary manual decision flag reference is missing or repeated"); seen.add(key);
    text(decision.reason_code, "Diary manual decision reason_code");
    if (!new Set(["REJECT_FLAG", "ACCEPT_FLAG"]).has(decision.disposition)) fail("Diary manual decision disposition is invalid");
    if (decision.disposition === "REJECT_FLAG") { if (decision.action !== null) fail("rejected Diary flag must not contain an action"); continue; }
    const action = object(decision.action, "accepted Diary flag action");
    if (flag.span_index === null) fail("unit-level Diary flag cannot use a span action");
    if (action.unit_id !== flag.unit_id || action.span_index !== flag.span_index) fail("Diary manual action differs from its flag target");
    const unit = primaryById.get(action.unit_id), rendered = renderedById.get(action.unit_id); if (!unit || !rendered) fail("Diary manual action unit is unknown");
    const span = unit.spans[action.span_index]; if (!span) fail("Diary manual action span is unknown");
    if (action.kind === "replace_attribution") {
      exactKeys(action, new Set(["kind", "unit_id", "span_index", "attribution_scope", "attribution_anchors"]), "Diary attribution action");
      if (!new Set(["self_contained", "single_anchor", "multi_anchor", "diary_overall", "unclear"]).has(action.attribution_scope) || !Array.isArray(action.attribution_anchors) || action.attribution_anchors.some((anchor) => typeof anchor !== "string" || !anchor.trim())) fail("Diary attribution action is invalid");
      if (action.attribution_scope === "single_anchor" && action.attribution_anchors.length !== 1) fail("single_anchor requires one anchor");
      if (action.attribution_scope === "multi_anchor" && action.attribution_anchors.length < 2) fail("multi_anchor requires multiple anchors");
      span.attribution_scope = action.attribution_scope; span.attribution_anchors = [...action.attribution_anchors];
    } else if (action.kind === "replace_context") {
      exactKeys(action, new Set(["kind", "unit_id", "span_index", "standalone_coherent", "context_required", "context_state", "required_context"]), "Diary context action");
      if (typeof action.standalone_coherent !== "boolean" || action.context_required !== true || !Array.isArray(action.required_context)) fail("Diary context action is invalid");
      const resolved = action.context_state === "resolved", unresolved = action.context_state === "unresolved";
      if ((!resolved && !unresolved) || (resolved && !action.required_context.length) || (unresolved && (action.standalone_coherent !== false || action.required_context.length))) fail("Diary context action is invalid");
      span.standalone_coherent = action.standalone_coherent; span.context_required = true; span.context_state = action.context_state;
      span.required_context_ranges = action.required_context.map((range, rangeIndex) => { const item = object(range, `Diary context action range ${rangeIndex + 1}`); exactKeys(item, new Set(["start", "end"]), `Diary context action range ${rangeIndex + 1}`); return rangeFromPositions(rendered, item.start, item.end, `Diary context action range ${rangeIndex + 1}`); });
    } else fail("Diary manual action kind is invalid");
  }
  if (seen.size !== flagKeys.length || flagKeys.some((key) => !seen.has(key))) fail("Diary manual resolution must decide every reviewer flag exactly once");
  const glmById = new Map(glmReview.units.map((unit) => [unit.unit_id, unit])), units = primary.units.map((originalUnit) => {
    const unit = primaryById.get(originalUnit.unit_id), labels = glmById.get(unit.unit_id); if (!labels) fail("Diary manual resolution lacks GLM labels");
    unit.spans = unit.spans.map((span, index) => ({ ...span, navigation_labels: [...labels.spans[index].navigation_labels] })); return unit;
  });
  const sourceBindings = { source_artifact_hash: source.source_artifact_hash, primary_normalized_hash: integrityHash(primary), glm_normalized_hash: integrityHash(glmReview), grok_normalized_hash: integrityHash(grokReview) };
  const resolutionBody = { schema_version: value.schema_version, resolution_id: resolutionId, decision_authority: decisionAuthority, prepared_by: preparedBy, source_bindings: sourceBindings, decisions: structuredClone(value.decisions) };
  const manualReview = { batch_id: primary.batch_id, status: "MANUAL_RESOLVED", units, flags: [] };
  const evidence = validateRealDiaryEvidence({
    kind: "real_diary_manual_resolution_v1", version: "manual-v1", config_version: "manual-resolution-config-v1", batch_id: primary.batch_id,
    canonical_input_fingerprint: source.canonical_input_fingerprint, first_level_unit_ids: primary.units.map((unit) => unit.unit_id), source_evidence: source,
    resolution: { schema_version: value.schema_version, resolution_id: resolutionId, decision_authority: decisionAuthority, prepared_by: preparedBy, resolution_hash: integrityHash(resolutionBody), decision_count: value.decisions.length, source_bindings: sourceBindings },
    final_status: "MANUAL_RESOLVED", navigation_labels_source: "glm",
  });
  return { evidence, formal_review: manualReview, resolution: resolutionBody };
}

export function buildFinalDiaryPlan({ canonical, firstLevelUnits, review, evidence }) {
  const checked = validateRealDiaryEvidence(evidence);
  if (checked.final_status === "SOL_RESOLVED") fail("legacy SOL_RESOLVED is unsupported; use a bound MANUAL_RESOLVED payload");
  const accepted = checked.final_status === "PASS" ? review.status === "PASS" : checked.final_status === "MANUAL_RESOLVED" && review.status === "MANUAL_RESOLVED";
  if (!accepted) fail("Diary final plan requires accepted review evidence");
  const unitIds = firstLevelUnits.map((unit) => unit.unit_id);
  if (JSON.stringify([...unitIds].sort()) !== JSON.stringify([...checked.first_level_unit_ids].sort())) fail("final Diary evidence does not cover the canonical unit set");
  return { generator: checked, first_level_units: structuredClone(firstLevelUnits), coverage_review: { meaning_changing_residuals: "covered", review_status: checked.final_status }, spans: review.units.flatMap((unit) => unit.spans.map((span) => ({ source_unit_id: unit.unit_id, date_scope: unit.date_scope, ...span }))) };
}

export function buildCombinedFinalDiaryProjection({ canonical, firstLevelUnits, acceptedGroups }) {
  if (!Array.isArray(acceptedGroups) || !acceptedGroups.length) fail("Diary projection requires accepted evidence groups");
  const requested = firstLevelUnits.map((unit) => unit.unit_id), requestedSet = new Set(requested), projected = new Map(), bindings = [];
  for (const group of acceptedGroups) {
    const checked = validateRealDiaryEvidence(group.evidence);
    const accepted = checked.final_status === "PASS" ? group.review?.status === "PASS" : checked.final_status === "MANUAL_RESOLVED" && group.review?.status === "MANUAL_RESOLVED";
    if (!accepted) fail("Diary projection requires accepted review evidence");
    const evidenceRef = text(group.evidenceRef, "Diary projection evidence ref"), reviewById = new Map(group.review.units.map((unit) => [unit.unit_id, unit]));
    for (const unitId of checked.first_level_unit_ids) {
      if (!requestedSet.has(unitId)) continue;
      if (projected.has(unitId) || !reviewById.has(unitId)) fail("Diary projection unit is missing or repeated across accepted evidence");
      projected.set(unitId, reviewById.get(unitId));
    }
    bindings.push({ source_evidence_kind: checked.kind, source_evidence_hash: integrityHash(checked), source_review_hash: integrityHash(group.review), source_batch_id: checked.batch_id, source_final_status: checked.final_status, source_first_level_unit_ids: [...checked.first_level_unit_ids], evidence_ref: evidenceRef });
  }
  if (!requested.length || requested.some((id) => !projected.has(id))) fail("Diary projection does not cover the canonical unit set");
  return {
    generator: {
      kind: "real_diary_final_projection_v1", version: "projection-v1", config_version: "canonical-unit-projection-v1",
      source_evidence_bindings: bindings, first_level_unit_ids: [...requested], projection_rule: "canonical_first_level_unit_union_v1",
    },
    first_level_units: structuredClone(firstLevelUnits), coverage_review: { meaning_changing_residuals: "covered", review_status: "accepted_final_union", projection_only: true },
    spans: requested.flatMap((unitId) => projected.get(unitId).spans.map((span) => ({ source_unit_id: unitId, date_scope: projected.get(unitId).date_scope, ...span }))),
  };
}

export function buildFinalDiaryProjection({ canonical, firstLevelUnits, review, evidence, evidenceRef }) {
  return buildCombinedFinalDiaryProjection({ canonical, firstLevelUnits, acceptedGroups: [{ review, evidence, evidenceRef }] });
}
