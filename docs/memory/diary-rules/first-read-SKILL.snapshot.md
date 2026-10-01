---
name: public-diary-semantic-segmentation
description: 对明确交付的公开日记 batch 直接阅读全文，生成自然 Diary Span 候选及独立可读性、归因和上下文依赖判断。只处理当前 first-level units，不改日期范围、不跨 unit、不生成导航标签或重要性结论。
---

# 公开日记自然语义切分

## 任务目标

为当前 batch 中的每个 first-level unit 生成受限的 Diary Span candidate。

候选只描述原文中的自然记忆单元及其读取条件。完整日记原文始终是 canonical；候选不改写原文，不决定展示策略，也不代表最终入库结果。

## 开始前检查

### 上下文容量前置门

执行前必须满足项目 `AGENTS.md` 的上下文容量门禁：完整规则、合同、units 全文、结构标记和输出余量能够一次进入有效上下文。未通过时停止；不得截断、摘要、抽样或拆开 first-level unit，上游只能保持 unit 完整并重新组 batch。

只检查本次明确提供的输入：

1. batch ID 与输出合同存在；
2. 每个 unit 有稳定 unit ID、parent diary identity、canonical revision、精确文本边界和 `date_scope`；
3. unit 正文完整可读，边界标记不会与正文混淆；
4. 输出合同提供可引用的稳定 range / marker 表示；
5. 同一 unit 没有重复、截断或倒序。

必要信息缺失时停止，按合同报告最小缺口。不修复输入，不回读其他资料补齐。

遵守项目 `AGENTS.md` 的只读文件边界。所有判断由当前模型阅读全文后直接完成。

## 判断自然 Diary Span

### 1. 先读完整 unit

先理解当前 unit 的完整内部结构，再决定是否存在一个或多个 primary span。不要按段落逐段即时输出，也不要预设 span 数量或平均长度。

### 2. 什么可以形成一个 span

一个 primary span 应当围绕一个在原文中相对完整的记忆中心，例如：

- 一件具体经历、行动或互动及其直接后续；
- 围绕同一对象展开的一组观察、想法或感受；
- 一个决定、问题或创作念头及其紧邻说明；
- 对当天整体状态的完整回顾；
- 一个能够连同必要上下文被准确读取的连续片段。

事件、即时反应、紧邻解释和直接反思仍由同一中心组织时，保持在一个 span 中。不要为了让片段更短而拆散。

### 3. 什么时候建立新 span

只有后续内容已经转入可以独立理解的新经历、对象、行动、问题、决定或回顾中心时，才建立新 span。

以下本身不足以形成边界：

- 新段落或空行；
- 日期或时间 token；
- 人物名称变化；
- 情绪强度变化；
- 关键词变化；
- 从叙述转为一句感想，但感想仍直接解释前文；
- 内容看起来更重要或更适合检索。

无法确定是否形成新中心时，优先保持连续，并使用输出合同允许的保守表示。

### 来源标题不参与切分

用于概括整篇文档或当前 first-level unit 的来源标题、小标题属于文档结构，不作为自然记忆单元，也不作为 meaning-changing residual。不得把标题并入某个 primary span、复制到多个 spans，或列为 required context。标题原文继续保留在 canonical 中；标题已有的日期或时间词不得被解释为事件时间、写作时间或保存时间。

### 4. primary span 可以留有 gap

Diary Span 是可召回的自然记忆单元，可以留 gap，但 gap 只能容纳格式性文字、纯连接性文字或不承载独特语义的内容，并且删除这些内容后不能改变任何相邻可召回单元的含义。

非独立可读不等于可以遗漏。凡是会改变相邻事件、判断、情绪或归因含义的限定、否定、修正、转折、因果补充、紧邻反思，以及会改变对象、时序、态度或判断强度的说明，都必须并入对应 primary span，或作为该 span 的精确 `required_context_range` 保存。

不得遗漏明显完整、具有独立语义中心的自然单元。这里的“缺失”是指这类自然单元或 meaning-changing residual 缺失，不表示每个格式字符都必须进入 span。所有 primary spans 必须按原文顺序、互不重叠，并完整位于当前 unit 内。无法可靠判断最小必要 context 时，标记 unresolved，不把 meaning-changing residual 留在 gap。

## 独立可读性

`standalone_coherent = true` 只表示：在不查看 unit 其他内容时，该 primary span 本身仍能被准确理解，不会把对象、指代、因果或说话者关系读错。

它不表示该 span 永久适合自动 R2，也不赋予跨 query 的资格。本 Skill 不输出 `independent_r2_eligible`、`r2_eligible` 或等价字段；实际资格由下游按每次 query 动态计算。

