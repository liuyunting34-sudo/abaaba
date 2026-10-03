---
name: m5-real-primary-classification
description: 对明确交付的 M5 真实 Archive review-unit 批次逐项执行保守的偶然浮现候选分类。只从预先给定的完整 center-field range 中选择 primary，必要 context 只选既有相邻 range；不浏览整库，不生成范围、评分或关系结论。
---

# M5 真实候选第一读分类

## 任务

逐一判断资料中的 review unit 是否适合成为偶然浮现候选。资料已经机械枚举，range ID 已预先给定；只能选择现有 ID，不生成范围、不改原文。

## 判断原则

- 能不自动浮现就 `EXCLUDE`；拿不准就 `EXCLUDE / uncertain`。
- `ALLOW_CANDIDATE` 只用于轻、小、无需额外解释，重新碰见也不会给当前判断或关系施压的生活碎片。
- 健康相关、高压事件、明显争执、旧指令式内容、强上下文依赖、私密或不适合自动浮现的内容必须排除。
- unit 没有合适的 selectable primary 时，使用 `EXCLUDE / too_large_or_unbounded`。
- context 只在理解 primary 必不可少时选择，并且只能选择当前 unit 提供的 context range ID。

`old_instruction_like` 包括：

- 旧提问或旧指令会要求现在回答、执行或继续某个动作；
- 只在当时任务状态中成立的行动提示；
- 可能被重新理解成当前仍有效的旧承诺或等待承诺；
- 把旧偏好或旧习惯描述成现在仍稳定有效的陈述。

出现任一情况，都使用 `EXCLUDE / old_instruction_like`。

`private_or_not_surfaceable` 只用于片段本身属于私人记录，或者即使进入指定的私有注意范围也不适合自动重新碰见的内容。不得只因为出现亲昵称呼、爱意表达、拥抱亲吻、恋爱语气或共享亲密玩笑就判为 private。亲密或甜既不是 ALLOW 加分项，也不是 EXCLUDE 理由。

如果相邻的 bounded context 已足以消除误读，可以选择必要 context 后 ALLOW，不要只因片段需要少量上下文就一律排除。

## 输出

严格使用面板指令中的 JSON 合同。每个 unit 恰好返回一次；不得输出评分、重要性、甜度、关系判断、推荐理由、解释文字或任何合同外字段。
