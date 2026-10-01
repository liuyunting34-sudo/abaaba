import { integrityHash, validateDiaryDateScope } from "./contracts.mjs";
import { validateRealDiaryEvidence } from "./diary-real.mjs";

const fail = (message) => { throw new Error(message); };
const object = (value, label) => value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`);
const text = (value, label) => typeof value === "string" && value.trim() ? value : fail(`${label} is required`);
const FORBIDDEN = new Set(["navigation_labels", "importance", "no_auto_surface", "r2_eligible", "independent_r2_eligible", "historical_read_only", "instruction_authority"]);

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

function rangeFromMarkers(renderedUnit, startMarker, endMarker, label) {
  const startIndex = renderedUnit.blocks.findIndex((block) => block.id === startMarker), endIndex = renderedUnit.blocks.findIndex((block) => block.id === endMarker);
  if (startIndex < 0 || endIndex < startIndex) fail(`${label} markers are invalid`);
  return { diary_object_id: renderedUnit.diary_object_id, revision: renderedUnit.canonical_revision, start_codepoint: renderedUnit.blocks[startIndex].start_codepoint, end_codepoint_exclusive: renderedUnit.blocks[endIndex].end_codepoint_exclusive };
}

function validatePrimarySpan(input, renderedUnit, index) {
  const span = object(input, `primary span ${index + 1}`);
  for (const key of Object.keys(span)) if (FORBIDDEN.has(key)) fail(`primary span must not output ${key}`);
  if (typeof span.standalone_coherent !== "boolean") fail("primary span standalone_coherent must be boolean");
  if (!["self_contained", "single_anchor", "multi_anchor", "diary_overall", "unclear"].includes(span.attribution_scope)) fail("primary span attribution_scope is invalid");
  if (!Array.isArray(span.attribution_anchors) || span.attribution_anchors.some((item) => typeof item !== "string" || !item.trim())) fail("primary span attribution_anchors are invalid");
  if (span.attribution_scope === "single_anchor" && span.attribution_anchors.length !== 1) fail("single_anchor requires one anchor");
  if (span.attribution_scope === "multi_anchor" && span.attribution_anchors.length < 2) fail("multi_anchor requires multiple anchors");
  if (typeof span.context_required !== "boolean") fail("primary span context_required must be boolean");
  const contextState = span.context_required ? span.context_state : "not_required", context = span.required_context ?? [];
  if (!Array.isArray(context)) fail("primary span required_context must be an array");
  if (span.context_required && contextState === "resolved" && !context.length) fail("resolved context requires marker ranges");
  if (span.context_required && contextState === "unresolved" && context.length) fail("unresolved context must not guess ranges");
  if (!span.context_required && context.length) fail("context-free span must not contain ranges");
  const primaryRange = rangeFromMarkers(renderedUnit, span.start_marker, span.end_marker, `primary span ${index + 1}`);
  return { primary_range: primaryRange, standalone_coherent: span.standalone_coherent, attribution_scope: span.attribution_scope, attribution_anchors: [...span.attribution_anchors], context_required: span.context_required, context_state: contextState, required_context_ranges: context.map((range, rangeIndex) => rangeFromMarkers(renderedUnit, range.start_marker, range.end_marker, `primary span ${index + 1} context ${rangeIndex + 1}`)) };
}

export function validateDiaryPrimaryOutput(input, renderedUnits, batchId) {
  const value = object(input, "Diary primary output");
  if (value.batch_id !== batchId || !Array.isArray(value.units) || value.units.length !== renderedUnits.length) fail("Diary primary output does not match the batch");
  const byId = new Map(renderedUnits.map((unit) => [unit.unit_id, unit]));
  const units = value.units.map((inputUnit) => {
    const unit = object(inputUnit, "Diary primary unit"), rendered = byId.get(unit.unit_id); if (!rendered) fail("Diary primary output has an unknown unit");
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
  if (value.batch_id !== batchId || !new Set(["PASS", "FLAGGED"]).has(value.status)) fail("Diary review status is invalid");
  if (!Array.isArray(value.units) || value.units.length !== primary.units.length) fail("Diary review units do not match primary output");
  const primaryById = new Map(primary.units.map((unit) => [unit.unit_id, unit]));
  const units = value.units.map((inputUnit) => {
    const unit = object(inputUnit, "Diary review unit"), original = primaryById.get(unit.unit_id); if (!original) fail("Diary review has an unknown unit");
    if (!Array.isArray(unit.spans) || unit.spans.length !== original.spans.length) fail("Diary review span count differs from primary output");
    const spans = unit.spans.map((span, index) => {
      const reviewed = object(span, `Diary review span ${index + 1}`), labels = reviewed.navigation_labels;
      if (!Array.isArray(labels) || !labels.length || labels.some((label) => typeof label !== "string" || !label.trim() || Array.from(label).length > 64)) fail("Diary review requires thin navigation labels");
      for (const key of ["no_auto_surface", "r2_eligible", "independent_r2_eligible", "importance"]) if (key in reviewed) fail(`Diary review must not output ${key}`);
      if (reviewed.candidate_hash !== integrityHash(original.spans[index])) fail("Diary review candidate identity is stale");
      return { ...structuredClone(original.spans[index]), navigation_labels: [...labels] };
    });
    return { unit_id: unit.unit_id, date_scope: original.date_scope, spans };
  });
  const flags = value.flags ?? []; if (!Array.isArray(flags)) fail("Diary review flags must be an array");
  if (value.status === "PASS" && flags.length) fail("PASS review cannot contain flags");
  if (value.status === "FLAGGED" && !flags.length) fail("FLAGGED review requires local disagreement evidence");
  return { batch_id: batchId, status: value.status, units, flags: structuredClone(flags) };
}

export function buildDiaryReviewInput(primary) {
  return { batch_id: primary.batch_id, units: primary.units.map((unit) => ({ unit_id: unit.unit_id, date_scope: unit.date_scope, spans: unit.spans.map((span) => ({ candidate_hash: integrityHash(span), ...span })) })) };
}

export function buildFinalDiaryPlan({ canonical, firstLevelUnits, review, evidence }) {
  const checked = validateRealDiaryEvidence(evidence);
  if (review.status !== "PASS" && checked.final_status !== "SOL_RESOLVED") fail("FLAGGED Diary review requires a final resolution");
  const unitIds = firstLevelUnits.map((unit) => unit.unit_id);
  if (JSON.stringify([...unitIds].sort()) !== JSON.stringify([...checked.first_level_unit_ids].sort())) fail("final Diary evidence does not cover the canonical unit set");
  return { generator: checked, first_level_units: structuredClone(firstLevelUnits), coverage_review: { meaning_changing_residuals: "covered", review_status: checked.final_status }, spans: review.units.flatMap((unit) => unit.spans.map((span) => ({ source_unit_id: unit.unit_id, date_scope: unit.date_scope, ...span }))) };
}
