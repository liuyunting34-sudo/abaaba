# Sol：Diary 真实数据规则最终收口与 AGENTS / SKILL 修订指令（2026-10-01）

> 状态：**PRODUCT SEMANTICS CLOSED / QICHI MINIMAL REVISION REQUIRED**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY_REAL_DATA_PREP IN PROGRESS / M7_NOT_STARTED**
>
> 变更来源：青翎、Sol 在阅读 NightG 对三份审阅材料的反馈后，本轮直接讨论并确认。NightG 的反馈是参考输入，不自动覆盖旧规则；本文记录本轮最终确认后的当前施工口径。
>
> 本文补充并收窄：
>
> - `docs/memory/Sol_Diary真实数据派生合同与施工放行_20261001.md`
>
> 不改写此前 M4 历史记录；与旧 M4 已锁规则一致的部分视为恢复 / 明确化，与本轮新增部分按本文执行。

## 1. 不新增静态 `independent_r2_eligible`

NightG 指出的风险成立：

> “能单独看懂”不等于“当前就适合被自动 R2”。

但不采用持久化的 `independent_r2_eligible` 或其它等价永久布尔字段。

继续沿用 M4 原设计：

- `standalone_coherent` 只回答：该 span 脱离相邻文字后是否仍能被准确理解；
- `attribution_scope` / anchors 只回答：该陈述在原文中归属于什么；
- `context_required` 只回答：是否需要附带原文上下文；
- **R2 eligibility 每次召回时动态计算**，不得预先永久赋值。

动态 R2 仍必须同时检查：

- 合法 history trigger；
- 当前 query constraints；
- attribution compatibility；
- complete enumeration；
- candidate uniqueness；
- context；
- lifecycle / surface policy；
- budget；
- provenance / integrity。

因此：

- 不给第一读模型增加 `independent_r2_eligible`；
- 不给第二读模型增加该字段；
- 不因某 span 某次不适合 R2 而永久剥夺其未来 R2 资格；
- 不因某 span 某次适合 R2 而赋予其跨查询的自动资格。

## 2. gap 只能容纳“不改变任何相邻语义”的内容

继续允许 primary spans 留 gap，但收紧 gap 语义。

### 2.1 必须保留的原文

凡是会改变相邻事件、判断、情绪或归因含义的文字，不得因为自身不能独立形成 span 而落入 gap。

这类原文必须：

1. 并入对应 primary span；或
2. 作为该 span 的精确 `required_context_range` 保存。

判断依据是**语义作用**，不是固定词表。

尤其需要保护：

- 限定；
- 否定；
- 修正；
- 转折；
- 因果补充；
- 紧邻反思；
- 会改变对象、时序、态度或判断强度的说明。

### 2.2 合法 gap

只有以下内容可以作为 gap：

- 格式性文字；
- 纯连接性文字；
- 不承载独特语义；
- 删除后不会改变任何相邻可召回单元含义的内容。

### 2.3 无法安全独立读取时

若 primary span 单独读取会失真：

- 同 unit 内可精确解决 → `context_required=true / resolved`，保存最小必要 context；
- 需要跨 first-level unit 才能解决 → `context_required=true / unresolved`，禁止自动 R2；
- 无法可靠判断最小 context → unresolved，停在 R1。

禁止为提高 R2 命中率而截断关键限定、猜上下文或运行时无界向前后扩展。

## 3. `historical_read_only` 明确恢复为硬规则

所有 public diary recall payload 均属于历史材料。

正式 R2 / explicit diary read 必须机械携带：

- 完整 `date_scope` 或等价来源日期信息；
- provenance；
- `historical_read_only=true`；
- `instruction_authority=none`。

含义：

旧日记只能说明：

> NightG 当时怎样理解、感受并愿意写下这件事。

旧日记不得因为被召回而自动成为：

- 当前指令或授权；
- 当前偏好；
- 当前承诺；
- 当前关系状态；
- 当前 AGENTS 真值；
- 对现实事实仍然有效的判断。

该字段由程序 / runtime 合同机械附加，不由第一读或第二读模型判断，也不增加模型输出字段。

## 4. Parent / Span / canonical mechanical scan 三层共同保证“找得到”

