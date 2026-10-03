import { integrityHash } from "./contracts.mjs";

export const MANUAL_SEMANTIC_FINAL_SCHEMA = "manual-semantic-final-v1";
export const MANUAL_SEMANTIC_FINAL_SCOPE = "final-anomaly-20261001";
export const MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE = "reviewer-unavailable-20261002";

function fail(message) { throw new Error(message); }
function text(value, label) { return typeof value === "string" && value.trim() ? value : fail(`${label} is required`); }
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function chars(value) { return [...value].length; }
function stableId(prefix, value) { return `${prefix}.${integrityHash(value).slice(0, 32)}`; }
function solReviewer(value, label) { if (value !== "Sol") fail(`${label} must be Sol`); return value; }

function allowed(actual, entries, fields, label) {
  const match = entries.find((entry) => fields.every((field) => entry[field] === actual[field]));
  if (!match) fail(`${label} identity is not allowlisted`);
  return match;
}

function allowlistedScope(match) {
  const scope = match.scope_id ?? MANUAL_SEMANTIC_FINAL_SCOPE;
  if (!new Set([MANUAL_SEMANTIC_FINAL_SCOPE, MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE]).has(scope)) fail("manual semantic final scope is not supported");
  return scope;
}

function contiguous(coreIds, segments) {
  if (!Array.isArray(segments) || !segments.length) fail("manual final segments are required");
  const positions = new Map(coreIds.map((id, index) => [id, index]));
  let next = 0;
  for (const segment of segments) {
    const start = positions.get(segment?.start_id), end = positions.get(segment?.end_id);
    if (start !== next || end === undefined || end < start) fail("manual final segments have omission, overlap or unknown IDs");
    next = end + 1;
  }
  if (next !== coreIds.length) fail("manual final segments do not cover candidate CORE");
  return positions;
}

function normalizedNavigation(segments, navigation) {
  if (!Array.isArray(navigation) || navigation.length !== segments.length) fail("manual final navigation labels are incomplete");
  return navigation.map((entry, index) => {
    const segment = segments[index];
    if (entry?.start_id !== segment.start_id || entry?.end_id !== segment.end_id) fail("manual final navigation range mismatch");
    if (!Array.isArray(entry.navigation_labels) || !entry.navigation_labels.length) fail("every manual final segment requires a navigation label");
    const labels = entry.navigation_labels.map((value) => text(value, "manual final navigation label"));
    if (labels.some((value) => chars(value) > 32)) fail("manual final navigation label exceeds 32 characters");
    if (new Set(labels).size !== labels.length) fail("manual final navigation labels must be deduplicated");
    if (!Array.isArray(entry.label_provenance) || entry.label_provenance.length !== labels.length) fail("manual final label provenance is incomplete");
    const provenance = entry.label_provenance.map((value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) fail("manual final label provenance must be an object");
      return structuredClone(value);
    });
    return { start_id: segment.start_id, end_id: segment.end_id, navigation_labels: labels, label_provenance: provenance };
  });
}

export function createManualSemanticFinal(candidate, identity, input, { allowlist = [], completeExchangeBoundaryAfterIds = [] } = {}) {
  if (!candidate?.revision_id || candidate.block_id !== identity?.block_id || candidate.revision_id !== identity?.candidate_revision_id) fail("manual final candidate identity mismatch");
  const fields = ["source_object_id", "package_id", "block_id", "input_fingerprint", "source_fingerprint", "candidate_revision_id"];
  const scopeId = allowlistedScope(allowed(identity, allowlist, fields, "manual semantic final"));
  const segments = structuredClone(input?.final_segments);
  contiguous(candidate.core.message_ids, segments);
  const complete = new Set(completeExchangeBoundaryAfterIds);
  for (const segment of segments.slice(0, -1)) if (!complete.has(segment.end_id)) fail("manual final segment cuts a complete exchange");
  const navigation = normalizedNavigation(segments, input?.navigation);
  const basis = {
    artifact_kind: "manual_semantic_final",
    schema_version: MANUAL_SEMANTIC_FINAL_SCHEMA,
    scope_id: scopeId,
    reviewer: solReviewer(input?.reviewer, "manual final reviewer"),
    reviewer_kind: "human",
    ...Object.fromEntries(fields.map((field) => [field, text(identity[field], `manual final ${field}`)])),
    decision_document: text(input?.decision_document, "manual final decision document"),
    decision_document_commit: text(input?.decision_document_commit, "manual final decision document commit"),
    final_segments: segments,
    navigation,
  };
  const artifact_id = stableId("m2.manual-semantic-final", basis);
  const body = { ...basis, artifact_id };
  return { ...body, integrity: integrityHash(body), created_at: new Date().toISOString() };
}

