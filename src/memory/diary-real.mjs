import { createHash } from "node:crypto";
import { integrityHash, validateDiaryDateScope, validateProvenance } from "./contracts.mjs";
import { buildM4ParentLocator, diaryRange } from "./m4-diary.mjs";

const DATE_TOKEN = /2026[-年](\d{1,2})[-月](\d{1,2})/g;
const SHA256 = /^[a-f0-9]{64}$/;
const fail = (message) => { throw new Error(message); };
const object = (value, label) => value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`);
const text = (value, label) => typeof value === "string" && value.trim() ? value : fail(`${label} is required`);
const chars = (value) => Array.from(value);
const sha256 = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const isoDate = (month, day) => `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

export const REAL_DIARY_VERSIONS = Object.freeze({
  ingress: "public_diary_markdown_v1",
  batch: "real_diary_batch_v1",
  evidence: "real_diary_two_step_v1",
  dualEvidence: "real_diary_dual_review_v1",
  manualResolution: "real_diary_manual_resolution_v1",
  preflight: "real_diary_context_preflight_v1",
});

export function deterministicDiaryObjectId(logicalSourceKey) {
  const key = text(logicalSourceKey, "logical source key");
  return `diary.public.${sha256(key).slice(0, 32)}`;
}

export function verifyDiarySourceAdvance({ previousContent, currentContent }) {
  const previous = text(previousContent, "previous diary content"), current = text(currentContent, "current diary content");
  const normalizedPrevious = previous.replace(/\r\n/gu, "\n"), normalizedCurrent = current.replace(/\r\n/gu, "\n");
  if (!normalizedCurrent.startsWith(normalizedPrevious)) fail("current diary source is not the exact normalized previous prefix");
  const appended = normalizedCurrent.slice(normalizedPrevious.length);
  if (!appended.length) fail("diary source advance requires appended content");
  return {
    transform_id: "normalize_both_crlf_to_lf_then_compare_prefix_v1",
    prefix_verified: true,
    previous_source_hash: sha256(previous),
    normalized_previous_hash: sha256(normalizedPrevious),
    current_source_hash: sha256(current),
    normalized_current_hash: sha256(normalizedCurrent),
    appended_content_hash: sha256(appended),
    previous_codepoints: chars(previous).length,
    normalized_previous_codepoints: chars(normalizedPrevious).length,
    current_codepoints: chars(current).length,
    normalized_current_codepoints: chars(normalizedCurrent).length,
    appended_codepoints: chars(appended).length,
  };
}

function lineStarts(content) {
  const starts = [0];
  for (let index = 0; index < content.length; index++) if (content[index] === "\n") starts.push(index + 1);
  return starts;
}

function utf16ToCodepoint(content, index) { return chars(content.slice(0, index)).length; }

export function extractLegacyDiaryUnits({ content, diaryObjectId, revision = 1 }) {
  text(content, "legacy diary content"); text(diaryObjectId, "diary object ID");
  const starts = lineStarts(content), headings = [];
  for (let lineIndex = 0; lineIndex < starts.length; lineIndex++) {
    const start = starts[lineIndex], end = lineIndex + 1 < starts.length ? starts[lineIndex + 1] : content.length;
    const line = content.slice(start, end).replace(/[\r\n]+$/, "");
    if (!/^\*\*.*2026.*\*\*$/.test(line.trim())) continue;
    const dates = [...line.matchAll(DATE_TOKEN)].map((match) => isoDate(Number(match[1]), Number(match[2])));
    if (!dates.length || dates.length > 2) fail(`legacy diary heading ${lineIndex + 1} has an unsupported date shape`);
    headings.push({ line_number: lineIndex + 1, utf16_start: start, dates });
  }
  if (!headings.length) fail("legacy diary contains no date-bearing headings");
  const units = headings.map((heading, index) => {
    const start = utf16ToCodepoint(content, heading.utf16_start);
    const end = utf16ToCodepoint(content, index + 1 < headings.length ? headings[index + 1].utf16_start : content.length);
    const startDate = heading.dates[0], endDate = heading.dates.at(-1);
    const dateScope = validateDiaryDateScope({ kind: startDate === endDate ? "single_date" : "source_date_range", start: startDate, end: endDate, basis: "source_heading" });
    return {
      unit_id: `diary.unit.${sha256(`${diaryObjectId}:${revision}:${start}:${end}`).slice(0, 32)}`,
      diary_object_id: diaryObjectId,
      canonical_revision: revision,
      source_range: diaryRange(diaryObjectId, revision, start, end),
      date_scope: dateScope,
      source_heading_line: heading.line_number,
    };
  });
  for (let index = 1; index < units.length; index++) if (units[index - 1].source_range.end_codepoint_exclusive !== units[index].source_range.start_codepoint) fail("legacy first-level units contain an unexplained gap or overlap");
  const all = chars(content), prefix = all.slice(0, units[0].source_range.start_codepoint).join(""), suffix = all.slice(units.at(-1).source_range.end_codepoint_exclusive).join("");
  if (!/^[\s\uFEFF]*$/u.test(prefix) || !/^[\s\uFEFF]*$/u.test(suffix)) fail("legacy first-level unit set omits non-format content");
  return units;
}

