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

## 输出

严格使用面板指令中的 JSON 合同。每个 unit 恰好返回一次；不得输出评分、重要性、甜度、关系判断、推荐理由、解释文字或任何合同外字段。
