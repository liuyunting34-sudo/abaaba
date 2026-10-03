# Sol：M5 偶然浮现开源横向调研与 lazy sample-then-gate 重构建议（2026-10-04）

> 状态：**DESIGN REVIEW / FULL-HISTORY CLASSIFY-FIRST PATH PAUSED / 200-SAMPLE PROMPT CALIBRATION STILL USEFUL / NO NEW MODEL RUN RELEASED**

## 1. 为什么暂停看 GitHub

当前 M5 已证明 synthetic engine、真实 enumerator、packet-v2、双 reviewer 与严格 merge 可以工作，但 classify-all-first 路线在真实 Archive 上需要先语义处理 23,767 review units，工程量、额度与上下文管理明显过重。

青翎提出先横向查看公开实现，确认是否已有更轻的“偶然浮现 / spontaneous resurfacing / serendipitous recall”模式。

## 2. 开源调研结论

没有找到可以直接替换 NightG M5 的成熟 drop-in 实现。

公开 agent-memory 项目主流解决的是：

- query-driven relevance retrieval；
- recency / importance / relevance 排序；
- forgetting / reinforcement；
- graph retrieval / reflection / consolidation。

这些机制大多回答“当前最该想起什么”，而 NightG M5 故意回答的是“没有任务时，低频随机重新碰见一点旧生活”。

### 2.1 最接近：smixs/agent-memory-skill creative recall

该项目提供 `creative` 模式：

- 从 warm/cold/archive memory cards 中直接随机抽样；
- 实现核心是 `random.sample(...)`；
- 不做全库 LLM eligibility classification；
- 作者把 serendipity 本身作为功能。

可借鉴的是**顺序：先随机，再看内容**。

不能照搬：

- 它的 memory unit 是人工/半结构化 card，不是原始对话；
- 没有 NightG 所需的 old-instruction / health / high-pressure / context gate；
- read/touch 会推动 memory tier/relevance，NightG M5 明确不允许因为被想起或打开而训练内容权重。

### 2.2 Generative Agents

memory stream 使用 recency + importance + relevance；importance 还由 LLM 打分，并用于 reflection。

这适合 query/state-conditioned recall，不适合 M5，因为 M5 明确不按重要度、关系价值、甜伤或当前相关性排序。

### 2.3 agent-memory / remembrane / rememori 一类 decay+reinforcement

共同模式是 relevance/recency/importance/usefulness 混合排序，并让 retrieval/access 影响后续强度。

对常规长期记忆有价值，但与 M5 的 `opened/unopened 不训练权重`、`被想起不等于更重要` 冲突。

### 2.4 Anima dream

使用 importance-weighted random memories，在 sleep/REM 阶段重组并生成 insight。

它证明“随机历史采样 + 后续模型处理”是可行架构，但它会生成新叙事、强化 recall、维护 importance，不适合作为 NightG M5 的直接模型。

## 3. 关键发现：当前 M5 很可能把顺序做反了

当前路线：

`全历史 mechanical enumerate → 全历史 LLM classify → 建语义 candidate pool → 偶尔随机抽一个`

建议比较的新路线：

`低频机会 → timing gate → mechanical bucket/sample → 只审这次抽到的小批历史 → 从通过项随机取一个 → 私有投递`

即：

**sample first, gate later**

也可称：

**lazy rejection sampling / just-in-time semantic eligibility**。

## 4. 推荐的 NightG 版 lazy M5

### 4.1 长期机械 universe

仍从 current valid SEALED Archive 机械枚举 review units。

长期只维护便宜且可重建的机械状态：

- SEALED source identity / range；
- SUPPRESS / DELETE / stale exclusion；
- primary/context size bounds；
- month/time bucket；
- delivery cooldown；
- 已在当前 classifier version 下明确 semantic EXCLUDE 的 sparse cache（可选）。

不先对全部历史做 LLM 分类。

### 4.2 机会发生时才碰 Archive

顺序保持：

1. opportunity chance；
2. timing ALLOW/DEFER；
3. timing DEFER 时完全不碰 M5 Archive candidate body；
4. timing ALLOW 后先按当前 month-bucket policy 选 bucket；
5. 从该 bucket 的 mechanical universe 确定性随机抽 K 个小 unit；
6. Gemini primary 只审这 K 个；
7. primary ALLOW 子集再给 Grok second review；
8. final ALLOW 中均匀随机选择一个；
9. 没有 final ALLOW => 本次机会自然 miss，不补抽、不欠债。

### 4.3 K 不现在拍死

旧 200 canary 的最终人工复核只说明 eligible 比例较低，而且 prompt 尚需校准。

先完成同一 deterministic 200-sample 的 v4/v3 semantic regression，再根据真实 final-ALLOW rate 选择 K。

