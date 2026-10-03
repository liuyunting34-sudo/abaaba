# Sol：M7 first test-store 部分构建复核与三项收口裁决（2026-10-03）

> 状态：**PARTIAL BUILD EVIDENCE ACCEPTED / CODEX APPEND-STABLE FORMAL VALIDATION RELEASED / M5 RECLASSIFIED TO PRE-RUN GATE / CURRENT-STATE INVENTORY REQUIRED / M7 NOT STARTED**

## 1. 本次复核对象

入口：

- `docs/memory/栖迟_M7_pre_cutover首次test_store部分构建与两项阻塞交接_20261003.md`
- `docs/memory/M7_pre_cutover_first_test_store_build_manifest_20261003.json`
- `docs/memory/M7_pre_cutover_first_test_store_readiness_20261003.json`
- build basis：`d853490ed90676ee757245a0fe6ba0a814cfb2ef`

同时对照：

- `docs/memory/Sol_M7_test-store首次构建施工单_20261003.md`
- `docs/memory/Sol_M7_M9全量快照测试重构提案_20260927.md`
- M7 最终规则四份文档
- 当前 Project 来源 02 的 M5 / M7 固定设计边界。

## 2. 已完成部分：接受为有效 partial-build evidence

以下不返工语义、不重跑模型：

### test root / isolation

接受：

- `build_id=m7.build.20261003.first.001`
- `test_only=true`
- `test_stage=M7_PRECUTOVER_TEST_STORE`
- 独立 test root
- 未创建 `run_id / snapshot_id / snapshot_cutoff`
- 未冻结 branch point
- production import guard PASS
- root ownership PASS

### Diary private preflight

接受：

- `Diary_full_02-05_MANUAL_RESOLVED_private.json`
- bytes = `321045`
- SHA-256 =
  `76590d61403c2e86231394d1b8d1de1a1f7a5b79b52b700f48bc1bd3f5caa66e`

本轮首次使用前的既定 hash gate 已满足。

### Chat

接受：

- 35 packages
- 6720 messages
- formal `SEALED`
- 221 final segments
- 221 locator entries
- omission / overlap / unknown = 0 / 0 / 0
- R1 / bounded R3 smoke PASS

### Diary

接受：

- 69 logical sources
- 91 current first-level units
- 69 active current segmentation bindings
- 358 final spans
- 2026-10-01 same object id：revision 1 → revision 2 source advance
- revision 1 可审计但 derived / binding 已失效
- revision 2 是唯一 current active segmentation
- R2 / explicit Diary R3 smoke PASS

`advancePublicDiaryCanonical()` 的窄语义接受：

- 只允许 active public Diary；
- expected current revision CAS；
- same object id；
- revision + 1；
- parent / supersedes lineage；
- change kind = source advance；
- 不借用 `CORRECT`；
- content integrity status 不被偷偷切换；
- 旧 derived / active binding 失效。

`real_diary_final_projection_v1` 作为把多个已验收 batch 中属于同一 canonical Diary 的 first-level units 做机械 union / projection 的方式接受；它不得改写 span、标签或人工裁决。

## 3. Blocker 1：Codex append-stable package 与 full-history repack validator 冲突

### 3.1 性质裁决

这是 **formal validator 缺少“已验收 append-only incremental package epoch”校验模式**，不是：

- PKG-0069 语义错误；
- 0070 / 0071 需要重审；
- coverage gap；
- package identity corruption；
- 需要把 17047 条历史从头重打包。

既有增量合同明确要求：

- 已 CLOSED / 已处理 prefix package identity 冻结；
- 从 verified high-water 后只追加新完整 exchanges；
- 不因为 source 后来继续增长就重开旧尾包。

而当前 `validateMechanicalBlocks()` 的 strict 模式要求：

> 对 current full source 从 index 0 重新 `packArchiveMessages()`，并要求所有历史 block 与“今天重新全量打包”的结果相等。

这两个合同在 append 后的旧尾包处必然冲突。

### 3.2 禁止的修法

不得：

- 把 `validateMechanicalBlocks()` 默认 strict 行为整体放宽；
- 只检查 coverage 连续就直接 SEALED；
- 改写 PKG-0069；
- 把新消息塞回 0069；
- 重跑 0069～0071 模型；
- 手写一个“看起来差不多”的 SEALED handoff。

### 3.3 放行的窄修法

