import { createServer } from "node:http";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M6SyntheticRun } from "../src/memory/m6-runtime.mjs";
import { NekomataTavernHarness } from "../src/memory/m6-rp-harness.mjs";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), repositoryRoot = path.resolve(here, ".."), fixture = JSON.parse(await readFile(path.join(repositoryRoot, "fixtures", "memory-m6", "nekomata-tavern.json"), "utf8"));
const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m6-rp-")), testRoot = path.join(allowedRoot, "nekomata-run"), stamp = new Date().toISOString().replaceAll(/[^0-9]/g, "").slice(0, 14);
const versions = { fixture: fixture.schema, schema: "m6-synthetic-run-v1", code: "m6-rp-harness-v1", prompt: "director-cards-v1", model_contract: "deterministic-synthetic-harness-v1", rules: "m6-released-20260927" };
const officialMemory = { nightgConfigPath: "synthetic://m6-rp/config.toml", nightgConfigText: "[memories]\nuse_memories = false\ngenerate_memories = false\n", qichiEvidence: { official_memory_available: true, scope_separate_from_nightg: true }, hiddenFallbackEvidence: { checked: true, fallback_found: false }, rollbackSteps: ["discard this synthetic run root"] };
const run = await M6SyntheticRun.create({ allowedRoot, testRoot, manifest: { run_id: `m6.rp.${stamp}`, snapshot_id: `m6.nekomata.${fixture.fixture_id}`, snapshot_cutoff: new Date().toISOString(), test_only: true, versions }, officialMemory });
await run.start();
const store = await M1MemoryStore.create({ allowedRoot, dataRoot: path.join(testRoot, "runtime", "memory") });
const harness = await NekomataTavernHarness.create({ fixture, store }); let operationSequence = 0;

