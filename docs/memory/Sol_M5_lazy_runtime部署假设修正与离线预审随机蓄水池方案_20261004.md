# Sol：M5 lazy runtime gate 部署假设修正与离线预审随机蓄水池方案（2026-10-04）

> 状态：**SUPERSEDES RUNTIME LAZY-GATE PORTION OF 377c123 / FULL-HISTORY CLASSIFICATION STILL PAUSED / RECOMMEND OFFLINE PRE-REVIEWED RANDOM RESERVOIR / IMPLEMENTATION NOT YET RELEASED**

## 1. 青翎指出的关键部署事实

上一份开源横向调研建议的 `sample first → opportunity-time Gemini gate → Grok gate → deliver` 在算法上成立，但它隐含了一个当前并不存在的部署前提：

> Gemini / Grok 必须能在 NightG 每次对话生成前被 runtime 无人值守、低延迟、可靠地自动调用。

当前实际模型入口是：

- Gemini 运行在 Antigravity 人工/桌面工作流；
- Grok 当前使用其 CLI / 独立审查工作流；
- 尚未建立并验收“NightG runtime 可以在每个 turn 前自动调用 Gemini/Grok”的 production inference service。

因此不能把这两个模型放进 steady-state pre-response hot path。

这也与现行长期生产规则一致：只要仍采用人工网页/桌面模型路线，程序内部派生结构不得增加日常人工操作次数。

## 2. 同时撤回 semantic timing classifier 的外部模型假设

此前 M5 real 施工单里提出的：

`mechanical timing gate → bounded semantic timing classifier`

如果 semantic classifier 仍依赖 Antigravity Gemini / 手动 Grok，同样不具备 runtime 自动化条件。

因此：

- Gemini/Grok 不进入每轮 M5 timing hot path；
- 不建立“用户发消息后先人工审时机再让 NightG 回答”的流程；
- M5 steady-state 必须在没有青翎临场操作的情况下完成。

semantic timing 的最终自动实现需另行裁决：机械保守 gate、主模型可用 sidecar、或未来真正自动 API/local model 均可比较，但当前不假装已经解决。

## 3. 横向比较后的可行路线

### A. classify-all-first

流程：全历史离线 Gemini/Grok 审核 → materialized safe pool → runtime 纯自动随机抽。

优点：

- runtime 最干净；
- 不需要对话前外部模型；
- 每个可投项提前知道安全状态。

缺点：

- 23,767 units 初次全量语义审查过重；
- 历史继续增长后还需要持续维护完整 semantic pool；
- 与 M5 每周约 1 次的低频价值不成比例。

### B. runtime lazy sample-then-gate

流程：每次机会现场抽 K → Gemini/Grok gate → deliver。

优点：模型成本只和实际机会有关。

缺点：当前 Antigravity/Grok 部署形态不支持无人值守 hot path。

**当前不可用。**

### C. pure mechanical random

流程：只做机械过滤 → runtime 随机抽。

优点：最自动、最便宜。

缺点：原始 Archive 中旧指令、旧偏好、健康/冲突/上下文依赖无法可靠只靠机械规则排除。

**风险过高。**

### D. offline pre-reviewed random reservoir

流程：

1. 从完整 mechanical universe 随机抽一个有限 reservoir；
2. 在明确的维护/测试窗口中，使用 Gemini + Grok 批量审这个 reservoir；
3. 得到一个有限的 pre-reviewed safe reservoir；
4. runtime 只从已审 safe reservoir 自动随机抽取；
5. reservoir 低于阈值时，再由人工维护流程补充，而不是每个 turn 调模型。

优点：

- steady-state runtime 完全不需要 Antigravity/Grok；
- 不需要先审 23,767 全历史；
- 仍保持随机性，而不是 relevance / importance 排序；
- Gemini/Grok 的人工模型调用被集中在低频维护窗口；
- 已有 packet-v2、双 reviewer、prompt calibration 全可复用。

缺点：

- 某些历史单元可能很久都没进入 reservoir；
- 需要定义 reservoir 的公平抽样与补充策略；
- runtime semantic safe universe 只是历史的随机子集，不是全量。

**Sol 当前推荐 D。**

## 4. 推荐结构：mechanical universe + reviewed reservoir

### mechanical universe

