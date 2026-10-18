import { createHash, randomUUID } from "node:crypto";

export const CANONICAL_KINDS = Object.freeze(new Set([
  "archive_record",
  "public_diary",
  "agents_current",
  "agents_history",
  "foreground_current",
  "foreground_revision",
  "foreground_history",
]));

export const DERIVED_KINDS = Object.freeze(new Set([
  "archive_block",
  "candidate_revision",
  "archive_boundary_review",
  "archive_resolution",
  "seam_artifact",
  "sealed_archive_handoff",
  "sealed_locator",
  "diary_span",
  "diary_locator",
  "incidental_review_set",
  "incidental_candidate",
  "cache",
]));

export const CONTROL_KINDS = Object.freeze(new Set([
  "agents_update_proposal",
  "foreground_write_operation",
  "foreground_archive_marker",
  "lifecycle_state",
  "suppression_scope",
  "deletion_marker",
  "operation_checkpoint",
  "diary_segmentation_binding",
  "incidental_review_binding",
  "incidental_event",
  "r3_source_open_receipt",
]));

export const FOREGROUND_ALLOWED_TRIGGERS = Object.freeze(new Set([
  "new-thread",
  "post-compaction",
  "explicit-view",
]));

export const FOREGROUND_SOURCE_LABEL = "NightG 自写的当前眼前页";
export const FOREGROUND_SOFT_LIMIT = 800;
export const CURRENT_CONVERSATION_PRIORITY = "current_conversation_wins";

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{7,127}$/;
const HASH_RE = /^[a-f0-9]{64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertPlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value;
}

function assertText(value, label, { allowEmpty = false } = {}) {
  if (typeof value !== "string" || (!allowEmpty && !value.trim())) throw new Error(`${label} must be a non-empty string`);
  return value;
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
  }
  return value;
}

export function stableJson(value) {
  return JSON.stringify(stableValue(value));
}

export function integrityHash(value) {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

export function verifyIntegrity(value, expectedHash) {
  if (!HASH_RE.test(String(expectedHash ?? ""))) throw new Error("invalid integrity hash");
  return integrityHash(value) === expectedHash;
}

export function classifyMemoryObject(kind) {
  if (CANONICAL_KINDS.has(kind)) return "canonical";
  if (DERIVED_KINDS.has(kind)) return "derived";
  if (CONTROL_KINDS.has(kind)) return "control";
  throw new Error(`unknown memory object kind: ${kind}`);
}

export function validateProvenance(input) {
  const value = assertPlainObject(input, "provenance");
  if (value.historical_read_only !== true) throw new Error("provenance historical_read_only must be true");
  assertText(value.source_era, "provenance source_era");
  assertText(value.source_type, "provenance source_type");
  assertText(value.source_range, "provenance source_range");
  const hasDate = typeof value.date === "string" && DATE_RE.test(value.date);
  const hasDateRange = value.date_range && typeof value.date_range === "object" &&
    DATE_RE.test(String(value.date_range.start ?? "")) && DATE_RE.test(String(value.date_range.end ?? "")) &&
    value.date_range.start <= value.date_range.end;
  const hasRange = value.time_range && typeof value.time_range === "object" &&
    typeof value.time_range.start === "string" && typeof value.time_range.end === "string";
  if (value.date !== undefined && !hasDate) throw new Error("provenance date must be YYYY-MM-DD");
  if (value.date_range !== undefined && !hasDateRange) throw new Error("provenance date_range is invalid");
  if (!hasDate && !hasDateRange && !hasRange) throw new Error("provenance requires a date, date_range, or time_range");
  return structuredClone(value);
}

export function validateDiaryDateScope(input, label = "diary date_scope") {
  const value = assertPlainObject(input, label);
  if (!new Set(["single_date", "source_date_range"]).has(value.kind)) throw new Error(`${label} kind is invalid`);
  if (!DATE_RE.test(String(value.start ?? "")) || !DATE_RE.test(String(value.end ?? ""))) throw new Error(`${label} dates must be YYYY-MM-DD`);
  if (value.kind === "single_date" && value.start !== value.end) throw new Error(`${label} single_date must have equal bounds`);
  if (value.kind === "source_date_range" && value.start >= value.end) throw new Error(`${label} source_date_range must have increasing bounds`);
  if (!new Set(["source_heading", "body_and_filename", "filename_only"]).has(value.basis)) throw new Error(`${label} basis is invalid`);
  return { kind: value.kind, start: value.start, end: value.end, basis: value.basis };
}

export function makeEnvelope({
  objectId = randomUUID(),
  schemaVersion = 1,
  revision = 1,
  sourcePointer,
  effectiveAt = new Date().toISOString(),
  payload,
  parentRevision = null,
  supersedesRevision = null,
}) {
  if (!ID_RE.test(String(objectId))) throw new Error("invalid stable object ID");
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1) throw new Error("invalid schema version");
  if (!Number.isInteger(revision) || revision < 1) throw new Error("invalid revision");
  assertText(sourcePointer, "source pointer");
  if (!ISO_RE.test(String(effectiveAt))) throw new Error("effectiveAt must be an ISO UTC timestamp");
  const envelope = {
    object_id: objectId,
    schema_version: schemaVersion,
    revision,
    source_pointer: sourcePointer,
    effective_at: effectiveAt,
    parent_revision: parentRevision,
    supersedes_revision: supersedesRevision,
    payload: structuredClone(payload),
  };
  return { ...envelope, integrity: integrityHash(envelope) };
}

