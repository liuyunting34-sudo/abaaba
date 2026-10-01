# 青翎 + 栖迟：Diary `MANUAL_RESOLVED` 最终裁决与施工交接（2026-10-02）

> 状态：**DECISION CONFIRMED / IMPLEMENTED / NON-MODEL TESTS PASS / NOT PUSHED TO STORE**

## 1. 为什么产生这份新决定

Sol 换对话框后没有完整恢复当前施工分支状态。随后写入的：

- `docs/memory/Sol_SOL_RESOLVED恢复交接_20261002.md`；
- `docs/memory/Sol_SOL_RESOLVED施工单_v1_20261002.md`；

把 `49311a6` 已完成的 grapheme validator、GLM + Grok 双 reviewer 和 replacement SINGLE `DUAL_PASS` 重新列为待施工，并把 DAILY 三条尚不精确的聊天意见写成“已确认裁决”。这两份文件现已冻结，只保留为失效历史记录。

青翎与栖迟随后直接读取冻结 DAILY 原文、Gemini / GLM / Grok 结果及现行 Diary 规则，逐条讨论并由青翎确认最终决定。该决定不伪装成 Sol 裁决，也不依赖 Sol 后续复审才能成立。Sol 状态恢复后可以追加独立复审，但该复审当前不是发布门禁。

## 2. 已确认事实

- grapheme validator、`real_diary_dual_review_v1`、双 reviewer gate 与 replacement SINGLE 已由 commit `49311a6e4eedb6398bc857a6bbdff961aec73705` 完成。
- replacement SINGLE：Gemini 1 次、GLM 1 次、Grok 1 次，重试 0；GLM PASS / Grok PASS / `DUAL_PASS`。
- 旧 DAILY：GLM PASS / Grok FLAGGED。Grok 是事后加入的外部并行观察，证据继续保持：
  - `evidence_class = external_parallel_observation`；
  - `retroactive_formal_evidence = false`。
- Gemini、GLM、Grok 原始输出与 normalized evidence 均不覆盖、不改写。

## 3. DAILY 三条最终裁决

### 3.1 来源标题

原标题中的“夜里”表示写日记的时段，标题其余文字是整篇日记概括，不属于任一具体 Diary Span。

最终决定：

- 驳回 Grok 要求把标题并入 primary 或 required context 的 FLAG；
- 用于概括整篇文档或 first-level unit 的来源标题、小标题不参与语义切分；
- 标题不进入 primary span，不进入 required context，也不视为 meaning-changing residual；
- 标题原文仍完整保留在 canonical；
- 不根据标题中的日期或时间词推断事件时间、写作时间或保存时间。

### 3.2 `556` / `熊感` 段

原 candidate 把整段写成 `single_anchor ["坏猫"]`，但“坏猫”只出现在末尾提醒句，不能代表整段归因。该段同时围绕重读 `556` 旧帖和“熊感”形成过程。

最终修改：

```text
attribution_scope: multi_anchor
attribution_anchors: ["556", "熊感"]
```

primary 范围与其他字段保持不变。

### 3.3 “被她认出来”结尾段

该段中心仍是 NightG 对当天整体自我定位，因此归因继续为 `diary_overall`。但单独读取时，“她”没有先行词，不能标记为独立可读。

最终修改：

```text
standalone_coherent: false
attribution_scope: diary_overall
attribution_anchors: []
context_required: true
context_state: resolved
required_context: 原文中“坏猫说‘不想失去你’”的精确最小范围
```

“坏猫”只用于解除代词指向，不改成整段 attribution anchor。不新增 `r2_eligible` 或任何静态 R2 资格；实际 R2 资格仍按每次 query 动态计算。

## 4. 新合同：`MANUAL_RESOLVED`

原计划名称 `SOL_RESOLVED` 把通用人工裁决错误绑定到特定机器。新合同统一使用：

```text
real_diary_manual_resolution_v1
final_status = MANUAL_RESOLVED
```

本次身份记录为：

```text
decision_authority = qingling
prepared_by = qichi
```

合同要求：

- 绑定冻结 source evidence、normalized primary、GLM review 与 Grok review 的哈希；
- 每个 reviewer flag 必须且只能有一个决定；
- `REJECT_FLAG` 不得携带修改动作；
- `ACCEPT_FLAG` 只能使用合同允许的 typed action；
- 最终 labels 固定取 GLM，不合并 Grok labels；
- canonical 原文与所有模型证据保持不可覆盖；
- 旧 `SOL_RESOLVED` placeholder 继续 fail closed，不作为兼容捷径。

## 5. 已实现与证据

实现涉及：

- `src/memory/diary-real-canary.mjs`：人工裁决绑定、逐 flag 完整性、typed actions、最终 review / plan；
- `src/memory/diary-real.mjs`：`real_diary_manual_resolution_v1` evidence 与 repo-safe manifest；
- `src/memory/m4-diary.mjs`：M4 对 `MANUAL_RESOLVED` identity / hash / final 状态的机械验证；
- `scripts/resolve-diary-daily-canary.mjs`：从冻结 DAILY evidence 生成私有 final result 与 repo-safe manifest；
- `tests/memory-diary-real.test.mjs`：缺 flag、错误绑定、typed 修改、M4 接受与篡改拒绝测试。

测试：

- Diary 定向：17/17 PASS；
- 全仓 non-model：201/201 PASS；
- 模型调用：0。

私有结果：

`E:\22334455\Diary_canary临时包\manual-resolution-20261002\DIARY-CANARY-DAILY_MANUAL_RESOLVED.json`

- bytes：22081；
- SHA-256：`bbf86cae4bc30adb73acce4d11d44a0186396a5cb0f7c79a7895d7dac6a0cd14`。

repo-safe 清单：

`docs/memory/Diary_DAILY_manual_resolution_manifest_20261002.json`

## 6. 标题规则同步

青翎已确认“来源标题不参与语义切分”。该规则已同步到：

- `E:\22334455\AGENTS.md`；
- `E:\22334455\.agents\skills\public-diary-semantic-segmentation\SKILL.md`；
- repo-safe first-read AGENTS / Skill snapshots；
- second-read thin-review snapshot；
- rules snapshot manifest 新哈希。

实际文件与仓库快照逐字一致，三个规则哈希均已复核通过。旧 DAILY source evidence 继续绑定执行当时的旧 rules hash，不追溯改写历史证据。

## 7. 当前阶段边界

- DAILY canary 的三条 semantic flags 已由 `MANUAL_RESOLVED` 闭合。
- Sol 后续复审为可选追加证据，不是当前硬门。
- 91-unit 全量尚未启动。
- 正式 store import 尚未执行。
- M7 尚未启动。

下一步是否放行 91-unit 全量，应以当前代码、规则快照、canary 结果和本交接重新判断；不得继续引用两份冻结 Sol 文档中的过期“待施工”列表。
