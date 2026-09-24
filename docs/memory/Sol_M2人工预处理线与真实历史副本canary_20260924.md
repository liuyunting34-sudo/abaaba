# Sol：M2 人工预处理线与真实历史副本 canary 补充协调（2026-09-24）

> 状态：**补充并修正 M2 当前施工边界。**
>
> 本文是对 `docs/memory/Sol_M2正式施工单_20260924.md` 的后续明确化。与旧施工单冲突处，以本文为准。
>
> 当前结论：M2 继续施工，不进入 M3；现有 M2 代码与 synthetic 测试保留。新增“人工预处理面板 / provisional staging”最小路线，并允许使用**真实历史的隔离副本**做模型质量 canary，但测试结果不得写回 NightG 正式 memory data root、不得直接成为 SEALED 正式 archive。

## 1. 先修正一个边界理解

此前施工单把 M2 模型 canary 收得过窄，写成 synthetic-only。

现明确区分：

1. **正式 NightG 资料 / canonical data**
   - 不允许被测试流程改写、覆盖、污染；
   - 不允许把未经正式导入门的测试产物直接写回。

2. **真实历史的隔离副本**
   - 允许复制后用于 Gemini / GLM 切分与标签质量测试；
   - 允许进入独立的 provisional / staging 预处理区；
   - 不因此成为正式 NightG 记忆；
   - 不写回 canonical，不作为 runtime 召回来源。

3. **模型测试 / 预处理产物**
   - 只是 provisional candidate；
   - 必须保留来源范围、输入指纹、模型 / prompt / AGENTS / SKILL 版本、原始输出和验证状态；
   - 只有未来经过正式导入门后，才有资格进入正式 M2/M9 Archive 数据链。

因此，“真实历史副本用于隔离测试”不等于“提前写入正式记忆”。

## 2. 当前模型判断与停止点

### Gemini

栖迟已经完成短 synthetic canary，证明：

- Antigravity 桌面订阅路线可用；
- Gemini 3.8 Flash High 能按结构返回；
- 最小 split / seam parser 可接住。

但 8 条 synthetic 消息只能证明“调用路径与结构合同能跑”，**不能代表真实约 40k 长度时的语义切分质量**。

下一步不重复短 canary，而是：

- 使用此前已经在网页端验证过、对结果已有参照的约 40k **真实历史副本**；
- 在 Antigravity 的专用 Project 中测试；
- 使用专门的 AGENTS.md / Skill 约束 Archive 切分职责；
- 使用 Gemini 3.8 Flash High；
- 观察真实 40k 长度下的自然边界、跨段连续性和过度解释问题；
- 只做足够判断质量的一次回归，不扩大调用。

### GLM

今晚 GLM API 两次请求均被接受，但 `reasoning_effort=max` 下分别在 1200 / 4096 输出预算内没有产生可解析正文；第二次明确 `finish_reason=length`。

当前不继续用 API 反复试参数，也不立即把 extreme 降成 high。

下一步：

- 使用同一份约 40k 真实历史副本；
- 在 GLM 官方网页按此前已经证明质量较好的 extreme 路线手动测试；
- 先判断 GLM 5.3 当前模型行为是否仍符合“极薄标签 + 边界复核”的角色；
- API 成本 / 输出预算问题与模型质量问题分开处理。

如果官网 extreme 仍然质量稳定，则今晚 API 失败优先视为调用参数 / 输出预算 / 成本路线问题，而不是直接推翻 GLM 角色。

## 3. 为什么现在增加人工预处理线

当前有约 300 万字以上的原始历史需要未来切分和贴标签。

如果最终最可靠的模型工作方式仍需要人工网页 / 桌面操作，则不能等到 M9 才开始全部处理，否则会在后期一次性形成巨大人工工作量。

因此从 M2 开始建立一条：

> **真实历史副本 → 人工模型处理 → provisional staging**

的并行预处理线。

这条线提前完成劳动，但**不提前完成正式导入**。

M9 仍负责规格冻结、最终兼容检查和正式 backfill / import；它不必承担“从零开始手工处理 300 万字”的全部劳动。

## 4. 预处理面板：产品形态

实现一个独立的本地小面板 / 本地网页。

不是：

- Obsidian 插件；
- 长期后台 daemon；
- computer use 长时间代操；
- 需要青翎运行命令行的工具。

青翎可以直接在面板中：

