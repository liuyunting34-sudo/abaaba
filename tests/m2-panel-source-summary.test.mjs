import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("M2 panel renders Chat frames and clears them for Codex or empty sources", async () => {
  const html = await readFile(new URL("../public/m2-preprocess-panel.html", import.meta.url), "utf8");
  const render = html.split(/\r?\n/).find((line) => line.startsWith("function renderChatSummary("));
  const element = () => ({ children: [], textContent: "", replaceChildren() { this.children = []; }, append(...children) { this.children.push(...children); } });
  const root = element();
  const context = vm.createContext({ $: () => root, document: { createElement: element } });
  vm.runInContext(render, context);
  context.renderChatSummary({ frame_count: 1, frames: [{ source_frame: "synthetic", message_count: 2 }] });
  assert.equal(root.children.length, 2);
  assert.equal(root.children[1].children.length, 1);
  assert.doesNotThrow(() => context.renderChatSummary({ adapter: "nightg-codex-rollout-ingress-v1", thread_id: "synthetic" }));
  assert.equal(root.children.length, 0);
  assert.doesNotThrow(() => context.renderChatSummary(null));
});
