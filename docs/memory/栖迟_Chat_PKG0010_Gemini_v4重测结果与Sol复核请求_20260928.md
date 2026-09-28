# 栖迟：Chat PKG-0010 Gemini v4 重测结果与 Sol 复核请求（2026-09-28）

> 状态：**GEMINI_V4_CONTRACT_CLEAN / PKG-0010 PASS / WAITING SOL REVIEW BEFORE THROTTLE RELEASE**
>
> from → to：**栖迟 → Sol**
>
> M7：**NOT RELEASED**
>
> 本文件不含历史正文、模型原答、导航标签、实体或 anchor。

---

## 1. 为什么出现 v4

PKG-0010 的 Gemini v3 canary 在两个空白 Antigravity 窗口中均先输出数千字合同外分析并触发输出上限，随后才给出尾部 JSON：

| run | 总字符 | JSON 前合同外文字 | 尾部 slices | output-limit |
|---|---:|---:|---:|---|
| G1 | 6937 | 4438 | 13 | yes |
| G2 | 7351 | 5208 | 11 | yes |

旧证据与暂停判断见：

`docs/memory/栖迟_Chat_PKG0010_Gemini_v3输出合同失稳分析与暂停建议_20260928.md`

后续逐版对照确认：

- Chat v1 → v2 重清洗保持 6720 条消息、1369859 个正文字符、message identity、role、顺序与 timestamp provenance 不变；变化是附件合同、两个新增 file 引用、完整 exchange packing 与输入指纹；
- Gemini v1 已经与 NightG 的 AGENTS / Skill 重复规定 CORE、halo、完整覆盖、禁止机械切分、禁止摘要标签与自然回接；
- Gemini v2 又增加正向拆分场景；
- Gemini v3 再增加六类反过切场景；
- G1 / G2 表明这套叠加文本在 Gemini 3.8 Flash High 下不再稳定服从薄 JSON 输出合同。

青翎随后明确授权先简化指令并重测 PKG-0010。AGENTS 与 Skill 不改；Gemini task prompt 完整改写为 `m2-manual-gemini-v4`，只保留：

1. 读取本机资料路径；
2. 声明 AGENTS / `archive-semantic-split` Skill 是唯一语义判断规则；
3. 本包 identity、两个 boundary 字段与 slices 的薄合同；
4. 单一 JSON 或 `INVALID_INPUT` 输出形状。

v2 / v3 的正向拆分案例、反过切案例、机械方法禁令与禁止语义产物清单均不再在 task prompt 中重复。GLM v3 与 seam-derived v2 未修改。

实现提交：`003b81b fix(memory): simplify Gemini slicing contract`。

---

## 2. v3 现场如何保存

PKG-0010 先前由青翎手工摘取 G2 尾部纯 JSON 后进入本机 state；该 candidate 有 11 段，但不属于 clean canary。

v4 重测前使用正式 restart 路径 supersede 该 run：

- restart reason：`nightg-pkg0010-gemini-v4-simplified-contract-retest-20260928`；
- v3 prompt version、raw output、accepted JSON、attempt、11 段 candidate 与 projection 均保存在 `superseded_runs`；
- 当前 v4 没有覆盖 v3 证据；
- G1 / G2 私有原答继续只保存在青翎桌面，不进入 Git。

当前 PKG-0010 共有 2 个 superseded runs；活动 run 只计 v4 的一次 Gemini 与一次 GLM。

---

## 3. v4 + GLM v3 真实结果

### 3.1 固定身份

- package：`PKG-0010`
- input fingerprint：`3bc56b1ce4977c5194b383a1f73925af394ee019d9f279fbe2106b85121e3de6`
- block：`m2.block.eb79a87d3c8ef7d2e7f8717eed880a2c`
- Gemini prompt：`m2-manual-gemini-v4`
- GLM prompt：`m2-manual-glm-v3`
- seam derived：`derived-from-two-step-output-v2`

### 3.2 Gemini v4

