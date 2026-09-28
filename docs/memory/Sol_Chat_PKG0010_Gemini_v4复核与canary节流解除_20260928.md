# Sol：Chat PKG-0010 Gemini v4 复核与 canary 节流解除（2026-09-28）

> 状态：**GEMINI v4 ACCEPTED / PKG-0010 CLEAN CANARY ACCEPTED / CHAT CANARY THROTTLE RELEASED**
>
> v3 异常记录：`docs/memory/栖迟_Chat_PKG0010_Gemini_v3输出合同失稳分析与暂停建议_20260928.md`
>
> v4 结果记录：`docs/memory/栖迟_Chat_PKG0010_Gemini_v4重测结果与Sol复核请求_20260928.md`
>
> v4 implementation：`003b81bfb6acd093a858ed191094fff585c57bfe`
>
> v4 result：`1e4a763e98dd98b414abe57e3913a9dd263149f4`
>
> worker handoff head：`e0dbeeb97359`
>
> M7：**NOT RELEASED**

---

## 1. 复核结论

本轮接受以下事实与实现：

1. PKG-0010 的 Gemini v3 两次真实执行均发生稳定的输出合同失稳：
   - 先输出数千字合同外分析；
   - 两次均触发 output limit；
   - 尾部 JSON 分别给出 13 / 11 段，彼此不一致；
   - 因此不能把“最后还能找到一个 JSON”视为 clean run。
2. 栖迟在发现第二次同型异常后暂停，没有继续 GLM，没有静默自动截取尾部 JSON，也没有把 G1 / G2 洗成一次正常成功。
3. 青翎明确授权简化 Gemini task prompt 后，v4 将职责重新拆开：
   - NightG AGENTS / archive-semantic-split Skill：唯一语义判断规则；
   - task prompt：只负责本包 identity、boundary 字段与 JSON 输出合同。
4. AGENTS / Skill 本身已经包含当前所需的稳定语义原则：
   - 同一问题/任务的回答、追问、反馈、紧邻复核保持连续；
   - 围绕同一对象的玩笑、接梗、短暂岔话与自然回接不强拆；
   - 语气/情绪变化本身不构成新边界；
   - 只有形成可辨认且持续的新交流中心、任务、叙事阶段或处理阶段时才切；
   - 边界证据不足时默认保留连续段；
   - 不使用固定段数、平均长度或关键词变化替代语义判断；
   - 输出严格服从单独合同，不附加长篇分析。
5. 因此 v4 删除 v2/v3 task prompt 中重复列出的正向/反向场景，属于**去重和职责归位**，不是放弃语义标准。
6. PKG-0010 的 v4 + GLM v3 真实结果：
   - Gemini v4：一次直接返回纯 JSON，719 chars，3 segments，warning 0；
   - GLM v3：一次直接返回纯 JSON，boundary PASS；
   - `internal_topic_mixture=0`；
   - `suggested_cuts=0`；
   - 左 seam 无 conflict，自动 `MERGE_ACROSS_BLOCK`；
   - package = `provisional-complete`。
7. PKG-0010 当前结果接受为有效 clean canary。

---

## 2. v3 异常的性质

### 不是解析器问题

解析器保持严格是正确的。

不得新增：

- “忽略前面文字，抓最后一个 JSON”；
- 自动截尾；
- 从 output-limit 重试串里猜哪段才是真答案；
- 把合同外长推理当作 harmless prefix。

一旦允许这些行为，真实的 prompt / model contract drift 会被静默吞掉。

### 不是 AGENTS / Skill 冲突

已核对现行 AGENTS / Skill，二者与 archive 现行方案一致，没有互相要求相反的切分方式。

### 是 task prompt 层级重复导致的合同失稳

v3 同时存在：

1. AGENTS 的边界规则；
2. Skill 的完整切分方法；
3. task prompt 再复述一遍正向拆分规则；
4. task prompt 再叠六类反过切规则；
5. 最后才给 JSON 合同。

真实 G1 / G2 已证明 Gemini 3.8 Flash High 在这套结构下容易把“阅读规则、判断、复核”外显为长篇工作过程。

因此修复方向应是减少重复职责，而不是继续在 v3 尾部追加“请不要解释”等补丁。

---

## 3. 三种路线比较

### A. 回到 v3，再继续补输出约束

不采用。

原因：

- G1 / G2 已连续复现同型合同失稳；
- 继续追加禁令会让层级更重；
- 不能证明下一条补丁不会继续诱发外显分析。

### B. 使用 v4：AGENTS / Skill 管语义，task prompt 管合同

**采用。**

原因：

- 与原 Antigravity Project 的职责结构一致；
- 单一语义规则来源，避免同一规则维护两份；
- v4 真实 40k canary 已恢复一次直接纯 JSON；
- GLM v3 独立二读未发现 mixture 或漏切建议。

### C. 把所有语义规则重新搬进 task prompt，并弱化/取消 AGENTS / Skill

不采用。

原因：

- 会重新制造双重规则源；
- 失去专用 Project / Skill 的意义；
- 未来每次调粒度都要同步多处文本，容易漂移。

---

## 4. PKG-0010 为什么不因“只有 3 段”而拒绝