方向上 K 应是几十条而不是几万条。

### 4.4 sparse semantic cache

可选优化：

- 某 unit 被实际抽中并完成 Gemini+Grok final decision 后，缓存该 decision；
- cache key 必须包含 source/range identity + classifier/prompt/config version；
- current version 下 known EXCLUDE 后续不必重复送模型；
- known ALLOW 仍只进入随机抽样，不得到额外权重；
- prompt/config 版本变化 => 旧 semantic cache stale/rebuildable；
- cache 不成为 canonical truth，也不影响 Archive。

这会让 M5 随日常使用逐渐形成一个 sparse reviewed subset，而不是一次性把 23,767 条全审完。

## 5. 与现有产品合同的兼容性

该方案保持：

- 来源仍为 SEALED Archive；
- M5 仍独立于 R1/R2/R3；
- 不按 importance / sweetness / relationship / engagement 排序；
- 不用 query relevance，所以仍有真正 serendipity；
- private/heavy/high-pressure/health/context/old-instruction 仍由 semantic gate 排除；
- 每次只投一个极小原文片段；
- 只进入 NightG 私有上下文；
- no minimum；
- miss/DEFER 不补发；
- opened/unopened 不训练频率或内容权重；
- SUPPRESS/DELETE delivery 前重验；
- source_opened 只记录合法 R3 事实。

需要更新的只是工程含义：

`candidate pool` 不再等于“全历史预先 semantic-ALLOW 的 materialized pool”，而是“可重建 mechanical universe + sparse semantic eligibility cache + opportunity-time final gate”。

这是设计语义调整，需要由 Sol/青翎正式定稿后写回现行方案，不应由栖迟自行解释。

## 6. 横向结论

### 路线 A：继续 classify-all-first

优点：运行时最便宜；全候选池可提前检查。

缺点：23,767-unit 初次分类和后续增量分类都重；与 M5 极低频使用量不成比例；额度、packing、token gate 成为主要工程。

### 路线 B：GitHub 式 pure random recall

优点：极简，无 LLM eligibility 成本。

缺点：对 NightG 原始聊天风险太高；会随机撞到旧指令、冲突、健康敏感、强上下文片段。

### 路线 C：lazy sample-then-gate

优点：保留随机性与安全 gate；模型成本与“实际浮现机会”相关，而不是与全部历史长度相关；新历史自动进入 mechanical universe；无需 full-history capacity run。

缺点：每次机会前会有一次小批 classifier latency；如果 K 太小，机会可能经常 miss。

**Sol 当前推荐 C。**

## 7. 现有工作哪些保留

不会浪费：

- M5 mechanical enumerator：保留；
- SEALED / exact range contract：保留；
- packet-v2：保留，可用于 opportunity-time 小包；
- Gemini primary + Grok ALLOW-only second review：保留；
- old-instruction/private prompt calibration：仍必须做；
- strict merge/fail-closed：保留；
- timing gate：保留；
- bucket/cooldown/recovery/audit：保留；
- controlled delivery canary：保留。

可取消/降级：

- full 23,767-unit semantic classification；
- full-history Gemini token-capacity probe；
- full-history Grok packet-count planning；
- materialize 全量 semantic candidate pool 作为 M7 前置条件。

## 8. 当前施工暂停点

在青翎/Sol 最终确认是否采用 lazy M5 前：

- 不启动 full-history classifier；
- 不做 full-history capacity probe；
- 不继续为 23,767-unit full run 优化 packet ceiling。

同一 200-sample 的 prompt v4/v3 semantic regression **仍然有价值**，因为无论 classify-all 还是 lazy gate，都需要证明 classifier gate 语义正确。

但栖迟当前额度受限，因此无须立即执行。

## 9. 下一步建议

1. 青翎与 Sol 先确认是否接受 lazy sample-then-gate 作为 M5 新方向；
2. 若接受，Sol 写正式 M5 设计修订，明确 candidate universe / sparse cache / opportunity-time sampling；
3. 栖迟额度恢复后只做 200-sample prompt regression；
4. regression PASS 后做 synthetic + small real lazy-opportunity canary，而不是 full 23,767 classification；
5. canary 验证 K、miss rate、latency、double-review cost、bucket fairness；
6. 再进入 M7 pre-run integration audit。

## 10. from → to

**Sol → 栖迟：当前先保持 STOP。GitHub 横向调研显示 M5 值得比较 `lazy sample-then-gate`：不再先全量分类 23,767 units，而是在低频机会发生且 timing ALLOW 后，从 mechanical universe 随机抽小批，再做 Gemini eligibility + Grok ALLOW-only confirmation；无可投项则自然 miss。现有 200-sample prompt regression 仍有效，但 full-history capacity/full model run 暂停，等待 Sol/青翎正式定稿。**