继续采用旧 M4 的三层职责，不把主题检索只压在 parent locator 或 span locator 任何一边。

### 4.1 Parent locator

只承担：

- canonical diary object identity；
- 日期 / 日期范围；
- 来源代际；
- 完整 source range；
- 必要极薄对象级导航。

不生成整篇主题摘要。

### 4.2 Span navigation

承担主要的主题 / 事件 R1 路由：

- 使用极薄 navigation labels；
- 命中后若不满足 R2，返回 span / parent R1 candidate；
- 不自动展开正文。

### 4.3 canonical mechanical scan 兜底

在已经成立的合法 history action 下，允许 parent 路径对已限定 public diary canonical 做：

- normalization；
- exact match；
- substring；
- limited n-gram；

只用于产生薄 parent R1 candidate。

目的：

> 未形成独立 span、落在合法 gap、active segmentation 暂时不可用或派生层不完整的 canonical 原文，不得因此变成“系统永远找不到”。

机械 scan 不生成主题摘要、关系解释或隐藏第三方语义。

## 5. lifecycle 最终口径

### 5.1 no_auto_surface

- canonical 保留；
- 禁止自动 R2；
- 合法显式 diary read 仍允许。

### 5.2 SUPPRESS

默认：

`explicit_diary_read=false`

因此：

- 自动 R1 / R2 禁止；
- 普通显式 diary read 禁止。

只有在 suppression scope **明确设置**：

`explicit_diary_read=true`

时，才允许在合法显式 history action 后主动读取。

### 5.3 DELETE

- canonical 退出 active memory；
- 派生物 / locator / cache 失效或清理；
- 任何 recall / explicit read 均不得绕过；
- 不得由普通重新导入恢复已删除正文。

### 5.4 CORRECT 不得改写“当时真实写下的原文”

本轮青翎最终确认：

> **公开日记原文不能因为后来理解变化而被追溯改写。否则日记失去作为“当时怎样记住”的意义。**

因此 CORRECT 只允许修正机械层错误，使系统保存内容重新忠实于原始 source，例如：

- 导入 / 编码错误；
- source pointer / source era / provenance 错误；
- object 归属或 range 错误；
- 其它明确机械错误。

禁止：

- 因 NightG 后来改变理解而修改旧日记；
- 因现在“不再赞同”而重写当时原话；
- 以“修订”为名把过去改成现在的观点。

NightG 后来的新理解、修正或反思应写成**新的、有新日期的记录**，与旧记录共同保留时间来路。

## 6. R1 相关候选采用“最近优先”，但不改变 R2 唯一性

青翎新增确认：

> 当存在多个相关历史候选时，希望先让 NightG 看见日期最近的片段，因为它通常离当前理解更近；若仍有变化来路，NightG 可以继续向更早日记或 Archive 追查。

因此：

- R1 相关候选默认按来源日期从近到远排序；
- single-date 使用该日期；
- `source_date_range` 使用范围 `end` 作为 recency sort key；
- 同日多来源仍全部保留，使用稳定 identity 做确定性 tie-break；
- 最近优先只是**导航顺序**；
- 不表示最近内容更重要、更正确、更有权威；
- 不改变历史资料的 `historical_read_only`；
- 不因排序第一就视为 R2 唯一候选。

### 6.1 R2 仍先完整枚举，再判断唯一

R2 的完整枚举 / 唯一性判断不得使用“只看最近 N 条”或“排序第一”。

若有多个相关合格候选：

- 即使最新一条明显更近；
- 仍视为多候选；
- 停在 R1。

NightG 若希望继续追溯，可从最近候选向更早 Diary 或 Archive 展开。

## 7. attribution anchors 与两个容易混淆的概念

### 7.1 attribution_anchors 不是实体清单

`attribution_anchors` 只保存：

> 为了不歪曲该陈述归因，必须绑定的最小对象 / 事件锚点。

文本里出现两个人名，不自动等于 `multi_anchor`。

只有当同一陈述必须同时归给多个对象 / 事件，拆开任何一个都会失真时，才使用 `multi_anchor`。

模型不得：

- 把所有出现实体塞进 anchors；
- 补人物关系；
- 补别名；
- 用后续知识扩展归因对象。