export function preparePublicDiaryMarkdown(input) {
  const value = object(input, "public diary Markdown input"), logicalSourceKey = text(value.logical_source_key, "logical source key"), content = text(value.content, "diary content");
  const sourceName = text(value.source_name, "source name"), sourceKind = value.source_kind;
  if (!new Set(["legacy_continuous", "daily_document"]).has(sourceKind)) fail("diary source kind is invalid");
  const objectId = deterministicDiaryObjectId(logicalSourceKey), revision = value.revision ?? 1;
  if (!Number.isInteger(revision) || revision < 1) fail("canonical revision is invalid");
  let provenance, units;
  if (sourceKind === "legacy_continuous") {
    const dateRange = object(value.date_range, "legacy diary date range");
    provenance = validateProvenance({ historical_read_only: true, source_era: text(value.source_era, "source era"), source_type: "public_diary", source_range: `${logicalSourceKey}:full`, date_range: { start: dateRange.start, end: dateRange.end }, date_basis: "source_heading" });
    units = extractLegacyDiaryUnits({ content, diaryObjectId: objectId, revision });
  } else {
    const date = text(value.date, "daily diary date"), basis = value.date_basis ?? "body_and_filename";
    const dateScope = validateDiaryDateScope({ kind: "single_date", start: date, end: date, basis });
    provenance = validateProvenance({ historical_read_only: true, source_era: text(value.source_era, "source era"), source_type: "public_diary", source_range: `${logicalSourceKey}:full`, date, date_basis: basis });
    units = [{ unit_id: `diary.unit.${sha256(`${objectId}:${revision}:0:${chars(content).length}`).slice(0, 32)}`, diary_object_id: objectId, canonical_revision: revision, source_range: diaryRange(objectId, revision, 0, chars(content).length), date_scope: dateScope }];
  }
  const sourceHash = sha256(content), rebuildIdentity = integrityHash({ kind: REAL_DIARY_VERSIONS.ingress, logical_source_key: logicalSourceKey, diary_object_id: objectId, revision, source_hash: sourceHash, units: units.map(({ unit_id, source_range, date_scope }) => ({ unit_id, source_range, date_scope })) });
  const unitIds = units.map((unit) => unit.unit_id);
  return {
    ingress_kind: REAL_DIARY_VERSIONS.ingress,
    canonical_input: { kind: "public_diary", objectId, sourcePointer: `private-diary://${logicalSourceKey}`, content, provenance, metadata: { logical_source_key: logicalSourceKey, source_name: sourceName, source_kind: sourceKind, source_document_hash: sourceHash, rebuild_identity: rebuildIdentity, diary_first_level_unit_ids: unitIds, diary_first_level_unit_set_hash: integrityHash(unitIds) } },
    source_document_hash: sourceHash,
    rebuild_identity: rebuildIdentity,
    first_level_units: units,
    repo_safe_manifest_entry: { logical_source_key: logicalSourceKey, source_name: sourceName, source_kind: sourceKind, diary_object_id: objectId, canonical_revision: revision, source_document_hash: sourceHash, provenance, rebuild_identity: rebuildIdentity, first_level_units: units.map(({ unit_id, source_range, date_scope }) => ({ unit_id, source_range, date_scope })), contains_private_body: false },
  };
}

export async function importPreparedDiaryDocuments({ store, preparedDocuments }) {
  if (!store || !Array.isArray(preparedDocuments) || !preparedDocuments.length) fail("store and prepared diary documents are required");
  const imported = [];
  for (const item of preparedDocuments) {
    const input = object(item.canonical_input, "prepared canonical input"), existing = await store.readCanonical(input.objectId);
    let canonical;
    if (existing) {
      if (existing.payload?.metadata?.logical_source_key !== input.metadata.logical_source_key || existing.payload?.metadata?.source_document_hash !== input.metadata.source_document_hash) fail(`prepared diary ${input.objectId} differs from the active canonical revision`);
      canonical = existing;
    } else canonical = await store.createCanonical(input);
    const provenance = canonical.payload.provenance, dateLabel = provenance.date ?? `${provenance.date_range.start}..${provenance.date_range.end}`;
    const parent = await buildM4ParentLocator({ store, diaryObjectId: canonical.object_id, navigationLabels: [dateLabel, "公开日记", canonical.payload.metadata.source_kind] });
    imported.push({ diary_object_id: canonical.object_id, canonical_revision: canonical.revision, parent_locator_id: parent.artifact.artifact_id, idempotent_replay: Boolean(existing) && parent.replay });
  }
  return imported;
}

