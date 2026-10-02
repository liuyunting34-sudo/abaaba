import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJsonBody } from "../src/memory/m2-panel-http.mjs";
import { buildDiaryDualReviewEvidence, buildDiaryReviewInput, validateDiaryPrimaryOutput, validateDiaryReviewOutput } from "../src/memory/diary-real-canary.mjs";
import { preflightDiaryFirstRead } from "../src/memory/diary-real.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = name => process.argv.find(item => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const requiredArg = name => { const value = arg(name); if (!value) throw new Error(`--${name}=<value> is required`); return value; };
const requiredPath = name => path.resolve(requiredArg(name));
const prepPath = path.resolve(arg("prep") ?? path.join(repo, ".local", "diary-revision2-delta", "private-prepared-delta.json"));
const localRoot = requiredPath("state-root"), handoffRoot = requiredPath("handoff-root"), agentsPath = requiredPath("agents"), skillPath = requiredPath("skill"), reviewRulesPath = requiredPath("review-rules");
const models = { primary: requiredArg("primary-model"), glm: requiredArg("glm-model"), grok: requiredArg("grok-model") };
const budget = { effectiveInputBudget: Number(arg("effective-input-budget") ?? 300000), budgetSource: arg("budget-source") ?? "accepted-diary-full-panel-budget", budgetVersion: arg("budget-version") ?? "2026-10-02", outputReserve: Number(arg("output-reserve") ?? 40000), hiddenRuntimeOverheadReserve: Number(arg("hidden-overhead-reserve") ?? 30000), safetyMargin: Number(arg("safety-margin") ?? 20000) };
const port = Number(arg("port") ?? 4322), host = "127.0.0.1";
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("invalid Diary delta panel port");

