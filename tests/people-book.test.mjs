import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { LibraryStore } from "../src/library-store.mjs";
import { peopleBookSections } from "../public/library-view-model.mjs";

test("people booklet is optional, reread on demand and never written by the store", async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-people-book-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new LibraryStore(root);
  assert.deepEqual(await store.peopleBook(), { available: false, content: "", updatedAt: null });
  await mkdir(path.join(root, "people"));
  const file = path.join(root, "people", "人物小册子.md");
  await writeFile(file, "# 人物小册子\n\n## 合成甲\n性别：暂未填写\n");
  const first = await store.peopleBook();
  assert.equal(first.available, true);
  assert.equal(first.content, await readFile(file, "utf8"));
  assert.ok(!Number.isNaN(Date.parse(first.updatedAt)));
  await writeFile(file, "# 人物小册子\n\n## 合成乙\n备注：替换后的合成资料\n");
  const second = await store.peopleBook();
  assert.match(second.content, /合成乙/);
  assert.doesNotMatch(second.content, /合成甲/);
  assert.equal(second.content, await readFile(file, "utf8"));
});

test("booklet view preserves introduction, added fields and multiline text as literal text", () => {
  assert.deepEqual(peopleBookSections("\uFEFF# 人物小册子\r\n\r\n按需查看。\r\n\r\n## 合成甲\r\n别称：甲\r\n喜好: 新字段\r\n备注：<script>literal</script>\r\n下一行\r\n\r\n## 阅读说明\r\n尚未确认的内容不猜测。"), [
    { heading: "", entries: [{ label: "", text: "按需查看。" }] },
    { heading: "合成甲", entries: [
      { label: "别称", text: "甲" },
      { label: "喜好", text: "新字段" },
      { label: "备注", text: "<script>literal</script>\n下一行" },
    ] },
    { heading: "阅读说明", entries: [{ label: "", text: "尚未确认的内容不猜测。" }] },
  ]);
  assert.deepEqual(peopleBookSections("任意改写的纯文本"), [{ heading: "", entries: [{ label: "", text: "任意改写的纯文本" }] }]);
  assert.deepEqual(peopleBookSections(""), []);
});
