import { integrityHash } from "./contracts.mjs";

export const M5_REAL_VERSIONS = Object.freeze({ adapter: "m5-real-batch-v1", sample: "m5-real-canary-stratified-v1", primary_prompt: "m5-real-primary-v3", second_prompt: "m5-real-grok-confirm-v2", timing: "m5-test-hybrid-timing-v1" });
const PRIMARY_GATES = new Set(["context_dependent", "high_pressure", "health_sensitive", "old_instruction_like", "private_or_not_surfaceable", "too_large_or_unbounded", "uncertain"]);
const SECOND_REJECT_GATES = new Set([...PRIMARY_GATES, "reviewer_refusal", "contract_invalid"]);
const MECHANICAL_TIMING = new Map([["tool_running", "tool_running"], ["pending_approval", "pending_approval"], ["history_verification", "history_verification"], ["active_r3", "history_verification"], ["explicit_work_task_flow", "work"]]);
const fail = (message) => { throw new Error(message); };
const obj = (value, label) => value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`);
const text = (value, label) => typeof value === "string" && value.trim() ? value : fail(`${label} is required`);
const strict = (value, keys, label) => { for (const key of Object.keys(value)) if (!keys.has(key)) fail(`${label} contains forbidden field: ${key}`); };
const cp = (value) => Array.from(String(value ?? "")).length;
const stable = (value) => integrityHash(value);

function rangeId(unitId, kind, index, range) { return `m5.range.${stable({ unit_id: unitId, kind, index, range }).slice(0, 32)}`; }
function lengthStratum(unit) { const n = Math.min(...unit.allowed_primary_ranges.map((range) => range.end_codepoint_exclusive - range.start_codepoint), Infinity); return n <= 40 ? "short" : n <= 100 ? "medium" : "long"; }
function timeStratum(unit) { const value = unit.center.timestamp; return typeof value === "string" && /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : "unknown"; }
function boundaryStratum(unit) { return unit.center_message_id === unit.segment_start_id || unit.center_message_id === unit.segment_end_id ? "boundary" : "interior"; }

export function prepareM5RealUnits({ logicalSourceId, enumeration }) {
  text(logicalSourceId, "logical source ID"); obj(enumeration, "M5 enumeration");
  if (!Array.isArray(enumeration.units)) fail("M5 enumeration units are required");
  return enumeration.units.map((unit) => {
    const primary = unit.allowed_primary_ranges.map((range, index) => ({ range_id: rangeId(unit.review_unit_id, "primary", index, range), range })).filter((item) => item.range.end_codepoint_exclusive - item.range.start_codepoint <= unit.primary_budget_codepoints);
    const context = unit.allowed_context_ranges.map((range, index) => ({ range_id: rangeId(unit.review_unit_id, "context", index, range), range }));
    return { logical_source_id: logicalSourceId, review_unit_id: unit.review_unit_id, source_order: unit.source_order, role: unit.center.role, source_time: unit.center.timestamp, segment_boundary: boundaryStratum(unit), center: structuredClone(unit.center), neighbors: structuredClone(unit.neighbors), selectable_primary_ranges: primary, selectable_context_ranges: context, primary_budget_codepoints: unit.primary_budget_codepoints, context_budget_codepoints: unit.context_budget_codepoints, sample_stratum: `${unit.center.role}|${timeStratum(unit)}|${lengthStratum(unit)}|${boundaryStratum(unit)}` };
  });
}

export function selectM5RealCanary(units, { count, seed = "m7-m5-real-canary-v1" }) {
  if (!Array.isArray(units) || !Number.isInteger(count) || count < 1 || count > units.length) fail("real canary sample request is invalid");
  const strata = new Map();
  for (const unit of units) (strata.get(unit.sample_stratum) ?? strata.set(unit.sample_stratum, []).get(unit.sample_stratum)).push(unit);
  for (const [key, values] of strata) values.sort((a, b) => stable({ seed, key, id: a.review_unit_id }).localeCompare(stable({ seed, key, id: b.review_unit_id })));
  const keys = [...strata.keys()].sort((a, b) => stable({ seed, key: a }).localeCompare(stable({ seed, key: b }))), selected = [];
  while (selected.length < count) {
    let progressed = false;
    for (const key of keys) { const value = strata.get(key).shift(); if (value) { selected.push(value); progressed = true; if (selected.length === count) break; } }
    if (!progressed) fail("real canary sampler exhausted early");
  }
  return selected.sort((a, b) => a.logical_source_id.localeCompare(b.logical_source_id) || a.source_order - b.source_order);
}

function modelUnit(unit) {
  const messages = new Map([unit.center, ...unit.neighbors].map((message) => [message.message_id, message]));
  const value = (range) => { const message = messages.get(range.message_id); return range.field === "text" ? message?.text : message?.visible_multimodal_text?.[Number(/\[(\d+)]/.exec(range.field)?.[1])]; };
  return { review_unit_id: unit.review_unit_id, logical_source_id: unit.logical_source_id, role: unit.role, source_time: unit.source_time, center: unit.center, neighbors: unit.neighbors, selectable_primary_ranges: unit.selectable_primary_ranges.map(({ range_id, range }) => ({ range_id, field: range.field, text: value(range) })), selectable_context_ranges: unit.selectable_context_ranges.map(({ range_id, range }) => ({ range_id, message_id: range.message_id, field: range.field, text: value(range) })) };
}
export function packM5RealPackets(units, { softTargetCodepoints = 30000, hardCeilingCodepoints = 45000, packetPrefix = "M5-REAL" } = {}) {
  const packets = [], mechanicalExcludes = []; let pending = [];
  const serialized = (values) => `${JSON.stringify({ schema_version: "m5-real-classifier-input-v1", units: values.map(modelUnit) }, null, 2)}\n`;
  for (const unit of units) {
    if (!unit.selectable_primary_ranges.length) { mechanicalExcludes.push({ review_unit_id: unit.review_unit_id, decision: "EXCLUDE", gate_code: "too_large_or_unbounded" }); continue; }
    if (cp(serialized([unit])) > hardCeilingCodepoints) { mechanicalExcludes.push({ review_unit_id: unit.review_unit_id, decision: "EXCLUDE", gate_code: "too_large_or_unbounded" }); continue; }
    if (pending.length && cp(serialized([...pending, unit])) > softTargetCodepoints) { packets.push(pending); pending = []; }
    pending.push(unit);
  }
  if (pending.length) packets.push(pending);
  return { packets: packets.map((values, index) => { const packet_id = `${packetPrefix}-${String(index + 1).padStart(3, "0")}`, input = serialized(values), fingerprint = stable({ packet_id, input }); return { packet_id, units: values, input, packet_fingerprint: fingerprint, codepoints: cp(input) }; }), mechanical_excludes: mechanicalExcludes };
}

export function validateM5PrimaryOutput(raw, packet) {
  const value = obj(raw, "primary output"); strict(value, new Set(["packet_id", "decisions"]), "primary output"); if (value.packet_id !== packet.packet_id || !Array.isArray(value.decisions)) fail("primary packet identity or decisions are invalid");
  const units = new Map(packet.units.map((unit) => [unit.review_unit_id, unit])), seen = new Set(), normalized = [];
  for (const input of value.decisions) {
    const item = obj(input, "primary decision"); strict(item, new Set(["review_unit_id", "decision", "gate_code", "primary_range_id", "context_range_ids"]), "primary decision");
    const unit = units.get(item.review_unit_id); if (!unit || seen.has(item.review_unit_id)) fail("primary decision has unknown or duplicate unit"); seen.add(item.review_unit_id);
    if (item.decision === "EXCLUDE") { const emptyPrimary = item.primary_range_id === undefined || item.primary_range_id === null, emptyContext = item.context_range_ids === undefined || (Array.isArray(item.context_range_ids) && item.context_range_ids.length === 0); if (!PRIMARY_GATES.has(item.gate_code) || !emptyPrimary || !emptyContext) fail("primary EXCLUDE is invalid"); normalized.push({ review_unit_id: item.review_unit_id, decision: "EXCLUDE", gate_code: item.gate_code }); continue; }
    if (item.decision !== "ALLOW_CANDIDATE" || item.gate_code !== "eligible") fail("primary ALLOW is invalid");
    const primary = unit.selectable_primary_ranges.find((entry) => entry.range_id === item.primary_range_id); if (!primary || !Array.isArray(item.context_range_ids) || new Set(item.context_range_ids).size !== item.context_range_ids.length) fail("primary range selection is invalid");
    const contexts = item.context_range_ids.map((id) => unit.selectable_context_ranges.find((entry) => entry.range_id === id) ?? fail("context range identity is invalid"));
    if (contexts.reduce((sum, entry) => sum + entry.range.end_codepoint_exclusive - entry.range.start_codepoint, 0) > unit.context_budget_codepoints) fail("selected context exceeds budget");
    normalized.push({ review_unit_id: item.review_unit_id, decision: "ALLOW_CANDIDATE", gate_code: "eligible", primary_range_id: primary.range_id, context_range_ids: contexts.map((entry) => entry.range_id), primary_range: structuredClone(primary.range), context_ranges: contexts.map((entry) => structuredClone(entry.range)) });
  }
  if (seen.size !== units.size) fail("primary decisions do not cover every packet unit exactly once"); return normalized;
}

export function buildM5SecondReviewInput(packet, primaryDecisions) {
  const byId = new Map(packet.units.map((unit) => [unit.review_unit_id, unit]));
  return { schema_version: "m5-real-second-review-input-v1", packet_id: packet.packet_id, candidates: primaryDecisions.filter((item) => item.decision === "ALLOW_CANDIDATE").map((item) => ({ review_unit_id: item.review_unit_id, bounded_unit: modelUnit(byId.get(item.review_unit_id)), selected_primary_range_id: item.primary_range_id, selected_context_range_ids: item.context_range_ids })) };
}

export function validateM5SecondOutput(raw, secondInput) {
  const value = obj(raw, "second-review output"); strict(value, new Set(["packet_id", "decisions"]), "second-review output"); if (value.packet_id !== secondInput.packet_id || !Array.isArray(value.decisions)) fail("second-review packet identity or decisions are invalid");
  const ids = new Set(secondInput.candidates.map((item) => item.review_unit_id)), seen = new Set(), out = [];
  for (const input of value.decisions) { const item = obj(input, "second-review decision"); strict(item, new Set(["review_unit_id", "decision", "reject_gate_code"]), "second-review decision"); if (!ids.has(item.review_unit_id) || seen.has(item.review_unit_id)) fail("second-review decision has unknown or duplicate unit"); seen.add(item.review_unit_id); if (item.decision === "CONFIRM_ALLOW") { if (item.reject_gate_code !== undefined) fail("CONFIRM_ALLOW cannot carry a reject gate"); out.push({ review_unit_id: item.review_unit_id, decision: "CONFIRM_ALLOW" }); } else { const gate = item.reject_gate_code === "private" ? "private_or_not_surfaceable" : item.reject_gate_code; if (item.decision === "REJECT_ALLOW" && SECOND_REJECT_GATES.has(gate)) out.push({ review_unit_id: item.review_unit_id, decision: "REJECT_ALLOW", reject_gate_code: gate }); else fail("second-review decision is invalid"); } }
  if (seen.size !== ids.size) fail("second-review decisions do not cover every ALLOW candidate exactly once"); return out;
}

export function mergeM5RealDecisions({ packet, primary, second, processing }) {
  const secondById = new Map(second.map((item) => [item.review_unit_id, item]));
  return primary.map((item) => {
    if (item.decision === "EXCLUDE") return { ...item, processing: structuredClone(processing) };
    const review = secondById.get(item.review_unit_id); if (!review) fail("primary ALLOW is missing second review");
    if (review.decision === "REJECT_ALLOW") return { review_unit_id: item.review_unit_id, decision: "EXCLUDE", gate_code: review.reject_gate_code === "contract_invalid" || review.reject_gate_code === "reviewer_refusal" ? "uncertain" : review.reject_gate_code, processing: structuredClone(processing) };
    return { review_unit_id: item.review_unit_id, decision: "ALLOW_CANDIDATE", gate_code: "eligible", primary_range: item.primary_range, context_ranges: item.context_ranges, processing: structuredClone(processing) };
  });
}

export async function runM5HybridTiming({ runtimeState, boundedCurrentContext, semanticClassifier }) {
  const state = obj(runtimeState ?? {}, "runtime state");
  for (const [field, gate] of MECHANICAL_TIMING) if (state[field] === true) return { decision: "DEFER", gate_code: gate, classifier_called: false };
  if (typeof semanticClassifier !== "function") fail("semantic timing classifier is required");
  const decision = obj(await semanticClassifier({ bounded_current_context: structuredClone(boundedCurrentContext ?? null), runtime_state: structuredClone(state), timing_policy_version: M5_REAL_VERSIONS.timing }), "semantic timing decision"); strict(decision, new Set(["decision", "gate_code"]), "semantic timing decision");
  const allowed = decision.decision === "ALLOW" && decision.gate_code === "ordinary_free_moment", deferred = decision.decision === "DEFER" && new Set(["work", "serious_issue", "obvious_dispute", "health_discomfort", "uncertain"]).has(decision.gate_code); if (!allowed && !deferred) fail("semantic timing decision is invalid"); return { ...decision, classifier_called: true };
}
