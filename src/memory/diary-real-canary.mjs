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
    consensus_status: dualPass ? "DUAL_PASS" : "SOL_REVIEW_REQUIRED",
    final_status: dualPass ? "PASS" : "PENDING_SOL_REVIEW",
    ...(dualPass ? { navigation_labels_source: "glm" } : {}),
  });
  return { consensus_status: evidence.consensus_status, evidence, formal_review: dualPass ? structuredClone(glmReview) : null };
}

export function buildFinalDiaryPlan({ canonical, firstLevelUnits, review, evidence }) {
  const checked = validateRealDiaryEvidence(evidence);
  if (checked.final_status === "SOL_RESOLVED") fail("manual Sol final payload path is not implemented in PRE-CANARY");
  if (checked.final_status !== "PASS" || review.status !== "PASS") fail("Diary final plan requires accepted review evidence");
  const unitIds = firstLevelUnits.map((unit) => unit.unit_id);
  if (JSON.stringify([...unitIds].sort()) !== JSON.stringify([...checked.first_level_unit_ids].sort())) fail("final Diary evidence does not cover the canonical unit set");
  return { generator: checked, first_level_units: structuredClone(firstLevelUnits), coverage_review: { meaning_changing_residuals: "covered", review_status: checked.final_status }, spans: review.units.flatMap((unit) => unit.spans.map((span) => ({ source_unit_id: unit.unit_id, date_scope: unit.date_scope, ...span }))) };
}
