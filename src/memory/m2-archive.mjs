import { integrityHash, normalizeVisibleMainlineRecord, validateEnvelope, validateProvenance } from "./contracts.mjs";
import { validateManualSemanticFinal, validateManualSemanticSeamFinal } from "./m2-manual-final.mjs";

export const M2_DEFAULTS = Object.freeze({ target_body_chars: 40_000, halo_body_chars: 5_000, packing_version: "m2-packing-v1", boundary_mode: "message" });
export const ATTACHMENT_PLACEHOLDERS = Object.freeze({ image: "[图片]", video: "[视频]", audio: "[音频]", file: "[文件]", unknown: "[附件]" });
const SEAM_HINTS = new Set(["KEEP_SPLIT_CANDIDATE", "MERGE_CANDIDATE", "NEEDS_REVIEW"]);
const SEAM_DECISIONS = new Set(["KEEP_SPLIT", "MERGE_ACROSS_BLOCK", "FLAGGED", "NEEDS_REVIEW"]);

function requiredText(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} must be non-empty text`);
  return value;
}

function parseObject(raw, label) {
  let value = raw;
  if (typeof raw === "string") {
    try { value = JSON.parse(raw); } catch { throw new Error(`${label} is not valid JSON`); }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value;
}

function chars(text) { return [...text].length; }
export function renderArchiveMessageBody(message) {
  const parts = [];
  if (message.attachment_kinds?.length) parts.push(message.attachment_kinds.map((kind) => ATTACHMENT_PLACEHOLDERS[kind]).join(""));
  if (message.text) parts.push(message.text);
  if (message.visible_multimodal_text?.length) parts.push(...message.visible_multimodal_text);
  return parts.join("\n");
}
export function archiveMessageBodyChars(message) { return chars(renderArchiveMessageBody(message)); }
function range(ids) { return ids.length ? { start_id: ids[0], end_id: ids.at(-1), message_ids: [...ids] } : { start_id: null, end_id: null, message_ids: [] }; }
function equal(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function stableId(prefix, value) { return `${prefix}.${integrityHash(value).slice(0, 32)}`; }

export function candidateRevisionId(block, processing) {
  const candidateId = stableId("m2.candidate", { block_id: block.block_id });
  return stableId("m2.revision", { candidate_id: candidateId, versions: processing });
}

export function seamArtifactId(left, right, leftCandidate, rightCandidate, processing) {
  return stableId("m2.seam", { left: left.block_id, right: right.block_id, left_revision: leftCandidate.revision_id, right_revision: rightCandidate.revision_id, versions: processing });
}

export function reviewArtifactId(candidate, processing) {
  return stableId("m2.review", { candidate_revision_id: candidate.revision_id, versions: processing });
}

export function sealedHandoffId(source, processing) {
  return stableId("m2.handoff", { object_id: source.object_id, revision: source.revision, processing });
}

export function archiveSource(envelope) {
  const canonical = validateEnvelope(envelope);
  if (!canonical.source_pointer.startsWith("synthetic://")) throw new Error("M2 accepts synthetic archive sources only");
  const provenance = validateProvenance(canonical.payload?.provenance);
  if (provenance.source_type !== "archive") throw new Error("M2 requires a canonical archive source");
  if (!Array.isArray(canonical.payload.content) || !canonical.payload.content.length) throw new Error("archive source requires ordered messages");
  const seen = new Set();
  const messages = canonical.payload.content.map((raw, index) => {
    const id = requiredText(raw?.id, `message ${index} ID`);
    if (seen.has(id)) throw new Error(`duplicate archive message ID: ${id}`);
    seen.add(id);
    const normalized = normalizeVisibleMainlineRecord(raw);
    if (normalized.source_era !== provenance.source_era) throw new Error(`message ${id} source era differs from canonical provenance`);
    return { id, ...normalized };
  });
  return { object_id: canonical.object_id, revision: canonical.revision, source_pointer: canonical.source_pointer, provenance, messages };
}

export function analyzeArchiveExchanges(messages, { allow_consecutive_users = false } = {}) {
  const units = [];
  let index = 0;
  while (index < messages.length) {
    if (messages[index].role !== "user") throw new Error(`exchange must start with user at message ${messages[index].id}`);
    const first = index++;
    if (allow_consecutive_users) while (index < messages.length && messages[index].role === "user") index++;
    const afterUsers = index;
    while (index < messages.length && messages[index].role === "assistant") index++;
    if (index === afterUsers) {
      if (index === messages.length) return { units, complete_after: first, incomplete_tail: range(messages.slice(first).map((message) => message.id)) };
      throw new Error(`user message ${messages[first].id} has no assistant response before the next user message`);
    }
    units.push([first, index]);
  }
  return { units, complete_after: messages.length, incomplete_tail: range([]) };
}

function packingUnits(messages, mode) {
  if (mode === "message") return messages.map((_, index) => [index, index + 1]);
  if (mode === "complete_exchange") return analyzeArchiveExchanges(messages).units;
  if (mode === "complete_exchange_multi_user") return analyzeArchiveExchanges(messages, { allow_consecutive_users: true }).units;
  throw new Error(`unsupported boundary_mode: ${mode}`);
}

export function packArchiveMessageRange(source, options = {}, selected = {}) {
  const config = { ...M2_DEFAULTS, ...options };
  for (const key of ["target_body_chars", "halo_body_chars"]) {
    if (!Number.isInteger(config[key]) || config[key] < 1) throw new Error(`invalid ${key}`);
  }
  requiredText(config.packing_version, "packing version");
  const messages = source.messages;
  if (!Array.isArray(messages) || !messages.length) throw new Error("archive source has no messages");
  const startIndex = selected.start_index ?? 0;
  const endIndex = selected.end_index ?? messages.length;
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) || startIndex < 0 || endIndex > messages.length || startIndex >= endIndex) throw new Error("invalid archive packing range");
  const allUnits = packingUnits(messages, config.boundary_mode);
  const units = allUnits.filter(([first, after]) => first >= startIndex && after <= endIndex);
  if (!units.length || units[0][0] !== startIndex || units.at(-1)[1] !== endIndex) throw new Error("packing range must align with complete boundary units");
  const cores = [];
  let start = units[0][0];
  let size = 0;
  for (const [first, after] of units) {
    const nextSize = messages.slice(first, after).reduce((sum, message) => sum + archiveMessageBodyChars(message), 0);
    if (first > start && size + nextSize > config.target_body_chars) {
      cores.push([start, first]);
      start = first;
      size = 0;
    }
    size += nextSize;
  }
  cores.push([start, endIndex]);
  return cores.map(([first, after], ordinal) => {
    let left = first, unitIndex = allUnits.findIndex((unit) => unit[1] === first);
    let haloSize = 0;
    while (unitIndex >= 0 && haloSize < config.halo_body_chars) {
      const unit = allUnits[unitIndex--]; left = unit[0];
      haloSize += messages.slice(unit[0], unit[1]).reduce((sum, message) => sum + archiveMessageBodyChars(message), 0);
    }
    let right = after; unitIndex = allUnits.findIndex((unit) => unit[0] === after);
    haloSize = 0;
    while (unitIndex >= 0 && unitIndex < allUnits.length && haloSize < config.halo_body_chars) {
      const unit = allUnits[unitIndex++]; right = unit[1];
      haloSize += messages.slice(unit[0], unit[1]).reduce((sum, message) => sum + archiveMessageBodyChars(message), 0);
    }
    const coreIds = messages.slice(first, after).map((m) => m.id);
    const leftIds = messages.slice(left, first).map((m) => m.id);
    const rightIds = messages.slice(after, right).map((m) => m.id);
    const identity = { object_id: source.object_id, revision: source.revision, packing_version: config.packing_version, target_body_chars: config.target_body_chars, halo_body_chars: config.halo_body_chars, first, after };
    return {
      block_id: stableId("m2.block", identity), ordinal,
      depends_on: { object_id: source.object_id, revision: source.revision },
      core: range(coreIds), left_halo: range(leftIds), right_halo: range(rightIds),
      source_range: { canonical: source.provenance.source_range, core: range(coreIds), left_halo: range(leftIds), right_halo: range(rightIds) },
      core_body_chars: messages.slice(first, after).reduce((n, m) => n + archiveMessageBodyChars(m), 0),
      processing: { ...config }, provenance: structuredClone(source.provenance), state: "CANDIDATE",
    };
  });
}

export function packArchiveMessages(source, options = {}) {
  return packArchiveMessageRange(source, options, { start_index: 0, end_index: source.messages.length });
}

export function validateMechanicalBlocks(source, blocks, options = {}) {
  if (!Array.isArray(blocks) || !blocks.length) throw new Error("mechanical blocks are required");
  const known = new Set(source.messages.map((m) => m.id));
  const covered = new Set();
  const flattened = [];
  for (const block of blocks) {
    for (const id of block?.core?.message_ids ?? []) {
      if (!known.has(id)) throw new Error(`unknown message ID: ${id}`);
      if (covered.has(id)) throw new Error(`illegal CORE overlap: ${id}`);
      covered.add(id);
      flattened.push(id);
    }
  }
  if (covered.size !== known.size) throw new Error("CORE omission");
  if (!equal(flattened, source.messages.map((m) => m.id))) throw new Error("CORE source order or range mismatch");
  const expected = packArchiveMessages(source, options);
  if (expected.length !== blocks.length) throw new Error("mechanical block count mismatch");
  for (let i = 0; i < blocks.length; i++) {
    const actual = blocks[i];
    const target = expected[i];
    if (!equal(actual.depends_on, target.depends_on)) throw new Error("stale canonical revision");
    if (!equal(actual.core, target.core) || !equal(actual.source_range, target.source_range)) throw new Error("CORE source range mismatch");
    if (!equal(actual.left_halo, target.left_halo) || !equal(actual.right_halo, target.right_halo)) throw new Error("halo boundary mismatch");
    if (!equal(actual.processing, target.processing) || actual.block_id !== target.block_id || actual.ordinal !== i) throw new Error("packing version or block identity mismatch");
    if (!equal(validateProvenance(actual.provenance), source.provenance)) throw new Error("block provenance mismatch");
  }
  return true;
}

function validateMechanicalCoverage(source, blocks) {
  if (!Array.isArray(blocks) || !blocks.length) throw new Error("mechanical blocks are required");
  const known = new Set(source.messages.map((message) => message.id));
  const covered = new Set();
  const flattened = [];
  for (const block of blocks) {
    for (const id of block?.core?.message_ids ?? []) {
      if (!known.has(id)) throw new Error(`unknown message ID: ${id}`);
      if (covered.has(id)) throw new Error(`illegal CORE overlap: ${id}`);
      covered.add(id);
      flattened.push(id);
    }
  }
  if (covered.size !== known.size) throw new Error("CORE omission");
  if (!equal(flattened, source.messages.map((message) => message.id))) throw new Error("CORE source order or range mismatch");
}

export function validateAppendStableMechanicalBlocks(source, blocks, candidates, evidence, options = {}, fingerprintMessages = source.messages) {
  validateMechanicalCoverage(source, blocks);
  if (!Array.isArray(fingerprintMessages) || fingerprintMessages.length !== source.messages.length) throw new Error("append-stable fingerprint source length mismatch");
  const normalizedFingerprintMessages = fingerprintMessages.map((raw, index) => ({ id: requiredText(raw?.id, `fingerprint message ${index} ID`), ...normalizeVisibleMainlineRecord(raw) }));
  if (!equal(normalizedFingerprintMessages, source.messages)) throw new Error("append-stable fingerprint source differs from canonical messages");
  if (!Array.isArray(candidates) || candidates.length !== blocks.length) throw new Error("append-stable validation requires every candidate");
  if (!Array.isArray(evidence) || evidence.length !== blocks.length) throw new Error("append-stable validation requires per-package evidence");
  const positions = new Map(source.messages.map((message, index) => [message.id, index]));
  const seenEpochFingerprints = new Set();
  const epochs = [];
  let priorFingerprint = null;
  for (let index = 0; index < blocks.length; index++) {
    const item = evidence[index];
    const block = blocks[index];
    const candidate = candidates[index];
    if (!item || typeof item !== "object") throw new Error("append-stable package evidence is invalid");
    requiredText(item.package_id, "append-stable package ID");
    const fingerprint = requiredText(item.source_fingerprint, "append-stable source fingerprint");
    if (!/^[a-f0-9]{64}$/.test(fingerprint)) throw new Error("append-stable source fingerprint is invalid");
    if (item.ordinal !== index || block.ordinal !== index) throw new Error("append-stable package ordinal is not continuous");
    if (item.block_id !== block.block_id || item.candidate_revision_id !== candidate?.revision_id) throw new Error("append-stable package identity binding mismatch");
    if (item.source_object_id !== undefined && item.source_object_id !== source.object_id) throw new Error("append-stable source object identity mismatch");
    if (fingerprint !== priorFingerprint) {
      if (seenEpochFingerprints.has(fingerprint)) throw new Error("append-stable source fingerprint reappears non-contiguously");
      seenEpochFingerprints.add(fingerprint);
      epochs.push({ fingerprint, first: index, after: index + 1, sourceCount: item.source_message_count });
      priorFingerprint = fingerprint;
    } else {
      if (epochs.at(-1).sourceCount !== item.source_message_count) throw new Error("append-stable epoch scan count is inconsistent");
      epochs.at(-1).after = index + 1;
    }
  }
  let nextStartIndex = 0, previousScanCount = 0;
  for (const epoch of epochs) {
    const epochBlocks = blocks.slice(epoch.first, epoch.after);
    const firstId = epochBlocks[0].core.start_id;
    const lastId = epochBlocks.at(-1).core.end_id;
    const startIndex = positions.get(firstId);
    const lastIndex = positions.get(lastId);
    if (startIndex === undefined || lastIndex === undefined || lastIndex < startIndex) throw new Error("append-stable epoch CORE boundary is unknown");
    const endIndex = lastIndex + 1;
    if (startIndex !== nextStartIndex) throw new Error("append-stable epoch coverage is not continuous");
    const scanCount = epoch.sourceCount === undefined ? endIndex : epoch.sourceCount;
    if (!Number.isInteger(scanCount) || scanCount < endIndex || scanCount < previousScanCount || scanCount > source.messages.length) throw new Error("append-stable epoch scan count is invalid");
    if (integrityHash(fingerprintMessages.slice(0, scanCount)) !== epoch.fingerprint) throw new Error("append-stable epoch source fingerprint mismatch");
    const prefixSource = { ...source, messages: source.messages.slice(0, scanCount) };
    const expected = packArchiveMessageRange(prefixSource, options, { start_index: startIndex, end_index: scanCount });
    if (epochBlocks.length > expected.length || (scanCount === endIndex && expected.length !== epochBlocks.length)) throw new Error("append-stable epoch mechanical block count mismatch");
    for (let local = 0; local < epochBlocks.length; local++) {
      const actual = epochBlocks[local];
      const target = { ...expected[local], ordinal: epoch.first + local };
      if (!equal(actual.depends_on, target.depends_on)) throw new Error("stale canonical revision");
      if (!equal(actual.core, target.core) || !equal(actual.source_range, target.source_range)) throw new Error("append-stable CORE source range mismatch");
      if (!equal(actual.left_halo, target.left_halo) || !equal(actual.right_halo, target.right_halo)) throw new Error("append-stable halo boundary mismatch");
      if (!equal(actual.processing, target.processing) || actual.block_id !== target.block_id || actual.ordinal !== target.ordinal || actual.core_body_chars !== target.core_body_chars) throw new Error("append-stable packing version or block identity mismatch");
      if (!equal(validateProvenance(actual.provenance), source.provenance)) throw new Error("append-stable block provenance mismatch");
    }
    nextStartIndex = endIndex;
    previousScanCount = scanCount;
  }
  if (nextStartIndex !== source.messages.length) throw new Error("append-stable final epoch does not reach current source head");
  if (epochs.at(-1).fingerprint !== integrityHash(fingerprintMessages)) throw new Error("append-stable final epoch fingerprint is not current");
  return true;
}

function contiguousSegments(coreIds, segments) {
  if (!Array.isArray(segments) || !segments.length) throw new Error("semantic segments are required");
  const positions = new Map(coreIds.map((id, i) => [id, i]));
  let next = 0;
  for (const segment of segments) {
    const start = positions.get(segment?.start_id);
    const end = positions.get(segment?.end_id);
    if (start === undefined || end === undefined) throw new Error("semantic boundary uses unknown or halo message ID");
    if (start !== next || end < start) throw new Error("semantic segment omission, overlap or order mismatch");
    requiredText(segment.reason, "semantic boundary reason");
    next = end + 1;
  }
  if (next !== coreIds.length) throw new Error("semantic segment omission");
  return true;
}

export function createBoundaryResolution(candidate, review, { reviewer, reason, decision, segments, labels }) {
  if (!["ACCEPT_SEGMENTS", "REPLACE_SEGMENTS"].includes(decision)) throw new Error("invalid boundary resolution decision");
  if (review?.candidate_revision_id !== candidate.revision_id || !["PASS", "FLAGGED"].includes(review.boundary_review)) throw new Error("boundary resolution requires the candidate review");
  if (decision === "ACCEPT_SEGMENTS" && review.boundary_review !== "FLAGGED") throw new Error("ACCEPT_SEGMENTS requires a flagged review");
  const finalSegments = decision === "ACCEPT_SEGMENTS" ? candidate.segments : segments;
  contiguousSegments(candidate.core.message_ids, finalSegments);
  const finalLabels = decision === "ACCEPT_SEGMENTS" ? review.labels : labels;
  if (decision === "ACCEPT_SEGMENTS" && segments !== undefined && !equal(segments, candidate.segments)) throw new Error("accepted segments cannot change candidate");
  if (!Array.isArray(finalLabels) || finalLabels.length !== finalSegments.length) throw new Error("boundary resolution labels are incomplete");
  for (let i = 0; i < finalLabels.length; i++) {
    if (finalLabels[i].start_id !== finalSegments[i].start_id || finalLabels[i].end_id !== finalSegments[i].end_id || chars(requiredText(finalLabels[i].label, "resolution navigation label")) > 32) throw new Error("boundary resolution label mismatch");
  }
  const basis = { candidate_revision_id: candidate.revision_id, review_id: review.review_id, reviewer: requiredText(reviewer, "resolution reviewer"), reason: requiredText(reason, "resolution reason"), decision, segments: structuredClone(finalSegments), labels: structuredClone(finalLabels) };
  return { ...basis, resolution_id: stableId("m2.boundary-resolution", basis), created_at: new Date().toISOString() };
}

export function createSeamResolution(seam, { reviewer, reason, decision }) {
  if (!["FLAGGED", "NEEDS_REVIEW"].includes(seam?.decision)) throw new Error("seam resolution requires an unresolved seam");
  if (!["KEEP_SPLIT", "MERGE_ACROSS_BLOCK"].includes(decision)) throw new Error("invalid seam resolution decision");
  const basis = { seam_id: seam.seam_id, reviewer: requiredText(reviewer, "resolution reviewer"), reason: requiredText(reason, "resolution reason"), decision };
  return { ...basis, resolution_id: stableId("m2.seam-resolution", basis), created_at: new Date().toISOString() };
}

function verifiedResolution(resolution, prefix, fields) {
  if (!resolution || Object.entries(fields).some(([key, value]) => !equal(resolution[key], value)) || resolution.resolution_id !== stableId(prefix, fields) || !Number.isFinite(Date.parse(resolution.created_at))) throw new Error("resolution identity or integrity mismatch");
}

export function createCandidateRevision(block, geminiRaw, processing) {
  const result = parseObject(geminiRaw, "Gemini split output");
  contiguousSegments(block.core.message_ids, result.segments);
  const versions = { schema_version: requiredText(processing?.schema_version, "schema version"), prompt_version: requiredText(processing?.prompt_version, "Gemini prompt version"), model_version: requiredText(processing?.model_version, "Gemini model version") };
  const candidateId = stableId("m2.candidate", { block_id: block.block_id });
  return {
    candidate_id: candidateId,
    revision_id: candidateRevisionId(block, versions),
    block_id: block.block_id, depends_on: structuredClone(block.depends_on),
    core: structuredClone(block.core), halo: { left: structuredClone(block.left_halo), right: structuredClone(block.right_halo) },
    source_range: structuredClone(block.source_range), provenance: structuredClone(block.provenance),
    processing: versions, state: "CANDIDATE", segments: structuredClone(result.segments),
  };
}

export function createGlmReview(candidate, glmRaw, processing) {
  const result = parseObject(glmRaw, "GLM review output");
  if (!new Set(["PASS", "FLAGGED"]).has(result.boundary_review)) throw new Error("GLM boundary review must be PASS or FLAGGED");
  if (!Array.isArray(result.labels) || result.labels.length !== candidate.segments.length) throw new Error("GLM labels must cover each semantic segment");
  for (let i = 0; i < result.labels.length; i++) {
    const label = result.labels[i];
    const segment = candidate.segments[i];
    if (label.start_id !== segment.start_id || label.end_id !== segment.end_id) throw new Error("GLM label range mismatch");
    if (chars(requiredText(label.label, "GLM navigation label")) > 32) throw new Error("GLM navigation label is not thin");
  }
  return {
    review_id: reviewArtifactId(candidate, { schema_version: processing.schema_version, prompt_version: processing.prompt_version, model_version: processing.model_version }),
    candidate_revision_id: candidate.revision_id, depends_on: structuredClone(candidate.depends_on),
    source_range: structuredClone(candidate.source_range), provenance: structuredClone(candidate.provenance),
    processing: { schema_version: requiredText(processing?.schema_version, "schema version"), prompt_version: requiredText(processing?.prompt_version, "GLM prompt version"), model_version: requiredText(processing?.model_version, "GLM model version") },
    boundary_review: result.boundary_review, labels: structuredClone(result.labels),
  };
}

export function parseGeminiSeamCandidate(raw) {
  const gemini = parseObject(raw, "Gemini seam output");
  if (!SEAM_HINTS.has(gemini.candidate)) throw new Error("invalid Gemini seam candidate");
  requiredText(gemini.reason, "Gemini seam reason");
  return structuredClone(gemini);
}

export function createSeamArtifact(left, right, leftCandidate, rightCandidate, geminiRaw, glmRaw, processing) {
  if (right.ordinal !== left.ordinal + 1 || !equal(left.depends_on, right.depends_on)) throw new Error("seam blocks are not adjacent canonical ranges");
  if (leftCandidate?.block_id !== left.block_id || rightCandidate?.block_id !== right.block_id || !equal(leftCandidate.depends_on, left.depends_on) || !equal(rightCandidate.depends_on, right.depends_on)) throw new Error("seam candidate revision does not match adjacent blocks");
  const gemini = parseGeminiSeamCandidate(geminiRaw);
  const glm = parseObject(glmRaw, "GLM seam output");
  if (!new Set(["PASS", "FLAGGED"]).has(glm.boundary_review)) throw new Error("invalid GLM seam review");
  const decision = glm.boundary_review === "FLAGGED" ? "FLAGGED" : gemini.candidate === "NEEDS_REVIEW" ? "NEEDS_REVIEW" : gemini.candidate === "MERGE_CANDIDATE" ? "MERGE_ACROSS_BLOCK" : "KEEP_SPLIT";
  const versions = {
    schema_version: requiredText(processing?.schema_version, "schema version"),
    gemini_prompt_version: requiredText(processing?.gemini_prompt_version, "Gemini seam prompt version"),
    gemini_model_version: requiredText(processing?.gemini_model_version, "Gemini model version"),
    glm_prompt_version: requiredText(processing?.glm_prompt_version, "GLM seam prompt version"),
    glm_model_version: requiredText(processing?.glm_model_version, "GLM model version"),
  };
  return {
    seam_id: seamArtifactId(left, right, leftCandidate, rightCandidate, versions),
    left_block: left.block_id, right_block: right.block_id,
    left_candidate_revision_id: leftCandidate.revision_id, right_candidate_revision_id: rightCandidate.revision_id,
    depends_on: structuredClone(left.depends_on),
    canonical_ranges: { left: structuredClone(left.core), right: structuredClone(right.core) },
    provenance: structuredClone(left.provenance), review_basis: { gemini: structuredClone(gemini), glm: structuredClone(glm) },
    decision, reviewer: decision === "FLAGGED" || decision === "NEEDS_REVIEW" ? "pending-sol-review" : "gemini-candidate-plus-glm-pass",
    processing: versions,
  };
}

export function assertSealable({ source, blocks, candidates, reviews, seams, operation, packingOptions = {}, appendStableEvidence = null, appendStableSourceMessages = null, resolutions = {}, manualSemanticFinals = {}, manualSemanticSeamFinals = {}, manualFinalAllowlist = { packages: [], seams: [] } }) {
  if (appendStableEvidence === null) validateMechanicalBlocks(source, blocks, packingOptions);
  else validateAppendStableMechanicalBlocks(source, blocks, candidates, appendStableEvidence, packingOptions, appendStableSourceMessages ?? source.messages);
  if (operation?.status !== "completed") throw new Error("unfinished operation cannot SEALED archive");
  if (operation.result_ref !== source.object_id) throw new Error("completed operation does not belong to this canonical archive");
  if (candidates?.length !== blocks.length || reviews?.length !== blocks.length) throw new Error("every block requires a candidate and a semantic evidence slot");
  if (seams?.length !== Math.max(0, blocks.length - 1)) throw new Error("every adjacent mechanical block requires seam evidence slot");
  for (const id of Object.keys(resolutions.boundaries ?? {})) if (!candidates.some((candidate, i) => candidate.revision_id === id && ["PASS", "FLAGGED"].includes(reviews[i]?.boundary_review))) throw new Error("boundary resolution refers to an unrelated review");
  for (const id of Object.keys(resolutions.seams ?? {})) if (!seams.some((seam) => seam?.seam_id === id && ["FLAGGED", "NEEDS_REVIEW"].includes(seam.decision))) throw new Error("seam resolution refers to an unrelated or resolved seam");
  for (let i = 0; i < blocks.length; i++) {
    const candidate = candidates[i]; const review = reviews[i]; const block = blocks[i];
    if (candidate?.block_id !== block.block_id || !equal(candidate.depends_on, block.depends_on) || !equal(candidate.core, block.core) || !equal(candidate.source_range, block.source_range) || !equal(candidate.halo, { left: block.left_halo, right: block.right_halo })) throw new Error("candidate revision or source range mismatch");
    if (candidate.state !== "CANDIDATE" || candidate.revision_id !== candidateRevisionId(block, candidate.processing)) throw new Error("candidate revision identity mismatch");
    if (!equal(validateProvenance(candidate.provenance), block.provenance)) throw new Error("candidate provenance mismatch");
    contiguousSegments(block.core.message_ids, candidate.segments);
    const manual = manualSemanticFinals[candidate.revision_id];
    if (manual) {
      if (review || resolutions.boundaries?.[candidate.revision_id]) throw new Error("manual semantic final cannot masquerade as model review or boundary resolution");
      const completeExchangeBoundaryAfterIds = source.messages.filter((message, index) => message.role === "assistant" && (index === source.messages.length - 1 || source.messages[index + 1].role === "user" || source.messages[index + 1].source_frame !== message.source_frame)).map((message) => message.id);
      validateManualSemanticFinal(manual, candidate, manual, { allowlist: manualFinalAllowlist.packages, completeExchangeBoundaryAfterIds });
      continue;
    }
    if (review?.candidate_revision_id !== candidate.revision_id || review.review_id !== reviewArtifactId(candidate, review.processing) || !equal(review.depends_on, block.depends_on) || !["PASS", "FLAGGED"].includes(review.boundary_review) || !equal(validateProvenance(review.provenance), block.provenance) || !equal(review.source_range, block.source_range)) throw new Error("GLM boundary review is missing or invalid");
    if (review.labels.length !== candidate.segments.length) throw new Error("GLM labels are incomplete");
    for (let j = 0; j < review.labels.length; j++) {
      const label = review.labels[j]; const segment = candidate.segments[j];
      if (label.start_id !== segment.start_id || label.end_id !== segment.end_id || chars(requiredText(label.label, "GLM navigation label")) > 32) throw new Error("GLM label contract failed");
    }
    const resolution = resolutions.boundaries?.[candidate.revision_id];
    if (review.boundary_review === "FLAGGED" && !resolution) throw new Error("flagged boundary lacks resolution");
    if (resolution) {
      const expected = createBoundaryResolution(candidate, review, resolution);
      verifiedResolution(resolution, "m2.boundary-resolution", { candidate_revision_id: expected.candidate_revision_id, review_id: expected.review_id, reviewer: expected.reviewer, reason: expected.reason, decision: expected.decision, segments: expected.segments, labels: expected.labels });
    }
  }
  for (let i = 0; i < seams.length; i++) {
    const seam = seams[i];
    const seamKey = `${candidates[i].revision_id}:${candidates[i + 1].revision_id}`;
    const manual = manualSemanticSeamFinals[seamKey];
    if (manual) {
      if (seam) throw new Error("manual semantic seam final cannot masquerade as model seam evidence");
      validateManualSemanticSeamFinal(manual, candidates[i], candidates[i + 1], manual, { allowlist: manualFinalAllowlist.seams });
      continue;
    }
    if (seam?.left_block !== blocks[i].block_id || seam?.right_block !== blocks[i + 1].block_id || seam.left_candidate_revision_id !== candidates[i].revision_id || seam.right_candidate_revision_id !== candidates[i + 1].revision_id || seam.seam_id !== seamArtifactId(blocks[i], blocks[i + 1], candidates[i], candidates[i + 1], seam.processing) || !equal(seam.depends_on, blocks[i].depends_on) || !equal(seam.canonical_ranges, { left: blocks[i].core, right: blocks[i + 1].core })) throw new Error("seam adjacency or revision mismatch");
    if (!SEAM_DECISIONS.has(seam.decision)) throw new Error("invalid seam decision");
    const resolution = resolutions.seams?.[seam.seam_id];
    const finalDecision = resolution?.decision ?? seam.decision;
    if (["FLAGGED", "NEEDS_REVIEW"].includes(seam.decision)) {
      if (!resolution) throw new Error("unresolved or flagged seam cannot SEALED archive");
      const expected = createSeamResolution(seam, resolution);
      verifiedResolution(resolution, "m2.seam-resolution", { seam_id: expected.seam_id, reviewer: expected.reviewer, reason: expected.reason, decision: expected.decision });
    } else if (resolution) throw new Error("resolved seam must not be overwritten");
    const hint = seam.review_basis?.gemini?.candidate;
    const glm = seam.review_basis?.glm?.boundary_review;
    if (!["PASS", "FLAGGED"].includes(glm) || !SEAM_HINTS.has(hint) || (!resolution && (glm !== "PASS" || hint === "NEEDS_REVIEW" || (hint === "KEEP_SPLIT_CANDIDATE" ? finalDecision !== "KEEP_SPLIT" : finalDecision !== "MERGE_ACROSS_BLOCK")))) throw new Error("seam decision lacks resolved model evidence");
    if (!equal(validateProvenance(seam.provenance), source.provenance)) throw new Error("seam provenance mismatch");
  }
  const sealedSegments = [];
  for (let i = 0; i < candidates.length; i++) {
    const manual = manualSemanticFinals[candidates[i].revision_id];
    const boundaryResolution = resolutions.boundaries?.[candidates[i].revision_id];
    const finalSegments = manual?.final_segments ?? boundaryResolution?.segments ?? candidates[i].segments;
    const finalLabels = manual?.navigation ?? boundaryResolution?.labels ?? reviews[i].labels;
    const pieces = finalSegments.map((segment, j) => ({
      start_id: segment.start_id, end_id: segment.end_id,
      navigation_labels: manual ? [...finalLabels[j].navigation_labels] : [finalLabels[j].label],
      component_ranges: [{ start_id: segment.start_id, end_id: segment.end_id, candidate_revision_id: candidates[i].revision_id }],
    }));
    const seamKey = i > 0 ? `${candidates[i - 1].revision_id}:${candidates[i].revision_id}` : null;
    const finalSeamDecision = i > 0 ? manualSemanticSeamFinals[seamKey]?.decision ?? resolutions.seams?.[seams[i - 1]?.seam_id]?.decision ?? seams[i - 1]?.decision : null;
    if (i > 0 && finalSeamDecision === "MERGE_ACROSS_BLOCK") {
      const prior = sealedSegments.pop();
      const next = pieces.shift();
      sealedSegments.push({
        start_id: prior.start_id, end_id: next.end_id,
        navigation_labels: [...prior.navigation_labels, ...next.navigation_labels],
        component_ranges: [...prior.component_ranges, ...next.component_ranges],
      });
    }
    sealedSegments.push(...pieces);
  }
  return {
    depends_on: { object_id: source.object_id, revision: source.revision },
    source_range: { canonical: source.provenance.source_range, start_id: source.messages[0].id, end_id: source.messages.at(-1).id },
    provenance: structuredClone(source.provenance),
    block_ids: blocks.map((block) => block.block_id), candidate_revision_ids: candidates.map((candidate) => candidate.revision_id),
    seam_ids: seams.map((seam) => seam?.seam_id ?? null),
    resolution_ids: [...Object.values(resolutions.boundaries ?? {}), ...Object.values(resolutions.seams ?? {})].map((resolution) => resolution.resolution_id),
    semantic_final_artifact_ids: Object.values(manualSemanticFinals).map((artifact) => artifact.artifact_id),
    semantic_seam_final_artifact_ids: Object.values(manualSemanticSeamFinals).map((artifact) => artifact.artifact_id),
    segments: sealedSegments,
    state: "SEALED",
  };
}
