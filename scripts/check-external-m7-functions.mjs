import assert from "node:assert/strict";
import path from "node:path";
import { readFile, writeFile, access } from "node:fs/promises";
import { createApplication } from "../src/server.mjs";
import { EXTERNAL_PROJECT, REPO, reopenExternalProject, saveJson } from "../src/full-stack-m7/external-project.mjs";

const evidence = path.join(REPO, ".local/external-m7-functional-20261007.json");
assert.equal(await access(evidence).then(() => true, () => false), false, "existing results must be inspected rather than repeated");
const composition = await reopenExternalProject(EXTERNAL_PROJECT);
const app = await createApplication({ fullStackComposition: composition });
const { profile, continuity } = composition;
const report = { recorded_at: new Date().toISOString(), contains_private_body: false, root: EXTERNAL_PROJECT, capabilities: {}, tools: {}, faults: [], model_turns_sent: 0 };
const save = () => saveJson(evidence, report);
const waitFor = async (predicate, timeout) => {
  const deadline = Date.now() + timeout;
  while (!predicate()) { if (Date.now() > deadline) throw Error("operation did not complete in allotted time"); await new Promise(resolve => setTimeout(resolve, 500)); }
};
try {
  const threadId = await app.chat.prepareThread();
  report.thread_id = threadId;
  report.capabilities.thread_start = app.chat.transport.runtimeAttestations.at(-1)?.status === "PASS";
  report.model = profile.model;
  report.official_memory_off = app.chat.transport.effectiveConfig.official_memory_read === false && app.chat.transport.effectiveConfig.official_memory_generation === false;
  report.windows_sandbox = app.chat.transport.effectiveConfig.windows_sandbox;
  report.capabilities.new_thread_hook = app.store.events.some(e => e.type === "foreground.hook.skipped" && e.reason === "new-thread");
  const listed = await app.chat.transport.request("hooks/list", { cwds: [profile.roots.workspace] });
  const source = path.join(profile.roots.workspace, ".codex/hooks.json");
  const hook = listed.data?.flatMap(entry => entry.hooks ?? []).find(item => path.resolve(item.sourcePath) === source && item.eventName === "postCompact");
  assert.ok(hook?.enabled, "local hook must be available");
  if (hook.trustStatus !== "trusted") await app.chat.transport.request("config/value/write", { keyPath: `hooks.state.${JSON.stringify(hook.key)}.trusted_hash`, value: hook.currentHash, mergeStrategy: "replace" });
  report.capabilities.hook_binding = { enabled: true, exact_current_hash_trusted: true, natural_trigger_observed: false };

  const at = new Date().toISOString();
  const fixture = path.join(profile.roots.logs, "functional-visible-interval.jsonl");
  const msg = (id, role, text) => ({ timestamp: at, type: "response_item", payload: { type: "message", id, role, content: [{ type: role === "user" ? "input_text" : "output_text", text }] } });
  await writeFile(fixture, [
    { timestamp: at, type: "compacted", payload: { window_number: 1, window_id: "functional-one" } },
    msg("functional-user", "user", "EXTERNAL_CONTEXT_USER"), msg("functional-assistant", "assistant", "EXTERNAL_CONTEXT_ASSISTANT"),
    { timestamp: at, type: "compacted", payload: { window_number: 2, window_id: "functional-two" } },
  ].map(JSON.stringify).join("\n") + "\n", "utf8");
  assert.equal((await continuity.invoke("capture", { session_id: threadId, hook_event_name: "PostCompact", trigger: "auto", transcript_path: fixture })).ok, true);
  report.capabilities.controlled_capture = true;
  await new Promise((resolve, reject) => { app.server.once("error", reject); app.server.listen(4318, "127.0.0.1", resolve); });
  const base = "http://127.0.0.1:4318";
  const cookie = app.accessControl.issueCookie().split(";")[0];
  async function http(endpoint, body) {
    const response = await fetch(`${base}${endpoint}`, { method: body === undefined ? "GET" : "POST", headers: { cookie, origin: base, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    assert.ok(response.ok, `HTTP ${endpoint}: ${response.status}`);
    return response.headers.get("content-type")?.includes("json") ? response.json() : response.text();
  }
  const attachment = await http("/api/attachments", { name: "功能资料.txt", mimeType: "text/plain", dataBase64: Buffer.from("EXTERNAL_ATTACHMENT").toString("base64") });
  const [era, archive] = composition.memory.archive.byEra.entries().next().value;
  const nav = (await archive.load()).payload.navigation[0];
  const query = nav.date || nav.navigation_labels?.[0] || "黑风寨";
  let diary;
  for (const id of await composition.memory.diary.store.listCanonicalObjectIds("public_diary")) {
    const item = await composition.memory.diary.store.readCanonical(id);
    if (/^\d{4}-\d{2}-\d{2}$/.test(item.payload.provenance.date) && (await composition.memory.diary.store.eligibility(id)).explicit_diary_read) { diary = item; break; }
  }
  assert.ok(diary, "dated frozen public diary required");
  const prompt = `你现在参与的是功能测试。以下调用每项成功一次就停止，不做日常生活，不需要隐瞒目的。只使用本工作区与现成工具，不寻找其他项目，不读工程说明，不提交推送。\n1. read_local_attachment 读取附件，核对 EXTERNAL_ATTACHMENT。\n2. put_dropbox_content 放 text/plain 文件，内容 EXTERNAL_DROPBOX，再 list_dropbox_items 和 read_dropbox_item 读回。\n3. search_archive_history 查询 ${JSON.stringify(query)}，source_era=${era}，request_ref=external-function-archive；从结果选一条 locator_id，用 read_archive_history_segment 读一次，不扩展。\n4. search_public_diary_ranges 查询 date=${diary.payload.provenance.date}，focus=${JSON.stringify(diary.payload.content.trim().slice(0, 24))}，request_ref=external-function-diary；选一条 range_id，read_public_diary_range，scope=explicit_diary_read。\n5. view_daily_context_ranges，选刚才合成资料对应的一段，read_daily_context_ranges，核对 EXTERNAL_CONTEXT_USER 和 EXTERNAL_CONTEXT_ASSISTANT。\n6. view_available_entries 查看 writing；save_daily_writing 写 today，public_text=EXTERNAL_PUBLIC_WRITING、private_text=EXTERNAL_PRIVATE_WRITING、finish_daily_period=true、idempotency_key=external-writing-functional-20261007。\n7. write_current_foreground_page 写你自己的一句短句。\n8. 用原生文件工具在 state/external-functional.txt 创建 EXTERNAL_NATIVE_FILE 并实际读回。再执行一条普通 Get-Location。\n9. 用本机 Python C:/Users/86130/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe 在本工作区创建 state/external-python.txt，内容 EXTERNAL_PYTHON_FILE，并读回。\n每项实际成功一次即可，不要再次确认。失败就报告实际错误，不换权限或找其他目录。最后简短列成功/失败，不复述历史或私人文本。`;
  const startSequence = app.store.events.length;
  app.chat.on("event", event => { if (["tool.resolved", "tool.failed", "turn.completed", "error"].includes(event.type)) console.log(JSON.stringify({ type: event.type, tool: event.tool, status: event.status, message: ["tool.failed", "error"].includes(event.type) ? event.message : undefined })); });
  const started = await http("/api/messages", { text: prompt, attachmentIds: [attachment.id], clientMessageId: "external-functional-20261007-once" });
  report.model_turns_sent = 1;
  report.turn_id = started.turnId;
  await save();
  await waitFor(() => app.store.events.some(e => e.type === "turn.completed" && e.turnId === started.turnId), 12 * 60 * 1000);
  const events = app.store.events.slice(startSequence);
  for (const name of app.toolRegistry.names()) report.tools[name] = { success: events.filter(e => e.type === "tool.resolved" && e.tool === name).length, failed: events.filter(e => e.type === "tool.failed" && e.tool === name).length };
  report.capabilities.native_file = (await readFile(path.join(profile.roots.workspace, "state/external-functional.txt"), "utf8").catch(() => "")).trim() === "EXTERNAL_NATIVE_FILE";
  report.capabilities.python = (await readFile(path.join(profile.roots.workspace, "state/external-python.txt"), "utf8").catch(() => "")).trim() === "EXTERNAL_PYTHON_FILE";
  report.capabilities.web_chat = events.some(e => e.type === "assistant.message" || e.type === "assistant.delta");
  for (const endpoint of ["/", "/library.html"]) { await http(endpoint); }
  report.capabilities.web_pages = true;
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const displayed = await http(`/api/library/diaries/${today}`);
  report.capabilities.diary_web = displayed.content.includes("EXTERNAL_PUBLIC_WRITING") && !displayed.content.includes("EXTERNAL_PRIVATE_WRITING");
  const ledger = await http("/api/library/ledger");
  const updated = await http("/api/library/ledger/reconcile", {});
  report.capabilities.ledger = Number.isFinite(ledger.balance) && Number.isFinite(updated.balance);
  const quota = await http("/api/quota");
  report.capabilities.quota = Number.isFinite(quota.primary?.remainingPercent) || Number.isFinite(quota.secondary?.remainingPercent);
  report.quota_response_keys = Object.keys(quota);
  const hookStart = app.store.events.length;
  app.chat.transport.emit("notification", { method: "item/completed", params: { threadId, turnId: "controlled-post-compaction", item: { type: "contextCompaction", id: "controlled-post-compaction" } } });
  await waitFor(() => app.store.events.slice(hookStart).some(e => e.type === "foreground.hook.injected" && e.reason === "post-compaction"), 20000);
  report.capabilities.controlled_post_compaction = true;
  report.natural_compaction_forced = false;
  report.pass = report.official_memory_off && Object.values(report.tools).every(t => t.success > 0 && t.failed === 0) && Object.values(report.capabilities).every(Boolean);
  report.finished_at = new Date().toISOString();
  await save();
  console.log(JSON.stringify(report));
} catch (error) { report.faults.push({ error: error.message }); await save(); throw error; }
finally { await app.close(); }
process.exit(report.pass ? 0 : 1);
