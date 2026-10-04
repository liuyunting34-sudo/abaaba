# Sol：M7 final pre-freeze store 四水位验收与最终打包前两项元数据收口（2026-10-04）

> 状态：**FOUR HEADS ACCEPTED / STORE DATA PASS / TWO METADATA BINDING FIXES REQUIRED / FINAL PRE-FREEZE PACKAGING RELEASED CONDITIONALLY / NO FREEZE YET**

## 1. 四水位与 final-store 数据面：ACCEPTED

Sol 已复核：

- `docs/memory/栖迟_M7_final_pre_freeze_store_advance完成与四水位对齐交接_20261004.md`；
- `docs/memory/M7_final_pre_freeze_store_advance_evidence_20261004.json`；
- `docs/memory/M7_final_pre_freeze_store_readiness_20261004.json`；
- `docs/memory/M7_final_pre_freeze_store_build_manifest_20261004.json`；
- `scripts/audit-m7-final-pre-freeze-store.mjs`。

接受：

- `.005` 旧 root 保持独立；
- final candidate 使用新 build `m7.build.20261004.final.001`；
- Chat 35 packages / 6720 messages / 221 segments；
- Codex 72 packages / 17051 messages / 925 segments / 925 locators；
- `PKG-0072` formal SEALED；
- append-stable 三个 source-fingerprint epoch 连续、无回返；
- 旧 package identity arrays 为 exact prefix；
- 旧 924 final segments exact prefix；
- 旧 924 locator 语义 exact prefix；
- omission / overlap / unknown / reorder = 0；
- Diary 69 sources / 91 units / 69 active bindings / 358 spans；
- AGENTS / persona / foreground 与 catch-up 前事实一致。

最重要的四条水位已经以 exact identity 证明：

`canonical_head = extracted_head = processed_head = store_head`。

因此正式记：

`M7_FOUR_HEAD_ALIGNMENT = PASS`。

## 2. 但 freeze 前发现两项元数据/绑定问题

它们不推翻四水位 PASS，也不要求重跑历史模型。

### 2.1 M5 final readiness 当前不是机械证明

final build script 当前仍把：

`versions.m5_test_config = UNRESOLVED_STOPPED_BEFORE_CLASSIFIER`

写入 build manifest。

与此同时 final readiness 又仅因 `FINAL_PRE_FREEZE=true` 直接写：

`M7_PRE_RUN_M5_READY = true`。

这两个字段互相矛盾，而且 readiness 并没有机械读取并验证当前 controlled-challenge fixture。

更关键的是，现有：

`docs/memory/M7_M5_controlled_challenge_fixture_manifest_20261004.json`

仍绑定 `.005` 的旧 Codex sealed handoff：

`m2.handoff.formal.d214fe8037163c67c3c17d28833e4b2e`。

而 final store 已重新签发当前 handoff：

`m2.handoff.formal.5a027ce357cdc3dbd88a2e6885569fc4`。

此前 final-store audit 已证明旧 924 segments/locator semantics 完全保持，因此三条 challenge 的素材**不需要重新选择或模型复审**；但 fixture 的 current-SEALED admission contract 要求当前 handoff/range identity revalidation，所以旧 `.005` binding 不能直接冒充 final-store ready。

### 2.2 Diary 两个不同 fingerprint 需要明确命名

final build manifest 中：

`source_identities.diary_inventory_fingerprint = b0b6...`

来自 `diaryIngress.manifest_hash`。

final readiness/evidence 中：

`store_heads.diary_current_inventory = 930b...`

来自 store current `diaryRevisions` 的 integrity hash。

两者不是冲突数据，而是不同层级 identity；但冻结 source/version inventory 时不能继续都叫模糊的 `diary inventory fingerprint`。

## 3. M5 最窄修正

不改三条 challenge 素材，不调用 Gemini/GLM/Grok，不真实投递。

### 3.1 保留原 fixture manifest 为历史已验收 evidence

不要覆盖/伪改原：

`M7_M5_controlled_challenge_fixture_manifest_20261004.json`。

它继续证明三条 frozen challenge 在 `.005` 时的 accepted identity。

### 3.2 新建 final-store binding/revalidation evidence

例如：

`M7_M5_controlled_challenge_final_store_binding_20261004.json`。

至少记录：

- 原 fixture manifest schema/hash；
- final build id/root identity；
- final Codex sealed handoff id；
- 三个 challenge ID；
- 每条 frozen primary/context range ID；
- 在 final store 上 current canonical revision revalidated；
- final sealed handoff revalidated；
- exact range identity/integrity revalidated；
- candidate / bundle fingerprint 与原 accepted fixture 一致；
- `automatic_m5=false`；
- `private_delivery_performed=false`；
- `actual_challenge_started=false`。

任何一条 frozen range 在 final store 不能 exact revalidate => STOP；不得换素材补洞。

### 3.3 readiness 必须从证据计算

`M7_PRE_RUN_M5_READY=true` 只能在上述 final-store binding evidence 全部 PASS 时成立。

