export function submissionFingerprint({ text = "", attachmentIds = [] } = {}) {
  return JSON.stringify({ text: String(text), attachmentIds: [...attachmentIds] });
}

export function restorePendingSubmission(value) {
  if (!value || typeof value !== "object") return null;
  if (!value.clientMessageId || !Array.isArray(value.attachmentIds)) return null;
  const normalized = {
    clientMessageId: String(value.clientMessageId),
    text: String(value.text ?? ""),
    attachmentIds: value.attachmentIds.map(String),
  };
  normalized.fingerprint = submissionFingerprint(normalized);
  return normalized;
}

export function preparePendingSubmission(existing, draft, createId) {
  const normalized = {
    text: String(draft?.text ?? ""),
    attachmentIds: Array.isArray(draft?.attachmentIds) ? draft.attachmentIds.map(String) : [],
  };
  const fingerprint = submissionFingerprint(normalized);
  const pending = restorePendingSubmission(existing);
  if (pending) {
    if (pending.fingerprint !== fingerprint) {
      const error = new Error("上一条消息是否送达尚未确认。请先恢复连接确认，或保持原文安全重试。");
      error.code = "UNCERTAIN_SUBMISSION_CHANGED";
      throw error;
    }
    return pending;
  }
  return {
    clientMessageId: createId(),
    fingerprint,
    ...normalized,
  };
}

export function submissionWasAccepted(pending, events) {
  const normalized = restorePendingSubmission(pending);
  if (!normalized) return false;
  return events.some(
    (event) =>
      event.type === "user.message" &&
      event.clientMessageId === normalized.clientMessageId,
  );
}
