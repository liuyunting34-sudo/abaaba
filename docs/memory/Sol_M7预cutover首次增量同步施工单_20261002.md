# Sol：M7 PRE-CUTOVER 首次增量同步施工单（2026-10-02）

> 状态：**RELEASED FOR DELTA SYNC ONLY / TEST STORE BUILD NOT YET RELEASED / M7 NOT STARTED**

## 1. 目标

从各活跃 canonical source 的 **last verified high-water** 往后，只同步新增 / 变化部分，把当前 canonical 与 preprocessing 再次追近。

本施工单不是：

- 从头重做历史 backfill；
- 重新审旧 Chat / Codex packages；
- 重跑旧 Diary 91 units；
- 构建正式 production store；
- 启动 M7；
- 启动 M8 / M9。

## 2. 固定基线

### Archive

已验收历史 backfill：

- Chat：35 packages / 6720 canonical messages，旧 snapshot 内 `canonical_head = extracted_head = processed_head`；
- Codex：69 packages / 16717 canonical messages，旧 snapshot 内 `canonical_head = extracted_head = processed_head`；
- Web-era formal history：none。

这些旧 snapshot 数字不是未来 branch point，只是 verified high-water 基线。

### Diary

当前历史基线：

- 69 canonical source documents；
- 91 first-level units；
- DIARY-FULL-01 = DUAL_PASS；
- DIARY-FULL-02～05 = MANUAL_RESOLVED；
- 当前历史基线语义派生 CLOSED。

第一次使用私有 MANUAL_RESOLVED 结果前，必须先按：
`docs/memory/Sol_Diary全量MANUAL_RESOLVED仓库侧机械闭合验收_20261002.md`
复算 bytes + SHA-256。

## 3. 本轮只做 source delta discovery

对每个活跃来源先机械盘点：

1. last verified high-water / canonical identity；
2. 当前 canonical head；
3. 两者之间新增数量；
4. 是否存在“旧 identity 内容被改写”而非单纯 append；
5. 是否存在 incomplete exchange / unresolved tail。

输出 repo-safe delta inventory。

禁止在 discovery 阶段因为“看起来一样”用文本相似度猜 identity。

## 4. Chat / Codex 增量规则

继续使用已经实现的稳定增量入口：

- 从 verified high-water 后读取新增 delta；
- 以完整 user → assistant exchange 为最小切包边界；
- 不切断单条消息；
- 不停在青翎 user 发言后、NightG reply 前；
- 40k CORE / 5k halo 仍只是软目标；
- 本次最后不足软目标的完整剩余允许形成短尾包；
- 不从头重建 Codex baseline；
- 不重处理已 CLOSED 历史包。

新增 delta 进入现有 M2 provisional preprocessing。

正常 PASS / 已有合同可机械闭合的结果按现有流程走。

若出现：

- identity 冲突；
- coverage gap / overlap；
- 无法机械判定 mainline；
- 新类型 contract invalid；
- 高密度异常达到现有 stop 条件；
- 现有 manual 合同无法表达的新语义状态；

则只停受影响对象并写 blocker，不扩大返工范围。

## 5. Diary 增量规则

先比较当前 canonical Diary source inventory 与已验收 69-source 基线。

### 5.1 只有新增 canonical source

只处理新增 source / 新 first-level units，复用现有：

- `public_diary_markdown_v1`
- `real_diary_two_step_v1`
- Gemini first-read
- mechanical validation
- GLM + Grok independent dual review
- dual-key consensus
- 通用 `real_diary_manual_resolution_v1`

不得重跑旧 91 units。

### 5.2 既有 canonical Diary source 内容发生变化

本轮 **STOP affected source**。

记录：

- stable source identity；
- old fingerprint；
- new fingerprint；
- 变化类型 / 范围的机械事实。

不要自行把它当“新增尾巴”拼接，也不要静默覆盖旧派生结果。

等 Sol 根据实际变更类型决定 rebuild / replacement / correction 路线。

### 5.3 新增 Diary semantic FLAGGED

按已有通用人工合同进入局部 manual review。

不因普通局部 FLAGGED 重跑整个 Diary batch。

## 6. 本轮结束条件

本轮 delta sync 完成时，至少要得到：

### Archive

- 当前 canonical head；
- extracted head；
- processed head；
- pending delta 数；
- omission / overlap / unknown identity 计数；
- unresolved tail 状态。

### Diary

- 当前 canonical source count；
- 新增 / unchanged / changed-existing source count；
- 新增 first-level units；
- 新增处理结果状态；
- 旧 91-unit 基线未被重跑的证明。

### 共同要求

生成一份 repo-safe **M7 pre-cutover delta readiness report**。

如果此时：

`canonical_head = extracted_head = processed_head`

只表示 preprocessing 已追平。

**不要自行把这个 head 冻结成 snapshot_cutoff / branch_point。**

因为下一步还需要：

1. Sol 审 delta readiness；
2. 放行 M7 test store build；
3. build 完确认 `store_head`；
4. 最终短 cutover 下再次补最后 delta；
5. 机械确认 `canonical = extracted = processed = store`；
6. 才能冻结 snapshot_cutoff / branch_point 并启动 disposable M7 branch。

## 7. M5 偶然浮现

本轮 **不单独跑 M5 production candidate build**。

M5 是从真实 test store / current valid SEALED Archive 派生的测试层，应在后续 M7 test-store build / rehearsal 中按冻结版本生成并审计。

本轮只保证 Archive delta preprocessing 可供后续 SEALED / store build 使用。

不得把“同步新增资料”扩成提前定稿 production classifier / timing / bucket 参数。

## 8. STOP

本轮禁止：

- 旧历史模型重跑；
- 旧 Diary 91-unit 重审；
- production store import；
- 正式 M5 production candidate pool；
- 冻结 branch point；
- 启动 M7；
- 启动 M8 / M9；
- 为了追求四水位相等而长时间阻塞 canonical NightG 正常使用。

## 9. 交接

完成后更新：

`docs/CURRENT_HANDOFF.md`

并给出：

- repo-safe delta inventory；
- preprocessing 结果；
- 所有异常 / blocker；
- 是否达到“可申请 test-store build 放行”的状态。

然后停线交 Sol。

