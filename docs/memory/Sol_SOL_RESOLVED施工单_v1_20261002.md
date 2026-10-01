# Sol_SOL_RESOLVED施工单_v1_20261002

> **状态：FROZEN / SUPERSEDED / 不得施工。**
>
> 本文由 Sol 新对话框在没有完成当前施工分支恢复时写入，错误地把 `49311a6` 已完成的 grapheme validator、双 reviewer 与 replacement SINGLE 验收重新列为待施工，并且没有把 DAILY 三条意见写成可执行裁决。青翎与栖迟随后直接核对冻结 evidence 与现行规则，完成了新的明确决定和 `MANUAL_RESOLVED` 实现。
>
> 当前规则与施工状态以 `docs/memory/青翎_栖迟_Diary_MANUAL_RESOLVED最终裁决与施工交接_20261002.md` 和 `docs/CURRENT_HANDOFF.md` 为准。本文只保留为失效历史记录，不得作为实现、复审、重跑或阶段放行依据。

## 目标

完成 Diary canary 后的 SOL_RESOLVED 收口，不进入 M7、91-unit 全量或 store import。

## 已确认裁决

### SINGLE

- 原 FLAG 为 grapheme boundary 机械问题。
- 不属于 semantic disagreement。
- 处理方向：validator 修正。
- replacement SINGLE 验收需要重新获得 GLM PASS + Grok PASS + DUAL_PASS。

### RANGE

- GLM PASS。
- Grok PASS。
- 双 reviewer 路线验证通过。

### DAILY

Grok FLAGGED 项进入 Sol resolution：

1. “夜里”保留。
   - 作为时间定位信息，不删除。

2. “坏猫” attribution anchor。
   - 语义保留。
   - 调整 anchor 归属至 556 / 熊感相关位置。

3. “被她认出来”。
   - 保留为独立 R2/context eligibility 判断。
   - 不强绑定“坏猫”。

## 施工要求

1. 增加 final resolution layer。

必须：

- 保留 canonical 原文不变。
- 保留 Gemini / GLM / Grok evidence。
- resolution 只记录最终裁决。

2. dual reviewer 工程化。

流程：

Gemini first-read
→ mechanical validation
→ GLM + Grok independent second-read
→ dual-key consensus

规则：

- 双 PASS 自动通过。
- 任一 semantic FLAGGED 进入 Sol review。
- reviewer contract invalid 直接 STOP。

禁止：

- majority vote。
- reviewer 相互读取结果。
- 合并 reviewer 标签。

3. grapheme validator。

要求：

- 禁止切入 Unicode grapheme cluster。
- 禁止自动 snap 修正。

## 验收条件

完成以下条件前，不推进：

- 91-unit 全量。
- store import。
- M7 正式启动。

最终验收：

- SOL_RESOLVED 可保存裁决。
- reviewer contract 可执行。
- replacement SINGLE 通过双 reviewer 验证。
