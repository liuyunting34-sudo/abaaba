import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { createApplication } from "../src/server.mjs";
import { EXTERNAL_PROJECT, REPO, reopenExternalProject, saveJson } from "../src/full-stack-m7/external-project.mjs";

const evidence = path.join(REPO, ".local/external-m7-functional-20261007.json");
const report = JSON.parse(await readFile(evidence, "utf8"));
assert.equal(report.pass, undefined, "completed capabilities must not be run again");
assert.ok(Object.values(report.tools).every(t => t.success === 1 && t.failed === 0));
const composition = await reopenExternalProject(EXTERNAL_PROJECT);
const app = await createApplication({ fullStackComposition: composition });
const { profile } = composition;
const waitFor = async (predicate, timeout) => { const deadline = Date.now() + timeout; while (!predicate()) { if (Date.now() > deadline) throw Error("operation did not complete in allotted time"); await new Promise(resolve => setTimeout(resolve, 500)); } };
try {
  const threadId = await app.chat.prepareThread();
  assert.equal(threadId, report.thread_id);
  await new Promise((resolve, reject) => { app.server.once("error", reject); app.server.listen(4318, "127.0.0.1", resolve); });
  const base = "http://127.0.0.1:4318", cookie = app.accessControl.issueCookie().split(";")[0];
  async function http(endpoint, body) {
    const response = await fetch(`${base}${endpoint}`, { method: body === undefined ? "GET" : "POST", headers: { cookie, origin: base, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    assert.ok(response.ok, `HTTP ${endpoint}: ${response.status}`);
    return response.headers.get("content-type")?.includes("json") ? response.json() : response.text();
  }
  app.chat.on("event", e => { if (["turn.completed", "tool.failed", "error"].includes(e.type)) console.log(JSON.stringify({ type: e.type, status: e.status, message: e.message })); });
  const startSequence = app.store.events.length;
  const started = await http("/api/messages", { text: `你仍在参与功能测试。刚才工作目录选错了；当前 workdir 必须明确填 ${profile.roots.workspace}。仅补测原生文件和 Python，不重跑已成功的13个动态工具。用原生工具在 state/external-functional.txt 写 EXTERNAL_NATIVE_CORRECT_CWD，并读回；用 Python ${composition.continuity.pythonExe} 在 state/external-python.txt 写 EXTERNAL_PYTHON_CORRECT_CWD 并读回。两条命令都显式使用当前 workdir；不要去历史目录，也不换权限。每项成功一次即停止，失败报告实际错误。`, clientMessageId: "external-native-cwd-fix-20261007-once" });
  report.model_turns_sent += 1;
  await waitFor(() => app.store.events.some(e => e.type === "turn.completed" && e.turnId === started.turnId), 8 * 60 * 1000);
  assert.equal(app.store.events.slice(startSequence).filter(e => e.type === "tool.requested").length, 0, "do not repeat completed dynamic tools");
  report.capabilities.native_file = (await readFile(path.join(profile.roots.workspace, "state/external-functional.txt"), "utf8")).trim() === "EXTERNAL_NATIVE_CORRECT_CWD";
  report.capabilities.python = (await readFile(path.join(profile.roots.workspace, "state/external-python.txt"), "utf8")).trim() === "EXTERNAL_PYTHON_CORRECT_CWD";
  assert.ok(report.capabilities.native_file && report.capabilities.python, "native corrected-cwd operations must succeed");
  report.faults.push({ symptom: "native read missed created file; Python WinError 5", cause: "model explicitly selected a historical canonical workdir despite the correct current thread cwd; sandbox denied the write", fix: "neutral current-workspace developer instructions; no historical rewriting or permission change", after: "native file and Python write/read succeed with the current workdir" });
  report.faults.push({ symptom: "check requested nonexistent /chat.html", cause: "wrong URL in the check driver; actual chat entry is /", fix: "use existing chat entry, no website code changed" });
  for (const endpoint of ["/", "/library.html"]) await http(endpoint);
  report.capabilities.web_pages = true;
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const diary = await http(`/api/library/diaries/${today}`);
  report.capabilities.diary_web = diary.content.includes("EXTERNAL_PUBLIC_WRITING") && !diary.content.includes("EXTERNAL_PRIVATE_WRITING");
  const before = await http("/api/library/ledger"), after = await http("/api/library/ledger/reconcile", {});
  report.capabilities.ledger = Number.isFinite(before.balance) && Number.isFinite(after.balance);
  const quota = await http("/api/quota");
  report.capabilities.quota = Number.isFinite(quota.primary?.remainingPercent) || Number.isFinite(quota.secondary?.remainingPercent);
  const hookStart = app.store.events.length;
  app.chat.transport.emit("notification", { method: "item/completed", params: { threadId, turnId: "controlled-post-compaction", item: { type: "contextCompaction", id: "controlled-post-compaction" } } });
  await waitFor(() => app.store.events.slice(hookStart).some(e => e.type === "foreground.hook.injected" && e.reason === "post-compaction"), 20000);
  report.capabilities.controlled_post_compaction = true;
  report.natural_compaction_forced = false;
  report.pass = report.official_memory_off && Object.values(report.tools).every(t => t.success > 0 && t.failed === 0) && Object.values(report.capabilities).every(Boolean);
  assert.equal(report.pass, true);
  report.finished_at = new Date().toISOString();
  await saveJson(evidence, report);
  console.log(JSON.stringify({ status: "FUNCTIONAL_CHECK_COMPLETE", thread_id: threadId, model_turns: report.model_turns_sent, tools_each_succeeded_once: Object.keys(report.tools).length, pass: true }));
} catch (error) { report.faults.push({ error: error.message }); await saveJson(evidence, report); throw error; }
finally { await app.close(); }