export function buildRealDiaryIngressManifest(preparedDocuments) {
  if (!Array.isArray(preparedDocuments) || !preparedDocuments.length) fail("prepared diary documents are required");
  const documents = preparedDocuments.map((item) => structuredClone(object(item.repo_safe_manifest_entry, "repo-safe diary manifest entry")));
  const serialized = JSON.stringify(documents);
  if (preparedDocuments.some((item) => serialized.includes(item.canonical_input?.content))) fail("repo-safe diary manifest contains private body");
  return { schema_version: "real-diary-ingress-manifest-v1", ingress_kind: REAL_DIARY_VERSIONS.ingress, contains_private_body: false, canonical_document_count: documents.length, first_level_unit_count: documents.reduce((sum, item) => sum + item.first_level_units.length, 0), documents, manifest_hash: integrityHash(documents) };
}

export function batchDiaryUnits(units, { targetMinChars = 12_000, targetMaxChars = 20_000 } = {}) {
  if (!Array.isArray(units) || !units.length) fail("diary units are required");
  if (!Number.isInteger(targetMinChars) || !Number.isInteger(targetMaxChars) || targetMinChars < 1 || targetMaxChars < targetMinChars) fail("diary batch targets are invalid");
  const out = []; let current = [], size = 0;
  const flush = () => { if (!current.length) return; const unitIds = current.map((unit) => unit.unit_id); out.push({ batch_id: `diary.batch.${sha256(unitIds.join("\n")).slice(0, 24)}`, unit_ids: unitIds, rendered_chars: size }); current = []; size = 0; };
  for (const unit of units) {
    const length = unit.source_range.end_codepoint_exclusive - unit.source_range.start_codepoint;
    if (current.length && size >= targetMinChars && size + length > targetMaxChars) flush();
    if (!current.length && length > targetMaxChars) { current = [unit]; size = length; flush(); continue; }
    current.push(unit); size += length;
  }
  flush(); return out;
}

export function preflightDiaryFirstRead({ effectiveInputBudget, budgetSource, budgetVersion, knownSystemAndDeveloperText = "", agentsText = "", skillText = "", firstReadInstructionText = "", outputContractText = "", renderedUnitsText = "", structureText = "", outputReserve, hiddenRuntimeOverheadReserve, safetyMargin }) {
  text(budgetSource, "preflight budget source"); text(budgetVersion, "preflight budget version");
  for (const [label, value] of Object.entries({ effectiveInputBudget, outputReserve, hiddenRuntimeOverheadReserve, safetyMargin })) if (!Number.isInteger(value) || value < 0) fail(`${label} must be a non-negative integer`);
  const components = { known_system_and_developer: chars(knownSystemAndDeveloperText).length, agents: chars(agentsText).length, skill: chars(skillText).length, first_read_instruction: chars(firstReadInstructionText).length, output_contract: chars(outputContractText).length, units: chars(renderedUnitsText).length, structure_and_file_framing: chars(structureText).length, output_reserve: outputReserve, hidden_runtime_overhead_reserve: hiddenRuntimeOverheadReserve, safety_margin: safetyMargin };
  const required = Object.values(components).reduce((sum, value) => sum + value, 0), identity = { version: REAL_DIARY_VERSIONS.preflight, budget_source: budgetSource, budget_version: budgetVersion, effective_input_budget: effectiveInputBudget, components };
  const result = { ...identity, required_input_budget: required, fits: required <= effectiveInputBudget, preflight_identity: integrityHash(identity), accounting_note: "Hidden system/developer text is not claimed as visible; hidden_runtime_overhead_reserve is the conservative substitute." };
  if (!result.fits) fail(`diary first-read preflight failed: requires ${required}, effective input budget ${effectiveInputBudget}; model was not called`);
  return result;
}

export async function invokeDiaryFirstRead({ preflight, invokeModel }) {
  if (typeof invokeModel !== "function") fail("first-read model adapter is required");
  const result = preflightDiaryFirstRead(preflight);
  return { preflight: result, output: await invokeModel() };
}

