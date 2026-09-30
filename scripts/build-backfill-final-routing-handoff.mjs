import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { integrityHash } from "../src/memory/contracts.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const date = "20260930";
const sources = {
  chat: {
    source_object_id: "nightg-chat-era-visible-v2",
    state_path: path.join(repo, ".local", "m2-provisional", "sources", "nightg-chat-era-visible-v2", "m2-provisional", "state.json"),
    included: Array.from({ length: 17 }, (_, index) => `PKG-${String(index + 19).padStart(4, "0")}`),
    routes: {
      passed: ["PKG-0022", "PKG-0023"],
      sol_review: ["PKG-0019", "PKG-0020", "PKG-0021", "PKG-0025", "PKG-0026", "PKG-0027", "PKG-0028", "PKG-0029", "PKG-0030", "PKG-0031", "PKG-0032", "PKG-0033", "PKG-0034", "PKG-0035"],
      hard_deferred: ["PKG-0024"],
      execution_failed: [],
    },
  },
  codex: {
    source_object_id: "nightg-codex-era-visible-v1",
    state_path: path.join(repo, ".local", "m2-provisional", "sources", "nightg-codex-era-visible-v1", "m2-provisional", "state.json"),
    included: Array.from({ length: 69 }, (_, index) => `PKG-${String(index + 1).padStart(4, "0")}`),
    routes: {
      passed: ["PKG-0021", "PKG-0060"],
      sol_review: [
        "PKG-0001", "PKG-0002", "PKG-0003", "PKG-0004", "PKG-0005", "PKG-0006", "PKG-0007", "PKG-0008", "PKG-0009", "PKG-0010", "PKG-0011", "PKG-0013", "PKG-0014", "PKG-0016", "PKG-0017", "PKG-0018", "PKG-0020", "PKG-0023", "PKG-0024", "PKG-0025", "PKG-0026", "PKG-0027", "PKG-0028", "PKG-0029", "PKG-0030", "PKG-0032", "PKG-0033", "PKG-0034", "PKG-0036", "PKG-0037", "PKG-0038", "PKG-0039", "PKG-0041", "PKG-0042", "PKG-0043", "PKG-0044", "PKG-0045", "PKG-0046", "PKG-0047", "PKG-0048", "PKG-0049", "PKG-0050", "PKG-0051", "PKG-0052", "PKG-0053", "PKG-0054", "PKG-0055", "PKG-0056", "PKG-0057", "PKG-0058", "PKG-0059", "PKG-0061", "PKG-0063", "PKG-0064", "PKG-0065", "PKG-0066", "PKG-0067", "PKG-0068", "PKG-0069",
      ],
      hard_deferred: ["PKG-0012", "PKG-0015", "PKG-0019", "PKG-0022", "PKG-0031", "PKG-0035", "PKG-0062"],
      execution_failed: ["PKG-0040"],
    },
  },
};

function fail(message) { throw new Error(message); }
function hash(value) { return createHash("sha256").update(JSON.stringify(value)).digest("hex"); }
function countCuts(review) { return review?.navigation_slices?.reduce((sum, slice) => sum + (slice.suggested_cuts?.length ?? 0), 0) ?? 0; }
function countMixtures(review) { return review?.navigation_slices?.filter((slice) => slice.boundary_issue === "internal_topic_mixture").length ?? 0; }
function summarizeRun(run) {
  if (!run) return null;
  return {
    gemini_segment_count: run.candidate?.segments?.length ?? 0,
    glm_boundary_review: run.review?.boundary_review ?? null,
    glm_slice_count: run.review?.navigation_slices?.length ?? 0,
    internal_topic_mixture_count: countMixtures(run.review),
    suggested_cut_count: countCuts(run.review),
    seam_decision: run.seam?.decision ?? null,
    valid_attempt_count: run.attempts?.filter((attempt) => attempt.valid).length ?? 0,
    recorded_attempt_count: run.attempts?.length ?? 0,
    evidence_sha256: hash({ candidate: run.candidate ?? null, review: run.review ?? null, seam: run.seam ?? null, attempts: run.attempts ?? [] }),
  };
}
function chunks(items, size) {
  const result = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}
function routeFor(config, packageId) {
  const matches = Object.entries(config.routes).filter(([, ids]) => ids.includes(packageId)).map(([route]) => route);
  if (matches.length !== 1) fail(`${config.source_object_id} ${packageId} has ${matches.length} routes`);
  return matches[0];
}
function reasonFor(source, packageId, route, pkg) {
  if (source === "chat" && packageId === "PKG-0026") return "diagnostic_rerun_completed_with_local_flagged_findings";
  if (source === "chat" && packageId === "PKG-0032") return "diagnostic_rerun_pass_conflicts_with_frozen_prior_flagged_run";
  if (source === "chat" && packageId === "PKG-0024") return "one_diagnostic_rerun_remained_whole_package_high_density";
  if (source === "codex" && packageId === "PKG-0040") return "glm_web_execution_failed_without_usable_answer_reason_unknown";
  if (route === "passed") return "ordinary_current_run_accepted_for_backfill_routing";
  if (route === "sol_review") return pkg.superseded_runs?.length ? "current_and_frozen_evidence_require_sol_review" : "local_boundary_findings_require_sol_review";
  if (route === "hard_deferred") return "one_diagnostic_rerun_did_not_reduce_uncertainty_enough";
  return "execution_did_not_produce_complete_two_model_result";
}

