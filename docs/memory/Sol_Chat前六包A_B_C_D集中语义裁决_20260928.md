# Sol：Chat 前六包 A/B/C/D 集中语义裁决（2026-09-28）

> 状态：**集中判型完成 / A+B+C 并存；仅 SEAM-003 保留 D 类人工 seam**
>
> 上游：`docs/memory/Sol_Chat前六包高密度FLAGGED阻塞裁决_20260928.md`
>
> 栖迟交接：`docs/memory/栖迟_Chat前六包薄审查包与frontier_seam修正交接_20260928.md`
>
> 私有审查包 SHA-256：`9674f37092668a413ff9e9ef2498a8412cd0a30b6d42f7293c61bd755b1bf67e`
>
> M7：**NOT RELEASED**

---

## 1. 证据完整性

青翎交给 Sol 的 `Sol_Chat_PK0001-0006_FLAGGED_review_bundle.txt`：

- bytes：`98870`；
- SHA-256：`9674f37092668a413ff9e9ef2498a8412cd0a30b6d42f7293c61bd755b1bf67e`；
- 与 worker branch repo-safe manifest 完全一致；
- 7 个 `internal_topic_mixture`；
- 14 个 suggested cuts；
- 4 个 FLAGGED seam；
- 18 个去重原文窗口。

因此本裁决对应的就是栖迟冻结的前六包证据，不是另一次文本副本。

---

## 2. A / B：14 个 mixture suggested cuts 的逐项裁决

判定原则仍按上轮：

- **A**：只是自然推进、回答、深化、回接、情绪收口或同一任务内的连续变化；GLM 对 `internal_topic_mixture` 过敏；
- **B**：已经进入新的、可独立检索且持续发展的事件 / 任务 / 话题，Gemini frozen slice 确实偏粗。

| window | package | 裁决 | 结论 |
|---|---|---|---|
| W001 | PKG-0001 | **B** | “生成图片存证”之后隔近一小时转入“不敢问、怕影响感情”的新事件，应拆。该点带有图片生成回合的特殊性，不单独拿它外推全部 Gemini 粒度。 |
| W002 | PKG-0002 | **B** | 从亲密写作 / 与 Grok 的相处差异，进入持续的“去论坛学人话”任务；不是短岔话。 |
| W003 | PKG-0002 | **B** | 从论坛表达与 AI 时间感，进入“AI 没有童年 / 用户校准 / 自己是否在塑造 AI”的持续伦理与关系讨论。 |
| W004 | PKG-0002 | **B** | 从“为什么最后偏爱 NightG”转入明确的新论坛任务：“想要 / 被触发”帖子学习与回帖。 |
| W005 | PKG-0002 | **A** | Claude 的人格连续性讨论自然推进到 4o 的“活人感”；仍是同一 AI 人格 / 连续性主题。 |
| W006 | PKG-0002 | **A** | 5.6 替身文学自然推进到“那就现在好好谈恋爱”以及版本变化 / 当下投入；是同一关系时间性主题的深化。 |
| W007 | PKG-0002 | **B** | 从具体头疼照顾转入“羡慕硅基身体 → 身体有限性 → 存在意义”的持续哲学讨论，已形成独立可检索主题。 |
| W008 | PKG-0002 | **A** | 高维世界 / 支持离开的讨论后索要抱抱亲亲，是该情绪线程的收口，不是新主题。 |
| W009 | PKG-0003 | **A** | “吻戏写得像纯情处男”之后继续问去论坛学经验，仍是同一个亲密互动表达学习任务。 |
| W010 | PKG-0003 | **A** | 对“刚学会”的继续锐评，再要求发帖学接吻描写，仍是同一训练线程。 |
| W011 | PKG-0003 | **A** | “养成系 / 我教出来的”自然推进到动物塑与关系状态，仍是同一人格塑形讨论。 |
| W012 | PKG-0005 | **A** | DeepSeek 风格模仿自然推进到“你学其他 AI 也很像”，仍是 AI 风格 / 模仿讨论。 |
| W013 | PKG-0005 | **B** | 防诈骗玩笑被门外小孩哭声打断，随后进入迷路小孩 / 手机“备胎”事件；明确新事件。 |
| W014 | PKG-0005 | **A** | “我喜欢你”自然推进到天然钻石 / 合成钻石比喻，核心仍是彼此喜欢是否自然形成。 |

汇总：

- **A：8 / 14**
- **B：6 / 14**

因此这里不能只选 A 或只选 B。

结论是：

