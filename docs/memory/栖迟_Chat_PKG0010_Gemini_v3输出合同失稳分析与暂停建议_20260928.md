# 栖迟：Chat PKG-0010 Gemini v3 输出合同失稳分析与暂停建议（2026-09-28）

> 状态：**GEMINI v3 CANARY NOT CLEAN / PAUSE BEFORE GLM / WAITING SOL RULING**
>
> from → to：**栖迟 → Sol**
>
> 上游：`docs/memory/Sol_Chat_PKG0008_0009稀疏FLAGGED裁决与Gemini_v3最小修正_20260928.md`
>
> PKG-0010：**不得继续 GLM，当前 candidate 只冻结为异常现场**
>
> M7：**NOT RELEASED**

---

## 1. 青翎报告与本机证据

青翎在两个空白 Gemini 窗口分别执行同一 PKG-0010 指令，得到 `G1.txt`、`G2.txt`。两份回复都没有直接遵守单 JSON 输出合同，而是先输出大量逐段分析、标题化概念、复核自问与原文摘录，触发 Antigravity 的输出长度上限后，才在重试尾部给出 JSON。

机械事实：

| sample | total chars | JSON 前合同外文字 | 尾部 JSON | slices | output-limit error | SHA-256 |
|---|---:|---:|---|---:|---|---|
| G1 | 6937 | 4438 | valid | 13 | yes | `8ce9856400a261582dba45a58439f849e6bcce5e33d4d058dc304e8a5f2c87de` |
| G2 | 7351 | 5208 | valid | 11 | yes | `51b73188271a5a88050c50222e64e65059a5fc23829e4b08b2f8b67ef14c0d1f` |

私有样本只在青翎桌面，不进 Git：

- `C:\Users\86130\Desktop\G1.txt`
- `C:\Users\86130\Desktop\G2.txt`

两次尾部 JSON 均覆盖 CORE 且可通过机械格式校验，但 13 段与 11 段存在实质差异，因此不能把“最终总有一段 JSON”视为稳定输出。

---

## 2. 当前 PKG-0010 状态

青翎把 G2 尾部的纯 JSON 单独复制进面板后，机械门已接受它：

- input fingerprint：`3bc56b1ce4977c5194b383a1f73925af394ee019d9f279fbe2106b85121e3de6`
- block：`m2.block.eb79a87d3c8ef7d2e7f8717eed880a2c`
- candidate：`m2.revision.f8bb21abd8af70c4cf2a4bdfd236e115`
- candidate segments：11
- accepted JSON fingerprint：`ecf021508157b547fbf6a3fc5e3cb02a2835afcee97a63ec9c2cbc9c133eb2e7`
- stored raw chars：2143
- state stage：`glm_review`
- stored attempts：1 valid / 0 invalid

G2 的尾部 JSON 与已存 accepted JSON 完全相同。面板只记录了青翎手动摘出的纯 JSON，因此本地 state 没有保存 G1、G2 前部的合同外长文，也没有把两次真实 Gemini 交互反映为两个 attempts。

这意味着 state 在机械上有效，但本轮 canary 的真实执行事实不是“Gemini v3 一次直接按合同返回”。当前 candidate 不应继续送 GLM，也不应作为 clean canary 证据。

---

## 3. 是否存在规则冲突

### 结论：未发现语义冲突

已逐份核对：

- `E:\11223344\AGENTS.md`
- `E:\11223344\.agents\skills\archive-semantic-split\SKILL.md`
- `src/memory/m2-manual-files.mjs` 中 `manualGeminiInstruction`

三处一致要求：

- 只做 CORE 自然语义切分；
- halo 只判断首尾；
- 不输出标题、摘要、标签、人物或关系分析；
- 只按当前合同交付结果；
- 输出前检查完整覆盖、顺序与唯一归属。

G1 / G2 中的 `Title/Concept`、逐段解释、原文长摘与 `Wait!` 式复盘同时违反 AGENTS、Skill 和当前合同，不是因为三者给出了相反要求。

### 存在重复与结构问题

当前 task prompt 约 2895 bytes，原始资料约 151387 bytes。task prompt 重新复述了 AGENTS / Skill 已有的大量语义规则；v3 又在 v2 后追加一整段反过切条件。单看字数不算极端，但信息层次已经形成：