export function validateEnvelope(envelope) {
  const value = assertPlainObject(envelope, "object envelope");
  if (!ID_RE.test(String(value.object_id ?? ""))) throw new Error("invalid stable object ID");
  if (!Number.isInteger(value.schema_version) || value.schema_version < 1) throw new Error("invalid schema version");
  if (!Number.isInteger(value.revision) || value.revision < 1) throw new Error("invalid revision");
  assertText(value.source_pointer, "source pointer");
  if (!ISO_RE.test(String(value.effective_at ?? ""))) throw new Error("invalid effective_at");
  const { integrity, ...withoutIntegrity } = value;
  if (!verifyIntegrity(withoutIntegrity, integrity)) throw new Error("integrity check failed");
  return structuredClone(value);
}

const REQUIRED_BY_KIND = Object.freeze({
  archive_record: ["provenance", "content"],
  archive_block: ["depends_on", "source_range", "status"],
  candidate_revision: ["depends_on", "candidate_status"],
  archive_boundary_review: ["depends_on", "candidate_revision_id", "boundary_review"],
  seam_artifact: ["left_block", "right_block", "decision"],
  sealed_archive_handoff: ["depends_on", "source_range", "segments"],
  sealed_locator: ["depends_on", "navigation"],
  diary_span: ["diary_object_id", "source_range", "context_required"],
  diary_locator: ["diary_object_id", "span_id", "navigation"],
  incidental_review_set: ["depends_on", "sealed_handoff_id", "decisions"],
  incidental_candidate: ["depends_on", "sealed_handoff_id", "review_set_id", "primary_range"],
  agents_update_proposal: ["current_revision", "proposed_text", "basis", "source_pointer", "status"],
  foreground_current: ["page_id", "revision", "visibility", "content"],
  foreground_revision: ["page_id", "revision", "visibility", "content", "revision_time", "author"],
  foreground_history: ["page_id", "revisions"],
  foreground_write_operation: ["page_id", "action", "actor"],
  foreground_archive_marker: ["page_id", "revision", "archived_at"],
  lifecycle_state: ["object_id", "state"],
  suppression_scope: ["object_id", "allow_explicit_r3", "allow_explicit_diary_read"],
  deletion_marker: ["marker_id", "object_id", "deleted_at", "source_identity"],
  operation_checkpoint: ["operation_id", "status", "checkpoint"],
  diary_segmentation_binding: ["diary_object_id", "canonical_revision", "active_segmentation_set_id", "active_span_index_locator_id", "status"],
  incidental_review_binding: ["archive_object_id", "canonical_revision", "sealed_handoff_id", "active_review_set_id", "status"],
  incidental_event: ["event_id", "event_type", "opportunity_id"],
  r3_source_open_receipt: ["receipt_id", "delivery_id", "candidate_id", "canonical_revision", "sealed_handoff_id", "read_success"],
});

export function validateM1Object(kind, value) {
  classifyMemoryObject(kind);
  const object = assertPlainObject(value, `${kind} object`);
  const required = REQUIRED_BY_KIND[kind] ?? [];
  for (const field of required) {
    if (!(field in object)) throw new Error(`${kind} requires ${field}`);
  }
  if ("provenance" in object) validateProvenance(object.provenance);
  if (["foreground_current", "foreground_revision"].includes(kind)) validateForegroundVisibility(object.visibility);
  if (kind === "deletion_marker") validateDeletionMarker(object);
  return structuredClone(object);
}

export function normalizeVisibleMainlineRecord(input) {
  const record = assertPlainObject(input, "visible mainline record");
  if (record.mainline !== true) throw new Error("non-mainline record is not archive-eligible");
  if (record.visible !== true) throw new Error("non-visible record is not archive-eligible");
  if (!new Set(["user", "assistant"]).has(record.role)) throw new Error("only user/assistant visible records are archive-eligible");
  if (record.hidden_reasoning || record.tool_internal || record.official_memory || record.internal || record.abandoned_branch) {
    throw new Error("internal or injected content is not archive-eligible");
  }
  if (!new Set(["chat", "codex", "web"]).has(record.source_era)) throw new Error("invalid source era");
  if (typeof record.text !== "string" && !Array.isArray(record.visible_multimodal_text)) {
    throw new Error("visible record requires text or visible multimodal text");
  }
  const visibleMultimodal = (record.visible_multimodal_text ?? []).map((entry) => assertText(entry, "visible multimodal text"));
  const attachments = (record.attachments ?? []).map((entry) => {
    const value = assertPlainObject(entry, "attachment reference");
    return {
      id: assertText(value.id, "attachment id"),
      name: typeof value.name === "string" ? value.name : null,
      mime_type: typeof value.mime_type === "string" ? value.mime_type : null,
      size_bytes: Number.isInteger(value.size_bytes) && value.size_bytes >= 0 ? value.size_bytes : null,
      width: Number.isInteger(value.width) && value.width >= 0 ? value.width : null,
      height: Number.isInteger(value.height) && value.height >= 0 ? value.height : null,
    };
  });
  const allowedAttachmentKinds = new Set(["image", "video", "audio", "file", "unknown"]);
  const attachmentKinds = (record.attachment_kinds ?? []).map((kind) => {
    if (!allowedAttachmentKinds.has(kind)) throw new Error(`unsupported attachment kind: ${kind}`);
    return kind;
  });
  return {
    role: record.role,
    text: typeof record.text === "string" ? record.text : "",
    visible_multimodal_text: visibleMultimodal,
    attachments,
    attachment_kinds: attachmentKinds,
    source_era: record.source_era,
    visible: true,
    mainline: true,
  };
}