export function validateRealDiaryEvidence(input) {
  const value = object(input, "real diary evidence");
  if (!new Set([REAL_DIARY_VERSIONS.evidence, REAL_DIARY_VERSIONS.dualEvidence, REAL_DIARY_VERSIONS.manualResolution]).has(value.kind)) fail("real diary evidence kind is invalid");
  if (value.kind === REAL_DIARY_VERSIONS.manualResolution) {
    for (const field of ["version", "config_version", "batch_id", "canonical_input_fingerprint"]) text(value[field], `real diary manual evidence ${field}`);
    if (!SHA256.test(value.canonical_input_fingerprint)) fail("real diary manual canonical_input_fingerprint must be a SHA-256 hash");
    if (!Array.isArray(value.first_level_unit_ids) || !value.first_level_unit_ids.length || value.first_level_unit_ids.some((id) => typeof id !== "string" || !id.trim())) fail("real diary manual evidence requires first-level unit identities");
    const source = object(value.source_evidence, "real diary manual source evidence");
    if (source.schema_version !== "real-diary-manual-source-evidence-v1") fail("real diary manual source evidence schema is invalid");
    for (const field of ["source_schema_version", "source_artifact_hash", "evidence_class", "canonical_input_fingerprint", "review_rules_hash"]) text(source[field], `real diary manual source evidence ${field}`);
    for (const field of ["source_artifact_hash", "canonical_input_fingerprint", "review_rules_hash"]) if (!SHA256.test(source[field])) fail(`real diary manual source evidence ${field} must be a SHA-256 hash`);
    if (source.canonical_input_fingerprint !== value.canonical_input_fingerprint) fail("real diary manual source fingerprint differs from final evidence");
    if (typeof source.retroactive_formal_evidence !== "boolean") fail("real diary manual source retroactive_formal_evidence must be boolean");
    const models = object(source.models, "real diary manual source models"), prompts = object(source.prompt_versions, "real diary manual prompt versions"), raw = object(source.raw_output_hashes, "real diary manual source raw hashes");
    for (const role of ["primary", "glm", "grok"]) { text(models[role], `real diary manual ${role} model`); text(raw[role], `real diary manual ${role} raw hash`); if (!SHA256.test(raw[role])) fail(`real diary manual ${role} raw hash must be a SHA-256 hash`); }
    for (const role of ["primary", "review"]) text(prompts[role], `real diary manual ${role} prompt version`);
    const resolution = object(value.resolution, "real diary manual resolution identity");
    if (resolution.schema_version !== "real-diary-manual-resolution-v1") fail("real diary manual resolution schema is invalid");
    for (const field of ["resolution_id", "decision_authority", "prepared_by", "resolution_hash"]) text(resolution[field], `real diary manual resolution ${field}`);
    if (!SHA256.test(resolution.resolution_hash)) fail("real diary manual resolution_hash must be a SHA-256 hash");
    if (!Number.isInteger(resolution.decision_count) || resolution.decision_count < 1) fail("real diary manual resolution decision_count is invalid");
    const bindings = object(resolution.source_bindings, "real diary manual source bindings");
    for (const field of ["source_artifact_hash", "primary_normalized_hash", "glm_normalized_hash", "grok_normalized_hash"]) { text(bindings[field], `real diary manual binding ${field}`); if (!SHA256.test(bindings[field])) fail(`real diary manual binding ${field} must be a SHA-256 hash`); }
    if (bindings.source_artifact_hash !== source.source_artifact_hash) fail("real diary manual source artifact binding differs from source evidence");
    if (value.final_status !== "MANUAL_RESOLVED" || value.navigation_labels_source !== "glm") fail("real diary manual evidence must be MANUAL_RESOLVED with GLM labels");
    return structuredClone(value);
  }
  if (value.kind === REAL_DIARY_VERSIONS.dualEvidence) {
    for (const field of ["version", "primary_model", "segmentation_prompt_version", "config_version", "batch_id", "canonical_input_fingerprint", "primary_output_hash", "review_rules_hash"]) text(value[field], `real diary dual evidence ${field}`);
    for (const field of ["canonical_input_fingerprint", "primary_output_hash", "review_rules_hash"]) if (!SHA256.test(value[field])) fail(`real diary dual evidence ${field} must be a SHA-256 hash`);
    if (!Array.isArray(value.first_level_unit_ids) || !value.first_level_unit_ids.length) fail("real diary evidence requires first-level unit identities");
    const reviewers = object(value.reviewers, "real diary dual reviewers");
    for (const role of ["glm", "grok"]) {
      const reviewer = object(reviewers[role], `real diary ${role} reviewer`);
      for (const field of ["model", "prompt_version", "raw_output_hash", "normalized_status"]) text(reviewer[field], `real diary ${role} reviewer ${field}`);
      if (!SHA256.test(reviewer.raw_output_hash)) fail(`real diary ${role} reviewer raw_output_hash must be a SHA-256 hash`);
      if (!new Set(["PASS", "FLAGGED"]).has(reviewer.normalized_status)) fail(`real diary ${role} reviewer status is invalid`);
    }
    if (!new Set(["DUAL_PASS", "MANUAL_REVIEW_REQUIRED", "SOL_REVIEW_REQUIRED"]).has(value.consensus_status)) fail("real diary dual consensus is invalid");
    const dualPass = reviewers.glm.normalized_status === "PASS" && reviewers.grok.normalized_status === "PASS";
    if ((value.consensus_status === "DUAL_PASS") !== dualPass) fail("real diary dual consensus differs from reviewer statuses");
    if (dualPass && (value.final_status !== "PASS" || value.navigation_labels_source !== "glm")) fail("dual PASS requires PASS final with GLM labels");
    if (!dualPass) {
      const current = value.consensus_status === "MANUAL_REVIEW_REQUIRED" && value.final_status === "PENDING_MANUAL_REVIEW";
      const legacy = value.consensus_status === "SOL_REVIEW_REQUIRED" && value.final_status === "PENDING_SOL_REVIEW";
      if (!current && !legacy) fail("reviewer disagreement requires pending manual review");
    }
    return structuredClone(value);
  }
  for (const field of ["primary_model", "reviewer_model", "segmentation_prompt_version", "review_prompt_version", "config_version", "batch_id", "canonical_input_fingerprint", "primary_output_hash", "review_output_hash"]) text(value[field], `real diary evidence ${field}`);
  for (const field of ["canonical_input_fingerprint", "primary_output_hash", "review_output_hash"]) if (!SHA256.test(value[field])) fail(`real diary evidence ${field} must be a SHA-256 hash`);
  if (!Array.isArray(value.first_level_unit_ids) || !value.first_level_unit_ids.length) fail("real diary evidence requires first-level unit identities");
  if (value.final_status === "SOL_RESOLVED") fail("legacy SOL_RESOLVED evidence is unsupported; use real_diary_manual_resolution_v1");
  if (value.final_status !== "PASS") fail("real diary evidence is not final");
  return structuredClone(value);
}