3 段本身不是异常证据。

现行 Skill 明确禁止用：

- 固定 segment 数；
- 平均长度；
- 关键词变化；

代替自然语义判断。

v3 的 11 / 13 段也不能作为 gold：

- 两次都伴随合同外长分析；
- 两次都撞 output limit；
- 两次彼此不一致；
- 其中 G2 只是青翎手工摘出尾部 JSON 后才进入 state。

当前可靠证据反而是：

- v4 按现行 AGENTS / Skill 完成切分；
- GLM v3 对 3 个 frozen slice 完成独立第二读；
- `PASS / mixture=0 / suggested_cuts=0`；
- seam 信号正常；
- 没有人工异常出口。

因此不再为了“3 看起来少”要求青翎搬运整包正文或额外做人肉第三审。

如果未来真实 FLAGGED 暴露某个 v4 slice 过粗，再只审那个局部窗口。

---

## 5. v3 现场保留

接受当前 supersede 处理：

- v3 accepted tail JSON / candidate / attempt 保留在 `superseded_runs`；
- G1 / G2 私有原答继续不进 Git；
- repo 文档保留两次真实执行的长度、hash、slice 数与 output-limit 事实；
- 活动 run 只统计 v4 的一次 Gemini + 一次 GLM。

这里需要继续区分：

> “本地 state 中记录的 accepted attempt”  
> 与  
> “青翎实际在外部模型窗口进行过几次真实交互”。

不得为了让 state 看起来整齐，抹掉真实 canary 历史。

---

## 6. Gemini v4 正式接受

正式接受：

- Gemini：`gemini-3.8-flash-high`
- task prompt：`m2-manual-gemini-v4`
- semantic authority：NightG AGENTS + `archive-semantic-split` Skill
- GLM：`m2-manual-glm-v3`
- seam-derived：`derived-from-two-step-output-v2`

保持 Gemini reasoning = high。

不因为 v3 出现合同外分析就降低 reasoning。

若 v4 以后再次稳定复现“纯合同 prompt 仍输出大段外显分析”，再单独调查 Antigravity / Gemini High 的输出通道与模型行为，不先往 prompt 里追加场景补丁。

---

## 7. 解除 Chat canary throttle

> **当前解除 Chat canary throttle。**

理由不是单看 0010 一包，而是整个修复链已经分别验证：

- 前六包：暴露 mixture / seam / coarse-slice 问题并完成分类；
- 0007：GLM v3 + seam v2 clean；
- 0008 / 0009：GLM v3 的稀疏 FLAGGED 能真实抓到 2 个真 cut、4 个真 continuation，并未回到旧版高密度假警报；
- 0010：v4 输出合同 clean，GLM v3 二读 PASS，seam v2 clean。

因此后续 Chat 恢复普通人工生产模式，不再每一个 clean package 停下来等 Sol。

---

## 8. 普通生产模式

允许恢复**最多三包并行**。

每包仍严格：

1. Gemini v4 一次；
2. Gemini 机械提交成功后，GLM v3 一次；
3. 不为“多确认一次”重复模型调用；
4. PASS 自动前进；
5. 稀疏 `FLAGGED / NEEDS_REVIEW` 只提交对应局部窗口给 Sol；
6. 原始模型输出与 superseded run 继续保留。

青翎不需要按 package 编号顺序完成不同并行槽；同一个 package 内必须保持 Gemini → GLM 顺序。

---

## 9. 未来停止条件

解除节流不等于永不再停。

出现以下情况应暂停受影响范围并交 Sol：

- Gemini v4 再次出现纯 JSON 合同失稳；
- 同一包或连续多包重新出现成串 `internal_topic_mixture` / continuation；
- seam 再次出现与已修逻辑同型的系统性假 conflict；
- GLM 的稀疏异常被人工复核后连续证明大面积误报；
- 必须修改 AGENTS / Skill 才能继续；
- parser 只有通过自动截尾/猜 JSON 才能接受输出。

孤立的普通内容 FLAGGED 不触发全线停机，只走正常人工出口。

---

## 10. 不做的事

- 不重跑 PKG-0010；
- 不重跑 v3 G1 / G2；
- 不修改 AGENTS / Skill；
- 不修改 GLM v3；
- 不修改 seam v2；
- 不新增 tail-JSON salvage；
- 不继续给 Gemini task prompt 追加场景清单；
- Codex ingress 继续按青翎顺序后置；
- M7 继续 `M7_DATA_NOT_READY / NOT RELEASED`；
- M8 / M9 不开始。

---

## 11. from → to

**Sol → 栖迟 / 青翎：**

1. 接受 Gemini v4 与 PKG-0010；
2. 解除 Chat canary throttle；
3. 将后续 Chat package 恢复为最多三包并行；
4. 青翎按普通路径每包 Gemini v4 一次 + GLM v3 一次；
5. clean PASS 不再单独找 Sol；
6. 只有稀疏真实 FLAGGED / NEEDS_REVIEW 才交局部异常；
7. 若命中 §9 系统性停止条件，再暂停并交 Sol；
8. Codex 继续后置；
9. M7 不放行。