1. 获取当前资料包；
2. 复制 / 下载要交给 Gemini 的材料；
3. 把 Gemini 返回结果直接粘进面板；
4. 由程序检查 Gemini 结果；
5. 获取对应 GLM 材料；
6. 把 GLM 返回结果直接粘进面板；
7. 由程序检查 GLM / seam / range；
8. 全部通过后，程序自动把该包标记为 provisional-complete。

青翎不需要：

- 手动编辑 manifest；
- 自己找上次截止点；
- 自己判断有没有漏 message；
- 自己维护完成状态；
- 在 Obsidian 里管理一百个任务状态；
- 用 computer use 与栖迟抢鼠标。

Obsidian 以后可以读取 / 导出结果，但不是人工预处理线的操作主界面。

## 5. 一个包是一个完整工作单元

默认采用：

> **一包开始后连续处理到 provisional-complete。**

顺序：

```text
Gemini split
  ↓
Gemini seam candidate（适用时）
  ↓
GLM labels / boundary review
  ↓
GLM seam review（适用时）
  ↓
program validators
  ↓
人工裁决（仅 FLAGGED / NEEDS_REVIEW）
  ↓
provisional-complete
```

允许少量并行，以利用 Gemini 快、GLM 慢但支持多任务的特点。

建议默认在途上限：**3 包**。

例如：

- PKG-0017：等待 GLM；
- PKG-0018：等待 GLM；
- PKG-0019：Gemini 已通过，准备送 GLM；
- PKG-0020：暂不放出。

完成一个，面板再放出下一包。

不允许无限堆积几十个“只做了 Gemini、以后再想”的半成品。

## 6. 打包器与队列

打包必须由程序完成，不由青翎手工切 300 万字。

初始规则：

- 约 40k body chars CORE；
- 完整 message 边界；
- 两侧约 5k halo；
- 稳定 package ID，例如 `PKG-0001`；
- 稳定 canonical / source message IDs；
- source range；
- 原始输入指纹；
- packing version。

进度不能只记录“字符位置”或“日期”。

必须记录：

- 已确认进入队列 / provisional 的稳定 message ID / source range；
- 源输入指纹；
- 当前尾段状态。

当新增历史不足形成完整新包时，保留为“待积累尾段”，下次扫描时继续拼接。

## 7. 面板不是后台常驻服务

默认工作方式：

- 平时不开；
- 青翎觉得又积累了一批，手动打开；
- 点击“扫描新增记录”；
- 程序只检查上次稳定进度之后的新增资料；
- 根据当前规则生成少量下一包。

后续规则稳定后，可提供：

- “生成下一包”；
- “生成接下来 3 包”；
- “生成全部待处理包”。

默认不一次性制造约 100 个待办包。

## 8. 预处理 staging

面板处理完成的结果进入独立 provisional staging。

每包至少保存：

- package ID；
- source object / message IDs / source range；
- 输入指纹；
- packing version；
- Gemini route / visible model；
- Gemini AGENTS / Skill / prompt version；
- Gemini 原始输出；
- GLM route / model / mode；
- GLM prompt version；
- GLM 原始输出；
- parser / validator 结果；
- seam 状态；
- 人工裁决记录（若有）；
- provisional 状态；
- 时间信息。

provisional staging 必须：

- 与正式 memory data root 可机器区分；
- 不被 NightG runtime 读取；
- 不生成正式 locator；
- 不获得 SEALED 正式身份；
- 可以重做、废弃或在规格变更后重新验证。

## 9. 正式进入记忆系统的路径

“模型处理完成”不等于“进入正式记忆系统”。

未来正式导入门至少重新核对：

1. 原始 message IDs / range 仍然对应同一 canonical 内容；
2. 输入指纹匹配；
3. packing / schema / prompt / model 版本仍受支持；
4. Gemini / GLM 输出完整；
5. mechanical validators 通过；
6. 所有 FLAGGED / NEEDS_REVIEW 已有正式人工裁决；
7. seam 最终结果已确定；
8. 当前 M2/M9 正式规格允许导入。

通过后才把 provisional 结果转换 / 复用为正式 candidate / review / seam / SEALED archive。

失败的包回到明确的“需重做 / 需迁移”状态，不硬写入正式数据。

## 10. 人工裁决出口必须存在

现有 M2 代码能够让 `FLAGGED` / `NEEDS_REVIEW` 停住，但正式流水线还必须有“停住之后怎么办”的出口。