export function repoSafeDerivationManifest({ ingressManifestHash, batches, evidence }) {
  text(ingressManifestHash, "ingress manifest hash");
  if (!Array.isArray(batches) || !Array.isArray(evidence)) fail("derivation batches and evidence are required");
  const checkedEvidence = evidence.map(validateRealDiaryEvidence);
  const body = { schema_version: "real-diary-derivation-manifest-v1", contains_private_body: false, ingress_manifest_hash: ingressManifestHash, batches: structuredClone(batches), evidence: checkedEvidence.map((item) => item.kind === REAL_DIARY_VERSIONS.manualResolution ? ({ kind: item.kind, version: item.version, config_version: item.config_version, batch_id: item.batch_id, first_level_unit_ids: item.first_level_unit_ids, canonical_input_fingerprint: item.canonical_input_fingerprint, source_evidence: item.source_evidence, resolution: item.resolution, final_status: item.final_status, navigation_labels_source: item.navigation_labels_source }) : item.kind === REAL_DIARY_VERSIONS.dualEvidence ? ({ kind: item.kind, primary_model: item.primary_model, segmentation_prompt_version: item.segmentation_prompt_version, config_version: item.config_version, batch_id: item.batch_id, first_level_unit_ids: item.first_level_unit_ids, canonical_input_fingerprint: item.canonical_input_fingerprint, primary_output_hash: item.primary_output_hash, review_rules_hash: item.review_rules_hash, reviewers: item.reviewers, consensus_status: item.consensus_status, final_status: item.final_status, ...(item.navigation_labels_source ? { navigation_labels_source: item.navigation_labels_source } : {}) }) : ({ kind: item.kind, primary_model: item.primary_model, reviewer_model: item.reviewer_model, segmentation_prompt_version: item.segmentation_prompt_version, review_prompt_version: item.review_prompt_version, config_version: item.config_version, batch_id: item.batch_id, first_level_unit_ids: item.first_level_unit_ids, canonical_input_fingerprint: item.canonical_input_fingerprint, primary_output_hash: item.primary_output_hash, review_output_hash: item.review_output_hash, final_status: item.final_status })) };
  return { ...body, manifest_hash: integrityHash(body) };
}
