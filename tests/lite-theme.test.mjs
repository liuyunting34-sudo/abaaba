import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const theme = await readFile(new URL("../public/theme.js", import.meta.url), "utf8");
const boot = await readFile(new URL("../public/theme-boot.js", import.meta.url), "utf8");

function fixture(saved = null, { storageUnavailable = false } = {}) {
  const values = new Map(saved === null ? [] : [["nightg:theme", saved]]);
  const image = () => ({ dataset: { themeSrc: "/synthetic-decoration.webp" }, removeAttribute() { delete this.dataset.themeSrc; } });
  const decoration = image(), attachment = { src: "/api/attachments/synthetic" };
  const timeline = { children: [{ id: "same-message-node" }] };
  const queried = [];
  const document = { documentElement: { dataset: {} }, body: { dataset: {} },
    querySelectorAll(selector) { queried.push(selector); assert.equal(selector, "img[data-theme-src]"); return [decoration].filter(img => img.dataset.themeSrc); } };
  const callbacks = {};
  const button = { attrs: {}, setAttribute(key, value) { this.attrs[key] = value; }, addEventListener(key, callback) { callbacks[key] = callback; } };
  const localStorage = {
    getItem(key) { assert.equal(key, "nightg:theme"); if (storageUnavailable) throw Error("storage unavailable"); return values.get(key) ?? null; },
    setItem(key, value) { assert.equal(key, "nightg:theme"); if (storageUnavailable) throw Error("storage unavailable"); values.set(key, value); },
  };
  const context = { document, localStorage };
  vm.runInNewContext(boot, context);
  vm.runInNewContext(theme.replaceAll("export ", "") + "\nglobalThis.themeApi = { applySavedTheme, bindThemeButton, setThemeImage };", context);
  return { context, document, values, decoration, attachment, timeline, queried, button, click: () => callbacks.click() };
}

test("theme choice is device-local and cycles dark / light / lite without chat operations", () => {
  const f = fixture();
  const nodes = f.timeline.children;
  f.context.themeApi.bindThemeButton(f.button);
  assert.equal(f.document.body.dataset.theme, "dark");
  for (const choice of ["light", "lite", "dark"]) {
    f.click();
    assert.equal(f.document.body.dataset.theme, choice);
    assert.equal(f.document.documentElement.dataset.theme, choice);
    assert.equal(f.values.get("nightg:theme"), choice);
  }
  assert.match(f.button.attrs["aria-label"], /当前：插画深色/);
  assert.equal(f.timeline.children, nodes);
  assert.equal(f.attachment.src, "/api/attachments/synthetic");
  assert.doesNotMatch(theme, /fetch\(|EventSource|location\.|#timeline|innerHTML|replaceChildren|thread|cursor/);
});

test("saved Lite skips decorative image loads, preserves attachments and can restore artwork", () => {
  const f = fixture("lite");
  assert.equal(f.document.documentElement.dataset.theme, "lite", "early boot applies appearance before body");
  f.context.themeApi.bindThemeButton(f.button);
  assert.equal(f.decoration.src, undefined);
  assert.equal(f.queried.length, 0);
  const dynamic = { dataset: {}, removeAttribute() { delete this.dataset.themeSrc; } };
  f.context.themeApi.setThemeImage(dynamic, "/synthetic-game-icon.webp");
  assert.equal(dynamic.src, undefined);
  assert.equal(dynamic.dataset.themeSrc, "/synthetic-game-icon.webp");
  f.click();
  assert.equal(f.document.body.dataset.theme, "dark");
  assert.equal(f.decoration.src, "/synthetic-decoration.webp");
  f.context.themeApi.setThemeImage(dynamic, "/synthetic-game-icon.webp");
  assert.equal(dynamic.src, "/synthetic-game-icon.webp");
  assert.equal(f.attachment.src, "/api/attachments/synthetic");
  const restored = fixture(f.values.get("nightg:theme"));
  restored.context.themeApi.applySavedTheme();
  assert.equal(restored.document.body.dataset.theme, "dark");
});

test("invalid or unavailable device storage does not prevent ordinary appearance startup", () => {
  for (const f of [fixture("invalid"), fixture(null, { storageUnavailable: true })]) {
    f.context.themeApi.bindThemeButton(f.button);
    assert.equal(f.document.body.dataset.theme, "dark");
    assert.doesNotThrow(f.click);
  }
});

test("all pages share the appearance layer and existing chat markup/scripts remain in place", async () => {
  for (const name of ["index", "home", "library", "library-detail", "login"]) {
    const html = await readFile(new URL(`../public/${name}.html`, import.meta.url), "utf8");
    assert.ok(html.indexOf('src="/theme-boot.js"') < html.indexOf("<body"));
    assert.match(html, /href="\/lite\.css"/);
    assert.doesNotMatch(html, /<img[^>]+\ssrc="\/assets\//);
  }
  const chat = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  for (const id of ["timeline", "main-line", "branch-menu-toggle", "composer", "message", "send", "load-older"]) assert.match(chat, new RegExp(`id="${id}"`));
  for (const script of ["app.js", "quota.js", "chat-diagnostics.js"]) assert.match(chat, new RegExp(`src="/${script.replace(".", "\\.")}"`));
  const styles = await readFile(new URL("../public/lite.css", import.meta.url), "utf8");
  assert.doesNotMatch(styles, /url\(|@font-face|\.message-meta[^}]*display:\s*none|#timeline[^}]*display:\s*none/);
  assert.match(styles, /border-image:\s*none/);
  assert.match(styles, /content:\s*attr\(data-lite-label\)/);
});
