# full-stack M7 readiness integration map

> 日期：2026-10-06  
> 分支：`qichi/full-stack-m7-readiness-20261006`  
> 状态：**001/002/003 CLOSED BY SOL / NATIVE COMPACTION REPAIR VERIFIED / FINAL RE-REVIEW PENDING**

最新返修首读：`docs/full-stack-m7/栖迟_full_stack_M7_native_compaction补口与真实迁移证据_20261007.md`；证据：`docs/full-stack-m7/full_stack_M7_native_compaction_evidence_20261007.json`。上一轮 runtime/reopen 已由 Sol 接受；本文件第 5 节原 dry-run 只属于内部 synthetic composition 证据，不代表实际 app-server 回证。

## 1. 唯一基线

本分支从最新 `main` `8e4835dbf74eafe0db70a3ab7d6eae00f6bb43dc` 建立，并包含三份双线交接提交：

- `e86e433`：Web 侧对接信；
- `0b271a1`：记忆侧续接包；
- `04ff13b`：新工程主框统一交接。

W9 继续以 `main` 中 PR #10 merge commit `3d1674bcae6c2f40fd5aea88caaf5b28d1383eb2` 为已关账 Web 底盘，没有重开 W9，也没有在旧 W9 branch 上施工。

## 2. 从记忆分支纳入的已验收实现

来源分支：`qichi/archive-ingress-v2-20260927`。

| 来源 | 纳入内容 | 当前落点 | 原因 |
|---|---|---|---|
| `7241069` + `0f36ab9` | M7 run-local Archive R1/R3、0–3 全局分页、绑定 cursor、stale 拒绝、无写工具 | `src/memory/m7-live-recall.mjs`、`tests/memory-m7-live-recall.test.mjs` | 这是当前 full-stack 仍需的已验收 Archive 接口，不另造第二套 R1/R3 |
| M1 / M3 已合入 main 的基础实现 | canonical store、sealed locator、bounded R3 | `src/memory/m1-store.mjs`、`src/memory/m3-locator.mjs` | M7 adapter 的直接依赖；M3 在两分支间无相关差异，M1 后续差异只涉及 Diary source advance，不是本阶段必需 |
| 已验收合同 | R0 默认不检索、Diary R2 与 explicit read、foreground、provenance、M5 retired、fallback/write-back=0 | `src/full-stack-m7/provider-adapters.mjs`、`src/full-stack-m7/contracts.mjs` | Web 只做 adapter，不改变既有记忆语义 |

没有整枝 merge 记忆分支。该分支与 `main` 从 `abba7f8` 后长期分叉，整枝 merge 会夹带真实 ingress/review manifests、历史 M5 资产，并回退或删除 W7–W9 Web 代码与正式视觉资产。

## 3. 明确未纳入

- 真实 Chat / Codex / Diary ingress 与 private review manifests；
- current first-live M7 的 thread、store、736-item payload、cache、logs、backups、session 与测试生活正文；
- M5 controlled challenge / automatic route；
- 旧 run/snapshot/cutoff/root/audit identity；
- 记忆分支中会覆盖 `main` Web、W9 资产或最新协作文档的历史差异；
- 任何 canonical fallback、write-back 或 production import。

## 4. 当前 composition 映射

| readiness 交付 | 实现 |
|---|---|
| full-stack Web profile | `src/full-stack-m7/contracts.mjs`、`src/full-stack-m7/composition.mjs`；`LibraryStore` 接受独立 `full_stack_m7_readiness` body-free profile |
| Web → memory adapters | `src/full-stack-m7/provider-adapters.mjs`；Archive 使用正式工具名，Diary 使用 `view_daily_context_ranges` / `read_daily_context_ranges`，foreground 只收 NightG 已写文本 |
| shared run manifest | `buildRunManifest` 固定 run/snapshot/cutoff/branch point/revision/epoch、roots、context descriptor、model/provider、permissions 与 teardown inventory |
| startup attestation | `attestReadinessBundle` 核对 owner、manifest、roots、providers、tools、official Memory OFF、fallback/write-back=0 |
| actual runtime attestation | `runtime-attestation.mjs`；真实 `config/read` 回读 model/effort/provider/Memory OFF，thread/start/resume 回证 exact baseline、cwd、workspace roots 与 permission；transport identity 与 model provider 分开 |
| process reopen | `reopenReadinessBundle` / `reopenReadinessComposition`；读取 owner/manifest 与 adapter 状态，audit init 从持久日志恢复 coverage 去重；独立 backend + app-server process 实际 resume |
| missing dependency fail-closed | `createReadinessComposition` 默认要求 Archive、Diary、foreground provider 全部显式提供；任一缺失时在初始化 owned root 前拒绝。只有 body-free dry-run 显式声明 `allowBodyFreeSyntheticProviders: true` 才可使用 synthetic providers |
|共同 audit envelope | `src/full-stack-m7/audit.mjs`；共同 correlation ID，同一 coverage key 只计一次 |
| current model-visible context adapter | `src/full-stack-m7/context-snapshot.mjs`；保留全部 eligible user/assistant/native compaction 结构，排除旧 developer/reasoning/tool runtime items，不做 fixed-N replay |
| teardown / rollback | `src/full-stack-m7/lifecycle.mjs`；启动前同时声明本地根和 app-server thread/session 外部副作用，先核对 owner/run/revision/epoch，先执行外部 cleanup，再清理 owned roots，并在 owned root 外留 body-free receipt |
| body-free dry-run | `src/full-stack-m7/dry-run.mjs`、`scripts/run-full-stack-m7-readiness.mjs` |

## 5. dry-run 覆盖

原 synthetic body-free run 覆盖（同进程 application recreation 不等同于 backend process restart）：

- startup 与 attestation；
- Archive / Diary / foreground tool routing；
- send / stream；
- 新 thread 启动时先注入完整 eligible current model-visible context snapshot，保留 native compaction，不走 fixed-N replay；
- native compaction 与 foreground post-compaction hook；
- backend restart / browser reconnect surface；
- ordinary attachment；
- dropbox 独立生命周期；
- Web / memory correlation 与 coverage 去重；
- startup failure rollback；
- missing provider dependency 在创建 owned root 前 fail closed（定向测试 `1/1 PASS`）；
- ownership-checked teardown 与 receipt。

正式证据：`docs/full-stack-m7/full_stack_M7_readiness_evidence_20261006.json`。

测试结果：本次新增 missing-dependency 定向测试 `1/1 PASS`；此前 full-stack readiness 窄测试 `8/8 PASS`、受影响 Web / memory 回归 `35/35 PASS`、全量非模型测试 `185/185 PASS` 均未重跑。

## 6. 当前停点

readiness 已实现并得到 body-free `PASS`，但这不授权下一阶段。当前必须停在正式放行门前：

- 不 teardown current first-live M7；
- 不读取或导入 NightG 完整私人正文；
- 不建立真实 full-stack NightG thread；
- 不创建新 snapshot/run；
- 不进入 M8 / M9 / W10 / W11。

仍保留的非阻塞观察：`M7-LIVE-RECALL-001` 在桌面重启后尚未自然发生新的 Archive 调用，状态仍是 `ENGINEERING FIX ACCEPTED / DESKTOP RESTART OCCURRED / NATURAL CONFIRMATION NOT OBSERVED`。