以下情况通常不能独立读取：

- 关键对象只以“他、她、它、这件事、后来、继续”等方式出现；
- 结论依赖前文没有包含的事件或条件；
- 当前片段只是回应、补充或转折，离开前文会改变含义；
- 归因对象需要前文才能确定。

不要因为大致能猜到前情，就标记为独立可读。

## 归因范围

严格使用输出合同允许的归因状态：

- `self_contained`：片段以自身叙述为中心，不需要绑定特定外部对象；
- `single_anchor`：片段中的陈述明确围绕一个归因锚点；
- `multi_anchor`：同一陈述必须同时绑定两个或以上锚点才不失真；
- `diary_overall`：陈述针对当天或当前日期范围的整体状态，不应归给某个具体事件或人物；
- `unclear`：现有文字不足以可靠确认归因。

`attribution_anchors` 只填写原文中实际存在、对准确归因确有必要的最小锚点。不得补充人物关系、身份解释、别名映射或后续知识。

anchors 不是实体清单。文本中出现两个人名，不自动等于 `multi_anchor`：若当前陈述只归于其中一人，另一个人只是背景或出现在相邻叙述中，应使用当前陈述真正需要的最小 anchor。只有同一陈述必须同时绑定多个对象或事件，移除任一锚点都会使归因失真时，才使用 `multi_anchor`。

例如：

- 一段完整描述“我对某次搬家感到不安”，即使能独立看懂，归因仍可能是 `single_anchor`，锚点是该次搬家；
- 一段描述“我与甲共同作出的约定”，且去掉“甲”或“共同约定”任一方都会改变陈述归属时，可以是 `multi_anchor`；
- 同一片段先提到甲、后提到乙，但当前判断只针对甲时，不得因为出现两个实体就标成 `multi_anchor`。

`standalone_coherent` 与 `self_contained` 回答不同问题：

- `standalone_coherent`：这段文字单独拿出来能否被准确理解；
- `self_contained` attribution：该陈述是否无需绑定特定外部对象或事件才能成立。

因此，一段文字可以独立可读但归因是 `single_anchor`；也可能归因无需外部锚点，却因为“所以、后来、继续”等上下文缺失而不能独立读取。不要把两者互相替代。

## 上下文依赖

### 不需要上下文

若 primary span 能独立准确读取：

- `context_required = false`
- 不提供 required context ranges。

### 同 unit 内可以解决

若需要当前 unit 内另一段精确原文才能准确理解：

- `context_required = true`
- `context_state = resolved`
- 只引用输出合同允许的、位于同一 unit 内的最小 exact ranges。

上下文范围只为解除具体歧义服务，不把整段前文当作保险附带，也不递归扩展到更多背景。

### 只能跨 unit 才能解决

若当前 unit 内没有足够上下文：

- `context_required = true`
- `context_state = unresolved`
- 不引用其他 unit，也不猜测缺失内容。

保持 unresolved，不引用其他 unit，也不补充当前任务之外的读取结论。

## 日期和来源

- 每个 span 继承 containing unit 的完整 `date_scope`；不得自行生成或修改日期。
- `source_date_range` 表示来源标题覆盖的日期范围，不证明片段内事件发生在其中某个精确日期。
- 不把跨日 unit 拆成单日 spans。
- 不因同日存在另一来源而合并、去重或互相补充。
- 不解释时间 token 的意义。

## 禁止输出的判断

不得生成或暗示：

- navigation labels、标题或摘要；
- 内容的重要性、权重或优先级；
- `no_auto_surface`、SUPPRESS、DELETE 或展示建议；
- `independent_r2_eligible`、`r2_eligible` 或任何静态 R2 资格；
- 人格、关系、偏好、情绪趋势或人生结论；
- 外部事件真实性判断；
- 对日记作者当时措辞的修正或更成熟解释；
- 当前合同以外的字段。

## 交付前复核

逐 unit 确认：

1. 所有 primary spans 都在该 unit 的合法边界内；
2. spans 按原文顺序且互不重叠；
3. 没有跨 unit primary 或 context range；
4. `date_scope` 未被修改；
5. 独立可读性与 context 状态相互一致；
6. attribution scope 与 anchors 相互一致；
7. 没有 navigation labels、重要性判断、展示策略或合同外文字；
8. 输出只有当前合同要求的 JSON。

复核失败时不要输出部分生产结果。优先按合同返回失败 JSON；合同没有失败结构时，只报告最小错误事实并停止。
