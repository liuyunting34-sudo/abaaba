# Sol：M7 final short catch-up 验收与 final-store advance 放行（2026-10-04）

> 状态：**FINAL SHORT CATCH-UP ACCEPTED / PREPROCESSING HEADS ALIGNED / FINAL PRE-FREEZE STORE ADVANCE RELEASED / NO FREEZE YET**

## 1. 验收结论

Sol 已复核：

- `docs/memory/栖迟_M7_final_short_catch_up完成与四水位待复核交接_20261004.md`；
- `docs/memory/M7_final_short_catch_up_readiness_20261004.json`。

接受：

- Chat 新增 = 0；
- Codex 新增 = 4 messages / 2 complete exchanges；
- 新包仅 `PKG-0072`；
- Gemini valid / 0 warning；
- GLM valid / 0 warning；
- final segment = 1；
- `PKG-0071 → PKG-0072 = KEEP_SPLIT`；
- `PKG-0072 = provisional-complete`；
- Diary 无新 source、无新 revision、无旧 unit 重跑；
- AGENTS / persona / foreground 无变化；
- canonical 主框心跳已暂停，M7 测试框未创建心跳；
- omission / overlap / unknown = 0；
- pending delta = 0；
- unresolved tail = false。

因此：

`FINAL_SHORT_CATCH_UP = PASS`

当前准确状态仍是：

`canonical_head = extracted_head = processed_head != store_head`。

不得把 preprocessing 三水位追平表述成四水位已经对齐。

## 2. PKG-0072 不需额外语义人工裁决

本包只含两轮每日心跳唤醒及“没有想去做什么”的回复。

双 reviewer 均 valid、0 warning，最终单 segment，左 seam KEEP_SPLIT，没有 disagreement、warning 或 unresolved seam。

因此不新增 Sol 人工语义裁决，不重跑 Gemini / GLM / Grok。

## 3. 下一步只放行 final pre-freeze store advance

目标是把当前 17051 processed head 机械推进到 store，使四水位真正汇合。

### 3.1 不原地修改 `.005`

`.005` 保留为已经验收的 17047-message core-store 基线证据。

不要在 `.005` root 中直接追加后再把旧 build identity 当作没有变化。

理由：

- `.005` 有自己已经冻结的 build basis / root identity；
- 当前已经新增 `PKG-0072`，且之后还经历过 runtime/smoke 相关代码提交；
- final cutover 需要一个明确属于当前 final pre-freeze basis 的 store identity。

### 3.2 新建 final pre-freeze store candidate

使用新的 build_id / test root，例如：

`m7.build.20261004.final.001`

具体 ordinal 可由栖迟按本机实际避免冲突，但必须是新 root。

这不是重做历史 preprocessing。

允许：

- 从所有既有 accepted SEALED evidence 机械重建 Chat / Codex / Diary store；
- 或在已有工具支持安全 clone 的前提下，以 integrity-checked 方式复制 `.005` 内容作为输入，再重新建立新 root 的 owner/manifest identity；
- formalize `PKG-0072`；
- 对 Codex 使用既有 append-stable epoch validator 验证完整 72-package current source；
- 追加 PKG-0072 的唯一 final segment + locator；
- 重新签发 final candidate per-source store heads；
- current-state 仍按当前 AGENTS / persona / foreground 真实状态 staging。

不允许：

- 修改 PKG-0001～0071 identity；
- 把 0072 塞回 0071；
- 重跑任何历史模型；
- 原地把 `.005` manifest/build basis 改名冒充新 build；
- freeze branch point；
- 创建 M7 正式 branch thread；
- 投递 M5 challenge。

## 4. Codex final formalization 必查

当前 Codex 预计成为第三个 append epoch。

新 final candidate 必须再次证明：

- 72 package ordinal 连续；
- frozen source_fingerprint epoch 连续且不回返；
- 每个 epoch prefix fingerprint 与对应真实 source prefix 一致；
- 每个 epoch 按当时 prefix 重建 packing 精确一致；
- CORE/source_range/halo/processing/block_id/global ordinal 不变；
- full current source 17051 messages 完整覆盖一次；
- omission / overlap / unknown / reorder = 0；
- final epoch source fingerprint = current full Codex source fingerprint；
- `PKG-0072` formal status = SEALED；
- Codex final segment / locator count = 旧 924 + 新 1 = 925。

若机械事实与该预期数量不同，STOP 并解释，不为凑数字改数据。

## 5. 四水位验收目标

store advance 完成后至少报告：

- canonical_head；
- extracted_head；
- processed_head；
- store_head；
- 四者 exact identity 比较；
- Chat store head（应保持原 accepted head）；
- Codex 新 store head；
- Diary current inventory fingerprint / revision 状态；
- AGENTS current fingerprint；
- persona current fingerprint / version count；
- foreground = `NOT_INSTANTIATED`。

唯一可接受的下一状态是：

`canonical_head = extracted_head = processed_head = store_head`。

如果在 store build 期间 canonical 又产生新可见主线记录，则不要冻结；重新回到短 delta catch-up，直到再次对齐。

## 6. 当前 source-growth freeze 边界

青翎已暂停 canonical `NightG自由活动` 心跳，测试框不创建心跳。

在四水位对齐 / freeze 完成前继续保持该状态，避免人为制造新 delta。

这只是 cutover 窗口的 growth control，不等于 M7 branch 已经创建。

## 7. store advance 后仍要 STOP

即便四水位已经对齐，本轮也不要自动继续：

- final snapshot copy 到 smoke-tested `NightG-Continuity-A` live root；
- resource manifest finalize；
- active-path final re-scan；
- smoke thread/session residue exclusion；
- snapshot_cutoff / branch_point freeze；
- run_id / snapshot_id 正式签发；
- M7 natural dialogue。

这些等 Sol 对新的 final-store candidate 与四水位 evidence 做最后 cutover readiness 复核后再放行。

## 8. from → to

**Sol → 栖迟：final short catch-up ACCEPTED。当前只放行 final pre-freeze store advance：保留 `.005` 作为旧基线，在新 build_id/new root 中机械构建 final candidate，只新增已闭合的 PKG-0072 并用既有 append-stable validator formal SEALED，不重跑模型、不改 0001～0071。目标是精确得到 `canonical=extracted=processed=store`；完成后写 repo-safe 四水位/readiness evidence 并 STOP 给 Sol。仍不得 final snapshot、active-path final scan、freeze、创建正式 M7 branch 或投递 challenge。**
