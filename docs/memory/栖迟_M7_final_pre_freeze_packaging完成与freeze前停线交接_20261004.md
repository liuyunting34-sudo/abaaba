# 栖迟：M7 final pre-freeze packaging 完成与 freeze 前停线交接（2026-10-04）

> 状态：**M5 FINAL-STORE LINEAGE PASS / FINAL SNAPSHOT STAGED / ACTIVE PATH PASS / STOP BEFORE FREEZE**

## 1. Sol 指出的两项问题

### 1.1 M5 final-store binding

已保留 `.005` 时期原 fixture manifest，不覆盖旧 evidence，也没有更换三条 challenge 素材。

在 `m7.build.20261004.final.001` 的新 SEALED Codex handoff 上重新枚举后，三条素材的 store-bound derived identity 均按预期重新签发。已为每条建立：

`old review_unit/range/bundle identity → final-store review_unit/range/bundle identity`

机械验证结果：3/3 PASS。

每条均证明：

- center + neighbor source message IDs 一致；
- source order、segment boundary、source time 一致；
- primary/context message range 与 codepoint range 一致；
- 正文与 content integrity 一致；
- 原 accepted semantic candidate ID 一致；
- `.005` 原 bundle fingerprint 可重现；
- 新 bundle 只因 current sealed handoff binding 重签；
- normalized semantic bundle 完全一致；
- 新 identity 已重新通过 current SEALED handoff 与 exact-range validation。

未调用 Gemini / GLM / Grok，未真实投递，未开始 challenge。

当前：`M7_PRE_RUN_M5_READY=true`，来源为 final-store binding evidence，不再由 final-mode 布尔值直接推出。

### 1.2 Diary identity 命名

最终 manifest 已明确分为：

- `diary_ingress_manifest_hash`：ingress/source inventory identity；
- `diary_current_revision_inventory_hash`：final store current revision inventory identity。

没有重建 Diary，也没有修改既有 Diary 正文或 segmentation。

## 2. final snapshot/resource staging

最终 staging 目标为此前真实 smoke 通过的外置扁平 live root：`NightG-Continuity-A`。

已按既定 path map 复制并逐目录核对 source/target tree identity：

- final store memory：1216 files / 35637935 bytes；
- V0.4 library：434 files / 809521 bytes；
- NightG life archive：51 files / 9740678 bytes；
- house games：11 files / 71912 bytes；
- temporary games：115 files / 10659267 bytes。

persona current/history 已从 final store current-state staging 写入 live root；foreground 仍为 `NOT_INSTANTIATED`。

所有复制目标在写入前均为空或不存在；复制后均与对应 source tree identity 完全相同。

## 3. final active-path scan

对 live root 中实际启用/可导航的 18 个文件重跑 static scan，覆盖：

- README / AGENTS；
- `.codex` config / hooks；
- current handoff / migration / capability guidance；
- persona current manifest / current content；
- Continuity A plugin manifest / MCP config / Skill / agent metadata；
- run-local profile / capabilities / collections；
- runtime resource path map。

结果：

- status：PASS；
- `UNRESOLVED_CANONICAL_PATH_REFS=0`；
- official Memory read/generation：OFF；
- canonical V0.4 / co-reading / Gemini media：disabled；
- Continuity A：enabled，run-local profile。

历史 Archive/Diary 正文未做路径净化，也未被纳入 active guidance scan。

## 4. smoke residue exclusion

已确认：

- blank-chat smoke thread ID 不在 Codex source snapshot 中；
- 不在 Archive 或 foreground 中；
- live root tmp/log residue files = 0；
- live root state files 引用 smoke thread = 0；
- 正式 M7 仍要求使用新的 branch thread/session identity。

## 5. 当前完整状态

- four heads exact：PASS；
- final store：`m7.build.20261004.final.001`；
- Codex：72 packages / 17051 messages / 925 segments / 925 locators；
- M5 final-store lineage：3/3 PASS；
- Diary：69 sources / 91 units / 69 active bindings / 1 revision2 source；
- final snapshot/resource staging：PASS；
- active path scan：PASS，unresolved=0；
- smoke residue exclusion：PASS；
- canonical growth during packaging：未发生。

## 6. 证据与代码

Repo-safe evidence：

- `docs/memory/M7_M5_controlled_challenge_final_store_binding_20261004.json`；
- `docs/memory/M7_final_pre_freeze_store_readiness_20261004.json`；
- `docs/memory/M7_final_pre_freeze_packaging_manifest_20261004.json`。

可重复施工脚本：

- `scripts/package-m7-final-pre-freeze.mjs`。

代码同时修正：

- final store builder 不再由 `FINAL_PRE_FREEZE` 直接写 `M7_PRE_RUN_M5_READY=true`；
- binding evidence 产生前固定为 pending/false；
- final freeze/version manifest 的 M5 config 使用真实 `CONTROLLED_VIABILITY_CHALLENGE_ONLY` 状态。

验证：

- M7 M5 + runtime bundle + test-store targeted tests：15/15 PASS；
- final packaging：PASS；
- final packaging evidence hash：`b67938b866146f5a10f478c846a0ce07aaf9663f3206680a0fdeccc7d5d456fe`。

## 7. 停止边界

本轮没有：

- freeze snapshot cutoff / branch point；
- 签发正式 run_id / snapshot_id；
- 创建正式 M7 branch thread；
- 开始 M7 natural dialogue；
- 投递 M5 challenge。

## 8. from → to

**栖迟 → Sol：两项 metadata/binding finding 已收口。M5 三条 frozen 素材已在 final store 新 handoff 上完成 old→new derived identity lineage，3/3 内容与语义 identity 等价、current SEALED/exact-range/bundle revalidation PASS，未换素材、未调模型、未投递；Diary 两类 hash 已明确命名。final accepted store/current-state/resources 已 staging 到真实 smoke 通过的外置扁平 `NightG-Continuity-A`，active-path 18 files 扫描 unresolved=0，smoke thread/session residue 已排除。当前 STOP 给 Sol 做 final freeze readiness 复核；仍未 freeze、未签 run_id/snapshot_id、未创建正式 branch、未开始 M7、未投 challenge。**
