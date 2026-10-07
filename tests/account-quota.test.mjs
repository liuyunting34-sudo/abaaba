import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { normalizeAccountQuota } from "../src/account-quota.mjs";
import { quotaLabel, renderQuota } from "../public/quota.js";
import { createApplication } from "../src/server.mjs";

const limits = { limitId: "codex", primary: { usedPercent: 2, windowDurationMins: 300, resetsAt: 1791361801 }, secondary: { usedPercent: 0, windowDurationMins: 10080, resetsAt: 1791948601 } };

test("quota prefers the codex multi-bucket view and displays remaining, not used percent", () => {
  const quota = normalizeAccountQuota({ rateLimits: { ...limits, primary: { ...limits.primary, usedPercent: 90 } }, rateLimitsByLimitId: { codex: limits } });
  assert.equal(quota.scope, "account_shared");
  assert.equal(quota.primary.remainingPercent, 98);
  assert.equal(quota.secondary.remainingPercent, 100);
  const spans = [{}, {}];
  const view = { querySelectorAll: () => spans, setAttribute(name, value) { this[name] = value; } };
  renderQuota(view, quota);
  assert.equal(spans[0].textContent, "5小时剩余：98%");
  assert.equal(spans[1].textContent, "本周剩余：100%");
  assert.match(spans[0].title, /重置时间/);
});

test("quota supports legacy data and keeps absent or malformed windows unknown", () => {
  assert.equal(normalizeAccountQuota({ rateLimits: limits }).primary.remainingPercent, 98);
  assert.equal(normalizeAccountQuota(null).primary, null);
  assert.equal(normalizeAccountQuota({ rateLimits: { primary: { ...limits.primary, usedPercent: null } } }).primary, null);
  assert.equal(quotaLabel(null, "本周"), "本周剩余：—");
  assert.equal(quotaLabel({ remainingPercent: 0, windowDurationMins: 300 }, "5小时"), "5小时剩余：0%");
  assert.equal(quotaLabel({ remainingPercent: 80, windowDurationMins: 60 }, "5小时"), "1小时剩余：80%");
});

test("quota HTTP endpoint requires login, reads only account limits and survives unavailable data", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-quota-"));
  const calls = [];
  let unavailable = false;
  const transport = new EventEmitter();
  transport.sessionId = "quota-test";
  transport.start = async () => { transport.ready = true; };
  transport.close = () => { transport.ready = false; };
  transport.request = async (method) => {
    calls.push(method);
    assert.equal(method, "account/rateLimits/read");
    if (unavailable) throw new Error("not supported");
    return { rateLimits: limits };
  };
  let app;
  try {
    const token = "quota-test-access-token-123456";
    app = await createApplication({ customRuntimeDir: path.join(root, "runtime"), customWorkspaceDir: path.join(root, "workspace"), customAccessToken: token, transportFactory: () => transport });
    await new Promise(resolve => app.server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${app.server.address().port}`;
    assert.equal((await fetch(`${base}/api/quota`)).status, 401);
    assert.deepEqual(calls, []);
    const login = await fetch(`${base}/api/session`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
    const cookie = login.headers.get("set-cookie").split(";", 1)[0];
    const response = await fetch(`${base}/api/quota`, { headers: { cookie } });
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal((await response.json()).primary.remainingPercent, 98);
    unavailable = true;
    assert.equal((await (await fetch(`${base}/api/quota`, { headers: { cookie } })).json()).primary, null);
    assert.deepEqual(calls, ["account/rateLimits/read", "account/rateLimits/read"]);
  } finally {
    await app?.close();
    await rm(root, { recursive: true, force: true });
  }
});