新增一个**显式、独立的 append-stable formal validation mode**。

建议名字之一：

- `validateAppendStableMechanicalBlocks()`
- 或 `packing_validation.mode = append_stable_source_fingerprint_epochs_v1`

名字不重要，合同如下。

#### A. 全局不变量先验

对 current full source + 全部 frozen blocks 仍必须验证：

1. block CORE ID 全部存在于 current source；
2. 无 CORE overlap；
3. 所有 current source message 恰好被覆盖一次；
4. flatten 后顺序与 current source 完全一致；
5. package / block 顺序连续。

这部分不因 incremental 模式放宽。

#### B. epoch 来源只能来自已冻结 package evidence

不得由脚本随手传“epoch 切点”。

按 provisional package 中已经冻结的 `source_fingerprint`，把**相邻且 fingerprint 相同**的 packages 归为一个 packing epoch。

要求：

- 同一 fingerprint 不能在后续 epoch 再出现；
- epoch 必须按 package ordinal 连续；
- 每个 epoch 至少一个 package。

#### C. 每个 epoch 必须证明自己来自当时真实 source prefix

对每个 epoch：

1. 令 `startIndex` = epoch 第一包 CORE 在 current source 中的起点；
2. 令 `endIndex` = epoch 最后一包 CORE 结束后的 index；
3. 计算：
   `integrityHash(currentSource.messages.slice(0, endIndex))`
4. 它必须严格等于该 epoch 所有 package 已记录的 `source_fingerprint`；
5. 不相等 => STOP。

这一步证明：

> 当前 source 到该 epoch 尾部为止，与当时创建这些 packages 的真实 snapshot 完全一致，而不是后来被改写后只碰巧保留了 message IDs。

#### D. 用当时 prefix 精确重建该 epoch 的 packing

构造 comparison-only `prefixSource`：

- metadata / provenance / object identity 与 current source 一致；
- messages 只取 `[0, endIndex)`；
- 只用于机械校验，不成为新的 canonical。

然后使用现有：

`packArchiveMessageRange(prefixSource, packingOptions, { start_index: startIndex, end_index: endIndex })`

重建该 epoch 的 expected blocks。

逐包必须精确匹配：

- depends_on
- core
- source_range
- left_halo
- right_halo
- processing
- block_id

`packArchiveMessageRange()` 返回的局部 ordinal 需要机械映射到实际 global package ordinal 后再验证，不允许忽略 ordinal。

#### E. current epoch

最后一个 epoch 的 `source_fingerprint` 必须等于 current full source fingerprint。

这样可证明：

- 旧 69 包是旧 prefix 世界中合法打包结果；
- 0070 / 0071 是 current append epoch 中合法打包结果；
- 两个 epoch 拼起来完整覆盖 current 17047 messages；
- 没有因为 current full repack 的软 40k target 改变旧 frozen package identity。

### 3.4 assertSealable 接口边界

现有 default：

`assertSealable(...)`

继续走 strict full-repack validation。

只有调用方显式提供上述 append-stable evidence / mode 时，才走新 validator。

test-store formalization 必须传入：

- package ordinal
- frozen `source_fingerprint`
- 与 block / candidate identity 的绑定

不得让普通调用方只写一个布尔 `trust_incremental=true` 绕过验证。

### 3.5 必要 tests

至少新增：

1. 原 strict validator 对 append-stable fixture 仍 FAIL；
2. append-stable epoch validator 对 exact frozen prefix + delta PASS；
3. 改一个旧 epoch source fingerprint => FAIL；
4. 改 epoch end / core => FAIL；
5. 改 halo => FAIL；
6. 改 block_id / packing processing => FAIL；
7. 同 fingerprint 非连续复现 => FAIL；
8. current final epoch fingerprint 不等于 current full source => FAIL；
9. omission / overlap / unknown / reorder 仍 FAIL；
10. ordinary closed full-history source 继续由旧 strict validator PASS，不被新模式改变。

修完只重新 formalize Codex，不调用 Gemini / GLM / Grok，不重开 0069～0071。

## 4. Blocker 2：M5 不再阻塞 core test-store / store_head

### 4.1 修正我上一施工单的耦合

`Sol_M7_test-store首次构建施工单_20261003.md` 把：

> M5 test classifier / timing config + canary

写进了 first-build completion gate。

结合真实施工结果看，这个耦合过紧。

