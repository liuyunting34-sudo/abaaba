import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJsonBody } from "../src/memory/m2-panel-http.mjs";
import { buildDiaryDualReviewEvidence, buildDiaryReviewInput, renderDiaryUnitForModel, validateDiaryPrimaryOutput, validateDiaryReviewOutput } from "../src/memory/diary-real-canary.mjs";
import { preflightDiaryFirstRead } from "../src/memory/diary-real.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const prepPath = path.join(repo, ".local", "diary-real-prep", "private-prepared-diary.json");
const arg = (name) => process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const requiredArg = (name) => { const value = arg(name); if (!value) throw new Error(`--${name}=<value> is required`); return value; };
const requiredPath = (name) => path.resolve(requiredArg(name));
const localRoot = requiredPath("state-root"), handoffRoot = requiredPath("handoff-root"), agentsPath = requiredPath("agents"), skillPath = requiredPath("skill"), reviewRulesPath = requiredPath("review-rules");
const models = { primary: requiredArg("primary-model"), glm: requiredArg("glm-model"), grok: requiredArg("grok-model") };
const budget = { effectiveInputBudget: Number(requiredArg("effective-input-budget")), budgetSource: requiredArg("budget-source"), budgetVersion: requiredArg("budget-version"), outputReserve: Number(requiredArg("output-reserve")), hiddenRuntimeOverheadReserve: Number(requiredArg("hidden-overhead-reserve")), safetyMargin: Number(requiredArg("safety-margin")) };
const port = Number(arg("port") ?? 4322), host = "127.0.0.1";
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("invalid Diary full-review panel port");
await mkdir(localRoot, { recursive: true });
const prep = JSON.parse(await readFile(prepPath, "utf8"));
const agentsText = await readFile(agentsPath, "utf8"), skillText = await readFile(skillPath, "utf8"), reviewRulesText = await readFile(reviewRulesPath, "utf8");
const html = await readFile(path.join(repo, "public", "diary-full-review-panel.html"), "utf8"), statePath = path.join(localRoot, "state.json");
const sha = (value) => createHash("sha256").update(value, "utf8").digest("hex"), reviewRulesHash = sha(reviewRulesText);
const snapshotManifest = JSON.parse(await readFile(path.join(repo, "docs", "memory", "diary-rules", "rules-snapshot-manifest.json"), "utf8"));
for (const [label, actual, expected] of [["first-read AGENTS", agentsText, snapshotManifest.first_read.agents.sha256], ["first-read Skill", skillText, snapshotManifest.first_read.skill.sha256], ["second-read rules", reviewRulesText, snapshotManifest.second_read.thin_review_rules.sha256]]) if (sha(actual) !== expected) throw new Error(`${label} hash differs from the accepted repo-safe snapshot`);
const reusedUnitIds = new Set(prep.canaries.map((item) => item.rendered_unit.unit_id));
if (reusedUnitIds.size !== 3) throw new Error("Diary full review requires exactly three accepted canary units");
const unitRecords = prep.documents.flatMap((document) => document.first_level_units.map((unit) => ({ unit, document })));
if (unitRecords.length !== 91 || new Set(unitRecords.map((item) => item.unit.unit_id)).size !== 91) throw new Error("Diary full review expected 91 unique first-level units");
const remaining = unitRecords.filter((item) => !reusedUnitIds.has(item.unit.unit_id)), byId = new Map(remaining.map((item) => [item.unit.unit_id, item]));
if (remaining.length !== 88) throw new Error("Diary full review expected 88 units after canary reuse");
const renderedRecords = remaining.map((item) => ({ ...item, rendered: renderDiaryUnitForModel({ canonicalContent: item.document.canonical_input.content, unit: item.unit }) }));
const maxInputFileChars = Math.min(165_000, budget.effectiveInputBudget - budget.outputReserve - budget.hiddenRuntimeOverheadReserve - budget.safetyMargin - Array.from(agentsText).length - Array.from(skillText).length - 15_000);
if (maxInputFileChars < 50_000) throw new Error("Diary full-review budget leaves too little room for a complete unit batch");
const planned = []; let pending = [];
const batchIdFor = (records) => `diary.batch.${sha(records.map((item) => item.unit.unit_id).join("\n")).slice(0, 24)}`;
const serializeBatch = (records) => `${JSON.stringify({ schema_version: "real-diary-full-input-v1", batch_id: batchIdFor(records), units: records.map((item) => item.rendered) }, null, 2)}\n`;
for (const record of renderedRecords) {
  const candidate = [...pending, record];
  if (pending.length && Array.from(serializeBatch(candidate)).length > maxInputFileChars) { planned.push(pending); pending = [record]; }
  else pending = candidate;
  if (Array.from(serializeBatch(pending)).length > maxInputFileChars) throw new Error(`Diary unit ${record.unit.unit_id} does not fit the full-review batch budget`);
}
if (pending.length) planned.push(pending);
const batches = planned.map((records, index) => {
  const renderedUnits = records.map((item) => item.rendered), unitIds = records.map((item) => item.unit.unit_id), batchId = batchIdFor(records);
  const displayId = `DIARY-FULL-${String(index + 1).padStart(2, "0")}`;
  const original = serializeBatch(records), sourceChars = records.reduce((sum, item) => sum + item.unit.source_range.end_codepoint_exclusive - item.unit.source_range.start_codepoint, 0);
  return { batch_id: batchId, unit_ids: unitIds, rendered_chars: sourceChars, input_file_chars: Array.from(original).length, display_id: displayId, rendered_units: renderedUnits, original, canonical_input_fingerprint: sha(original) };
});
const runtimeIdentity = { schema_version: "real-diary-full-panel-runtime-v1", models, segmentation_prompt_version: "diary-primary-grapheme-v2", review_prompt_version: "diary-thin-review-dual-v1", review_rules_hash: reviewRulesHash, reused_unit_ids: [...reusedUnitIds], max_input_file_chars: maxInputFileChars, batches: batches.map(({ batch_id, unit_ids, rendered_chars, input_file_chars, canonical_input_fingerprint }) => ({ batch_id, unit_ids, rendered_chars, input_file_chars, canonical_input_fingerprint })), budget };
const runtimeIdentityHash = sha(JSON.stringify(runtimeIdentity));
const primaryContract = `只输出一个 JSON 对象：{"batch_id":"输入中的 batch_id","units":[{"unit_id":"...","date_scope":{...},"spans":[{"start":{"marker":"L00001","offset":0},"end":{"marker":"L00001","offset":8},"standalone_coherent":true,"attribution_scope":"self_contained|single_anchor|multi_anchor|diary_overall|unclear","attribution_anchors":[],"context_required":false,"context_state":"not_required|resolved|unresolved","required_context":[]}]}]}。必须返回输入中的全部 unit，且每个 unit 恰好一次。offset 是对应行内 Unicode codepoint 偏移；每个 start/end offset 都必须落在完整 Unicode grapheme boundary，不得切开 combining sequence、variation selector、emoji modifier 或 ZWJ sequence。context_required=false 时只能 not_required 且 required_context 为空；context_required=true 时只能 resolved（给出 context）或 unresolved（context 为空）。不得输出任何合同外字段。`;
const reviewContract = `只输出一个 JSON 对象：{"batch_id":"输入中的 batch_id","status":"PASS|FLAGGED","units":[{"unit_id":"...","spans":[{"candidate_hash":"输入原值","navigation_labels":["极薄标签"]}]}],"flags":[{"unit_id":"真实 unit ID","span_index":0,"issue":"局部问题","suggestion":"局部建议"}]}。必须返回输入中的全部 unit，且每个 unit 恰好一次。PASS 时 flags 为空；FLAGGED 只写局部分歧。绑定现有候选时 span_index 必须有效；unit-level 遗漏可用 null。不得输出任何合同外字段。`;
let state;
try { state = JSON.parse(await readFile(statePath, "utf8")); }
catch (error) { if (error.code !== "ENOENT") throw error; state = { schema_version: "real-diary-full-panel-state-v1", runtime_identity: runtimeIdentity, runtime_identity_hash: runtimeIdentityHash, packages: batches.map((batch) => ({ package_id: batch.batch_id, status: "primary_pending", primary: null, reviewers: { glm: null, grok: null }, consensus: null, evidence: null, formal_review: null })) }; await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8"); }
if (state.runtime_identity_hash !== runtimeIdentityHash || sha(JSON.stringify(state.runtime_identity)) !== runtimeIdentityHash) throw new Error("Diary full-review runtime identity differs from frozen state");
const save = () => writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
const packageState = (id) => state.packages.find((item) => item.package_id === id) ?? (() => { throw new Error("unknown Diary full-review package"); })();
const packagePrep = (id) => batches.find((item) => item.batch_id === id) ?? (() => { throw new Error("missing Diary full-review batch"); })();
function send(res, status, value, type = "application/json; charset=utf-8") { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'" }); res.end(type.startsWith("application/json") ? JSON.stringify(value) : value); }
function reviewInstruction(files) { return `${reviewRulesText}\n\n当前输出合同：\n${reviewContract}\n\n原始资料：${files.original}\n冻结第一读候选：${files.primary}`; }
async function present(id) {
  const pkg = packageState(id), prepared = packagePrep(id), directory = path.join(handoffRoot, prepared.display_id); await mkdir(directory, { recursive: true });
  const originalPath = path.join(directory, `${prepared.display_id}_原始资料.json`); await writeFile(originalPath, prepared.original, "utf8");
  const files = { original: originalPath };
  if (pkg.primary) { const primaryPath = path.join(directory, `${prepared.display_id}_冻结第一读候选.json`); await writeFile(primaryPath, `${JSON.stringify(buildDiaryReviewInput(pkg.primary.normalized), null, 2)}\n`, "utf8"); files.primary = primaryPath; }
  const firstReadInstruction = `请使用当前项目的 AGENTS.md 与 public-diary-semantic-segmentation Skill，完整读取下方本机资料文件，处理其中全部 first-level units。\n\n${primaryContract}\n\n资料文件完整路径：\n${files.original}`;
  const preflight = preflightDiaryFirstRead({ ...budget, agentsText, skillText, firstReadInstructionText: firstReadInstruction, outputContractText: primaryContract, renderedUnitsText: prepared.original, structureText: "JSON framing + unit boundaries + line markers + grapheme-safe Unicode codepoint offsets" });
  const tasks = pkg.status === "primary_pending" ? [{ kind: "primary", label: "Gemini 第一读", instruction: firstReadInstruction }] : pkg.status === "reviewers_pending" ? [!pkg.reviewers.glm && { kind: "glm_review", label: "GLM 独立第二读", instruction: reviewInstruction(files) }, !pkg.reviewers.grok && { kind: "grok_review", label: "Grok 独立第二读", instruction: reviewInstruction(files) }].filter(Boolean) : [];
  return { package_id: id, display_id: prepared.display_id, status: pkg.status, unit_count: prepared.unit_ids.length, rendered_chars: prepared.rendered_chars, files, tasks, preflight, reviewer_status: { glm: pkg.reviewers.glm?.normalized.status ?? null, grok: pkg.reviewers.grok?.normalized.status ?? null }, consensus: pkg.consensus, evidence: pkg.evidence };
}
function overview() { return { schema_version: state.schema_version, reused_unit_count: reusedUnitIds.size, processing_unit_count: remaining.length, package_count: state.packages.length, completed_count: state.packages.filter((item) => item.status === "dual_pass").length, manual_review_count: state.packages.filter((item) => item.status === "manual_review_required").length, packages: state.packages.map((item) => { const prepared = packagePrep(item.package_id); return { package_id: item.package_id, display_id: prepared.display_id, status: item.status, unit_count: prepared.unit_ids.length, rendered_chars: prepared.rendered_chars }; }) }; }
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (req.method === "GET" && url.pathname === "/") return send(res, 200, html, "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/state") return send(res, 200, overview());
    const match = /^\/api\/package\/([^/]+)(\/submit)?$/.exec(url.pathname); if (!match) return send(res, 404, { error: "not found" });
    const id = decodeURIComponent(match[1]);
    if (req.method === "GET" && !match[2]) return send(res, 200, await present(id));
    if (req.method !== "POST" || match[2] !== "/submit") return send(res, 404, { error: "not found" });
    if (req.headers.origin !== `http://${host}:${port}`) throw new Error("request must come from the local Diary panel");
    const input = await readJsonBody(req), pkg = packageState(id), prepared = packagePrep(id), raw = String(input.raw ?? ""), parsed = JSON.parse(raw);
    if (pkg.status === "primary_pending" && input.kind === "primary") {
      const normalized = validateDiaryPrimaryOutput(parsed, prepared.rendered_units, pkg.package_id); pkg.primary = { normalized, raw, raw_hash: sha(raw) }; pkg.preflight = (await present(id)).preflight; pkg.status = "reviewers_pending";
    } else if (pkg.status === "reviewers_pending" && new Set(["glm_review", "grok_review"]).has(input.kind)) {
      const role = input.kind === "glm_review" ? "glm" : "grok"; if (pkg.reviewers[role]) throw new Error(`${role} review is already frozen`);
      const normalized = validateDiaryReviewOutput(parsed, pkg.primary.normalized, pkg.package_id); pkg.reviewers[role] = { normalized, raw, raw_hash: sha(raw) };
      if (pkg.reviewers.glm && pkg.reviewers.grok) {
        const built = buildDiaryDualReviewEvidence({ primary: pkg.primary.normalized, glmReview: pkg.reviewers.glm.normalized, grokReview: pkg.reviewers.grok.normalized, identity: { version: "real-diary-full-dual-v1", config_version: "real-diary-full-config-v1", primary_model: models.primary, segmentation_prompt_version: runtimeIdentity.segmentation_prompt_version, canonical_input_fingerprint: prepared.canonical_input_fingerprint, primary_output_hash: pkg.primary.raw_hash, review_rules_hash: reviewRulesHash, glm_model: models.glm, grok_model: models.grok, review_prompt_version: runtimeIdentity.review_prompt_version, glm_output_hash: pkg.reviewers.glm.raw_hash, grok_output_hash: pkg.reviewers.grok.raw_hash } });
        pkg.consensus = built.consensus_status; pkg.evidence = built.evidence; pkg.formal_review = built.formal_review; pkg.status = built.consensus_status === "DUAL_PASS" ? "dual_pass" : "manual_review_required";
      }
    } else throw new Error("submitted answer does not match an open independent task");
    await save(); return send(res, 200, await present(id));
  } catch (error) { send(res, 400, { error: error.message }); }
});
server.listen(port, host, () => process.stdout.write(`Diary full-review panel: http://${host}:${port}/\nPrivate state: ${localRoot}\nModel files: ${handoffRoot}\nPackages: ${batches.length}; processing units: ${remaining.length}; reused canary units: ${reusedUnitIds.size}\n`));
