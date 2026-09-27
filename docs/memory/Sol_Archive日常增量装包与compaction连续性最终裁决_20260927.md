# Sol：Archive 日常增量装包与 compaction 连续性最终裁决（2026-09-27）

> 状态：青翎确认后的长期稳态规则。
>
> 本文补充 `Sol_Archive持续增量与共同起点切换最终裁决_20260927.md`。共同起点 cutover 规则继续有效；本文件解决“长期日常新增如何装包、何时允许短包、40k/5k 是否为硬限制”。

## 1. 40k / 5k 的定位

约 40k CORE + 约 5k halo 是历史回填和正常批量处理时的效率目标，不是绝对字数门槛、最低字数门槛或不可突破的硬上限。

完整 message 边界、语义连续性、compaction / thread continuity 边界和正式 cutover 边界优先于机械凑字数。

## 2. 两种长期装包场景

### 2.1 历史回填 / backlog

对封闭历史或大规模旧历史 backlog，优先继续使用约 40k CORE + 两侧最多约 5k halo，以减少人工模型调用次数并提高切分效率。

### 2.2 稳态活跃来源

对持续增长的 Codex / Web 正式主线，package 由双触发产生：

1. 体量触发：未处理 live tail 接近约 40k CORE 时，可以形成正常 package；
2. 连续性触发：发生 compaction、手动换框 / thread rollover、正式 cutover 追平或其它会让当前自然上下文出现明确断层的事件时，当前未处理增量即使明显小于 40k，也允许形成 continuity package。

谁先发生就先触发，不为了凑满 40k 延迟 compaction 后需要补入长期记忆流水线的历史。

因此一天只有 8k、15k、20k 对话但当天发生 compaction 时，可以当天形成短包；若 3 到 5 天才 compaction，而中途累计已经接近 40k，则可以先由体量触发形成正常包，compaction 时再封剩余短尾。

## 3. halo 也是软目标

约 5k halo 是大包常用的边界上下文目标，不要求每个短包机械凑满。

稳态短包只使用机械可得、足以帮助边界判断的相邻上下文，最多约 5k；不能为了等待右侧 halo 而把 compaction continuity package 延迟数日。

如果当前 frontier 暂时没有右侧上下文，后续新 package 到来时可以利用新包的 left halo 完成跨 frontier seam 判断；不得因此重新处理旧 CORE 或改变旧消息身份。

## 4. compaction 是长期生产事件，不是测试事件

提取、增量同步和预处理是 NightG 长期运行的一部分，不只服务 M7。

每次 compaction / 明确 thread continuity 断层后，系统都应能够：

- 从上一 verified extracted / processed high-water 继续；
- 只形成本次新增 delta 对应的 package；
- 不重新提取或重新编号旧历史；
- 不重新调用模型处理已经完成的旧 CORE；
- 通过 seam / halo 与上一稳定历史连续连接；
- 更新 locator / index 等派生层时只处理受影响范围。

## 5. 与认知连续性的关系

本规则的目的不是让 Archive 每天机械归档，而是避免“上下文已经 compaction，但最近几天历史仍因未满 40k 而迟迟没有进入记忆生产线”的长期灰区。

因此不使用固定日历触发：没有 compaction、没有 thread 断层、live tail 又很小的时候，不要求为了“每天一包”强制调用模型。

真正的长期原则是：

> 体量够大时为效率成包；连续性即将断裂时为记忆连续性成包。

## 6. M7 / M8 / M9 / 稳态共用

M7 前的 backlog 追平、M8 pilot 激活、M9 production cutover 和以后任何版本迁移，都继续复用同一装包规则。

共同起点 cutover 时，最后不足 40k 的 delta 可以形成稳定短尾包；切换之后的新历史从下一 package 开始，旧短尾不回头重拼。

## 7. 对 M2 面板的最低要求

面板不需要重做核心切分算法，但必须能区分并支持：

- normal / backlog package；
- continuity short package；
- live tail；
- size-triggered release；
- continuity-triggered release；
- package 的 source high-water / processed-through identity。

界面不要求青翎手工输入字符阈值。触发类型和当前 live-tail 体量由程序显示即可。

## 8. 不做

- 不把 40k 变成固定最小值；
- 不把 40k 变成绝对最大值；
- 不要求 halo 永远恰好 5000；
- 不按自然日强制成包；
- 不因为短包而增加每包一次 Gemini + 一次 GLM 以外的普通人工模型调用；
- 不因新消息到来重跑旧包。