M2 接下来补最小裁决路径：

- 保留原始 Gemini / GLM 判断；
- Sol / 人工明确选择最终 `KEEP_SPLIT` 或 `MERGE_ACROSS_BLOCK`；
- 裁决形成独立、可追溯的 resolution artifact / revision；
- 不覆盖模型原始输出；
- SEALED 门只有在 resolution 成立后才允许继续。

块内边界 FLAGGED 同样必须有可追溯处理出口，不能只能无限重跑模型。

面板可把需要裁决的包标记为“待 Sol 裁决”，但青翎不负责做技术边界判断。

## 11. Halo 修正

现有代码中：

- Gemini split 已使用 halo；
- GLM block review 目前主要看到 CORE；
- seam review 目前固定只取左右各 3 条 message。

这不足以完整表达现行方案里“约 5k halo 供边界判断”的原意。

M2 应最小修正：

- GLM boundary review 获得相关 halo / 边界上下文；
- seam review 的上下文从实际 halo 规则派生，不硬编码“左右各 3 条”作为唯一边界；
- 仍保持有限上下文，不需要把两个完整 40k CORE 都重复塞给模型。

## 12. 下一步施工顺序

### 第一步：做预处理面板最小版

只做到可跑工作流，不做视觉打磨。

必须有：

- 扫描 / 选择输入副本；
- 稳定 ID / range / fingerprint；
- 40k + halo 打包；
- package queue；
- 当前包显示；
- Gemini 输入材料；
- Gemini 输出直接粘贴；
- Gemini validator；
- GLM 输入材料；
- GLM 输出直接粘贴；
- GLM / seam validator；
- FLAGGED / NEEDS_REVIEW 状态；
- provisional staging；
- 最多约 3 个在途包；
- 新增扫描游标 / 尾段积累。

### 第二步：旧 40k 真实历史副本回归

目的不是批量生产，而是比较：

- 当初网页端 Gemini / GLM 的已知表现；
- 当前 Antigravity Project + AGENTS / Skill 的 Gemini 3.8 Flash High；
- 当前 GLM 官网 extreme。

确认模型质量与约束方式。

### 第三步：2–3 个新的真实历史包

使用面板自动生成。

青翎真实体验：

- 拿包；
- 上传；
- 等回答；
- 粘回答；
- 少量并行；
- 连续完成一包。

观察：

- 是否需要手工整理文件；
- 是否容易贴错；
- 是否会忘状态；
- validator 的错误提示是否看得懂；
- 3 包并行是否舒服；
- GLM 耗时是否可接受。

### 第四步：再决定批量生成策略

只有前 3 步成立后，才允许：

- 批量生成剩余 queue；
- 让青翎平时空闲逐包推进；
- 后续新增历史按“扫描新增记录”增量加入。

不要现在一次性生成全部约 100 包。

## 13. Computer Use

当前不把 computer use 作为长期人工预处理生产路线。

原因：

- 会与青翎抢鼠标 / 键盘；
- 青翎的日常工作依赖同一台电脑；
- 300 万字处理不是一两天可以完成；
- 长时间占用桌面会让记忆系统工程反过来干扰日常生活。

当前人工模型路线由青翎本人按空闲时间操作网页 / Antigravity；程序只负责生成任务包、接收粘贴结果、验证、记录进度和 staging。

未来如果找到真正后台化、不抢交互设备的自动路线，可以再评估替换，不要求现在解决。

## 14. 栖迟当前分支处理

`qichi/m2-archive-pipeline-20260924` 已有工作保留，不推倒重做。

已接受继续复用的部分：

- mechanical packing；
- candidate revision；
- seam artifact；
- validators；
- operation / checkpoint / idempotency；
- Antigravity 手动 exchange 方向；
- GLM adapter；
- synthetic tests；
- 今晚 Gemini / GLM canary 证据。

暂不继续：

- 反复烧 GLM API token；
- 为了今晚过 canary 随意降低 GLM 模型角色；
- computer use 自动代操大规模网页任务；
- 全量生成 300 万字资料包；
- 正式写回 NightG memory data root；
- M3。

栖迟下一步先按本文做最小预处理面板、人工裁决出口、halo 上下文修正，并准备旧 40k 回归流程。完成后写回证据，等待 Sol / 青翎共同看实际体验，再决定批量队列。