export function validateForegroundVisibility(value, { optional = false } = {}) {
  if (optional && value === undefined) return true;
  if (value !== "public") throw new Error("foreground page must be public/readable to Qingling; private or hidden content is not allowed");
  return true;
}

export function validateForegroundWriteRequest(request) {
  const value = assertPlainObject(request, "foreground write request");
  if (value.actor !== "nightg") throw new Error("only the current NightG identity may modify foreground-page text");
  if (!new Set(["create", "replace", "archive", "delete"]).has(value.action)) throw new Error("invalid foreground action");
  if (value.visibility !== undefined) validateForegroundVisibility(value.visibility);
  if (["create", "replace"].includes(value.action)) {
    assertText(value.content, "foreground content");
    if (value.input_mode !== undefined && value.input_mode !== "authored_text") {
      throw new Error("foreground adapter accepts NightG-authored text only");
    }
    for (const forbidden of ["chat_text", "chat_summary", "derive_from_chat", "prompt", "transcript"]) {
      if (forbidden in value) throw new Error("foreground adapter has no chat-derived generation input");
    }
  }
  const length = typeof value.content === "string" ? [...value.content].length : 0;
  return {
    request: structuredClone(value),
    warning: length > FOREGROUND_SOFT_LIMIT ? `眼前页超过约 ${FOREGROUND_SOFT_LIMIT} 个汉字软上限，请 NightG 自行取舍；系统不会自动删改。` : null,
  };
}

export function applyForegroundFixtureState(state, request, { now = () => new Date(), revisionId = () => randomUUID() } = {}) {
  const checked = validateForegroundWriteRequest(request);
  const base = state ? structuredClone(state) : { page_id: randomUUID(), current: null, history: [], enabled: true };
  if (!Array.isArray(base.history)) base.history = [];
  if (request.action === "create" && base.current) throw new Error("foreground current already exists");
  if (["replace", "archive", "delete"].includes(request.action) && !base.current) throw new Error("foreground current is empty");
  if (request.action === "replace" || request.action === "archive" || request.action === "delete") {
    base.history.push({ ...base.current, history_state: request.action === "replace" ? "superseded" : request.action === "archive" ? "archived" : "deleted_current" });
  }
  if (request.action === "archive" || request.action === "delete") {
    base.current = null;
  } else {
    const previousRevision = base.current?.revision ?? null;
    base.current = {
      page_id: base.page_id,
      revision: revisionId(),
      previous_revision: previousRevision,
      revision_time: now().toISOString(),
      author: "nightg",
      visibility: "public",
      content: request.content,
      integrity: integrityHash({ page_id: base.page_id, previousRevision, content: request.content }),
      state: "active",
    };
  }
  return { state: base, warning: checked.warning };
}

export function disableForegroundFixture(state) {
  const next = structuredClone(state ?? { page_id: randomUUID(), current: null, history: [], enabled: true });
  next.enabled = false;
  next.current = null;
  return next;
}

export function foregroundInjectionDecision(state, trigger) {
  if (!FOREGROUND_ALLOWED_TRIGGERS.has(trigger)) {
    return { inject: false, reason: "trigger_not_allowed", priority: CURRENT_CONVERSATION_PRIORITY };
  }
  if (!state?.enabled || !state?.current?.content) {
    return { inject: false, reason: "empty_or_disabled", priority: CURRENT_CONVERSATION_PRIORITY };
  }
  return {
    inject: true,
    trigger,
    priority: CURRENT_CONVERSATION_PRIORITY,
    payload: {
      source_label: FOREGROUND_SOURCE_LABEL,
      historical_read_only: false,
      content: state.current.content,
      foreground_revision: state.current.revision,
    },
  };
}

export function validateDeletionMarker(marker) {
  const value = assertPlainObject(marker, "deletion marker");
  for (const key of ["marker_id", "object_id", "deleted_at", "source_identity"]) assertText(value[key], `deletion marker ${key}`);
  const forbidden = ["content", "text", "summary", "excerpt", "snippet", "payload", "content_hash"];
  for (const key of forbidden) {
    if (key in value) throw new Error(`deletion marker must not contain ${key}`);
  }
  return structuredClone(value);
}