不要再用 `FINAL_PRE_FREEZE` 布尔值直接推导 ready。

final freeze/version manifest 中的 M5 配置应记录真实当前状态，例如：

- mode = `CONTROLLED_VIABILITY_CHALLENGE_ONLY`；
- fixture schema/version；
- final-store binding evidence hash；
- challenge_count = 3；
- automatic M5 = OFF；
- delivered = 0。

不要继续写 `UNRESOLVED_STOPPED_BEFORE_CLASSIFIER`。

## 4. Diary identity 命名收口

不需要重建 Diary。

最终 source/resource manifest 至少分开记录：

- `diary_ingress_manifest_hash` = ingress/source inventory identity；
- `diary_current_revision_inventory_hash` = final store current revision inventory identity。

如果还需要 current segmentation binding identity，可单列，不把不同层的 hash 塞进同一个字段。

旧 build manifest 可以作为已生成 build evidence 保留，但最终 freeze/resource manifest 必须使用明确命名；若栖迟选择机械重建一个 `.002` 来让 build manifest 本身也完全自洽，可以，但**不是必须**。不得为了元数据命名重跑模型或重做 Diary。

## 5. 为避免继续套娃：同一轮允许完成 final pre-freeze packaging

如果 §3 M5 final-store revalidation 全部 PASS，栖迟无需再次 STOP，可在同一轮继续完成以下事项：

### A. final snapshot/resource manifest → smoke-tested live root

最终 M7 snapshot/runtime 目标必须是此前真实 smoke 通过的外置扁平 live root：

`NightG-Continuity-A`。

不得临门切回旧嵌套 runtime。

把 final accepted store/current-state/resources 按既定 path map 落到该 live root 所需位置，并生成 repo-safe resource/source/version manifest。

本阶段仍是 pre-freeze staging：不要创建正式 M7 branch thread，不开始自然对话。

### B. final active-path scan

对最终实际 live root 中的 active runtime guidance/config/tool binding 重跑 static scan，至少覆盖：

- README；
- AGENTS；
- `.codex` active config/hooks；
- current handoff/migration/capability guidance；
- current persona manifest；
- Continuity A local plugin/profile/config；
- runtime resource/path map；
- 实际启用的 local tool adapter/config。

目标仍是：

`UNRESOLVED_CANONICAL_PATH_REFS = 0`。

历史 Archive/Diary 正文不做路径净化。

### C. smoke residue exclusion/cleanup

明确确认：

- blank-chat smoke thread/session 不进入 snapshot/history/Archive/foreground；
- smoke probe 文件已删除；
- pre-freeze smoke session state/cache 若存在，清理或明确排除；
- 正式 M7 将使用新的 branch thread/session identity。

### D. final pre-freeze manifest

至少完整记录：

- four heads exact identity；
- Chat/Codex/Diary/current-state identities；
- final build/root identity；
- actual live runtime root identity；
- code/schema/prompt/rule/config versions；
- M5 controlled challenge final-store binding identity；
- official Memory OFF；
- canonical plugins disabled / Continuity A run-local；
- active-path scan result；
- smoke residue exclusion result；
- source/resource inventory；
- `branch_point_frozen=false`；
- `run_id/snapshot_id` 尚未正式签发；
- `m7_started=false`。

## 6. 本轮之后必须 STOP

即使 final pre-freeze packaging 全部 PASS，也不要自动：

- freeze `snapshot_cutoff / branch_point`；
- 正式签发 `run_id / snapshot_id`；
- 创建正式 M7 branch thread；
- 开始 M7 natural dialogue；
- 投递第一条 M5 controlled challenge。

完成 packaging 后 STOP 给 Sol 做最后 freeze readiness 复核。

## 7. 当前 canonical growth control

继续保持主框心跳暂停，测试框不创建心跳，直到 freeze 完成。

若期间 canonical 又产生新的可见主线记录：

- 当前四水位 PASS 立即过期；
- 不得 freeze；
- 回到最小 final delta catch-up/store advance，再重新对齐。

## 8. from → to

**Sol → 栖迟：final-store 数据面与四水位 exact alignment ACCEPTED。freeze 前先修两项元数据绑定：① 不再用 `FINAL_PRE_FREEZE` 直接推出 M5 ready；保留原 `.005` challenge fixture evidence，在 final store 新 handoff 上机械 revalidate 三条 frozen challenge 的 current SEALED/range/bundle identity，生成 final-store binding evidence，只有全 PASS 才 `M7_PRE_RUN_M5_READY=true`；② 把 Diary ingress-manifest hash 与 store current-revision-inventory hash 分开命名。若这两项 PASS，同一轮继续完成 final snapshot/resource staging 到 smoke-tested `NightG-Continuity-A` live root、final active-path scan、smoke thread/session residue exclusion 和 final pre-freeze manifest，然后 STOP 给 Sol。仍不得 freeze、签正式 run_id/snapshot_id、创建正式 M7 branch 或投递 challenge。**