await mkdir(localRoot, { recursive: true });
const prep = JSON.parse(await readFile(prepPath, "utf8"));
if (prep.schema_version !== "real-diary-source-advance-private-prep-v1" || prep.display_id !== "DIARY-DELTA-2026-10-01-R2" || prep.current?.first_level_unit?.canonical_revision !== 2 || prep.source_advance_proof?.prefix_verified !== true) throw new Error("Diary revision 2 delta prep is invalid");
const renderedUnits = [prep.current.rendered_unit], batchId = prep.batch_id, displayId = prep.display_id, original = prep.original_input;
const agentsText = await readFile(agentsPath, "utf8"), skillText = await readFile(skillPath, "utf8"), reviewRulesText = await readFile(reviewRulesPath, "utf8");
const htmlTemplate = await readFile(path.join(repo, "public", "diary-full-review-panel.html"), "utf8");
const html = htmlTemplate.replaceAll("公开日记全量语义处理", "公开日记 revision 2 增量处理").replace("三类 canary 的 3 个单元已复用；这里处理剩余 88 个单元。每包先做一次第一读，再由 GLM 与 Grok 独立第二读。包之间可以并行，双审分歧会进入待人工裁决，不影响其余包。", "这里只处理 2026-10-01 日记 revision 2 的一个完整 unit。先做 Gemini 第一读，再由 GLM 与 Grok 独立第二读；旧 revision 1 与其余 90 个 units 均保持冻结。"), statePath = path.join(localRoot, "state.json");
const sha = value => createHash("sha256").update(value, "utf8").digest("hex"), reviewRulesHash = sha(reviewRulesText);
const snapshotManifest = JSON.parse(await readFile(path.join(repo, "docs", "memory", "diary-rules", "rules-snapshot-manifest.json"), "utf8"));
for (const [label, actual, expected] of [["first-read AGENTS", agentsText, snapshotManifest.first_read.agents.sha256], ["first-read Skill", skillText, snapshotManifest.first_read.skill.sha256], ["second-read rules", reviewRulesText, snapshotManifest.second_read.thin_review_rules.sha256]]) if (sha(actual) !== expected) throw new Error(`${label} hash differs from the accepted repo-safe snapshot`);
const canonicalInputFingerprint = sha(original);
const runtimeIdentity = { schema_version: "real-diary-delta-panel-runtime-v1", display_id: displayId, batch_id: batchId, unit_id: prep.current.first_level_unit.unit_id, canonical_revision: 2, canonical_input_fingerprint: canonicalInputFingerprint, source_advance_proof_hash: sha(JSON.stringify(prep.source_advance_proof)), models, segmentation_prompt_version: "diary-primary-grapheme-v2", review_prompt_version: "diary-thin-review-dual-v1", review_rules_hash: reviewRulesHash, budget };
const runtimeIdentityHash = sha(JSON.stringify(runtimeIdentity));
const primaryContract = `只输出一个 JSON 对象：{"batch_id":"输入中的 batch_id","units":[{"unit_id":"...","date_scope":{...},"spans":[{"start":{"marker":"L00001","offset":0},"end":{"marker":"L00001","offset":8},"standalone_coherent":true,"attribution_scope":"self_contained|single_anchor|multi_anchor|diary_overall|unclear","attribution_anchors":[],"context_required":false,"context_state":"not_required|resolved|unresolved","required_context":[]}]}]}。必须返回输入中的全部 unit，且每个 unit 恰好一次。offset 是对应行内 Unicode codepoint 偏移；每个 start/end offset 都必须落在完整 Unicode grapheme boundary，不得切开 combining sequence、variation selector、emoji modifier 或 ZWJ sequence。context_required=false 时只能 not_required 且 required_context 为空；context_required=true 时只能 resolved（给出 context）或 unresolved（context 为空）。不得输出任何合同外字段。`;
const reviewContract = `只输出一个 JSON 对象：{"batch_id":"输入中的 batch_id","status":"PASS|FLAGGED","units":[{"unit_id":"...","spans":[{"candidate_hash":"输入原值","navigation_labels":["极薄标签"]}]}],"flags":[{"unit_id":"真实 unit ID","span_index":0,"issue":"局部问题","suggestion":"局部建议"}]}。必须返回输入中的全部 unit，且每个 unit 恰好一次。PASS 时 flags 为空；FLAGGED 只写局部分歧。绑定现有候选时 span_index 必须有效；unit-level 遗漏可用 null。不得输出任何合同外字段。`;
let state;
try { state = JSON.parse(await readFile(statePath, "utf8")); }
catch (error) { if (error.code !== "ENOENT") throw error; state = { schema_version: "real-diary-delta-panel-state-v1", runtime_identity: runtimeIdentity, runtime_identity_hash: runtimeIdentityHash, package: { package_id: batchId, status: "primary_pending", primary: null, reviewers: { glm: null, grok: null }, consensus: null, evidence: null, formal_review: null } }; await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8"); }
if (state.runtime_identity_hash !== runtimeIdentityHash || sha(JSON.stringify(state.runtime_identity)) !== runtimeIdentityHash) throw new Error("Diary delta runtime identity differs from frozen state");
const save = () => writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
function send(res, status, value, type = "application/json; charset=utf-8") { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'" }); res.end(type.startsWith("application/json") ? JSON.stringify(value) : value); }
function reviewInstruction(files) { return `${reviewRulesText}\n\n当前输出合同：\n${reviewContract}\n\n原始资料：${files.original}\n冻结第一读候选：${files.primary}`; }
async function present() {
  const directory = path.join(handoffRoot, displayId); await mkdir(directory, { recursive: true });
  const originalPath = path.join(directory, `${displayId}_原始资料.json`); await writeFile(originalPath, original, "utf8");
  const files = { original: originalPath };
  if (state.package.primary) { const primaryPath = path.join(directory, `${displayId}_冻结第一读候选.json`); await writeFile(primaryPath, `${JSON.stringify(buildDiaryReviewInput(state.package.primary.normalized), null, 2)}\n`, "utf8"); files.primary = primaryPath; }
  const firstReadInstruction = `请使用当前项目的 AGENTS.md 与 public-diary-semantic-segmentation Skill，完整读取下方本机资料文件，处理其中全部 first-level units。\n\n${primaryContract}\n\n资料文件完整路径：\n${files.original}`;
  const preflight = preflightDiaryFirstRead({ ...budget, agentsText, skillText, firstReadInstructionText: firstReadInstruction, outputContractText: primaryContract, renderedUnitsText: original, structureText: "JSON framing + one revision-2 unit + line markers + grapheme-safe Unicode codepoint offsets" });
  const tasks = state.package.status === "primary_pending" ? [{ kind: "primary", label: "Gemini 第一读", instruction: firstReadInstruction }] : state.package.status === "reviewers_pending" ? [!state.package.reviewers.glm && { kind: "glm_review", label: "GLM 独立第二读", instruction: reviewInstruction(files) }, !state.package.reviewers.grok && { kind: "grok_review", label: "Grok 独立第二读", instruction: reviewInstruction(files) }].filter(Boolean) : [];
  return { package_id: batchId, display_id: displayId, status: state.package.status, unit_count: 1, rendered_chars: prep.source_advance_proof.current_codepoints, files, tasks, preflight, reviewer_status: { glm: state.package.reviewers.glm?.normalized.status ?? null, grok: state.package.reviewers.grok?.normalized.status ?? null }, consensus: state.package.consensus, evidence: state.package.evidence };
}
function overview() { return { schema_version: state.schema_version, reused_unit_count: 0, processing_unit_count: 1, package_count: 1, completed_count: state.package.status === "dual_pass" ? 1 : 0, manual_review_count: state.package.status === "manual_review_required" ? 1 : 0, packages: [{ package_id: batchId, display_id: displayId, status: state.package.status, unit_count: 1, rendered_chars: prep.source_advance_proof.current_codepoints }] }; }
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (req.method === "GET" && url.pathname === "/") return send(res, 200, html, "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/state") return send(res, 200, overview());
    const match = /^\/api\/package\/([^/]+)(\/submit)?$/.exec(url.pathname); if (!match) return send(res, 404, { error: "not found" });
    if (decodeURIComponent(match[1]) !== batchId) throw new Error("unknown Diary delta package");
    if (req.method === "GET" && !match[2]) return send(res, 200, await present());
    if (req.method !== "POST" || match[2] !== "/submit") return send(res, 404, { error: "not found" });
    if (req.headers.origin !== `http://${host}:${port}`) throw new Error("request must come from the local Diary panel");
    const input = await readJsonBody(req), raw = String(input.raw ?? ""), parsed = JSON.parse(raw);
    if (state.package.status === "primary_pending" && input.kind === "primary") {
      const normalized = validateDiaryPrimaryOutput(parsed, renderedUnits, batchId); state.package.primary = { normalized, raw, raw_hash: sha(raw) }; state.package.preflight = (await present()).preflight; state.package.status = "reviewers_pending";
    } else if (state.package.status === "reviewers_pending" && new Set(["glm_review", "grok_review"]).has(input.kind)) {
      const role = input.kind === "glm_review" ? "glm" : "grok"; if (state.package.reviewers[role]) throw new Error(`${role} review is already frozen`);
      const normalized = validateDiaryReviewOutput(parsed, state.package.primary.normalized, batchId); state.package.reviewers[role] = { normalized, raw, raw_hash: sha(raw) };
      if (state.package.reviewers.glm && state.package.reviewers.grok) {
        const built = buildDiaryDualReviewEvidence({ primary: state.package.primary.normalized, glmReview: state.package.reviewers.glm.normalized, grokReview: state.package.reviewers.grok.normalized, identity: { version: "real-diary-delta-dual-v1", config_version: "real-diary-delta-config-v1", primary_model: models.primary, segmentation_prompt_version: runtimeIdentity.segmentation_prompt_version, canonical_input_fingerprint: canonicalInputFingerprint, primary_output_hash: state.package.primary.raw_hash, review_rules_hash: reviewRulesHash, glm_model: models.glm, grok_model: models.grok, review_prompt_version: runtimeIdentity.review_prompt_version, glm_output_hash: state.package.reviewers.glm.raw_hash, grok_output_hash: state.package.reviewers.grok.raw_hash } });
        state.package.consensus = built.consensus_status; state.package.evidence = built.evidence; state.package.formal_review = built.formal_review; state.package.status = built.consensus_status === "DUAL_PASS" ? "dual_pass" : "manual_review_required";
      }
    } else throw new Error("submitted answer does not match an open independent task");
    await save(); return send(res, 200, await present());
  } catch (error) { send(res, 400, { error: error.message }); }
});
server.listen(port, host, () => process.stdout.write(`Diary revision-2 delta panel: http://${host}:${port}/\nPrivate state: ${localRoot}\nModel files: ${handoffRoot}\nPackage: ${displayId}\n`));
