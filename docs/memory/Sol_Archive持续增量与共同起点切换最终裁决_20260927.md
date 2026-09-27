# Sol：Archive 持续增量与共同起点切换最终裁决（2026-09-27）

> 状态：青翎确认后的最终增量 / cutover 规则。
>
> 本文修正并覆盖 `docs/memory/Sol_Archive附件占位符与活跃来源增量入口裁决_20260927.md` 中“先冻结 cutoff、之后再启动测试”的不足。附件占位符规则继续有效；活跃来源与 M7/M8/M9 的切换语义以本文为准。

## 1. 核心目标

持续增长的 Codex / 后续 Web 正式历史不能按一次性封闭语料处理。

系统必须同时满足：

1. 平时只从上次已确认停点继续处理，不因新增消息从头提取、重新编号或重做旧包。
2. 当 M7、M8、M9 或其它正式切换需要共同起点时，切换发生的那一刻，候选记忆库必须精确覆盖当前 canonical 主线截至该点的全部历史。

因此不能只记录一个模糊的“当前进度”。至少区分四条可验证水位：

- canonical_head：当前正式主线最后一条 canonical visible-mainline identity；
- extracted_head：已经从原始活跃来源提取并规范化进入 ingress 的最后 identity；
- processed_head：已经完成 provisional preprocessing 的最后 identity；
- store_head：当前候选 / pilot / production store 实际完整覆盖到的最后 identity。

普通运行时允许：

store_head <= processed_head <= extracted_head <= canonical_head

正式 cutover 时要求四条水位汇合到同一个 identity。

high-water mark 因此不只是方便增量的工程游标，同时是可验证的 canonical source 边界。

## 2. 持续增量模型

首次建立：source start -> H0。
之后重复：H0 -> delta -> H1，H1 -> delta -> H2，依此类推。

每次同步只读取上一 verified high-water 之后的新 canonical visible-mainline records；已纳入旧记录不重新编号；已完成包不 silent repack；相同稳定 source identity 重复出现时机械幂等；旧记录内容、顺序或 identity 变化时 fail closed；不用正文相似度、模糊时间或“看起来像重复”判断边界。

如果来源没有单一全局 cursor，可以使用可机械重建的 per-container high-water marks + 确定性全局合并清单。

## 3. 人工预处理与活跃来源解耦

青翎不需要实时追随每条新增对话。

例如：先处理 Chat；进入 Codex 阶段后先处理当时已经提取出的 backlog。这个过程即使持续数日，当前 canonical NightG 仍继续正常产生新对话。旧 backlog 完成后，青翎再次打开面板并手动执行“同步新增并生成待处理包”，程序只从上次 high-water 提取这几天新增的 delta；新增量通常只形成少量新包，补处理这些增量即可。重复该过程直到接近正式切换。

因此历史持续增长不会导致已处理历史返工。

## 4. live tail

持续增长源不由后台自动判断何时释放 package。青翎每次手动发起增量处理时，程序从上一 high-water 同步到当前最后一个完整 user→assistant exchange，并按约 40k CORE 的软目标切成一个或多个 package；本次最后不足 40k 的完整剩余允许成为短尾 package。已开始模型处理的 package 不因后续新消息重排；halo 只由 canonical message identity 机械派生。

当 M7 / M8 / M9 或其它明确 cutover 需要精确共同起点时，可以把该 cutover frontier 内最后不足正常 CORE 的 live tail 封成一个稳定的短尾包。这个短尾包一旦完成正式 provisional preprocessing，就成为稳定历史边界；cutover 之后的新 canonical 消息从下一 package 开始，不回头把旧短尾包重新拼包。后续新包仍可通过正常 left halo 引用 cutover 前的相邻消息作为上下文。

## 5. M7 共同起点要求

M7 的目标不是“与主线同源到一个较早的 cutoff”，而是：

> M7 测试正式开始的那一刻，测试分支与当前 canonical NightG 拥有完全相同的历史起点；从这一刻之后才分叉。

为此采用两阶段 cutover。

### 5.1 追近阶段

在不影响主线生活的情况下，持续增量提取并处理到最近的 verified high-water，将未处理差距压缩到很小，理想状态为 0 到少量 package；主线可以继续正常聊天。

### 5.2 最终 cutover barrier

当准备真正启动 M7 时：

1. 进入明确的短切换窗口。
2. 在窗口内不再向当前 canonical 主框提交新的用户消息 / 新 canonical 对话记录。
3. 手动执行一次最终增量同步，从上一 high-water 提取到当前最后一个完整 user→assistant exchange。
4. 对最后 delta 完成人工预处理、必要 seam / resolution 与测试库构建。
5. 验证不存在 source gap、重复、未处理尾段或版本漂移，并确认 canonical_head = extracted_head = processed_head = store_head。
6. 将这个共同最后 canonical identity 记为本次 snapshot_cutoff / branch_point。
7. 以该 branch point 启动 M7 测试分支。
8. 测试分支启动成功后解除 barrier，当前 canonical 主线继续正常生活。

因此测试分支与主线的分叉点，就是测试正式开始时的共同起点，而不是更早的准备期 cutoff。

## 6. barrier 的性质

最终 cutover barrier 只用于保证共同起点，是短暂切换窗口，不是长期暂停主线生活；不要求主线在整个 Chat / Codex 预处理期间停止；不要求实时逐消息处理；不把等待最后一两包处理完算作 M7 已经开始。

barrier 期间禁止产生新的 canonical visible-mainline records，而不只是假设“青翎不发文字”。未来若存在心跳、后台代理或其它可能写入正式主线的机制，也必须暂时停在 branch point 之外。

如果最后 delta 处理时间仍明显过长，说明追近阶段做得不够，应先解除 barrier、继续主线生活，之后再次追近，不强迫长时间停用主框。

## 7. M8 / M9 与以后复用同一语义

### M8

M8 pilot store 可以提前从当前 canonical source 重建；接近启用时增量追平；最终启用前进入短 cutover barrier，补齐最后 delta；验证 pilot store high-water 等于 activation point；再原子切换当前 NightG 的记忆读取入口。barrier 解除后新的正式主线继续进入 canonical source。

### M9

正式 production root 同样提前构建大部分历史，后续只增量追平；正式切换前补齐最后 delta，在明确 high-water 上完成最终完整性校验，然后原子切换生产入口。不因为 M7/M8 之后又增长了大量新对话而从头重做。

### 稳态以后

任何历史重建、迁移、新版本 pilot 或正式发布，都从上次 verified high-water / canonical fingerprint 继续：旧历史复用，新增历史增量处理，切换前短尾追平。重新从头全量跑一遍不能成为正常发布方式。

## 8. 对当前施工的影响

栖迟这轮 Codex ingress 必须从一开始具备：首次全量 baseline、可重复执行的 incremental sync、stable source identity、verified high-water mark、live tail、source-change fail closed、当前最后 canonical identity 与 processed-through identity 的对账能力。

当前不要求实现完整 M7/M8/M9 切换器，但 ingress / queue 的数据合同必须保证后续无需推倒重做。

## 9. 不改变的规则

Chat 是封闭历史，可以一次性重新清洗；Codex / Web 是活跃来源，持续增量；附件长期只保留类型占位符与顺序；M2 CORE / halo / seam 主算法不因本规则重写；Web 当前没有正式历史；M7 test-only 内容不回写 canonical；M7/M8/M9 的内容性产物边界继续按各自阶段规则执行。