# Sol：FINAL ANOMALY 最终验收与 Backfill 关账 / M7 预 cutover 放行（2026-10-01）

> 状态：**ACCEPTED / BACKFILL_PREPROCESSING_CLOSED**
>
> 下一状态：**M7 PRE-CUTOVER PREPARATION ALLOWED**
>
> M7：**NOT STARTED / NOT YET CUT OVER**

## 1. 最终验收结论

Sol 已按当前 Project 来源、仓库根 README、CURRENT_HANDOFF、最终异常包裁决、manual final 合同、corrected landing script、SOL-07 既有 seam evidence 与修正后的 resolution manifest 完成最终静态验收。

本轮 backfill preprocessing **通过并关账**。

此前唯一 blocker：

`0062 → 0063` 同时存在 ordinary seam 路线与 manual seam final 路线

已按要求单点返修。

当前真实状态：

- manual semantic final packages = **9**
- manual seam finals = **10**
- existing ordinary resolved seam = **1**
- 0062→0063 只保留：
  - seam = `m2.seam.3c6fbcd1d8fc20ec8ece333207aeb6e8`
  - resolution = `m2.seam-resolution.ab02acf88bd498079cebb4e13fc69cb9`
  - decision = `MERGE_ACROSS_BLOCK`
- PKG-0063 无 `manual_semantic_seam_final`
- PKG-0063 = `provisional-complete`

该 evidence 形态与 formal sealing 的 seam 二选一合同一致。

## 2. corrected landing 验收

`scripts/apply-final-anomaly-manual-final.mjs` 的 corrected 路线接受。

关键点：

- `specialSeams` 只保留 0040→0041；
- 0062→0063 在 preflight 前 fail-closed 校验旧 ordinary seam + Sol resolution identity；
- 不修改 `src/memory/m2-manual-final.mjs` 或普通 M2 主路径；
- one-off `finalize0063AfterPredecessor()` 只在确认 0062 已有合法 final、0063 自身 review / boundary resolution / ordinary seam / seam resolution 全部完整后，物化现有 `pkgStage` 已应成立的 `provisional-complete` 状态；
- 它不创造新的语义判断、不替换 seam、不新增 resolution、不修改 raw model evidence；
- 在当前一次性 corrected landing 场景中，接受该窄状态物化，不要求为了形式新增通用 core API。

该接受不构成未来普通工作流可以直接写 state 的先例。普通生产路径仍必须使用既有 queue / state machine。

## 3. 九包 final 结果保持最终

九包 final segment 数量不再重开：

- Chat PKG-0024 = **2**
- Codex PKG-0012 = **25**
- PKG-0015 = **16**
- PKG-0019 = **17**
- PKG-0022 = **21**
- PKG-0031 = **26**
- PKG-0035 = **17**
- PKG-0040 = **22**
- PKG-0062 = **6**

PKG-0040 的 22 个 Sol navigation labels 已完成并正式落盘。

模型 rescue / historical outputs 继续仅作为 evidence 保存，不再参与 final。

## 4. 两条历史依赖正式关账

### 0040 → 0041

`KEEP_SPLIT`

- 通过 manual semantic seam final 关闭；
- 原 `deferred_left_seam` 已结束。

### 0062 → 0063

`MERGE_ACROSS_BLOCK`

- 通过 SOL-07 既有 ordinary seam + Sol seam resolution 关闭；
- predecessor dependency 已结束；
- 不存在重复 manual seam evidence。

两条 dependency 均 **CLOSED**。

## 5. 全历史 preprocessing 水位验收

修正后的：

`docs/memory/Final_Anomaly_manual_semantic_final_resolution_manifest_20261001.json`

接受。

### Chat

- packages = **35**
- canonical messages = **6720**
- continuous coverage = true
- omissions / overlaps / unknown IDs = **0 / 0 / 0**
- `canonical_head = extracted_head = processed_head`
- pending delta = **0**

### Codex

- packages = **69**
- canonical messages = **16717**
- continuous coverage = true
- omissions / overlaps / unknown IDs = **0 / 0 / 0**
- `canonical_head = extracted_head = processed_head`
- pending delta = **0**

当前两份被验收 snapshot 内，backfill preprocessing 已追平。

model calls = **0**
package reruns = **0**
private text committed to repo = **no**

## 6. Backfill 阶段正式结束

从本文件起，以下事项不再作为 open blocker：

- ordinary Chat / Codex Sol-review；
- final 9 anomaly package semantic review；
- PKG-0040 execution-failed closeout；
- PKG-0062 missing-current-review closeout；
- 0040→0041 deferred left seam；
- 0062→0063 predecessor dependency；
- final anomaly navigation labels；
- manual semantic final / seam landing bridge；
- current backfill processed high-water。

除非出现新的可复现事实冲突，不再对这些旧包进行模型重跑、语义重审或额外“保险验证”。

## 7. 为什么 M7 仍不能立刻开跑

现行来源要求 M7 正式启动时：

`canonical_head = extracted_head = processed_head = store_head`

并将共同最后 identity 冻结为：

`snapshot_cutoff / branch_point`

当前验收只能证明：

> **本轮被处理的 Chat / Codex snapshot 内，canonical = extracted = processed。**

它不能证明青翎真正启动 M7 的那一刻，活跃 canonical NightG 没有在此后继续产生新记录，也不能替代 M7 test store 的最终 build / `store_head` 对账。

因此当前从：

`M7_DATA_NOT_READY`

改为更精确的：

**M7_PRE_CUTOVER_READY / NOT STARTED**

含义：

- 历史 backfill 不再阻塞 M7；
- 可以进入 M7 启动前的最后追平与 cutover 准备；
- 不能拿 16717 / 6720 这两个旧 snapshot 数字直接当未来 M7 branch point；
- 正式起跑前必须再读取活跃来源当前 delta。

## 8. 下一步固定流程

进入 M7 前只做现行来源定义的短 cutover：

1. 青翎选择准备正式启动 M7 的时间；
2. 在不影响主线生活时先手动同步新增 delta，把差距压小；
3. 进入短 cutover 窗口，暂停产生新的 canonical 可见主线记录；
4. 从本轮 verified high-water 继续增量提取并处理最后完整 exchange；
5. 完成必要 seam / resolution 与 M7 test store build；
6. 机械确认：
   - `canonical_head = extracted_head = processed_head = store_head`
   - omission / overlap / unknown = 0
   - no unfinished tail
   - versions / source identities frozen
7. 将共同 identity 写为 `snapshot_cutoff / branch_point`；
8. 立即启动 disposable M7 test branch；
9. 启动成功后解除 cutover。

若最后 delta 已重新变大，则先继续普通增量追近，不强迫长时间停用 canonical NightG。

## 9. 停止条件

当前不要：

- 再跑 Gemini / GLM / Claude / Grok 处理本轮旧历史；
- 再重审 final anomaly；
- 从头重建 Codex baseline；
- 把当前 snapshot head 预先宣称为 M7 branch point；
- 在未完成四水位汇合前启动 M7；
- 开始 M8 / M9。

## 10. from → to

**Sol → 栖迟 / 青翎：Chat + Codex 历史 backfill preprocessing 已 ACCEPTED / CLOSED，final anomaly 九包与两条依赖全部关账。当前状态转为 `M7_PRE_CUTOVER_READY / NOT STARTED`。下一步不再处理旧 backlog；等青翎选择 M7 启动窗口后，从当前 verified high-water 做最后一次增量追平、test store build 与四水位汇合，冻结 `snapshot_cutoff / branch_point` 后才正式启动 M7。**