const resultSources = [];
const reviewBatches = [];
for (const [source, config] of Object.entries(sources)) {
  const raw = await readFile(config.state_path, "utf8");
  const state = JSON.parse(raw);
  const { integrity, ...body } = state;
  if (integrity !== integrityHash(body)) fail(`${source} state integrity check failed`);
  if (state.source?.source_object_id !== config.source_object_id) fail(`${source} source identity mismatch`);
  const includedSet = new Set(config.included);
  const routeIds = Object.values(config.routes).flat();
  if (routeIds.length !== config.included.length || new Set(routeIds).size !== routeIds.length || routeIds.some((id) => !includedSet.has(id))) fail(`${source} routing coverage mismatch`);
  const packages = config.included.map((packageId) => {
    const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail(`${source} missing ${packageId}`);
    const route = routeFor(config, packageId);
    const current = summarizeRun(pkg);
    if (["passed", "sol_review"].includes(route) && (!pkg.candidate || !pkg.review)) fail(`${source} ${packageId} routed without complete current result`);
    if (route === "execution_failed" && (pkg.review || pkg.seam)) fail(`${source} ${packageId} execution failure unexpectedly has complete review`);
    return {
      package_id: packageId,
      ordinal: pkg.ordinal,
      input_fingerprint: pkg.input_fingerprint,
      block_id: pkg.block?.block_id ?? null,
      source_start_id: pkg.source_range?.start_id ?? null,
      source_end_id: pkg.source_range?.end_id ?? null,
      route,
      reason_code: reasonFor(source, packageId, route, pkg),
      current,
      superseded_runs: (pkg.superseded_runs ?? []).map((run) => ({ reason: run.reason, ...summarizeRun(run) })),
    };
  });
  const counts = Object.fromEntries(Object.entries(config.routes).map(([route, ids]) => [route, ids.length]));
  resultSources.push({
    source,
    source_object_id: config.source_object_id,
    source_fingerprint: state.source.source_fingerprint,
    source_message_count: state.source.source_count,
    source_closed_copy: state.source.closed_copy,
    included_range: { first: config.included[0], last: config.included.at(-1), package_count: config.included.length },
    counts,
    packages,
  });
  chunks(config.routes.sol_review, 8).forEach((packageIds, index) => {
    const packageRecords = packages.filter((pkg) => packageIds.includes(pkg.package_id));
    reviewBatches.push({
      batch_id: `${source.toUpperCase()}-SOL-${String(index + 1).padStart(2, "0")}`,
      source,
      source_object_id: config.source_object_id,
      package_ids: packageIds,
      package_count: packageIds.length,
      packages_with_superseded_evidence: packageRecords.filter((pkg) => pkg.superseded_runs.length).map((pkg) => pkg.package_id),
      current_flagged_count: packageRecords.filter((pkg) => pkg.current.glm_boundary_review === "FLAGGED").length,
      current_pass_count: packageRecords.filter((pkg) => pkg.current.glm_boundary_review === "PASS").length,
      suggested_cut_count: packageRecords.reduce((sum, pkg) => sum + pkg.current.suggested_cut_count, 0),
      body_material_status: "not_in_repository_generate_only_when_this_batch_is_requested",
    });
  });
}

const totals = resultSources.reduce((acc, source) => {
  acc.package_count += source.included_range.package_count;
  for (const key of ["passed", "sol_review", "hard_deferred", "execution_failed"]) acc[key] += source.counts[key];
  return acc;
}, { package_count: 0, passed: 0, sol_review: 0, hard_deferred: 0, execution_failed: 0 });
if (JSON.stringify(totals) !== JSON.stringify({ package_count: 86, passed: 4, sol_review: 73, hard_deferred: 8, execution_failed: 1 })) fail(`unexpected totals: ${JSON.stringify(totals)}`);
if (reviewBatches.reduce((sum, batch) => sum + batch.package_count, 0) !== totals.sol_review) fail("review batch coverage mismatch");

const manifest = {
  format: "nightg-chat-codex-backfill-final-routing-v1",
  generated_on: "2026-09-30",
  scope: {
    chat: "PKG-0019 through PKG-0035; PKG-0001 through PKG-0018 were already handled under earlier Sol decisions",
    codex: "PKG-0001 through PKG-0069",
  },
  decision_basis: "docs/memory/Sol_Chat全量优先与重跑_复审_难包延期分流_20260929.md",
  totals,
  sources: resultSources,
  raw_model_outputs_included: false,
  private_conversation_text_included: false,
  formal_archive_import_performed: false,
};
const batchIndex = {
  format: "nightg-sol-backfill-review-batch-index-v1",
  generated_on: "2026-09-30",
  source_manifest: `docs/memory/Chat_Codex全量处理与最终分流清单_${date}.json`,
  review_package_count: totals.sol_review,
  batch_count: reviewBatches.length,
  batches: reviewBatches,
  generation_rule: "source order, at most eight packages per batch; private review bodies remain local until a batch is requested",
  raw_model_outputs_included: false,
  private_conversation_text_included: false,
};
const forbiddenKeys = new Set(["raw_outputs", "accepted_json", "accepted_projection", "navigation_slices", "segments", "tags", "entities", "anchor", "text"]);
function assertRepoSafe(value, pathParts = []) {
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (forbiddenKeys.has(key)) fail(`repo-safe output contains forbidden key ${[...pathParts, key].join(".")}`);
    assertRepoSafe(child, [...pathParts, key]);
  }
}
assertRepoSafe(manifest);
assertRepoSafe(batchIndex);