export function validateManualSemanticFinal(artifact, candidate, identity, options = {}) {
  if (!artifact || artifact.artifact_kind !== "manual_semantic_final" || artifact.schema_version !== MANUAL_SEMANTIC_FINAL_SCHEMA) fail("invalid manual semantic final artifact kind");
  const { integrity, created_at, ...body } = artifact;
  if (integrity !== integrityHash(body) || body.artifact_id !== stableId("m2.manual-semantic-final", Object.fromEntries(Object.entries(body).filter(([key]) => key !== "artifact_id"))) || !Number.isFinite(Date.parse(created_at))) fail("manual semantic final integrity mismatch");
  const recreated = createManualSemanticFinal(candidate, identity, {
    reviewer: artifact.reviewer,
    decision_document: artifact.decision_document,
    decision_document_commit: artifact.decision_document_commit,
    final_segments: artifact.final_segments,
    navigation: artifact.navigation,
  }, options);
  const { created_at: _created, ...expected } = recreated;
  const { created_at: _actualCreated, ...actual } = artifact;
  if (!same(actual, expected)) fail("manual semantic final artifact differs from validated content");
  return artifact;
}

export function createManualSemanticSeamFinal(left, right, identity, input, { allowlist = [] } = {}) {
  const fields = ["source_object_id", "left_package_id", "right_package_id", "left_block_id", "right_block_id", "left_candidate_revision_id", "right_candidate_revision_id", "left_end_id", "right_start_id"];
  const scopeId = allowlistedScope(allowed(identity, allowlist, fields, "manual semantic seam final"));
  if (left?.block_id !== identity.left_block_id || right?.block_id !== identity.right_block_id || left.revision_id !== identity.left_candidate_revision_id || right.revision_id !== identity.right_candidate_revision_id || left.core.end_id !== identity.left_end_id || right.core.start_id !== identity.right_start_id) fail("manual semantic seam final adjacency identity mismatch");
  if (!new Set(["KEEP_SPLIT", "MERGE_ACROSS_BLOCK"]).has(input?.decision)) fail("invalid manual semantic seam final decision");
  const basis = {
    artifact_kind: "manual_semantic_seam_final",
    schema_version: "manual-semantic-seam-final-v1",
    scope_id: scopeId,
    reviewer: solReviewer(input?.reviewer, "manual seam reviewer"),
    reviewer_kind: "human",
    ...Object.fromEntries(fields.map((field) => [field, text(identity[field], `manual seam ${field}`)])),
    decision: input.decision,
    decision_document: text(input?.decision_document, "manual seam decision document"),
    decision_document_commit: text(input?.decision_document_commit, "manual seam decision document commit"),
  };
  const artifact_id = stableId("m2.manual-semantic-seam-final", basis);
  const body = { ...basis, artifact_id };
  return { ...body, integrity: integrityHash(body), created_at: new Date().toISOString() };
}

export function validateManualSemanticSeamFinal(artifact, left, right, identity, options = {}) {
  if (!artifact || artifact.artifact_kind !== "manual_semantic_seam_final" || artifact.schema_version !== "manual-semantic-seam-final-v1") fail("invalid manual semantic seam final artifact kind");
  const { integrity, created_at, ...body } = artifact;
  if (integrity !== integrityHash(body) || body.artifact_id !== stableId("m2.manual-semantic-seam-final", Object.fromEntries(Object.entries(body).filter(([key]) => key !== "artifact_id"))) || !Number.isFinite(Date.parse(created_at))) fail("manual semantic seam final integrity mismatch");
  const recreated = createManualSemanticSeamFinal(left, right, identity, {
    reviewer: artifact.reviewer,
    decision: artifact.decision,
    decision_document: artifact.decision_document,
    decision_document_commit: artifact.decision_document_commit,
  }, options);
  const { created_at: _created, ...expected } = recreated;
  const { created_at: _actualCreated, ...actual } = artifact;
  if (!same(actual, expected)) fail("manual semantic seam final artifact differs from validated content");
  return artifact;
}

export function inheritNavigationLabels(finalSegments, historicalCandidate, historicalReview) {
  if (!historicalCandidate?.core?.message_ids || historicalReview?.candidate_revision_id !== historicalCandidate.revision_id || historicalReview.labels?.length !== historicalCandidate.segments?.length) fail("historical GLM review is not mechanically valid");
  const positions = new Map(historicalCandidate.core.message_ids.map((id, index) => [id, index]));
  contiguous(historicalCandidate.core.message_ids, historicalCandidate.segments);
  contiguous(historicalCandidate.core.message_ids, finalSegments);
  const parents = historicalCandidate.segments.map((segment, index) => {
    const label = historicalReview.labels[index];
    if (label?.start_id !== segment.start_id || label?.end_id !== segment.end_id || typeof label.label !== "string" || !label.label.trim() || chars(label.label) > 32) fail("historical GLM label contract failed");
    return { start: positions.get(segment.start_id), end: positions.get(segment.end_id), label: label.label, index };
  });
  return finalSegments.map((segment) => {
    const start = positions.get(segment.start_id), end = positions.get(segment.end_id), labels = [], provenance = [];
    for (const parent of parents) if (parent.start <= end && parent.end >= start && !labels.includes(parent.label)) {
      labels.push(parent.label);
      provenance.push({ kind: "historical_glm_overlap_inheritance", review_id: historicalReview.review_id, candidate_revision_id: historicalCandidate.revision_id, parent_label_index: parent.index, parent_start_id: historicalCandidate.segments[parent.index].start_id, parent_end_id: historicalCandidate.segments[parent.index].end_id });
    }
    if (!labels.length) fail("final segment has no mechanically inheritable navigation label");
    return { start_id: segment.start_id, end_id: segment.end_id, navigation_labels: labels, label_provenance: provenance };
  });
}
