import test from "node:test";
import assert from "node:assert/strict";
import {
  createClientMessageId,
  preparePendingSubmission,
  restorePendingSubmission,
  submissionWasAccepted,
} from "../public/outbox.js";

test("UUID v4 generation falls back to secure random bytes on plain HTTP origins", () => {
  const sources = [
    Uint8Array.from({ length: 16 }, (_, index) => index),
    Uint8Array.from({ length: 16 }, (_, index) => 255 - index),
  ];
  const cryptoWithoutRandomUUID = {
    getRandomValues(target) {
      target.set(sources.shift());
      return target;
    },
  };
  const first = createClientMessageId(cryptoWithoutRandomUUID);
  const second = createClientMessageId(cryptoWithoutRandomUUID);
  const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(first, uuidV4);
  assert.match(second, uuidV4);
  assert.notEqual(first, second);
});

test("an uncertain send survives reload and reuses its original client message id", () => {
  const draft = { text: "same message", attachmentIds: ["attachment-1"] };
  const first = preparePendingSubmission(null, draft, () => "client-original");
  const restored = restorePendingSubmission(JSON.parse(JSON.stringify(first)));
  const retried = preparePendingSubmission(restored, draft, () => "client-must-not-be-used");
  assert.equal(retried.clientMessageId, "client-original");
  assert.deepEqual(retried, first);
  assert.equal(submissionWasAccepted(retried, []), false);
});

test("a visible matching user event confirms the uncertain send without resending", () => {
  const pending = preparePendingSubmission(
    null,
    { text: "accepted before disconnect", attachmentIds: [] },
    () => "client-accepted",
  );
  assert.equal(
    submissionWasAccepted(pending, [
      { type: "user.message", clientMessageId: "client-other" },
      { type: "user.message", clientMessageId: "client-accepted" },
    ]),
    true,
  );
});

test("editing an unresolved send cannot silently create a second client message id", () => {
  const pending = preparePendingSubmission(
    null,
    { text: "original", attachmentIds: [] },
    () => "client-original",
  );
  assert.throws(
    () => preparePendingSubmission(
      pending,
      { text: "edited into another message", attachmentIds: [] },
      () => "client-second",
    ),
    (error) => error.code === "UNCERTAIN_SUBMISSION_CHANGED",
  );
});
