import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJsonBody } from "../src/memory/m2-panel-http.mjs";
import { buildDiaryReviewInput, validateDiaryPrimaryOutput, validateDiaryReviewOutput } from "../src/memory/diary-real-canary.mjs";
import { preflightDiaryFirstRead } from "../src/memory/diary-real.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const localRoot = path.join(repo, ".local", "diary-real-canary");
const prepPath = path.join(repo, ".local", "diary-real-prep", "private-prepared-diary.json");
const arg = (name) => process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const requiredArg = (name) => { const value = arg(name); if (!value) throw new Error(`--${name}=<value> is required`); return value; };
const requiredPath = (name) => path.resolve(requiredArg(name));
const handoffRoot = requiredPath("handoff-root"), agentsPath = requiredPath("agents"), skillPath = requiredPath("skill"), reviewRulesPath = requiredPath("review-rules");
const portArg = process.argv.find((item) => item.startsWith("--port=")); const port = Number(portArg?.slice(7) ?? 4322), host = "127.0.0.1";
const budget = { effectiveInputBudget: Number(requiredArg("effective-input-budget")), budgetSource: requiredArg("budget-source"), budgetVersion: requiredArg("budget-version"), outputReserve: Number(requiredArg("output-reserve")), hiddenRuntimeOverheadReserve: Number(requiredArg("hidden-overhead-reserve")), safetyMargin: Number(requiredArg("safety-margin")) };
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("invalid Diary panel port");
await mkdir(localRoot, { recursive: true });
const prep = JSON.parse(await readFile(prepPath, "utf8"));
const agentsText = await readFile(agentsPath, "utf8"), skillText = await readFile(skillPath, "utf8"), reviewRulesText = await readFile(reviewRulesPath, "utf8");
const html = await readFile(path.join(repo, "public", "diary-real-canary-panel.html"), "utf8"), statePath = path.join(localRoot, "state.json");
const sha = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const snapshotManifest = JSON.parse(await readFile(path.join(repo, "docs", "memory", "diary-rules", "rules-snapshot-manifest.json"), "utf8"));
for (const [label, actual, expected] of [["first-read AGENTS", agentsText, snapshotManifest.first_read.agents.sha256], ["first-read Skill", skillText, snapshotManifest.first_read.skill.sha256], ["second-read rules", reviewRulesText, snapshotManifest.second_read.thin_review_rules.sha256]]) if (sha(actual) !== expected) throw new Error(`${label} hash differs from the accepted repo-safe snapshot`);
const primaryContract = `只输出一个 JSON 对象：{"batch_id":"...","units":[{"unit_id":"...","date_scope":{...},"spans":[{"start":{"marker":"L00001","offset":0},"end":{"marker":"L00001","offset":8},"standalone_coherent":true,"attribution_scope":"self_contained|single_anchor|multi_anchor|diary_overall|unclear","attribution_anchors":[],"context_required":false,"context_state":"not_required|resolved|unresolved","required_context":[{"start":{"marker":"...","offset":0},"end":{"marker":"...","offset":4}}]}]}]}。offset 是对应行内 Unicode codepoint 偏移，start 包含、end 不包含，可在同一行内切出多个 span。context_required=false 时 context_state 只能是 not_required 且 required_context 为空；context_required=true 时只能是 resolved（并给出 context）或 unresolved（context 为空）。不得输出 navigation_labels、重要性、展示策略、R2 资格、historical_read_only、instruction_authority 或任何合同外字段。`;
const reviewContract = `只输出一个 JSON 对象：{"batch_id":"...","status":"PASS|FLAGGED","units":[{"unit_id":"...","spans":[{"candidate_hash":"输入中的原值","navigation_labels":["极薄标签"]}]}],"flags":[{"unit_id":"当前输入中的真实 unit ID","span_index":0,"issue":"局部问题","suggestion":"局部建议"}]}。PASS 时 flags 必须为空；FLAGGED 时只在 flags 中写局部分歧。绑定现有候选时 span_index 必须是该 unit 的有效下标；若问题是没有现成 span 可指的 unit-level 遗漏，span_index 使用 null。不得输出重要性、展示策略、R2 资格或任何合同外字段。`;
let state;
try { state = JSON.parse(await readFile(statePath, "utf8")); }
catch (error) { if (error.code !== "ENOENT") throw error; state = { schema_version: "real-diary-canary-panel-v1", packages: prep.canaries.map((item) => ({ package_id: item.canary_id, status: "primary_pending", primary: null, review: null })) }; await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8"); }
const save = () => writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
const packageState = (id) => state.packages.find((item) => item.package_id === id) ?? (() => { throw new Error("unknown Diary canary package"); })();
const packagePrep = (id) => prep.canaries.find((item) => item.canary_id === id) ?? (() => { throw new Error("missing Diary canary prep"); })();
function send(res, status, value, type = "application/json; charset=utf-8") { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'" }); res.end(type.startsWith("application/json") ? JSON.stringify(value) : value); }
function instructionFor(pkg) {
  if (pkg.status === "primary_pending") return `请使用当前项目的 AGENTS.md 与 public-diary-semantic-segmentation Skill，完整读取下方本机资料文件，只处理其中一个 first-level unit。\n\n${primaryContract}\n\n资料文件完整路径：\n${pkg.files.original}`;
  if (pkg.status === "review_pending") return `${reviewRulesText}\n\n当前输出合同：\n${reviewContract}\n\n原始资料：${pkg.files.original}\n第一读候选：${pkg.files.primary}`;
  return "";
}
async function present(id) {
  const pkg = packageState(id), prepared = packagePrep(id), directory = path.join(handoffRoot, id); await mkdir(directory, { recursive: true });
  const originalPath = path.join(directory, `${id}_原始资料.json`), original = JSON.stringify({ schema_version: "real-diary-canary-input-v1", batch_id: id, units: [prepared.rendered_unit] }, null, 2); await writeFile(originalPath, `${original}\n`, "utf8");
  const files = { original: originalPath };
  if (pkg.primary) { const primaryPath = path.join(directory, `${id}_第一读候选.json`); await writeFile(primaryPath, `${JSON.stringify(buildDiaryReviewInput(pkg.primary.normalized), null, 2)}\n`, "utf8"); files.primary = primaryPath; }
  const firstReadInstructionText = instructionFor({ status: "primary_pending", files });
  const preflight = preflightDiaryFirstRead({ ...budget, agentsText, skillText, firstReadInstructionText, outputContractText: primaryContract, renderedUnitsText: original, structureText: "JSON file framing + stable line markers + inline Unicode codepoint offsets" });
  return { package_id: id, status: pkg.status, date_scope: prepared.rendered_unit.date_scope, unit_id: prepared.rendered_unit.unit_id, files, instruction: instructionFor({ ...pkg, files }), preflight, primary_hash: pkg.primary?.raw_hash ?? null, review_hash: pkg.review?.raw_hash ?? null, evidence: pkg.evidence ?? null, flags: pkg.review?.normalized?.flags ?? [] };
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (req.method === "GET" && url.pathname === "/") return send(res, 200, html, "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/state") return send(res, 200, { packages: await Promise.all(state.packages.map((item) => present(item.package_id))) });
    const match = /^\/api\/package\/(DIARY-CANARY-(?:SINGLE|RANGE|DAILY))$/.exec(url.pathname);
    if (req.method === "GET" && match) return send(res, 200, await present(match[1]));
    if (req.method !== "POST" || !match) return send(res, 404, { error: "not found" });
    if (req.headers.origin !== `http://${host}:${port}`) throw new Error("request must come from the local Diary panel");
    const input = await readJsonBody(req), pkg = packageState(match[1]), prepared = packagePrep(match[1]), raw = String(input.raw ?? ""), parsed = JSON.parse(raw);
    if (pkg.status === "primary_pending" && input.kind === "primary") {
      const normalized = validateDiaryPrimaryOutput(parsed, [prepared.rendered_unit], pkg.package_id); pkg.primary = { normalized, raw, raw_hash: sha(raw) }; pkg.preflight = (await present(pkg.package_id)).preflight; pkg.status = "review_pending";
    } else if (pkg.status === "review_pending" && input.kind === "review") {
      const normalized = validateDiaryReviewOutput(parsed, pkg.primary.normalized, pkg.package_id); pkg.review = { normalized, raw, raw_hash: sha(raw) }; pkg.status = normalized.status === "PASS" ? "pass" : "flagged";
      if (normalized.status === "PASS") pkg.evidence = { kind: "real_diary_two_step_v1", version: "real-diary-canary-v1", config_version: "real-diary-canary-config-v1", primary_model: "Gemini 3.8 Flash High", reviewer_model: "GLM 5.3 extreme", segmentation_prompt_version: "diary-primary-marker-v1", review_prompt_version: "diary-thin-review-v1", batch_id: pkg.package_id, canonical_input_fingerprint: prepared.canonical_input_fingerprint, first_level_unit_ids: [prepared.rendered_unit.unit_id], primary_output_hash: pkg.primary.raw_hash, review_output_hash: pkg.review.raw_hash, final_status: "PASS" };
    } else throw new Error("submitted answer does not match the current Diary stage");
    await save(); return send(res, 200, await present(pkg.package_id));
  } catch (error) { send(res, 400, { error: error.message }); }
});
server.listen(port, host, () => process.stdout.write(`Diary real-data canary panel: http://${host}:${port}/\nPrivate staging: ${localRoot}\nModel files: ${handoffRoot}\n`));
