import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJsonBody } from "../src/memory/m2-panel-http.mjs";
import { buildDiaryDualReviewEvidence, buildDiaryReviewInput, validateDiaryPrimaryOutput, validateDiaryReviewOutput } from "../src/memory/diary-real-canary.mjs";
import { preflightDiaryFirstRead } from "../src/memory/diary-real.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const prepPath = path.join(repo, ".local", "diary-real-prep", "private-prepared-diary.json");
const arg = (name) => process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const requiredArg = (name) => { const value = arg(name); if (!value) throw new Error(`--${name}=<value> is required`); return value; };
const requiredPath = (name) => path.resolve(requiredArg(name));
const localRoot = requiredPath("state-root"), handoffRoot = requiredPath("handoff-root"), agentsPath = requiredPath("agents"), skillPath = requiredPath("skill"), reviewRulesPath = requiredPath("review-rules");
const models = { primary: requiredArg("primary-model"), glm: requiredArg("glm-model"), grok: requiredArg("grok-model") };
const budget = { effectiveInputBudget: Number(requiredArg("effective-input-budget")), budgetSource: requiredArg("budget-source"), budgetVersion: requiredArg("budget-version"), outputReserve: Number(requiredArg("output-reserve")), hiddenRuntimeOverheadReserve: Number(requiredArg("hidden-overhead-reserve")), safetyMargin: Number(requiredArg("safety-margin")) };
const port = Number(arg("port") ?? 4323), host = "127.0.0.1", packageId = "DIARY-CANARY-SINGLE-GRAPHEME-V2";
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("invalid Diary dual-review panel port");
await mkdir(localRoot, { recursive: true });
const prep = JSON.parse(await readFile(prepPath, "utf8")), prepared = prep.canaries.find((item) => item.canary_id === "DIARY-CANARY-SINGLE");
if (!prepared) throw new Error("missing frozen SINGLE canary prep");
const agentsText = await readFile(agentsPath, "utf8"), skillText = await readFile(skillPath, "utf8"), reviewRulesText = await readFile(reviewRulesPath, "utf8");
const html = await readFile(path.join(repo, "public", "diary-dual-review-canary-panel.html"), "utf8"), statePath = path.join(localRoot, "state.json");
const sha = (value) => createHash("sha256").update(value, "utf8").digest("hex"), reviewRulesHash = sha(reviewRulesText);
const snapshotManifest = JSON.parse(await readFile(path.join(repo, "docs", "memory", "diary-rules", "rules-snapshot-manifest.json"), "utf8"));
for (const [label, actual, expected] of [["first-read AGENTS", agentsText, snapshotManifest.first_read.agents.sha256], ["first-read Skill", skillText, snapshotManifest.first_read.skill.sha256], ["second-read rules", reviewRulesText, snapshotManifest.second_read.thin_review_rules.sha256]]) if (sha(actual) !== expected) throw new Error(`${label} hash differs from the accepted repo-safe snapshot`);
const runtimeIdentity = { package_id: packageId, primary_model: models.primary, glm_model: models.glm, grok_model: models.grok, segmentation_prompt_version: "diary-primary-grapheme-v2", review_prompt_version: "diary-thin-review-dual-v1", review_rules_hash: reviewRulesHash, canonical_input_fingerprint: prepared.canonical_input_fingerprint, budget };
const runtimeIdentityHash = sha(JSON.stringify(runtimeIdentity));
const primaryContract = `只输出一个 JSON 对象：{"batch_id":"...","units":[{"unit_id":"...","date_scope":{...},"spans":[{"start":{"marker":"L00001","offset":0},"end":{"marker":"L00001","offset":8},"standalone_coherent":true,"attribution_scope":"self_contained|single_anchor|multi_anchor|diary_overall|unclear","attribution_anchors":[],"context_required":false,"context_state":"not_required|resolved|unresolved","required_context":[]}]}]}。offset 是对应行内 Unicode codepoint 偏移；每个 start/end offset 都必须落在完整 Unicode grapheme boundary，不得切开 combining sequence、variation selector、emoji modifier 或 ZWJ sequence。context_required=false 时只能 not_required 且 required_context 为空；context_required=true 时只能 resolved（给出 context）或 unresolved（context 为空）。不得输出任何合同外字段。`;
const reviewContract = `只输出一个 JSON 对象：{"batch_id":"...","status":"PASS|FLAGGED","units":[{"unit_id":"...","spans":[{"candidate_hash":"输入原值","navigation_labels":["极薄标签"]}]}],"flags":[{"unit_id":"真实 unit ID","span_index":0,"issue":"局部问题","suggestion":"局部建议"}]}。PASS 时 flags 为空；FLAGGED 只写局部分歧。绑定现有候选时 span_index 必须有效；unit-level 遗漏可用 null。不得输出任何合同外字段。`;
let state;
try { state = JSON.parse(await readFile(statePath, "utf8")); }
catch (error) { if (error.code !== "ENOENT") throw error; state = { schema_version: "real-diary-dual-canary-panel-v1", package_id: packageId, runtime_identity: runtimeIdentity, runtime_identity_hash: runtimeIdentityHash, status: "primary_pending", primary: null, reviewers: { glm: null, grok: null }, consensus: null, evidence: null }; await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8"); }
if (state.package_id !== packageId) throw new Error("Diary dual-review state belongs to another package");
if (state.runtime_identity_hash !== runtimeIdentityHash || sha(JSON.stringify(state.runtime_identity)) !== runtimeIdentityHash) throw new Error("Diary dual-review runtime identity differs from frozen state");
const save = () => writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
function send(res, status, value, type = "application/json; charset=utf-8") { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'" }); res.end(type.startsWith("application/json") ? JSON.stringify(value) : value); }
function reviewInstruction(files) { return `${reviewRulesText}\n\n当前输出合同：\n${reviewContract}\n\n原始资料：${files.original}\n第一读候选：${files.primary}`; }
async function present() {
  const directory = path.join(handoffRoot, packageId); await mkdir(directory, { recursive: true });
  const originalPath = path.join(directory, `${packageId}_原始资料.json`), original = JSON.stringify({ schema_version: "real-diary-canary-input-v2", batch_id: packageId, units: [prepared.rendered_unit] }, null, 2); await writeFile(originalPath, `${original}\n`, "utf8");
  const files = { original: originalPath };
  if (state.primary) { const primaryPath = path.join(directory, `${packageId}_冻结第一读候选.json`); await writeFile(primaryPath, `${JSON.stringify(buildDiaryReviewInput(state.primary.normalized), null, 2)}\n`, "utf8"); files.primary = primaryPath; }
  const firstReadInstruction = `请使用当前项目的 AGENTS.md 与 public-diary-semantic-segmentation Skill，完整读取下方本机资料文件，只处理其中一个 first-level unit。\n\n${primaryContract}\n\n资料文件完整路径：\n${files.original}`;
  const preflight = preflightDiaryFirstRead({ ...budget, agentsText, skillText, firstReadInstructionText: firstReadInstruction, outputContractText: primaryContract, renderedUnitsText: original, structureText: "JSON framing + line markers + grapheme-safe Unicode codepoint offsets" });
  const tasks = state.status === "primary_pending" ? [{ kind: "primary", label: "Gemini 第一读", instruction: firstReadInstruction }] : state.status === "reviewers_pending" ? [!state.reviewers.glm && { kind: "glm_review", label: "GLM 独立第二读", instruction: reviewInstruction(files) }, !state.reviewers.grok && { kind: "grok_review", label: "Grok 独立第二读", instruction: reviewInstruction(files) }].filter(Boolean) : [];
  return { package_id: packageId, status: state.status, date_scope: prepared.rendered_unit.date_scope, unit_id: prepared.rendered_unit.unit_id, files, tasks, preflight, reviewer_status: { glm: state.reviewers.glm?.normalized.status ?? null, grok: state.reviewers.grok?.normalized.status ?? null }, consensus: state.consensus, evidence: state.evidence };
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (req.method === "GET" && url.pathname === "/") return send(res, 200, html, "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/state") return send(res, 200, await present());
    if (req.method !== "POST" || url.pathname !== "/api/submit") return send(res, 404, { error: "not found" });
    if (req.headers.origin !== `http://${host}:${port}`) throw new Error("request must come from the local Diary panel");
    const input = await readJsonBody(req), raw = String(input.raw ?? ""), parsed = JSON.parse(raw);
    if (state.status === "primary_pending" && input.kind === "primary") {
      const normalized = validateDiaryPrimaryOutput(parsed, [prepared.rendered_unit], packageId); state.primary = { normalized, raw, raw_hash: sha(raw) }; state.preflight = (await present()).preflight; state.status = "reviewers_pending";
    } else if (state.status === "reviewers_pending" && new Set(["glm_review", "grok_review"]).has(input.kind)) {
      const role = input.kind === "glm_review" ? "glm" : "grok"; if (state.reviewers[role]) throw new Error(`${role} review is already frozen`);
      const normalized = validateDiaryReviewOutput(parsed, state.primary.normalized, packageId); state.reviewers[role] = { normalized, raw, raw_hash: sha(raw) };
      if (state.reviewers.glm && state.reviewers.grok) {
        const frozen = state.runtime_identity;
        const built = buildDiaryDualReviewEvidence({ primary: state.primary.normalized, glmReview: state.reviewers.glm.normalized, grokReview: state.reviewers.grok.normalized, identity: { version: "real-diary-dual-canary-v1", config_version: "real-diary-dual-canary-config-v1", primary_model: frozen.primary_model, segmentation_prompt_version: frozen.segmentation_prompt_version, canonical_input_fingerprint: frozen.canonical_input_fingerprint, primary_output_hash: state.primary.raw_hash, review_rules_hash: frozen.review_rules_hash, glm_model: frozen.glm_model, grok_model: frozen.grok_model, review_prompt_version: frozen.review_prompt_version, glm_output_hash: state.reviewers.glm.raw_hash, grok_output_hash: state.reviewers.grok.raw_hash } });
        state.consensus = built.consensus_status; state.evidence = built.evidence; state.formal_review = built.formal_review; state.status = built.consensus_status === "DUAL_PASS" ? "dual_pass" : "manual_review_required";
      }
    } else throw new Error("submitted answer does not match an open independent task");
    await save(); return send(res, 200, await present());
  } catch (error) { send(res, 400, { error: error.message }); }
});
server.listen(port, host, () => process.stdout.write(`Diary dual-review replacement canary: http://${host}:${port}/\nPrivate staging: ${localRoot}\nModel files: ${handoffRoot}\n`));
