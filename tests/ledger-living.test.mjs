import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, writeFile, readFile, stat, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { importMarkdownLedger, incomeDueDates } from "../src/ledger-markdown.mjs";
import { LibraryStore } from "../src/library-store.mjs";
import { createApplication } from "../src/server.mjs";

// Synthetic values/notes; no private ledger is embedded in repository tests.
const sourceText = `# 合成小账本
记录合成身份的固定收入与测试流水。

## 余额
截至 2026-09-13，零花钱余额：140 元。
## 明细
| 日期 | 类型 | 金额 | 余额 | 备注 |
| --- | --- | --- | --- | --- |
| 2026-08-17 | 每月固定零花钱 | +30 | 30 | 合成月收入 |
| 2026-09-13 | 周薪 | +10 | 40 | 合成周收入 |
| 2026-09-13 | 奖金 | +100 | 140 | 合成奖励 |

## 规则

- 合成收入用于测试，不是真实入账。
- 原说明应完整显示。
`;
const now = () => new Date("2026-10-07T12:00:00Z");

async function makeLibrary(root) {
  const paths = { publicDiaries: "public-diaries", agents: "agents", personality: "personality", foregroundPage: "foreground-page", ledger: "ledger", legacyVisibleHistory: "legacy-visible-history" };
  for (const directory of Object.values(paths)) await mkdir(path.join(root, directory), { recursive: true });
  await writeFile(path.join(root, "manifest.json"), JSON.stringify({ version: 1, profileKind: "full_stack_m7_living", paths }));
  for (const kind of ["agents", "personality"]) {
    await writeFile(path.join(root, kind, "metadata.json"), JSON.stringify({ currentVersion: "fixture", versions: [{ id: "fixture", file: "current.md" }] }));
    await writeFile(path.join(root, kind, "current.md"), "synthetic");
  }
  await writeFile(path.join(root, "foreground-page/current.json"), "null");
  await writeFile(path.join(root, "ledger/ledger.json"), JSON.stringify({ projectionOnly: true, sourceText, transactions: [], incomeRules: [] }));
}

test("living ledger imports unchanged history and uses calendar months rather than 30-day intervals", () => {
  const ledger = importMarkdownLedger(sourceText);
  assert.equal(ledger.transactions.length, 3);
  assert.equal(ledger.transactions[0].note, "合成月收入");
  assert.equal(ledger.sourceText, sourceText);
  assert.equal(ledger.description, "记录合成身份的固定收入与测试流水。");
  assert.equal(ledger.rulesText, "- 合成收入用于测试，不是真实入账。\n- 原说明应完整显示。");
  const monthly = ledger.incomeRules.find(rule => rule.id === "monthly-allowance");
  assert.deepEqual([...incomeDueDates(monthly, "2026-10-17")], ["2026-08-17", "2026-09-17", "2026-10-17"]);
  assert.throws(() => importMarkdownLedger(sourceText.replace("+100 | 140", "+100 | 141")), /流水与余额不一致/);
});

test("living ledger read never books income; explicit reconcile is deduplicated and survives reopen", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-ledger-living-"));
  try {
    const libraryRoot = path.join(root, "library"), overlay = path.join(root, "overlay");
    await makeLibrary(libraryRoot);
    const original = await readFile(path.join(libraryRoot, "ledger/ledger.json"), "utf8");
    const library = await new LibraryStore(libraryRoot, { writeRootDir: overlay, now }).init();
    assert.equal((await library.ledgerView()).balance, 140);
    assert.equal((await library.ledgerView()).transactions.length, 3);
    await assert.rejects(stat(path.join(overlay, "ledger")), { code: "ENOENT" });
    const [first, second] = await Promise.all([library.reconcileLedger(), library.reconcileLedger()]);
    assert.equal(first.added.length, 4);
    assert.equal(first.balance, 200);
    assert.equal(second.added.length, 0);
    assert.deepEqual(first.transactions.filter(entry => !entry.imported).map(entry => entry.at.slice(0, 10)), ["2026-09-17", "2026-09-20", "2026-09-27", "2026-10-04"]);
    const reopened = await new LibraryStore(libraryRoot, { writeRootDir: overlay, now }).init();
    assert.equal((await reopened.ledgerView()).balance, 200);
    assert.equal((await reopened.reconcileLedger()).added.length, 0);
    assert.equal(await readFile(path.join(libraryRoot, "ledger/ledger.json"), "utf8"), original);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("living ledger HTTP GET only views and POST explicitly books due income", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-ledger-http-"));
  let app;
  try {
    const libraryRoot = path.join(root, "library");
    await makeLibrary(libraryRoot);
    const transport = new EventEmitter();
    transport.sessionId = "ledger-fixture";
    transport.start = async () => { transport.ready = true; };
    transport.close = () => { transport.ready = false; };
    transport.request = async () => { throw new Error("ledger test must not call model/thread RPC"); };
    const token = "ledger-test-access-token-123456";
    app = await createApplication({ customRuntimeDir: path.join(root, "runtime"), customWorkspaceDir: path.join(root, "workspace"), customLibraryDir: libraryRoot, customAccessToken: token, transportFactory: () => transport });
    app.libraryStore.now = now;
    await new Promise(resolve => app.server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${app.server.address().port}`;
    const login = await fetch(`${base}/api/session`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
    const cookie = login.headers.get("set-cookie").split(";", 1)[0];
    const request = (method = "GET") => fetch(`${base}/api/library/ledger${method === "POST" ? "/reconcile" : ""}`, { method, headers: { cookie } }).then(response => response.json());
    const initial = await request();
    assert.equal(initial.balance, 140);
    assert.equal(initial.description, "记录合成身份的固定收入与测试流水。");
    assert.equal(initial.rulesText, importMarkdownLedger(sourceText).rulesText);
    assert.equal((await request()).transactions.length, 3);
    assert.equal((await request("POST")).added.length, 4);
    assert.equal((await request()).balance, 200);
    assert.equal((await request("POST")).added.length, 0);
  } finally {
    await app?.close();
    await rm(root, { recursive: true, force: true });
  }
});
