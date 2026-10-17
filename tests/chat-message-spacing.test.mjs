import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildTimelineBlocks } from "../public/chat-view-model.mjs";

test("NightG replies reserve metadata spacing with and without a process card", async () => {
  const styles = await readFile(new URL("../public/styles.css", import.meta.url), "utf8");
  const script = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
  const rule = selector => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = [...styles.matchAll(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`, "g"))];
    assert.equal(matches.length, 1, `single spacing rule for ${selector}`);
    return matches[0][1];
  };
  assert.match(rule(".assistant-turn"), /gap:\s*7px\s*;/);
  assert.match(rule(".assistant-turn .message-meta"), /margin:\s*0\s*;/);
  assert.match(rule(".assistant-turn .process-card"), /margin:\s*0\s*;/);
  assert.doesNotMatch(rule(".assistant-turn .message-meta"), /position:\s*absolute|-[0-9]+px/);
  assert.ok(script.indexOf("row.append(meta);") < script.indexOf("row.append(details);"));
  assert.ok(script.indexOf("row.append(details);") < script.indexOf("row.append(reply);"));

  for (const withTool of [false, true]) {
    const events = [
      { type: "turn.accepted", turnId: "spacing-fixture" },
      ...(withTool ? [{ type: "tool.resolved", turnId: "spacing-fixture", tool: "fixture" }] : []),
      { type: "assistant.delta", turnId: "spacing-fixture", delta: "示例正文" },
      { type: "turn.completed", turnId: "spacing-fixture" },
    ];
    const [block] = buildTimelineBlocks(events);
    assert.equal(block.kind, "turn");
    assert.equal(block.response, "示例正文");
    assert.equal(block.process.length, withTool ? 1 : 0);
  }
});
