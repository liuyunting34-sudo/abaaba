import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createApplication } from "../src/server.mjs";

class FakeTransport extends EventEmitter {
  constructor() {
    super();
    this.sessionId = "server-test";
    this.ready = false;
    this.turnCount = 0;
    this.turnDelayMs = 0;
  }
  async start() { this.ready = true; }
  async request(method, params) {
    if (method === "thread/start") return { thread: { id: "thread-server" } };
    if (method === "thread/inject_items") return {};
    if (method === "thread/resume") return { thread: { id: params.threadId } };
    if (method === "thread/read") return { thread: { id: params.threadId, turns: [] } };
    if (method === "turn/start") {
      this.turnCount += 1;
      if (this.turnDelayMs) await new Promise((resolve) => setTimeout(resolve, this.turnDelayMs));
      return { turn: { id: `turn-${this.turnCount}` } };
    }
    throw new Error(`unexpected method ${method}`);
  }
  close() { this.ready = false; }
}

async function waitFor(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for test condition");
}

async function listen(app) {
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${app.server.address().port}`;
}

async function login(base, token = "stage5-test-access-token-123456") {
  const response = await fetch(`${base}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie").split(";", 1)[0];
}

function authenticatedFetch(base, cookie, pathname, init = {}) {
  return fetch(`${base}${pathname}`, {
    ...init,
    headers: { ...(init.headers ?? {}), cookie },
  });
}

test("HTTP slice restores timeline, deduplicates retries, and resolves approvals", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-server-test-"));
  const workspace = path.join(root, "workspace");
  let first;
  let second;
  try {
    let fake;
    first = await createApplication({
      customRuntimeDir: path.join(root, "runtime"),
      customWorkspaceDir: workspace,
      customAccessToken: "stage5-test-access-token-123456",
      transportFactory: () => (fake = new FakeTransport()),
    });
    const base = await listen(first);
    const cookie = await login(base);

    const attachmentResponse = await authenticatedFetch(base, cookie, "/api/attachments", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "sample.txt",
        mimeType: "text/plain",
        dataBase64: Buffer.from("test attachment").toString("base64"),
      }),
    });
    assert.equal(attachmentResponse.status, 201);
    const attachment = await attachmentResponse.json();

    const payload = {
      text: "hello",
      attachmentIds: [attachment.id],
      clientMessageId: "http-message-1",
    };
    fake.turnDelayMs = 30;
    const sentRequest = authenticatedFetch(base, cookie, "/api/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const competingRequest = authenticatedFetch(base, cookie, "/api/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "competing client", clientMessageId: "http-message-2" }),
    });
    const [sent, competing] = await Promise.all([sentRequest, competingRequest]);
    assert.equal(sent.status, 202);
    assert.equal(competing.status, 409);
    fake.turnDelayMs = 0;

    const duplicate = await authenticatedFetch(base, cookie, "/api/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json()).duplicate, true);
    assert.equal(fake.turnCount, 1);

    let approvalResult;
    fake.emit(
      "serverRequest",
      {
        id: 99,
        method: "item/commandExecution/requestApproval",
        params: {
          threadId: "thread-server",
          turnId: "turn-1",
          itemId: "command-1",
          command: "synthetic command",
          availableDecisions: ["accept", "decline"],
        },
      },
      {
        resolve(value) { approvalResult = value; },
        reject(error) { throw error; },
      },
    );
    await waitFor(() => first.store.events.some((event) => event.type === "approval.requested"));
    const approvalRequest = authenticatedFetch(base, cookie, `/api/approvals/${encodeURIComponent("approval:server-test:99")}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision: "accept" }),
    });
    await new Promise((resolve) => setTimeout(resolve, 1));
    const duplicateApprovalRequest = authenticatedFetch(
      base,
      cookie,
      `/api/approvals/${encodeURIComponent("approval:server-test:99")}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision: "decline" }),
      },
    );
    const [approval, duplicateApproval] = await Promise.all([
      approvalRequest,
      duplicateApprovalRequest,
    ]);
    assert.equal(approval.status, 200);
    assert.deepEqual(approvalResult, { decision: "accept" });
    assert.equal(duplicateApproval.status, 200);
    assert.deepEqual(await duplicateApproval.json(), {
      approvalId: "approval:server-test:99",
      decision: "accept",
      alreadyResolved: true,
    });

    fake.emit("notification", {
      method: "item/agentMessage/delta",
      params: { threadId: "thread-server", turnId: "turn-1", itemId: "agent-1", delta: "world" },
    });
    fake.emit("notification", {
      method: "error",
      params: {
        threadId: "thread-server",
        turnId: "turn-1",
        error: { message: "synthetic recoverable error" },
        willRetry: true,
      },
    });
    fake.emit("notification", {
      method: "turn/completed",
      params: { threadId: "thread-server", turn: { id: "turn-1", status: "completed", error: null } },
    });
    await waitFor(() => first.store.state.activeTurnId === null);
    await first.close();
    first = null;

    second = await createApplication({
      customRuntimeDir: path.join(root, "runtime"),
      customWorkspaceDir: workspace,
      customAccessToken: "stage5-test-access-token-123456",
      transportFactory: () => new FakeTransport(),
    });
    const restoredBase = await listen(second);
    const restoredCookie = await login(restoredBase);
    const snapshot = await (await authenticatedFetch(restoredBase, restoredCookie, "/api/snapshot")).json();
    assert.equal(snapshot.events.filter((event) => event.type === "user.message").length, 1);
    assert.equal(snapshot.events.find((event) => event.type === "assistant.delta").delta, "world");
    assert.ok(snapshot.events.some((event) => event.type === "approval.resolved"));
    assert.ok(snapshot.events.some((event) => event.type === "error" && event.willRetry));
    assert.equal(snapshot.state.currentThreadId, "thread-server");
  } finally {
    if (first) await first.close();
    if (second) await second.close();
    await rm(root, { recursive: true, force: true });
  }
});