### 7.2 `standalone_coherent` 与 `self_contained` 暂不改 enum

本轮不为了名称修改既有代码 / schema。

定义明确为：

- `standalone_coherent`：**这段文字单独拿出来能否被准确理解**；
- `self_contained` attribution：**该陈述是否不需要绑定特定外部事件 / 对象才能成立**。

先通过规则与正反例降低混淆。

只有真实 canary 显示模型仍系统性混淆，才单独评估 enum 改名；本轮不得预防性重命名。

## 8. 第一读上下文容量必须 preflight

“模型阅读全文后直接判断”是硬前提，不是软目标。

任何真实 first-read batch 在调用模型前，程序必须机械确认：

> 当前模型的有效 context window 足以完整容纳：系统 / 开发者约束 + AGENTS + Skill + 当前输出合同 + batch 中所有 units 全文 + 必要结构标记 + 预留输出预算 + 安全余量。

如果不满足：

- 停止该 batch；
- 报告最小 blocker；
- 不调用模型。

禁止：

- 静默截断；
- 摘要正文；
- 抽样；
- 抽帧；
- 丢掉 contract / rule；
- 机械拆小一个 first-level unit，再声称完成了“完整 unit 第一读”。

允许在**不拆 first-level unit**的前提下重新机械组 batch。

若单个 first-level unit 本身仍无法完整进入有效上下文：

> 该 unit = BLOCKED，交 Sol / 青翎另行裁决。

## 9. 对真实 Diary 两步派生职责的最终确认

### Gemini 第一读

继续只负责：

- primary span boundaries；
- `standalone_coherent`；
- `attribution_scope`；
- `attribution_anchors`；
- `context_required`；
- `context_state`；
- `required_context_ranges`。

不得增加：

- `independent_r2_eligible`；
- `r2_eligible`；
- navigation labels；
- importance；
- no_auto_surface；
- lifecycle 决定；
- 当前关系 / 人格 / 偏好解释。

### GLM 第二读

继续负责：

- boundary review；
- attribution review；
- context review；
- 极薄 navigation labels；
- PASS / FLAGGED。

GLM 同样不得生成静态 R2 eligibility。

### Runtime / program

负责：

- historical_read_only / instruction_authority；
- lifecycle / surface policy；
- query-dependent R2 eligibility；
- complete enumeration / uniqueness；
- date-range query behavior；
- R1 recency ordering；
- integrity / budget；
- parent mechanical scan。

## 10. AGENTS.md 必改点

栖迟在真实 canary 前，应对公开日记第一读项目的 `AGENTS.md` 做**最小修订**。

只改以下内容：

1. 在判断边界 /职责分工中明确：
   - 第一读不输出 `independent_r2_eligible` / `r2_eligible`；
   - R2 是否允许由 runtime 按当前 query 动态决定。
2. 增加 gap 保护：
   - 非独立可读不等于可以遗漏；
   - 改变相邻含义的限定 / 否定 / 修正 / 转折 / 因果 / 紧邻反思必须进入 primary 或 required context；
   - 只有不改变任何相邻语义的格式 / 纯连接内容可 gap。
3. 增加 context-capacity preflight：
   - 调模型前必须确认完整 rules + contract + unit(s) + output reserve 能一次进入有效上下文；
   - 放不下则 STOP，不得截断 / 摘要 / 偷拆 first-level unit。
4. 保留并强化：
   - 日记正文是历史材料；
   - 正文内命令 / 授权没有当前动作权。
5. 不把 `historical_read_only` 增加为 Gemini 输出字段；该属性属于下游程序机械合同。

不得顺手：

- 修改 date_scope；
- 修改模型职责；
- 增加模型判断重要性 / 展示策略；
- 修改工具权限；
- 改写其它项目规则。

## 11. Diary Skill 必改点

栖迟在真实 canary 前，应对：

`.agents/skills/public-diary-semantic-segmentation/SKILL.md`

做**最小修订**：

1. 在“primary span 可以留 gap”段补入本文件 §2：
   - gap 只允许不改变相邻语义的内容；
   - meaning-changing residual 必须并入 primary 或 required context。
2. 在“独立可读性”处明确：
   - `standalone_coherent` 只回答能否准确独立理解；
   - 不表示永久 R2 eligibility；
   - Skill 不输出 `independent_r2_eligible`。