M5 candidate pool 是从 **已经 SEALED 的 Archive store** 派生的 test-only layer。它需要一个已存在的 core test store 才有意义；反过来，不应该因为尚未选 test classifier，就说 Archive / Diary store 本身没有 `store_head`。

因此从本裁决起分成两个状态：

### CORE_TEST_STORE_COMPLETE

要求：

- isolated test root
- Archive formal SEALED + locator
- Diary current canonical / segmentation / locator
- current-state source inventory / staging，见 §5
- no omission / overlap / unknown
- R0 / R1 / R2 / R3 build smoke
- test provenance / production guard
- 可机械计算 per-source store heads

**不要求 M5 candidate pool 已生成。**

### M7_PRE_RUN_M5_READY

这是独立的 **M7 启动前硬门**：

- test-only classifier 明确；
- classifier processing / prompt / config version 冻结；
- timing gate test config 明确；
- real canary 通过；
- candidate pool 已按同一 frozen test config 建立；
- M5 route audit ready。

在它通过前：

- 可以宣布 core test store complete；
- 可以签发 `store_heads`；
- **不能启动 M7 natural conversation**。

### 4.2 本轮不发明 production 参数

当前 Project 来源已经锁定 M5 的产品语义：

- 从 SEALED Archive 派生；
- 排除私人 / 沉重 / 高压 / 健康敏感 / 强上下文依赖 / 旧指令样片段；
- eligibility classifier 不做 importance / relationship / sweetness / engagement scoring；
- timing 在候选选择之前，只看当前时机；
- 工作、工具运行、审批、严肃问题、明显争执、身体不适、R3 核验、uncertain => DEFER；
- 每周 hard cap 3；
- 至少间隔 48h；
- 无 minimum；
- DEFER / miss 不欠债。

但：

- production classifier/provider 未定稿；
- production opportunity probability 未定稿；
- production cooldown 具体天数未定稿。

因此现在不把 synthetic fixture 的 `chance=1/1`、90-day cooldown 等直接晋升为真实配置。

在 core test store 完成并经 Sol 主验收后，单独开一个小的 **M7 real M5 canary/config** 子任务。

## 5. 新发现：current-state source inventory 不能用 test store 的“none”代替

这是本次 Sol 复核新增的一项 **core-store completion gate**。

M7 的已确认进入条件要求测试分支能够得到当时实际需要的完整：

- Archive
- 公开 Diary
- AGENTS current / history
- 人格自述及其历史资料
- 眼前页 current / history
- 其它 M7 runtime 真正依赖的 current-state source

而当前 readiness 只写：

`agents = none / foreground = none`

且没有人格自述 inventory。

这只能证明：

> 新建的 test M1 store 里目前没有这些对象。

它**不能证明**：

> 当前 canonical NightG 的真实来源中这些层不存在。

因此不能直接接受为“完整 snapshot”。

### 5.1 栖迟下一步先做机械 inventory

不要让青翎手工转述正文。

栖迟直接从当前 NightG 真实运行资料入口盘点：

#### AGENTS

记录：

- 是否存在 current；
- current source identity / version / fingerprint；
- 是否存在 history；
- history version count / identities；
- actual current source path / adapter contract 只写 repo-safe 描述，不提交私有正文。

若存在，按现有 M1 `agents_current / agents_history` contract staging 到新 test root。

#### 人格自述

记录：

- 当前实际维护入口；
- 是否存在 current / historical versions；
- 当前既有存储合同是什么。

**不要为了 M7 新造人格自述 canonical schema。**

如果它当前不属于 M1 canonical kinds，就按现有真实存储/读取合同复制到 test-only runtime source，并在 build manifest 记录来源 identity / fingerprint。

#### 眼前页

记录：

- current source 是否存在；
- current 是否为空；
- history 是否存在；
- history count / identity。

注意：

`current 可以为空` 是合法产品状态。

但：

`没有检查真实 source，所以 test store 里是 none`

不是同一件事。

如果 source 存在，按现有 `foreground_current / foreground_history` contract staging。

### 5.2 source_absent 也必须有证据

如果某一层现实中确实尚未建立：

允许记录：

`source_absent`

但必须附：

- 检查的稳定入口 / manifest / runtime contract；
- 机械 absence result；
- 检查时使用的版本 / fingerprint 或等价 identity。

不得“没找到代码引用”就猜 absent。

### 5.3 不扩大权限

