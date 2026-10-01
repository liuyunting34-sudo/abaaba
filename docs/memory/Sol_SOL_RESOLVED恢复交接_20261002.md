# Sol_SOL_RESOLVED恢复交接_20261002

> **状态：FROZEN / SUPERSEDED / 不得用于恢复。**
>
> 本文由 Sol 新对话框在没有完成当前施工分支恢复时写入，所列“待施工事项”与 `49311a6` 已完成事实冲突，DAILY 三条聊天意见也存在含糊或与现行规则冲突之处。继续把本文当作恢复入口会造成重复施工和错误裁决。
>
> 当前恢复入口改为 `docs/CURRENT_HANDOFF.md`，详细事实与新决定见 `docs/memory/青翎_栖迟_Diary_MANUAL_RESOLVED最终裁决与施工交接_20261002.md`。本文只保留为失效历史记录。

> 本文记录跨对话框恢复后的施工状态，不替代现行方案文档。
> 施工状态与裁决来源需区分：GitHub 保存工程事实与已落盘结论；Sol 对话保存尚未落盘的语义裁决过程。

## 当前阶段

当前进入：`SOL_RESOLVED` 设计 / 收口阶段。

明确未启动：

- M7 正式启动
- 91-unit 全量处理
- store import

## 已确认工程状态

Diary canary 已完成。

SINGLE：

- 初版问题属于 grapheme boundary 机械问题，不属于 semantic disagreement。
- SINGLE-GRAPHEME-V2 已完成双 reviewer 验证：GLM PASS、Grok PASS、DUAL_PASS。
- 后续仍需完成 grapheme validator 正式工程化与 replacement SINGLE 最终验收。

RANGE：

- GLM PASS。
- Grok PASS。
- 双 reviewer 路线已验证可工作。

## 当前 reviewer 规则

正式目标流程：

Gemini first-read
→ mechanical validation
→ GLM + Grok independent second-read
→ dual-key consensus

规则：

- GLM PASS + Grok PASS：自动通过。
- 任一 semantic FLAGGED：进入 Sol semantic review。
- reviewer contract invalid：STOP。

禁止：

- majority vote；
- reviewer 相互读取结果；
- 合并 reviewer 标签。

## DAILY 当前待落盘裁决

以下属于 Sol 对话层 semantic review 结果，不代表已经写入 canonical resolution artifact：

1. 标题“夜里”保留在 gap。

裁决：ACCEPT。
原因：需要保留时间定位信息。

2. “坏猫” attribution anchor。

裁决：ACCEPT。
调整：不直接绑定当前位置，应调整到 556 / 熊感相关 anchor。

3. “被她认出来”作为独立 R2 问题。

裁决：ACCEPT。
调整：作为 standalone/context eligibility 处理，不简单绑定“坏猫”。

## 待施工事项

1. SOL_RESOLVED v1

要求：

- 新增 final resolution layer；
- 不修改 canonical 原文；
- 不覆盖 Gemini / GLM / Grok evidence；
- 支持 required_context、attribution_anchor、standalone / R2 eligibility 调整。

2. dual reviewer 正式工程化。

3. grapheme validator。

4. replacement SINGLE 验收。

## 当前禁止推进

在上述收口完成前：

- 不启动 91-unit 全量；
- 不执行 store import；
- 不进入 M7。
