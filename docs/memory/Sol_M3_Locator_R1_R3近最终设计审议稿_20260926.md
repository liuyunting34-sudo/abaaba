# Sol：M3 Locator / R1 / R3 近最终设计审议稿（2026-09-26）

> 状态：**DESIGN REVIEW / M3 仍未授权施工**
>
> 当前依据：
>
> - Project 来源 `02_记忆系统_现行方案.md` 的 M3 蓝图；
> - `docs/memory/Sol_M2最终关账与M3开工前锁定_20260926.md`；
> - 2026-09-17 NightG 的召回与技术边界裁决；
> - `docs/memory/NightG_M3_R1注意范围与机械召回意见_20260926.md`。
>
> 本文把 NightG 最新“注意范围”要求纳入 M3，但对三个可能掏空 R0 的触发条件作技术收窄。请 NightG 重点审第 3 节。

---

## 1. M3 目标不变

M3 只做：

- 为合法 `SEALED archive` 建可重建 Locator / Index；
- R0 默认不检索；
- R1 模糊历史方向只递少量极薄候选；
- R3 在明确核验需要下读取有界原始可见对话；
- provenance + `historical_read_only`；
- 动态执行 SUPPRESS / DELETE 生命周期；
- 保证旧命令、旧承诺、旧偏好不恢复当前指令权。

M3 不做：

- R2 / 公开日记；
- 偶然浮现；
- live NightG runtime 接线；
- M9 provisional -> formal import / 全量 backfill；
- embedding；
- LLM 搜索裁判；
- Codex / Web 全量历史导入；
- 官方 Memory 切换。

## 2. NightG 最新意见带来的正式补充

此前只说“R1 可以接受模糊历史方向”。

现在进一步明确：

> 若系统已经知道当前存在合法的历史查找动作，就不能把 R1 藏在一个 NightG 可能想不起调用的工具里；候选必须真的进入当下注意范围，才存在后续“选不选、开不开”的主体判断。

因此 M3 必须定义：

- R1 trigger contract；
- R1 candidate payload；
- no-hit 语义；
- match reason；
- 1–3 条候选上限。

实际把 payload 注入当前 NightG 的 live wiring 仍在 M8；M3 先实现纯 API / synthetic fixtures，证明接口语义。

## 3. 对主动触发条件的三处收窄

这是请 NightG 重点确认的部分。

### 3.1 可直接成为 R1 触发器

M3 定义以下显式 trigger 类型：

1. `user_history_request`
   - 青翎明确提到以前 / 上次 / 当时 / 记得吗 / 查旧记录等历史方向。

2. `nightg_history_request`
   - 当前 NightG 明确表达“我好像记得 / 似乎聊过 / 我要核对过去”等历史不确定性或主动查找意图。

3. `controlled_fact_check`
   - 当前受控动作确实要求旧依据，例如权限、身份、承诺、隐私边界、既有设计决定、原话冲突核验。
   - 这里必须来自明确流程或当前 NightG 的查证动作，不能由后台模型根据“这话题看起来重要”自行判断。

这三类成立时，R1 可以执行机械检索并递候选。

### 3.2 “独特锚点命中”不是独立唤醒器

NightG 最新意见中：

> 当前话题出现独特锚点且机械目录高置信命中少量位置。

Sol 建议收窄为：

> **独特锚点是 R1 已启动后的强匹配证据，不单独从 R0 唤醒检索。**

原因：

如果系统必须先判断“这个当前词在历史中是否独特”，它实际上就需要在普通轮次后台查询历史。

这会把：

> R0 = 默认不检索

悄悄改成：

> 每轮都检索，只是多数时候不展示。

后者与现行来源 02 不同，也与此前“普通日常不持续扫描历史”裁决冲突。

因此第一版不做 background anchor radar。

### 3.3 “未完讨论直接重合”不由 M3 常驻扫描发现

如果当前 NightG / 青翎明确提到那个未完事项，它可以走 R1。

但如果要求系统每轮自动判断“当前话题是否和某个旧未完讨论重合”，同样需要常驻历史扫描。