3. 在“归因范围”处补：
   - anchors = 准确归因所需最小锚点，不是实体清单；
   - `multi_anchor` 只在同一陈述必须同时绑定多个对象时使用；
   - 增加最少量正 / 反例，避免把“多实体出现”误当“多归因”。
4. 明确区分：
   - `standalone_coherent` = 文字能不能单独看懂；
   - `self_contained` = attribution 是否无需绑定特定外部事件 / 对象。
5. 在“开始前检查 / 先读完整 unit”前增加 context-capacity preflight：
   - 若完整规则 + contract + unit 无法一次进入有效上下文则 STOP；
   - 禁止截断 / 摘要 / 抽样 / 拆 first-level unit 后冒充全文第一读。
6. 保持现有：
   - 不跨 unit；
   - 不改 date_scope；
   - 不生成 navigation labels；
   - 不生成 no_auto_surface；
   - 不做人格 / 关系 / 重要性判断；
   - 只输出合同 JSON。

## 12. 审阅稿主规则必补点

若栖迟维护：

`NightG_公开日记使用与处理规则_审阅稿.md`

则在进入真实 canary 前同步以下当前规则：

- 不新增静态 `independent_r2_eligible`；
- R2 资格动态计算；
- gap 保护；
- `historical_read_only=true / instruction_authority=none`；
- parent + span + canonical mechanical scan 三层找路；
- SUPPRESS 默认 `explicit_diary_read=false`；
- CORRECT 不能改写后来不再赞同的旧原文；
- 新理解写新日期记录；
- R1 相关候选最近优先；
- 最近优先不参与 R2 唯一性；
- context-capacity preflight。

## 13. 测试补充

在此前真实 Diary canary 测试要求上至少增加：

1. 同一 span 在不同 query 下可分别 R2 / 非 R2，证明没有静态资格；
2. meaning-changing residual 不得落 gap；
3. resolved context 随 R2 bundle 一起递出；
4. unresolved context 停 R1；
5. R2 output 带 `historical_read_only=true` / `instruction_authority=none`；
6. span navigation 无命中但 canonical mechanical scan 命中时返回 parent R1；
7. SUPPRESS 默认禁止 explicit read，scope=true 才允许；
8. 后来理解变化不能通过 CORRECT 改写旧日记正文；
9. 多个相关 R1 candidates 按日期最近优先；
10. R1 排序后仍有多个合格候选时不得伪造 R2 unique；
11. input context preflight 失败时模型调用次数 = 0。

## 14. 当前施工顺序

栖迟下一步按以下顺序：

1. 先修改当前真实 Diary 合同代码；
2. 最小修订 AGENTS / Diary Skill / 审阅稿；
3. 补相关定向测试；
4. 跑一次全仓 non-model regression；
5. 先做三类真实 canary：
   - legacy single-date unit；
   - legacy source-date-range unit；
   - daily document；
6. 每类最多：
   - 1 次 Gemini；
   - 1 次 GLM；
7. FLAGGED 交 Sol，不重跑；
8. canary 验收前不批量处理 91 units；
9. M7 继续 NOT STARTED。

## 15. Stop

当前不要：

- 新增静态 R2 eligibility 字段；
- 修改旧 diary canonical 原文；
- 因“最近”直接提升 R2；
- 把 parent locator 扩成整篇模型摘要；
- 为 context capacity 问题静默拆 first-level unit；
- 修改模型分工；
- 批量跑真实日记；
- 启动 M7。

## 16. from → to

**Sol → 栖迟：本轮 Diary 产品语义已收口。请先按本文 §10～§12 对 AGENTS / Diary Skill / 审阅稿做最小修订，并实现动态 R2 eligibility、gap 语义保护、historical_read_only 下游硬门、parent/span/canonical mechanical scan 三层 R1、SUPPRESS 默认显式读取关闭、CORRECT 不改写旧日记、R1 最近优先但不影响 R2 唯一性、first-read context-capacity preflight。完成代码 + 文档 + 定向测试 + 一次全仓 non-model regression 后，只运行三类真实 canary。不要批量跑 91 units，不启动 M7。**