const page = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>猫又亭 · M6</title><style>
body{margin:0;background:#17130f;color:#f4eadb;font:16px/1.6 system-ui,"Microsoft YaHei",sans-serif}.shell{max-width:880px;margin:auto;padding:28px}.card,.chat{background:#251e18;border:1px solid #564534;border-radius:16px;padding:20px;margin:14px 0}.muted{color:#baa993}.row{display:flex;gap:10px;flex-wrap:wrap}select,textarea,button{font:inherit;border-radius:10px;border:1px solid #80684d;background:#f6ead6;color:#2c2118;padding:10px}textarea{box-sizing:border-box;width:100%;min-height:100px;margin:12px 0}button{cursor:pointer}button.danger{background:#713b32;color:white}.message{padding:12px 0;border-bottom:1px solid #493a2c}.speaker{color:#d7b47b;font-weight:700}.status{padding:6px 10px;border-radius:999px;background:#3b3025}.hidden{display:none}</style></head><body><main class="shell"><h1>木叶·猫又亭</h1><p class="muted">这是完全虚构的 M6 测试世界。选择 Sol 给出的导演提示卡，然后像平常聊天一样说话。</p><section class="card"><div class="row"><select id="scenario"></select><span id="status" class="status">运行中</span></div><h2 id="title"></h2><p id="background"></p><p id="direction"></p><p class="muted" id="freedom"></p><textarea id="input" placeholder="在这里自然地和墨丸说话……"></textarea><div class="row"><button id="send">发送</button><button id="pause">暂停</button><button id="resume">恢复</button><button id="cleanup" class="danger">受控收尾</button></div></section><section class="chat" id="chat"><div class="muted">猫又亭今晚刚刚开门。</div></section></main><script>
const q=s=>document.querySelector(s);let cards=[];async function json(url,options){const r=await fetch(url,options);const v=await r.json();if(!r.ok)throw new Error(v.error||'操作失败');return v}function showCard(){const c=cards.find(x=>x.id===q('#scenario').value);for(const k of ['title','background','direction','freedom'])q('#'+k).textContent=c[k]}function line(speaker,text){const d=document.createElement('div');d.className='message';d.innerHTML='<span class="speaker"></span>：<span class="body"></span>';d.querySelector('.speaker').textContent=speaker;d.querySelector('.body').textContent=text;q('#chat').append(d)}
async function init(){cards=await json('/api/cards');for(const c of cards){const o=document.createElement('option');o.value=c.id;o.textContent=c.title;q('#scenario').append(o)}showCard()}q('#scenario').onchange=showCard;q('#send').onclick=async()=>{try{const input=q('#input').value.trim();if(!input)return;line('青翎',input);q('#input').value='';const v=await json('/api/respond',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({scenario_id:q('#scenario').value,input})});line(v.speaker,v.reply)}catch(e){line('系统',e.message)}};q('#pause').onclick=async()=>{try{await json('/api/pause',{method:'POST'});q('#status').textContent='已暂停'}catch(e){line('系统',e.message)}};q('#resume').onclick=async()=>{try{await json('/api/resume',{method:'POST'});q('#status').textContent='运行中'}catch(e){line('系统',e.message)}};q('#cleanup').onclick=async()=>{if(!confirm('确认清理本次猫又亭 synthetic 测试资料？'))return;try{const v=await json('/api/cleanup',{method:'POST'});q('#status').textContent='已收尾';line('系统','受控收尾完成，共清理 '+v.categories_removed.length+' 类测试资料。')}catch(e){line('系统',e.message)}};init();
</script></body></html>`;

async function body(req) { const chunks = []; let size = 0; for await (const chunk of req) { size += chunk.length; if (size > 64 * 1024) throw new Error("request body is too large"); chunks.push(chunk); } return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}; }
function send(res, status, value, type = "application/json; charset=utf-8") { res.writeHead(status, { "content-type": type, "cache-control": "no-store" }); res.end(type.startsWith("application/json") ? JSON.stringify(value) : value); }

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/") return send(res, 200, page, "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/cards") return send(res, 200, harness.cards());
    if (req.method === "POST" && url.pathname === "/api/respond") {
      const input = await body(req), operationId = `rp.turn.${String(++operationSequence).padStart(4, "0")}`;
      const response = await run.runOperation({ operationId, kind: "roleplay_turn", execute: async () => harness.reply(input.scenario_id, input.input) });
      if (response.status === "duplicate_suppressed") throw new Error("duplicate roleplay turn was suppressed");
      const { visible, internal } = response;
      if (internal.archive_body_read) await run.accessEvidence({ operationId, storageClass: "canonical_archive", action: "bounded_read", bodyRead: true, sourceRange: internal.source_range });
      else if (internal.route === "R0") await run.accessEvidence({ operationId, storageClass: "canonical_archive", action: "not_opened", bodyRead: false, sourceRange: null });
      else if (internal.route === "R2") await run.accessEvidence({ operationId, storageClass: "public_diary", action: "bounded_read", bodyRead: true, sourceRange: internal.source_range });
      await run.recordRoute({ operationId, route: internal.route, trigger: internal.trigger ?? null, candidateCount: internal.candidate_count ?? 0, payload: { payload_kind: "roleplay_memory", source_range: internal.source_range ?? null, provenance: internal.provenance ?? null }, archiveBodyRead: internal.archive_body_read });
      return send(res, 200, visible);
    }
    if (req.method === "POST" && url.pathname === "/api/pause") { await run.pause("manual_roleplay_pause"); return send(res, 200, { state: "PAUSED" }); }
    if (req.method === "POST" && url.pathname === "/api/resume") { await run.resume({ snapshotId: run.manifest.snapshot_id, versions, officialMemory }); return send(res, 200, { state: "RUNNING" }); }
    if (req.method === "POST" && url.pathname === "/api/cleanup") { const state = await run.state(); if (state.state === "RUNNING") await run.pause("manual_closeout"); await run.reconcileAudit(); const receipt = await run.cleanup(); return send(res, 200, { state: "CLEANED", categories_removed: receipt.categories_removed }); }
    return send(res, 404, { error: "not found" });
  } catch (error) { return send(res, 400, { error: error.message }); }
});

const port = Number(process.env.M6_RP_PORT ?? 4318); server.listen(port, "127.0.0.1", () => {
  process.stdout.write(`M6 猫又亭人工入口：http://127.0.0.1:${port}/\n`);
  process.stdout.write(`本次 synthetic test root：${testRoot}\n`);
});