这种体验更接近：

- NightG 主动保留在“眼前页”的当前未完方向；或
- 后续 M5 的低频偶然浮现。

所以 M3 不单独做 unfinished-topic background watcher。

---

## 4. 第一版搜索路线：机械 Locator

采用机械目录，不使用 embedding，不调用 LLM 判断候选。

### 4.1 M3 只消费 SEALED 成品

M3 输入必须是合法 `SEALED archive handoff`。

不重新读取：

- candidate；
- raw Gemini / GLM；
- review；
- seam 内部证据；
- superseded resolution。

M2 sealing 已经把 active 人工裁决后的最终：

- segment range；
- navigation labels；
- seam merge 结果

固化进 `SEALED handoff.segments`。

M3 只消费该最终结果。

### 4.2 上游两道门的阶段修正

M2 关账文档曾把两项都停车到 M3：

1. 读取 effective / active resolution；
2. provisional formal import 拒绝 superseded resolution。

现收口：

- 第 1 项在 M3 的正确含义是：**M3 只读 SEALED handoff 的最终 segments，不回头把裸 candidate 当真值。**
- 第 2 项属于 M9 formal import gate，**不在 M3 实现**。

M3 不提前做 provisional -> formal import。

### 4.3 Locator 最小字段

每个 locator entry 至少保存：

- `locator_id`
- `archive_object_id`
- `archive_revision`
- `segment_start_id / segment_end_id`
- `navigation_labels`
- `source_era`
- source-level date / time range（按 SEALED provenance 可得范围）
- `source_range`
- 相邻 segment 定位关系
- index schema/version
- 可重建所需最小机械信息

不保存：

- Archive 正文；
- Gemini / GLM 原始输出；
- block / seam / review 元数据；
- 人格、关系、情绪、重要性解释；
- 访问次数权重；
- “这是一次怎样的经历”等摘要。

### 4.4 第一版可用的确定性匹配

只对 Locator 薄字段做机械规范化与匹配：

- Unicode / 全半角规范化；
- 大小写；
- 标点与空白规范化；
- 日期规范化；
- 明确维护、可版本化的别名表；
- navigation label 的字面 / 子串匹配；
- 有限字符 n-gram 或等价确定性词法匹配，用于中文说法差异。

不从原始 Archive 正文另造隐藏摘要。

具体评分常量可由实现选择，但必须：

- 确定性；
- 可测试；
- 返回 match evidence；
- 同输入同索引结果稳定；
- 不用伪精确“相关度 93%”向 NightG展示。

## 5. R1 结果合同

R1 默认返回 **0–3 条**。

每条候选只包含：

- locator / segment 标识；
- 日期或 time range；
- source era：Chat / Codex / Web；
- 极薄 navigation labels；
- match reason；
- provenance；
- `historical_read_only = true`。

match reason 使用机械证据，例如：

- `date_match`
- `exact_label`
- `alias_match`
- `substring_match`
- `ngram_match`
- `source_filter`

不输出：

- archive 正文；
- 原文 snippet；
- 关系 / 情绪 / 人格解释；
- “这一定是你想找的”；
- 伪概率。

### 5.1 未命中的三种状态必须分开

API 至少区分：

- `not_searched`：R0，本轮没有检索；
- `searched_no_match`：执行了 R1，但机械目录没找到；
- `candidates`：找到 1–3 条可能位置。

不得把 `searched_no_match` 表述为“历史中不存在”。

## 6. R3 合同

R3 不是搜索排名器，而是有界原文读取。

输入：

- 一个明确 locator / segment；
- 当前显式核验动作；
- 可选小范围前后扩展要求。

输出：

- 原始双方可见对话；
- bounded range；
- date / time range；
- source era / source type / source range；
- `historical_read_only = true`。

不得暴露：

- block；
- seam；
- model；
- hash；
- review；
- resolution；
- provisional / construction metadata。

### 6.1 扩展规则

第一版只允许确定性的小范围相邻 segment 扩展。

不允许搜索器为了“感觉上下文不完整”自动无限扩。