1. AGENTS 定义权限、判断与输出纪律；
2. Skill 再完整定义切分方法与交付前复核；
3. task prompt 第三次描述切分标准；
4. v3 在正向拆分规则后继续追加多类不拆条件；
5. 输出 JSON 的硬约束位于全部语义说明之后。

这会鼓励模型把“通读、判断、复核”外显成一篇分析过程，最后才尝试满足 JSON 合同。G1 / G2 已证明单纯在旧 prompt 末尾继续增加一句禁止解释，不足以解决问题。

---

## 4. 工程判断

1. **保持解析器严格。** 不接受任意长前缀后最后一个 JSON，也不自动替青翎截取尾部 JSON。否则会把输出截断、重试拼接、合同外推理和两次结果差异静默吞掉。
2. **停止补丁式追加。** 下一版应完整重写 task prompt，使其只承担当前包身份、输出合同和少量相对 Skill 的增量边界规则。
3. **AGENTS / Skill 暂不修改。** 两份规则本身一致，且 NightG 版本此前已通过试用；本轮没有证据要求改它们。
4. **PKG-0010 暂停在 GLM 前。** 不提交 GLM，不把 G2 的 11 段 candidate 当成 clean canary。
5. **当前 v3 canary 已消耗两次真实 Gemini 交互。** 后续若重做，必须明确 supersede 当前 run，并把 G1 / G2 作为异常证据，不得记成“原 canary 一次成功”。

---

## 5. 建议的 v4 重写方向

建议将 task prompt 整体替换为以下结构，不在 v3 文本上继续追加：

```text
你负责本包 Archive 自然语义切分。读取本消息末尾给出的本机资料文件，并遵守项目 AGENTS.md 与 archive-semantic-split Skill；两者定义语义判断，本指令只定义本包范围和输出合同。

回复硬合同：只提交一个 JSON 对象；第一个字符必须是 {，最后一个字符必须是 }，总回复不超过 12000 字符。不得输出 Markdown、分析过程、逐条复盘、计数过程、标题、摘要、原文摘录、解释、重试说明或 JSON 之外的任何文字。

只切 CORE；halo 只判断 left_boundary_open / right_boundary_open，不进入 slices。CORE 每条 message 必须按原顺序完整且只覆盖一次。只有新的交流中心在局部语境中形成相对独立、持续的发展轨迹并可单独检索时才拆。

以下直接承接不拆：同一讨论转成当前行为的反馈、练习或实践；玩笑、比喻、暧昧 setup 的直接兑现或升级；抽象原则后紧接明确例子；只有语气、亲密或角色扮演强度变化；未发展为独立讨论的短暂情绪收口；理解后段明显依赖前段 setup、claim、joke 或 instruction。

无法确认输入、身份或完整覆盖时，只返回：{"status":"INVALID_INPUT","reason":"不超过80字的机械原因"}

正常输出严格使用：
{"sample_id":"...","package_id":"...","block_id":"...","left_boundary_open":true,"right_boundary_open":false,"slices":[{"start":"...","end":"..."}]}
```

实际生成时仍应把本包真实 identity 与 CORE 首尾 ID 写入示例，且在末尾附资料绝对路径。建议版本号为 `m2-manual-gemini-v4`。

这份重写保留 Sol v3 的反过切语义，不改变 GLM v3 或 seam v2；主要变化是把输出合同提前、删除与 AGENTS / Skill 的重复复述、禁止外显分析，并设置足够容纳纯 JSON 的输出上限。

---

## 6. 请求 Sol 裁决

请裁决：

1. 是否同意把 PKG-0010 当前 G2 candidate 标记为异常执行产物并 supersede；
2. 是否同意按 §5 完整重写为 Gemini v4，而不是继续修补 v3；
3. v4 后是否允许 PKG-0010 重新做一次单包 canary；
4. 是否继续保持 `gemini_reasoning = high`；若 v4 仍外显长推理，再单独判断 Antigravity High 的输出通道问题；
5. GLM v3 与 seam v2 是否继续保持不变。

在裁决前：

- 不提交 PKG-0010 GLM；
- 不继续后续 Chat package；
- 不自动截取或接受 G1 / G2 的尾部 JSON；
- 不修改 AGENTS.md / Skill；
- Codex ingress 继续后置；
- M7 不放行。
