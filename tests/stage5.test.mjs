import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { assertSafeBindHost, isSafeBindHost } from "../src/access-control.mjs";
import { createApplication } from "../src/server.mjs";

const TOKEN = "stage5-test-access-token-123456";

class IdleTransport extends EventEmitter {
  constructor() {
    super();
    this.sessionId = "stage5-test";
    this.ready = false;
  }
  async start() { this.ready = true; }
  async request(method) { throw new Error(`unexpected method ${method}`); }
  close() { this.ready = false; }
}

async function listenServer(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

async function listen(app) {
  return listenServer(app.server);
}

async function login(base) {
  const response = await fetch(`${base}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: TOKEN }),
  });
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie").split(";", 1)[0];
}

async function nextTimeline(base, cookie, { after = 0, lastEventId, afterConnected } = {}) {
  const controller = new AbortController();
  const response = await fetch(`${base}/api/events?after=${after}`, {
    headers: {
      cookie,
      ...(lastEventId === undefined ? {} : { "last-event-id": String(lastEventId) }),
    },
    signal: controller.signal,
  });
  assert.equal(response.status, 200);
  if (afterConnected) await afterConnected();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error("SSE ended before a timeline event arrived");
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop();
      for (const frame of frames) {
        if (!frame.includes("event: timeline")) continue;
        const id = Number(frame.match(/^id: (.+)$/m)?.[1]);
        const data = frame.match(/^data: (.+)$/m)?.[1];
        return { id, event: JSON.parse(data) };
      }
    }
  } finally {
    controller.abort();
    await reader.cancel().catch(() => {});
  }
}

test("only loopback and Tailscale addresses are accepted for binding", () => {
  for (const host of ["127.0.0.1", "::1", "100.64.0.1", "100.127.255.254", "fd7a:115c:a1e0::1"]) {
    assert.equal(isSafeBindHost(host), true, host);
    assert.doesNotThrow(() => assertSafeBindHost(host));
  }
  for (const host of ["0.0.0.0", "::", "192.168.1.5", "8.8.8.8", "example.com"]) {
    assert.equal(isSafeBindHost(host), false, host);
    assert.throws(() => assertSafeBindHost(host), /refusing to bind/);
  }
});

test("the app requires its own login and rejects cross-origin writes", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage5-auth-"));
  let app;
  try {
    app = await createApplication({
      customRuntimeDir: path.join(root, "runtime"),
      customWorkspaceDir: path.join(root, "workspace"),
      customAccessToken: TOKEN,
      transportFactory: () => new IdleTransport(),
    });
    const base = await listen(app);
    assert.equal((await fetch(`${base}/api/snapshot`)).status, 401);
    assert.equal((await fetch(`${base}/`)).status, 200);
    assert.equal((await fetch(`${base}/`, { redirect: "manual" })).status, 302);

    const wrong = await fetch(`${base}/api/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: "wrong-token-that-is-long-enough" }),
    });
    assert.equal(wrong.status, 401);

    const cookie = await login(base);
    const allowed = await fetch(`${base}/api/snapshot`, { headers: { cookie } });
    assert.equal(allowed.status, 200);
    const blocked = await fetch(`${base}/api/handoff`, {
      method: "POST",
      headers: { cookie, origin: "https://attacker.invalid", "content-type": "application/json" },
      body: "{}",
    });
    assert.equal(blocked.status, 403);
  } finally {
    if (app) await app.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("explicit Tailscale and loopback listeners share one authenticated backend", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage5-dual-listener-"));
  let app;
  try {
    app = await createApplication({
      customRuntimeDir: path.join(root, "runtime"),
      customWorkspaceDir: path.join(root, "workspace"),
      customAccessToken: TOKEN,
      transportFactory: () => new IdleTransport(),
    });
    const firstBase = await listen(app);
    const secondBase = await listenServer(app.createAdditionalServer());
    const firstCookie = await login(firstBase);
    const secondCookie = await login(secondBase);

    await app.store.append({ id: "dual-listener-event", type: "notice", lineId: "main" });
    const firstSnapshot = await (
      await fetch(`${firstBase}/api/snapshot`, { headers: { cookie: firstCookie } })
    ).json();
    const secondSnapshot = await (
      await fetch(`${secondBase}/api/snapshot`, { headers: { cookie: secondCookie } })
    ).json();
    assert.equal(firstSnapshot.state.logicalConversationId, secondSnapshot.state.logicalConversationId);
    assert.equal(firstSnapshot.cursor, secondSnapshot.cursor);
    assert.equal(secondSnapshot.events.at(-1).id, "dual-listener-event");
  } finally {
    if (app) await app.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("SSE replays the snapshot gap, streams live events, and catches up after reconnect", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage5-sse-"));
  let app;
  try {
    app = await createApplication({
      customRuntimeDir: path.join(root, "runtime"),
      customWorkspaceDir: path.join(root, "workspace"),
      customAccessToken: TOKEN,
      transportFactory: () => new IdleTransport(),
    });
    const base = await listen(app);
    const cookie = await login(base);
    const snapshot = await (await fetch(`${base}/api/snapshot`, { headers: { cookie } })).json();
    assert.equal(snapshot.cursor, 0);

    await app.store.append({ id: "gap-event", type: "notice", lineId: "main" });
    const gap = await nextTimeline(base, cookie, { after: snapshot.cursor });
    assert.equal(gap.event.id, "gap-event");
    assert.equal(gap.id, gap.event.sequence);

    const live = await nextTimeline(base, cookie, {
      after: gap.id,
      afterConnected: async () => {
        await app.store.append({ id: "live-event", type: "notice", lineId: "main" });
        app.chat.emit("event", structuredClone(app.store.events.at(-1)));
      },
    });
    assert.equal(live.event.id, "live-event");

    await app.store.append({ id: "offline-event", type: "notice", lineId: "main" });
    const recovered = await nextTimeline(base, cookie, { after: 0, lastEventId: live.id });
    assert.equal(recovered.event.id, "offline-event");
    assert.ok(recovered.id > live.id);

    const clientA = nextTimeline(base, cookie, { after: recovered.id });
    const clientB = nextTimeline(base, cookie, { after: recovered.id });
    await new Promise((resolve) => setTimeout(resolve, 30));
    await app.store.append({ id: "shared-event", type: "notice", lineId: "main" });
    app.chat.emit("event", structuredClone(app.store.events.at(-1)));
    const [seenA, seenB] = await Promise.all([clientA, clientB]);
    assert.equal(seenA.event.id, "shared-event");
    assert.equal(seenB.event.id, "shared-event");
    assert.equal(seenA.id, seenB.id);
  } finally {
    if (app) await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