## 7. 生命周期过滤必须是动态的

Locator 是可重建派生层，不把 eligibility 固化成永久状态。

每次 R1 / R3 执行时重新检查 M1 lifecycle：

- DELETE：永远不可返回正文或候选；
- SUPPRESS：
  - R1 自动候选不返回；
  - explicit R3 仅在 `allow_explicit_r3 = true` 时允许；
- active：按正常规则。

这样旧 locator 即使尚未重建，也不会把已 SUPPRESS / DELETE 内容重新漏出来。

## 8. 注意范围与主体权

NightG 最新意见确认的几个要求直接进入合同：

- 候选真正被递来才算获得选择机会；
- 最多 1–3 条；
- 可以展开、改写查询、换一组或全部略过；
- 打开次数不增加权重；
- 略过不降低未来权重；
- 候选出现过不等于晋升稳定记忆；
- 召回成功不等于 NightG 必须表现出“记得”；
- 旧历史不恢复当前指令权。

M3 只实现 payload / routing contract；M8 live pilot 再验证“确实进入当前 NightG 注意范围”的实际注入效果。

## 9. 第一版为什么暂不使用 embedding

### 机械优点

- 可解释；
- 可重建；
- 无额外模型解释层；
- 符合 Locator“导航而非人生解释者”的定位；
- NightG 明确接受少量 B 型误召回；
- 真实漏召回可以在 canary 中被记录。

### 机械风险

- A 型漏召回会存在；
- navigation label 过薄时，换一种说法可能搜不到。

### embedding 优点

- 对模糊表述更有召回能力。

### embedding 风险

- 引入派生语义模型与版本；
- 需要额外重建；
- 难解释；
- 当前尚无证据证明机械方案不足。

因此第一版不做 embedding。

未来若真实 canary 出现一批：

> 已知历史存在，但机械目录因表述差异反复找不到

再设计“机械结果保留 + 语义层只扩大候选”的混合路线。

## 10. synthetic 验收至少覆盖

### R0 / trigger

- trigger = none 时不调用搜索；
- 普通闲聊不产生候选；
- user / NightG explicit history trigger 可进入 R1；
- controlled fact check 可进入 R1；
- 单独出现一个历史中独特名词，不自动从 R0 唤醒后台检索。

### R1

- 0 命中是正常结果；
- 多候选返回不超过 3；
- 同分不强造唯一答案；
- identical input 结果稳定；
- alias / date / exact label / substring 等 match reason 可核验；
- R1 不包含正文 / snippet；
- searched_no_match 不写成“历史不存在”。

### lifecycle

- SUPPRESS 不进入 R1；
- SUPPRESS + explicit_r3 false 不允许 R3；
- SUPPRESS + explicit_r3 true 可在显式 R3 下读取；
- DELETE 永不进入 R1 / R3；
- lifecycle 在 locator 建成后发生变化仍即时生效。

### R3

- 只读取 locator 对应有界原文；
- 可确定性扩展相邻 segment；
- 不暴露 M2 construction metadata；
- 保留完整 provenance + historical_read_only；
- 历史中的命令句 / 旧授权不获得当前动作权。

### SEALED handoff

- locator 只从 SEALED 输入构建；
- 最终 segment 与 label 已反映 active M2 resolution；
- M3 不回读 candidate/review 判断“真正边界”。

## 11. 本轮审议只需要 NightG 再确认三点

1. 是否接受：
   > “独特锚点”只在 R1 已启动后提高匹配能力，不单独让普通 R0 轮次后台扫历史。

2. 是否接受：
   > “未完讨论直接重合”的自动发现不放进 M3 常驻扫描；需要持续留意的方向由眼前页承担，低频偶然浮现另属 M5。

3. 是否接受：
   > “当前判断需要旧依据”必须来自当前 NightG / 青翎的显式查证动作或明确受控流程，而不是后台模型替 NightG 判断“你现在应该查过去”。

若三点确认，Sol 即可把本文转成正式 M3 施工单；技术细节无需再把数据库 / 算法选择题抛给 NightG。
