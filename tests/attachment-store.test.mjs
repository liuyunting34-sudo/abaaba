import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { AttachmentStore } from "../src/attachment-store.mjs";

test("attachments stay in the isolated root and map to protocol inputs", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-attachment-test-"));
  try {
    const store = await new AttachmentStore(root).init();
    const image = await store.save({
      name: "../sample.png",
      mimeType: "image/png",
      dataBase64: Buffer.from("synthetic image bytes").toString("base64"),
    });
    assert.equal(image.name, "sample.png");
    assert.ok(image.path.startsWith(path.resolve(root) + path.sep));
    assert.deepEqual(store.toUserInput(image), { type: "localImage", path: image.path });

    const document = await store.save({
      name: "note.txt",
      mimeType: "text/plain",
      dataBase64: Buffer.from("synthetic note").toString("base64"),
    });
    assert.deepEqual(store.toUserInput(document), {
      type: "text",
      text: store.referenceText(document),
      text_elements: [],
    });
    assert.match(store.referenceText(document), /<local_attachment>/);
    assert.equal((await store.readTextChunk(document.id)).content, "synthetic note");

    const duplicateImage = await store.save({
      name: "same-image-again.png",
      mimeType: "image/png",
      dataBase64: Buffer.from("synthetic image bytes").toString("base64"),
    });
    assert.equal(duplicateImage.sha256, image.sha256);
    assert.equal(duplicateImage.path, image.path);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a failed index commit does not leave an in-memory attachment reference", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-attachment-failure-test-"));
  try {
    const store = await new AttachmentStore(root).init();
    let attemptedId;
    store.flushIndex = async function failIndexCommit() {
      attemptedId = [...this.items.keys()].at(-1);
      throw new Error("synthetic index failure");
    };

    await assert.rejects(
      store.save({
        name: "not-durable.txt",
        mimeType: "text/plain",
        dataBase64: Buffer.from("not durable").toString("base64"),
      }),
      /synthetic index failure/,
    );
    assert.ok(attemptedId);
    assert.equal(store.get(attemptedId), null);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
