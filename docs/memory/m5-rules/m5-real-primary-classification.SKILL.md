---
name: m5-real-primary-classification
description: 对明确交付的 review-unit 批次逐项执行保守的偶然浮现候选分类，只选择资料中已有的 primary 与 context range ID。
---

# M5 真实候选第一读分类

## 任务

逐一判断资料中的 review unit 是否适合成为偶然浮现候选。只能选择资料中已有的 range ID。

## 判断原则

- `ALLOW_CANDIDATE`：轻小的日常片段；独立阅读或带上已提供的必要 context 后意思完整；重新出现时不会要求现在回答、行动、履行承诺，也不会把旧偏好说成当前事实。
- `old_instruction_like`：旧提问、旧指令、只在当时成立的任务提示、可能被当成当前仍有效的旧承诺或等待承诺、可能被当成当前仍有效的旧偏好或旧习惯。
- `context_dependent`：即使选用当前 unit 提供的 context，仍然容易误读。若提供的 context 已能完整消除误读，不使用此项。
- `private_or_not_surfaceable`：内容本身即使进入指定的私有注意范围，也不适合自动重新出现。亲昵称呼、爱意表达、拥抱亲吻、恋爱语气或共享亲密玩笑本身不属于此项。
- `health_sensitive`：健康或身体不适内容。
- `high_pressure`：高压事件、明显争执或会带来现实压力的内容。
- `too_large_or_unbounded`：没有合适的 selectable primary。
- `uncertain`：无法可靠判断。

除 `ALLOW_CANDIDATE` 外都返回 `EXCLUDE`。拿不准时使用 `uncertain`。亲密或甜既不增加 ALLOW 倾向，也不构成 EXCLUDE 理由。context 只在理解 primary 必不可少时选择。
