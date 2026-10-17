import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("chat line controls use real text and retain existing action targets", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  for (const [id, text] of [["main-line", "主线"], ["branch-menu-toggle", "分支"]]) {
    assert.match(html, new RegExp(`<button id="${id}"[^>]*>${text}</button>`));
  }
  assert.match(html, /id="branch-menu-toggle"[^>]*aria-expanded="false"/);
  assert.match(html, /id="load-older"[^>]*hidden>加载更早记录<\/button>/);
  assert.doesNotMatch(html, /chat-line-(main|branch)\.webp/);
});

test("shared compact heights are not enlarged by mobile or Lite overrides", async () => {
  const css = await readFile(new URL("../public/styles.css", import.meta.url), "utf8");
  const lite = await readFile(new URL("../public/lite.css", import.meta.url), "utf8");
  const rules = selector => [...css.matchAll(new RegExp(`^\\${selector}\\s*\\{([^}]+)\\}`, "gm"))].map(match => match[1]);
  assert.equal(rules(".line-bar").length, 1);
  assert.match(rules(".line-bar")[0], /min-height:\s*36px/);
  assert.equal(rules(".line-entry").length, 1);
  assert.match(rules(".line-entry")[0], /height:\s*32px/);
  assert.match(rules(".load-older")[0], /width:\s*max-content/);
  assert.match(rules(".load-older")[0], /padding:\s*2px 10px/);
  assert.match(rules(".load-older")[0], /line-height:\s*18px/);
  assert.doesNotMatch(lite, /\.line-bar\s*\{|\.line-entry::before/);
  assert.doesNotMatch(lite.match(/\.line-entry\s*\{([^}]+)\}/)[1], /height:|padding:/);
});