完整 SEALED Archive 仍机械枚举所有 M5 review units。

只保存低成本可重建事实：

- source/range identity；
- month/time bucket；
- SUPPRESS/DELETE/stale；
- size bounds；
- cooldown/delivery state。

### review reservoir

在非 runtime 的维护动作中，从 mechanical universe 做无内容偏好的随机抽样。

抽样必须匹配最终 M5 的概率设计，不能按：

- importance；
- sweetness；
- relationship value；
- engagement；
- relevance。

可使用按 month bucket 分层的 deterministic random / reservoir sampling，具体参数等 200-sample prompt calibration 后再定。

### safe reservoir

只有经过：

- Gemini primary eligibility；
- Grok ALLOW-only second review；

的 final ALLOW 才进入 runtime safe reservoir。

runtime 不再调用 Gemini/Grok。

## 5. reservoir 不设“一次建完所有历史”的目标

M5 没有最低配额。

因此 reservoir 目标应该按“能支持多长时间的低频自然运行”定义，而不是按“覆盖多少历史”定义。

举例：

- 平均约每周 1 次时，26 个一次性安全候选已覆盖约半年机会；
- 52 个约等于一年机会；
- 实际还存在 DEFER、miss、cooldown，因此无需追求数千 safe candidates。

这里的 26/52 只是量级说明，不是当前固定 quota。

真实目标数要等 v4/v3 200-sample regression 得到可信 eligible rate 后再决定。

## 6. reservoir refresh

不绑到每次新增 Archive 同步，也不增加日常人工操作。

建议只在以下情况之一触发显式维护：

- unused safe reservoir 低于阈值；
- 青翎主动选择刷新；
- M5 prompt/config 版本升级导致旧 semantic cache/reservoir stale；
- 大量新历史加入后，想让新时期进入随机池。

refresh 时程序自动准备随机 sample packets；人工模型交互集中进行。

## 7. 现有 200-sample regression 仍必须做

即使改为 reservoir，Gemini/Grok 仍是离线门卫，所以：

- primary prompt v4；
- second prompt v3；
- 同一 deterministic 200 sample semantic regression；

仍然有直接价值。

它的目的不再是证明可以 full-classify 23,767 units，而是：

> 证明“离线 reservoir 审核器”能把 old-instruction / private / intimacy 等 gate 判对。

## 8. packet-v2 与 token capacity 的地位变化

packet-v2 保留。

但未来只需要为 bounded reservoir maintenance 选择安全 packet size，不再需要解决“如何高效吞掉 23,767 全历史”的极限吞吐问题。

此前 Gemini/Grok token gate 仍可作为维护包的安全上限参考，但 full-history 70k/95k/120k capacity campaign 不再是 M7 前置条件。

## 9. 尚未解决：runtime timing gate

reservoir 解决的是 eligibility 模型自动化问题，不自动解决 timing。

steady-state timing 仍必须纯自动。

下一轮应单独横向比较：

A. 纯机械 conservative timing gate；
B. 由 NightG 主模型产生可机器读取的前一轮/当前状态 sidecar；
C. 真正可自动调用的 local/API small classifier；
D. 其它不会增加人工操作的方案。

在 timing 自动路径未定前，不宣布 M7_PRE_RUN_M5_READY。

## 10. 当前施工状态

- full-history semantic classification：PAUSED；
- runtime Gemini/Grok lazy gate：WITHDRAWN；
- packet-v2：保留；
- 17-target Sol 复审结果：保留；
- primary v4 / second v3 calibration：保留；
- same-200 regression：仍需执行；
- full-history capacity probe：不再作为当前前置；
- reservoir 参数：待 regression 后决定；
- runtime timing：待单独裁决。

## 11. from → to

**Sol → 栖迟：上一份 `377c123` 中“每次 opportunity 现场调用 Gemini/Grok”的 runtime lazy gate 撤回。当前推荐改为 offline pre-reviewed random reservoir：从全量 SEALED mechanical universe 随机抽有限样本，在低频维护窗口用 Gemini+Grok 批量审核，runtime 只从 final-ALLOW safe reservoir 自动抽，不调用外部模型。现有 200-sample v4/v3 regression 继续保留；full 23,767 classification 与 full-history capacity 优化继续暂停。runtime timing gate 另行设计，当前不要实现。**
