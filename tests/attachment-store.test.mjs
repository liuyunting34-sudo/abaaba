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
      type: "mention",
      name: "note.txt",
      path: document.path,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