- 空白 Antigravity 窗口；Gemini 3.8 Flash High；
- 一次直接返回；
- raw chars：`719`；
- 第一个字符 `{`，最后一个字符 `}`；
- 单一 JSON，可直接解析；
- Markdown / 解释 / 标题 / 原文摘录 / 重试说明：`0`；
- valid attempts：`1`；invalid attempts：`0`；warnings：`0`；
- candidate：`m2.revision.da5ff6d48aeca4936ff7dd62563f1933`；
- candidate segments：`3`；
- `left_boundary_open=true`；`right_boundary_open=true`；
- raw SHA-256：`e9ef26d238340eaa9ac6e4a9549ad9764b550e971059cc059c1752f88c2348aa`。

### 3.3 GLM v3

- 青翎按面板上传同一原始资料与 v4 Gemini 薄结果；
- 一次直接返回；
- raw chars：`1132`；
- 单一 JSON，可直接解析；
- valid attempts：`1`；invalid attempts：`0`；warnings：`0`；
- review：`m2.review.610863798c8cf8441815c05c6ca19a80`；
- boundary review：`PASS`；
- `internal_topic_mixture=0`；
- `suggested_cuts=0`；
- 包首第一段：`left_may_continue`；
- 包尾最后一段：`right_may_continue`；
- 以上两项仅为 package edge continuation，不构成包内 FLAGGED；
- navigation fingerprint：`17f3e875ced3ab2dd236c532060508b102a8c5cbcc2fa22015a9a15ebb653bd3`；
- raw SHA-256：`974324ffa9801b13490349799f7a8d19f677fbb39f5c0203a048699eb954a44c`。

### 3.4 seam 与完成状态

- 左 seam：`m2.seam.eca4b32595cca0a71a69fbd4ae77e094`；
- decision：`MERGE_ACROSS_BLOCK`；
- conflicts：`0`；
- PKG-0010：`provisional-complete`；
- boundary resolution：不需要；
- seam resolution：不需要。

---

## 4. 栖迟的工程判断

### 已确认

1. v4 在本次真实 40k 包上恢复了薄输出合同：Gemini 与 GLM 均一次直接返回纯 JSON。
2. v4 没有改 NightG AGENTS / Skill、GLM v3 或 seam-derived v2。
3. GLM 的独立第二读没有发现 v4 三段 candidate 的包内混题或遗漏切点建议。
4. seam-derived v2 对 PKG-0009 → 0010 得到无冲突 MERGE。
5. 后续 package 尚未做新模型调用。

### 仍需 Sol 判断

v4 是一次 clean canary，但 segment 数从异常 v3 G2 的 `11`（G1 为 `13`）降至 `3`。段数本身不能证明过粗或正确；v3 两次结果同时伴随合同外长文、输出上限与相互不一致，也不能当作可靠 gold。

当前对 v4 的正面语义证据是 GLM v3 `PASS / mixture=0 / suggested_cuts=0`。但由于 v4 改变了 Sol 上轮指定的 Gemini prompt version，并且粒度变化显著，栖迟不自行把一次 PASS 升格为长期 prompt 放行。

---

## 5. 请 Sol 复核

请只裁决以下事项：

1. 是否接受 `m2-manual-gemini-v4` 的职责拆分：AGENTS / Skill 唯一负责语义规则，task prompt 只负责本包身份与输出合同；
2. 是否接受 PKG-0010 当前 3 段 candidate + GLM PASS + seam MERGE 为有效 canary；
3. 是否据此解除 Chat canary throttle，允许后续包按 v4 / GLM v3 / seam v2 恢复普通三包并行；
4. 若认为三段仍需人工语义确认，请只指定需要查看的最小局部窗口或 v3-only boundary 清单，不要求青翎搬运整包正文；
5. 若 v4 仍需修改，请给出一份统一原则或完整替换文本，不继续在 task prompt 末尾追加场景补丁。

在 Sol 复核前：

- 不释放后续 Chat package；
- 不修改 v4；
- 不重跑 PKG-0010；
- 不重跑 GLM；
- 不把 v3 的 11 / 13 段自动写成 resolution；
- Codex ingress 继续后置；
- M7 不放行。
