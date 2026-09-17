import test from "node:test";
import assert from "node:assert/strict";
import * as nodeFs from "node:fs/promises";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { TimelineStore } from "../src/timeline-store.mjs";

test("timeline is append-only, deduplicated, and recoverable", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-timeline-test-"));
  try {
    const first = await new TimelineStore(root).init();
    const concurrent = await Promise.all([
      first.append({ id: "event-1", type: "user.message", text: "hello" }),
      first.append({ id: "event-1", type: "user.message", text: "hello" }),
    ]);
    assert.deepEqual(concurrent.sort(), [false, true]);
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

test("failed event persistence stays out of snapshots and does not create ghost dedupe", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-timeline-failure-"));
  let failAppend = false;
  const injectedFs = {
    ...nodeFs,
    async appendFile(...args) {
      if (failAppend) {
        failAppend = false;
        const error = new Error("injected append failure");
        error.code = "EIO";
        throw error;
      }
      return nodeFs.appendFile(...args);
    },
  };
  try {
    const first = await new TimelineStore(root, { fs: injectedFs }).init();
    failAppend = true;
    await assert.rejects(
      first.append({ id: "retryable-event", type: "user.message", text: "not committed" }),
      /injected append failure/,
    );
    assert.equal(first.snapshot().events.some((event) => event.id === "retryable-event"), false);
    assert.equal(first.snapshot().persistence.healthy, false);
    await assert.rejects(
      first.append({ id: "later-event", type: "notice" }),
      /persistence is unavailable/,
    );

    const restarted = await new TimelineStore(root).init();
    assert.equal(restarted.events.some((event) => event.id === "retryable-event"), false);
    assert.equal(
      await restarted.append({ id: "retryable-event", type: "user.message", text: "committed" }),
      true,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("failed state replacement does not publish an uncommitted state", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-state-failure-"));
  let failRename = false;
  const injectedFs = {
    ...nodeFs,
    async rename(...args) {
      if (failRename) {
        failRename = false;
        const error = new Error("injected state replace failure");
        error.code = "EIO";
        throw error;
      }
      return nodeFs.rename(...args);
    },
  };
  try {
    const first = await new TimelineStore(root, { fs: injectedFs }).init();
    const committedThread = first.state.currentThreadId;
    failRename = true;
    await assert.rejects(
      first.updateState({ currentThreadId: "ghost-thread" }),
      /injected state replace failure/,
    );
    assert.equal(first.state.currentThreadId, committedThread);
    assert.equal(first.snapshot().persistence.healthy, false);

    const restarted = await new TimelineStore(root).init();
    assert.equal(restarted.state.currentThreadId, committedThread);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
