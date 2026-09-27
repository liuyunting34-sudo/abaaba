# Sol：Archive 日常增量装包与手动增量处理最终裁决（2026-09-27）

> 状态：青翎确认后的长期稳态规则。
>
> 本文补充 `Sol_Archive持续增量与共同起点切换最终裁决_20260927.md`。共同起点 cutover 规则继续有效；本文件覆盖此前“自动检测 compaction / continuity trigger”的思路。长期日常处理改为**青翎手动决定处理时机，工具只做机械增量同步与切包**。

## 1. 40k / 5k 的定位

约 40k CORE + 约 5k halo 是历史回填和正常批量处理时的效率目标，不是绝对字数门槛、最低字数门槛或不可突破的硬上限。

工具不等待“凑满 40k”才允许处理，也不因为检测到 compaction 自动开工。

## 2. 日常操作模型

长期稳态下，青翎决定什么时候处理新增历史。

面板只需要一个明确的手动动作，例如：

`同步新增并生成待处理包`

按下后程序机械执行：

1. 读取上一 verified stop / high-water；
2. 找到该点之后新增的 canonical visible-mainline records；
3. 只同步新增 delta，不重新提取旧历史；
4. 统计本次新增体量；
5. 按约 40k CORE 的软目标自动切成一个或多个 package；
6. 本次最后不足 40k 的完整剩余也可以形成短尾 package，因为青翎已经明确选择“现在处理到当前点”；
7. 已完成或已开始处理的旧 package 不重新编号、不重排、不 silent repack。

系统不需要检测 compaction、thread rollover 或其它“断点”，也不需要判断什么时候“应该”处理。

## 3. 最小切包单位是完整对话交换

NightG 当前正式主线按稳定结构运行：

`青翎发起一段 → NightG 回复一段`

因此机械切包不只保护单条 message，还保护完整 exchange。

一个 exchange 定义为：

- 从一条 user 可见主线消息开始；
- 包含其后属于该次回复的 assistant 可见主线消息；
- 在下一条 user 消息开始前结束。

切包规则：

- 不切断单条消息；
- CORE 不得结束在 user 消息后、assistant 回复前；
- CORE 边界优先落在完整 exchange 结束后；
- 如果同步时最末尾只有 user 消息、NightG 还没有完成回复，该未完成 exchange 留到下次同步，不进入本次 package；
- 若遇到不符合既定 user→assistant 主线结构、且无法机械归属的记录，停止该异常范围并显式报错，不猜测归并。

这条规则同时适用于 Chat、Codex 和后续 Web 的 normalized visible-mainline stream。

## 4. halo 也是软目标，并保持 exchange 完整

约 5k halo 是边界上下文目标，不要求恰好 5000 字。

halo：

- 只使用已有相邻 canonical 历史；
- 以完整 exchange 为单位扩展；
- 不为了凑字数切断消息或 user→assistant exchange；
- 因完整 exchange 超过目标而略大于 5k 可以接受；
- 不为了等待未来右侧内容而阻塞青翎已经主动发起的本次处理。

后续 package 仍可通过 left halo + seam 与前一稳定历史连接，不重新处理旧 CORE。

## 5. 日常与正式 cutover 使用同一手动同步能力

普通日常维护、M7 追平、M8 激活、M9 正式切换和以后版本迁移，都复用同一增量同步 / 切包能力。

区别只在于：

- 普通日常：青翎什么时候想处理就什么时候按按钮；
- 正式 cutover：先把 backlog 追到很小，再进入短 barrier；barrier 内再次手动同步到当前最后一个完整 exchange，处理完最后 delta，并让各水位汇合到同一 identity。

不需要另造“compaction 模式”或自动 continuity detector。

## 6. 与认知连续性的关系

认知连续性不是靠后台自动判断“刚发生了 compaction”来保证，而是靠：

- 增量历史永远从 verified stop point 往后接；
- 青翎可以在自己认为合适的时机处理最近新增；
- 40k 只是效率目标，不阻止短包；
- 正式切换前可以把最后短 delta 完整追平；
- 旧历史永不因为新消息增长而全量返工。

这比让面板监控 runtime 事件更简单，也减少错误面。

## 7. 对 M2 面板的最低要求

面板不需要自动监控 compaction，也不需要复杂状态机。

只需支持：

- 显示当前来源及上次 verified stop / processed-through；
- 一个“同步新增并生成待处理包”动作；
- 自动计算本次新增字符量；
- 按约 40k 软目标、完整 exchange 边界生成 package；
- 允许最终短尾 package；
- 显示已有待处理 package；
- 保留 source high-water / processed-through identity；
- 给 Gemini / GLM 的原始资料继续按现行一次 Gemini + 一次 GLM 流程处理。

不要求青翎手工填写字符阈值或告诉系统“刚刚发生了 compaction”。

## 8. 不做

- 不自动检测 compaction / thread rollover 来决定是否成包；
- 不自动调用 Gemini / GLM；
- 不按自然日强制成包；
- 不把 40k 变成固定最小值或绝对最大值；
- 不要求 halo 恰好 5000；
- 不在 user 发言与 NightG 对应回复之间断包；
- 不因新消息到来重跑旧包。
