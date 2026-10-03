# Sol：M7 pre-run M5 200-unit canary 复核与 full-run 前双门裁决（2026-10-03）

> 状态：**MECHANICAL CANARY PASS / SEMANTIC CANARY PENDING 17-ALLOW REVIEW / PACKET V2 DRY-RUN RELEASED / FULL MODEL RUN NOT RELEASED**

## 1. 当前事实

200-unit 真实 canary 的机械执行接受：

- 200/200 final decisions 完整；
- Chat 100 / Codex 100；
- mechanical EXCLUDE 56；
- modeled 144；
- 13/13 primary packets complete；
- missing / duplicate / unknown = 0 / 0 / 0；
- Gemini primary ALLOW = 17；
- Grok CONFIRM_ALLOW = 8；
- Grok REJECT_ALLOW = 9；
- final ALLOW = 8；
- full non-model tests = 218/218 PASS。

因此可以确认：real adapter、严格输出合同、ALLOW-only second review、保守 merge 机制能够工作。

但本轮不把整个 canary 直接标为 semantic PASS。

理由：17 个 primary ALLOW 中有 9 个被 Grok 打回，占比过半；其中 8 个集中在 private_or_not_surfaceable。这个信号可能来自 Gemini primary 过宽，也可能来自 Grok 对 private 的口径过严。仓库当前只有计数，没有最小正文证据，因此 Sol 不猜。

当前状态拆分为：

- M5_REAL_CANARY_MECHANICAL = PASS
- M5_REAL_CANARY_SEMANTIC = PENDING_SOL_ALLOW_REVIEW
- M7_PRE_RUN_M5_READY = false

## 2. 先做最小私有语义复审包，不重跑模型

栖迟从现有本机 canary state 机械导出 17 个 Gemini primary ALLOW units 的最小私有复审包。

每个目标只包含：

- review_unit_id
- logical source id
- center message + 当前 bounded neighbors
- selectable primary/context ranges 对应的原文
- Gemini 已选择的 primary/context
- Gemini ALLOW
- Grok CONFIRM_ALLOW 或 REJECT_ALLOW + gate
- packet id / frozen execution identity

不要包含其它 127 个 modeled EXCLUDE，也不要导出整包 Archive。

17 个全部给 Sol，而不是只给 9 个 disagreement。原因：需要同时确认 Grok 放过的 8 个是否真适合作为偶然浮现候选，并判断 9 个 reject 到底是哪一边口径偏了。

私有正文留本机 / 对话附件面；仓库只写：

- private bundle filename
- bytes
- SHA-256
- target count = 17
- confirm count = 8
- reject count = 9
- no-repo-body=true

本步骤模型调用 = 0。

## 3. packing 问题裁决：允许 packet-local 正文去重

接受栖迟建议 1，但必须做成可逆的数据合同，不是随意压缩。

新增 test-only input schema，例如：

m5-real-classifier-input-v2

结构原则：

### 3.1 message_table

同一 packet 内每个 message_id 的正文只出现一次。

message_table 至少保存：

- message_id
- role
- text
- visible_multimodal_text

如模型判断确实需要 source_time，可放消息级或 unit 级，但不得重复正文。

### 3.2 range_table

每个现有 range_id 只保存引用：

- range_id
- message_id
- field

当前 M7 test-only primary/context 都是 enumerator 已生成的完整 field range，所以不要再把同一 field 文本复制进 range 对象。

### 3.3 units

每个 unit 只引用：

- review_unit_id
- center_message_id
- neighbor_message_ids
- selectable_primary_range_ids
- selectable_context_range_ids
- 必要的 role / source_time 元数据

不得删掉任何原先模型实际可见的 center / neighbor 语义信息。

## 4. v2 必须先证明与 v1 语义等价

实现 comparison-only expansion validator：

expand(v2_packet) -> canonical model-unit representation

对同一 units，展开结果必须逐项等于当前 v1 modelUnit() 语义视图：

- center
- neighbors
- selectable primary field text
- selectable context field text
- range identity
- role / source time。

不等 => FAIL。

packet v2 只是去除重复传输，不改变 review unit、allowed range、prompt 权限或 final decision schema。

现有 200-unit canary 结果继续保留为 v1 evidence，不追溯改写。

## 5. 容量不直接拍一个大数字，先做 no-model full dry-run

当前 30k / 45k 的确过小，但不能因为模型上下文大就直接把整库塞成巨包。

新增双限制：

1. serialized codepoint ceiling；
2. max modeled units per packet。

max modeled units 固定先取 200。

理由：输出端每 unit 仍必须有一条 decision；即使输入足够大，也要限制一次回答需要完整覆盖的 decision 数量，避免长输出漏项。

对当前 full 23,767 units 先做纯机械 dry-run，不调用 Gemini/Grok，比较三档：

- Profile A：soft 120k / hard 160k / max 200 units
- Profile B：soft 200k / hard 260k / max 200 units
- Profile C：soft 300k / hard 400k / max 200 units

每档输出 repo-safe 统计：

- total units
- mechanical excludes
- modeled units
- primary packet count
- min / p50 / p95 / max packet codepoints
- min / p50 / p95 / max units per packet
- total serialized codepoints
- 相对 v1 的压缩比
- any single-unit hard-ceiling excludes。

不生成模型回答。

## 6. full run 容量选择规则

先选择满足以下条件的最小档位：

- primary packet count <= 120；
- max units <= 200；
- 没有因 packet schema 本身造成新的语义丢失；
- p95 packet size 与 hard ceiling 保留明显余量。

如果 A 满足，用 A；否则看 B；B 满足则用 B；否则看 C。

如果 C 仍 >120 primary packets，STOP 回 Sol，不自动继续抬 ceiling。

这里的 120 是人工订阅执行面的 test-only 上限，不是 production schema 常量。

## 7. 不允许的优化

不得为了减少 packet 数：

- 跨 unit 合并语义判断；
- 省略某些 modeled units；
- 让模型自由浏览整库；
- 把多个 center 合成一个“主题”；
- 把 neighbor 文本改成摘要；
- 用模型先挑“看起来有趣”的子集；
- 提高 max units 到无界；
- 删除 strict every-unit decision contract。

## 8. full run 仍未放行

在以下两件事完成前，full 23,767-unit model run 不得启动：

1. Sol 完成 17 primary-ALLOW 私有语义复审，并裁 primary/Grok 口径是否需要改；
2. packet v2 full dry-run 给出可执行规模，并通过等价 validator。

如果语义复审导致 prompt/gate 口径修改，则先用原 200 sample 做一个小的 v2 representation/prompt regression canary，再决定是否 full run；不得直接沿用旧 canary PASS 假设。

## 9. 当前不变

- core test store 已 ACCEPTED；
- foreground gate 已 ready；
- M5 natural test config 仍只是 test-only 草案；
- controlled delivery canary 未启动；
- M7 natural conversation 未启动；
- final cutover / branch point freeze / production import 未启动。

## 10. from → to

**Sol → 栖迟：保留现有 200-unit canary 全部结果，不重跑模型。现在只做两件 no-model 工作：导出 17 个 primary ALLOW 的最小私有复审包；实现可逆 message_table/range_table packet v2，并对 full 23,767 units 跑 A/B/C 三档 dry-run。完成后 STOP 交 Sol。full model run 仍未放行。**