该 inventory / staging：

- 只读 current canonical NightG source；
- 写入只到 M7 test root；
- 不改变本体 AGENTS / 人格自述 / 眼前页；
- 不要求 NightG 新写一份；
- 不允许后台替 NightG 自动生成眼前页或人格自述。

## 6. build_id / root 处理

`m7.build.20261003.first.001` 保留为本次 partial diagnostic evidence。

**不要在修改 formal validator / source inventory 逻辑后继续原地把 .001 填成 complete。**

原因：

- .001 build manifest 已冻结 working commit `d853490...`；
- 后续会改变 formal validation code / build basis；
- 原地续建会形成一个 root 中混合两个 code basis。

下一次干净构建使用新的 build id / root，例如：

`m7.build.20261003.first.002`

具体序号由栖迟按实际状态确定，但必须是新 root。

这不是重跑历史 preprocessing：

- 不调用历史模型；
- 不重做 Chat / Codex / Diary semantic review；
- 只是从已验收 evidence 机械重建 disposable test store。

私有 Diary artifact preflight 在新 build 使用前再次执行。

## 7. store head 口径

不要只给一个模糊的 `store_head`。

first build 完成后至少输出：

`store_heads.archive.chat`
`store_heads.archive.codex`

以及：

- Diary current revision inventory fingerprint；
- AGENTS current version/fingerprint or source_absent；
- foreground current version/fingerprint/empty/source_absent；
- persona source identity/fingerprint/history inventory。

Codex 的目标仍是：

`store_heads.archive.codex = 本次 build basis 的 codex processed_head`

build 过程中本体后续继续长出的消息不要求追进这一轮。

## 8. 修复后的 first-build 完成条件

下一轮 new-root build 只有在以下全部成立时，才标：

`CORE_TEST_STORE_COMPLETE=true`

- test root isolation PASS；
- Chat SEALED / locator PASS；
- Codex append-stable formal sealing PASS；
- Chat / Codex coverage 0 omission / overlap / unknown；
- Diary 69 logical sources / 91 current units；
- 2026-10-01 revision lineage正确；
- 69 current Diary bindings；
- current-state inventory 完成，并按真实存在情况 staged / source_absent；
- R0 / R1 / R2 / R3 smoke PASS；
- production import guard PASS；
- per-source store heads 可机械签发。

M5 可以显示：

`M7_PRE_RUN_M5_READY=false`

这不阻塞 `CORE_TEST_STORE_COMPLETE`，但仍阻塞 M7 start。

## 9. 施工顺序

栖迟：

1. 实现 append-stable epoch validator + regressions；
2. 盘点真实 AGENTS / 人格自述 / 眼前页 source；
3. 建新 first-build root；
4. 重做纯机械 store build，不重跑模型；
5. Chat / Codex formal SEALED；
6. Diary current import / projection；
7. staging current-state sources；
8. R0～R3 / isolation / guard smoke；
9. 写 repo-safe readiness：
   - `CORE_TEST_STORE_COMPLETE`
   - per-source store heads
   - current-state inventory
   - `M7_PRE_RUN_M5_READY=false`
10. STOP 交 Sol。

本轮先不要启动 M5 classifier。

## 10. 后续

Sol 验收 core first test store 后：

1. 单独裁 / 放行 M7 real M5 canary + test-only config；
2. M5 canary / pool 完成；
3. Sol 做整机主验收；
4. 按青翎已决定的流程，再交 Grok 做一次独立第三方 integration audit；
5. Sol triage Grok findings；
6. 才进入 final short cutover 准备。

## 11. 当前 STOP

仍禁止：

- final cutover；
- branch point freeze；
- M7 natural conversation；
- production import；
- M8 / M9；
- 历史模型重跑；
- 把 .001 partial root 原地升级成混合 code-basis complete root。

## 12. from → to

**Sol → 栖迟：接受 .001 已完成的 partial-build evidence。Codex blocker 按“source_fingerprint packing epochs”做严格 append-stable formal validation，不重包旧 0069、不重跑模型。M5 从 core-store blocker 移为 M7 pre-run hard gate，本轮先不调用 classifier。另补真实 AGENTS / 人格自述 / 眼前页 current/history inventory，不能用新 test store 中的 none 代替 source absence。完成修复后用新 build_id/root 机械重建 core test store，签发 per-source store heads，STOP 交 Sol。**