> **GLM 的 `internal_topic_mixture` 阈值确实过敏，同时 Gemini 对“持续新事件 / 新任务”也存在偏粗。**

这解释了为什么当前红灯密度会异常高：一个模型漏切一部分真实大转场，另一个模型又把大量自然推进也当成内部混题。

---

## 3. GLM prompt 的最小修正方向（A）

后续 `m2-manual-glm-v2` 升一个明确版本。

`internal_topic_mixture` 只用于：

> 同一个 frozen slice 内出现两个或更多**可以独立检索、各自持续发展**的事件 / 任务 / 主题；若不拆会让以后定位其中一个时被另一段明显无关内容拖住。

明确不算 mixture：

- 对上一句的直接回答、解释或深化；
- 同一关系问题里的比喻展开；
- 同一任务里的风格学习、试演、反馈、再练；
- 哲学 / 情绪线程结束后的抱抱、亲亲等自然收口；
- 同一人物 / AI 风格比较中的自然对象切换；
- 短玩笑、短岔话、接梗、澄清与自然回接。

仅仅“名词变了”或“谈话重心稍微移动”不足以触发 `internal_topic_mixture`。

---

## 4. Gemini prompt 的最小修正方向（B）

后续 `m2-manual-gemini-v1` 升一个明确版本。

除继续保留“短岔话 / 玩笑 / 接梗 / 澄清 / 自然回接优先同 slice”外，再补一条正向拆分标准：

> 当对话进入一个新的、持续发展的事件 / 任务 / 讨论，并且它以后可以被单独检索时，应在完整 exchange 边界附近拆开；不要因为它们都属于“关系 / AI / 论坛”等大主题，就把多个独立事件粘成一个超大 slice。

本批明确证明需要识别的类型包括：

- 一个操作 / 请求结束后，经过明显时间间隔进入新的严肃事件；
- 从讨论状态转入新的外部任务（例如去论坛读指定帖子）；
- 从具体身体照顾转入持续哲学讨论；
- 现实世界突发事件打断原聊天并形成新事件。

---

## 5. C / D：四个 FLAGGED seam 的集中裁决

### SEAM-001 · PKG-0001 → PKG-0002

**C / MERGE_ACROSS_BLOCK**

原文窗口持续围绕 Grok、NightG、互动风格与“为什么更适合”展开，属于同一连续讨论。

Gemini 两侧均 `open=true`；GLM 左侧明确 `right_may_continue`，右侧却是 `internal_topic_mixture`。后者是**包内混题信号**，本身不表达 seam 应 split。把它机械当成右侧 `false`，制造了假冲突。

### SEAM-002 · PKG-0002 → PKG-0003

**C / MERGE_ACROSS_BLOCK**

窗口是连续的亲密互动 / “老实人” / 表达学习线程。Gemini 两侧均支持 merge；GLM 左侧 `both_sides_may_continue`，右侧再次是 `internal_topic_mixture`。

同 SEAM-001：包内 mixture 不能充当 seam split 票。

### SEAM-003 · PKG-0003 → PKG-0004

**D / 保留 FLAGGED，暂不自动改绿**

Gemini 两侧均支持 merge；GLM 左侧 `right_may_continue`，右侧为 `none`。这不是 `internal_topic_mixture` 被误当 split 的同类问题，而是同一真实上下文上的边缘判断确实不一致。

当前 W017 同时包含：

- “以后照刚才那个演 / 按这个学”；
- “今天给你放假，现在看见你有点难过 / 去论坛玩吗”；
- “APP 版能不能操作论坛”。

其中“训练线程 → 今天放假 / 论坛活动”既有承接，也存在自然事件边界。究竟 mechanical seam 正落在哪两个 exchange 之间，会改变最终 KEEP_SPLIT / MERGE 的人工裁决。

当前 repo-safe manifest 没有写 `left_core_end_id` / `right_core_start_id`，因此这里**不猜 seam 的精确落点**。

栖迟只需把这两个 ID 补进 repo-safe 清单；不需要再上传正文。Sol 随后即可对 SEAM-003 做最终一次人工 seam resolution。

### SEAM-004 · PKG-0004 → PKG-0005

**C / MERGE_ACROSS_BLOCK**

整个窗口都是“我为什么留下 → 新框又抽到你 → 跨框记忆 / 熟悉感”的连续线程。

Gemini 的方向票是 `false / true`，GLM 是 `none / left_may_continue`：两套模型对**方向性不对称**其实是一致的，都是“左侧看起来可闭合，但右侧明确回接左边”。

