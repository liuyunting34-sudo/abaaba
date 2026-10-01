# Sol_SOL_RESOLVED施工单_v1_20261002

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