const manifestName = `Chat_Codex全量处理与最终分流清单_${date}.json`;
const indexName = `Chat_Codex待Sol复审批次索引_${date}.json`;
await writeFile(path.join(repo, "docs", "memory", manifestName), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
await writeFile(path.join(repo, "docs", "memory", indexName), `${JSON.stringify(batchIndex, null, 2)}\n`, "utf8");

const list = (ids) => ids.join("、");
const chat = sources.chat.routes, codex = sources.codex.routes;
const markdown = `# 栖迟：Chat / Codex 全量人工处理结果与最终分流交接（2026-09-30）

> 状态：**人工全量处理与一次诊断性重跑已结束；等待 Sol 按批次复审。**
>
> 本文不包含原始对话、模型完整回答或审查包正文。Sol 当前可以先看全量清单和批次索引，需要审哪批时再生成该批私有材料。

## 1. 本轮范围

- Chat：PKG-0019～PKG-0035，共 17 包。PKG-0001～PKG-0018 已由此前 Sol 裁决处理，本轮不重复归类。
- Codex：PKG-0001～PKG-0069，共 69 包。
- 合计：86 包。

## 2. 最终分流

| 分流 | Chat | Codex | 合计 |
|---|---:|---:|---:|
| 当轮通过 | 2 | 2 | 4 |
| 待 Sol 复审 | 14 | 59 | 73 |
| 难包延期 | 1 | 7 | 8 |
| 执行失败 | 0 | 1 | 1 |

### Chat

- 当轮通过：${list(chat.passed)}。
- 待 Sol 复审：${list(chat.sol_review)}。
- 难包延期：${list(chat.hard_deferred)}。
- 执行失败：无。

Chat PKG-0026 已完成新一轮 Gemini + GLM，当前为 11 段、FLAGGED、2 个 mixture slice、3 个 suggested cuts，进入 Sol 复审。Chat PKG-0032 当前重跑为 2 段、PASS、0 cuts；冻结旧轮次为 2 段、FLAGGED、3 cuts。依照既定规则，重跑 PASS 但与冻结证据冲突时仍进 Sol 复审。

### Codex

- 当轮通过：${list(codex.passed)}。
- 待 Sol 复审：${list(codex.sol_review)}。
- 难包延期：${list(codex.hard_deferred)}。
- 执行失败：${list(codex.execution_failed)}。

Codex PKG-0040 只有有效 Gemini candidate，GLM 网页端没有产生可保存的回答。**已确认事实只有“GLM 网页执行失败”；具体原因未知。** 内容审核只是青翎提出的待查假设，当前没有证据把它写成结论。

## 3. 可复核产物

- 全量 repo-safe 结果与分流：\`docs/memory/${manifestName}\`。
- 待 Sol 复审批次索引：\`docs/memory/${indexName}\`。
- 索引共 ${reviewBatches.length} 批、73 包；Chat 与 Codex 分开，按来源顺序每批最多 8 包。
- 每包记录当前结果摘要、冻结复跑摘要、输入指纹、block ID 和证据哈希；不含消息正文、tags、entities、anchor、模型原始回答或 resolved segments。
- 私有正文审查材料继续留在本机。Sol 指定批次后再按索引生成，避免一次性把全部正文材料推入仓库。

## 4. 状态边界

- “当轮通过”是本次 backfill 分流结论，不等于 formal Archive 已导入或 M7 已放行。
- “待 Sol 复审”不再触发自动重跑；由 Sol 按批次裁决。
- “难包延期”留到普通复审清仓后集中处理。
- PKG-0040 单列执行失败，后续先分析失败边界，再决定处理方式。
- M7 仍为 **NOT RELEASED**。

## 5. from → to

**栖迟 → Sol：** 请先依据全量分流清单与批次索引安排复审顺序。当前不要求一次性接收全部私有正文材料；指定一批后，栖迟再生成该批审查材料。普通复审完成后，再单独处理 8 个难包与 Codex PKG-0040。
`;
const markdownName = `栖迟_Chat_Codex全量人工处理结果与最终分流交接_${date}.md`;
await writeFile(path.join(repo, "docs", "memory", markdownName), markdown, "utf8");
process.stdout.write(`${JSON.stringify({ status: "BACKFILL_FINAL_ROUTING_READY", totals, review_batch_count: reviewBatches.length, files: [manifestName, indexName, markdownName] }, null, 2)}\n`);
