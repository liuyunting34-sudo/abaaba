import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { TimelineStore } from "../src/timeline-store.mjs";

test("timeline is append-only, deduplicated, and recoverable", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-timeline-test-"));
  try {
    const first = await new TimelineStore(root).init();
    assert.equal(await first.append({ id: "event-1", type: "user.message", text: "hello" }), true);
    assert.equal(await first.append({ id: "event-1", type: "user.message", text: "hello" }), false);
    await first.updateState({ currentThreadId: "thread-1", activeTurnId: null });

    const second = await new TimelineStore(root).init();
    assert.equal(second.events.length, 1);
    assert.equal(second.events[0].text, "hello");
    assert.equal(second.state.currentThreadId, "thread-1");
    assert.ok(second.state.logicalConversationId);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