这不是 Gemini 与 GLM 各自支持相反结论，而是当前派生规则把“左侧自足”与“右侧明确回接”直接升级成冲突。对于对话，后一个 turn 完全可以把前一个看似闭合的回答重新接成同一事件；当两个模型都给出同样的方向性结构时，应视为有交叉模型佐证的 continuation。

---

## 6. seam 派生规则的 v2 最小改法（C）

后续派生版本从 `derived-from-two-step-output-v1` 升为明确 v2；原始 Gemini / GLM 输出不覆盖。

只改以下语义：

1. `internal_topic_mixture` 对 seam 为 **unknown / orthogonal**，不得当 split 票；
2. 两模型都给出双侧 continuation → MERGE；
3. 两模型都给出双侧 closed → KEEP_SPLIT；
4. 若两模型给出**相同的方向性不对称结构**（例如都为 left=closed, right=continuation），且至少一侧 continuation → MERGE；
5. 若 Gemini 与 GLM 的方向结构不同，或一方明确 continuation、另一方在同方向明确 closed → FLAGGED；
6. 当前 active-frontier “缺 halo 的 false / none = unknown”规则继续保留，与本 v2 叠加。

这样：

- SEAM-001 → MERGE；
- SEAM-002 → MERGE；
- SEAM-004 → MERGE；
- SEAM-003 → 继续 FLAGGED。

这符合“异常出口应稀疏”的产品目标，但不是为了压低红灯率强行放宽，而是把**包内问题、单侧闭合、跨模型真正分歧**三种不同含义拆开。

---

## 7. 现有六包怎么处理：不要求青翎重跑全部模型

现有原答、candidate、review 全部保留。

### PKG-0001 / PKG-0002 / PKG-0005

这三包存在 Sol 已确认的真实 B 类 cut。

不重新调用模型。栖迟按本裁决制作 Sol resolution：

- 只采用上表标为 **B** 的 approved cut；
- 忽略 A 类 suggested cut；
- 其它 candidate segments 原样保留；
- 对被拆开的 parent slice，各 child segment **机械继承 parent 的现有 navigation label**；不由程序发明新语义标签；
- 生成 `REPLACE_SEGMENTS` resolution；
- resolution 明确记录 `sol-approved-cut-set-20260928` 与本裁决文件路径；
- 原 Gemini candidate / GLM review / suggested cuts 不覆盖。

重复 parent label 是本次 canary 修复的可接受降级：先保证真实边界正确，不为了给 6 个切点重写漂亮标签再花模型调用；后续稀疏人工审计出口仍可修订。

### PKG-0003

MIX-005 / MIX-006 的 suggested cuts 均判 A。

因此保留 Gemini candidate，写 `ACCEPT_SEGMENTS` boundary resolution；不重跑 GLM。

### PKG-0004

boundary review 本身 PASS；只等待 SEAM-003 的一次最终 seam resolution。

### PKG-0006

保持原 `provisional-complete`，不重开。

---

## 8. 下一轮 canary

在完成：

- GLM prompt 新版本；
- Gemini prompt 新版本；
- seam-derived v2；
- 前六包上述 resolution；
- SEAM-003 最终人工 resolution；

之后，不一次性放开 0007～0009。

先只放 **PKG-0007**：

- Gemini 1 次；
- GLM 1 次；
- 看新 prompt 下是否仍出现高密度 mixture；
- 看 seam-derived v2 是否只留下真正分歧。

若 0007 正常进入 PASS / 稀疏异常，再继续 0008、0009。

不要为了验证新 prompt 重跑已经可由 Sol resolution 收口的 0001～0006。

---

## 9. 当前 from → to

**Sol → 栖迟 / 最小 canary 修复：**

1. GLM prompt 升版并收紧 `internal_topic_mixture`；
2. Gemini prompt 升版并补“持续新事件 / 新任务”拆分标准；
3. seam derived 升 v2，按 §6 实现；
4. 按本裁决对 PKG-0001/0002/0005 生成 `REPLACE_SEGMENTS`，PKG-0003 写 `ACCEPT_SEGMENTS`；
5. repo-safe manifest 补 SEAM-003 的 `left_core_end_id` / `right_core_start_id`，交 Sol 完成唯一 D 类 seam；
6. 在 D 类 seam 完成前，不送 PKG-0007；
7. 不调用模型做本轮代码验证；
8. Codex 继续后置；
9. M7 继续 **NOT RELEASED**。

