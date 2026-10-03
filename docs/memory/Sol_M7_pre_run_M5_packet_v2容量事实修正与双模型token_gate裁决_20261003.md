# Sol：M7 pre-run M5 packet-v2 容量事实修正与双模型独立 token gate 裁决（2026-10-03）

> 状态：**PACKET V2 DESIGN RETAINED / CODEPOINT PROFILE SELECTION WITHDRAWN / GEMINI+GROK TOKEN GATES REQUIRED / LIMITED CAPACITY PROBE RELEASED / FULL RUN NOT RELEASED**

## 1. 新事实

青翎补充确认当前实际人工入口的上下文行为：

- Gemini 总上下文标称 1M，但约 200k tokens 时会触发压缩；
- Grok 总上下文 256k，约使用到 85% 时会触发压缩，即约 218k tokens。

同时，栖迟已在本机完成但尚未推送的 local commit `dedf57a` 中得到：

- packet v2 已实现；
- A：120k/160k codepoints → 208 primary packets；
- B：200k/260k codepoints → 125 primary packets；
- C：300k/400k codepoints → 86 primary packets；
- v2 相比 v1 serialized codepoints 约减少 39%；
- v2 packet expand 后与 v1 semantic view 等价；
- 17 项 primary-ALLOW 私有复审包已生成；
- 220/220 tests PASS。

注意：`dedf57a` 当前尚未推送，因此 Sol 此刻接受的是路线与青翎/栖迟报告的机械事实，不冒充已完成源码验收。代码推送后仍需按正常流程复核。

## 2. 裁决 1：保留 packet v2 与 17 项复审包

### packet v2

保留。

`message_table + range_table + unit refs` 的去重方向与 M5 合同兼容，只要后续源码复核确认：

- expand(v2) 与 v1 model-unit semantic view 逐项相等；
- 不丢 center / neighbor 正文；
- 不改变 selectable range 身份；
- 不改变 every-unit decision contract；
- 不把正文改成摘要；
- 不扩大模型 browse 权。

A/B/C dry-run 的 codepoint 统计也保留，但只作为：

> v2 的 serialized-size / packet-count 工程 evidence。

不再作为模型上下文安全性的直接判据。

### 17 项私有复审包

保留。

它仍是当前 semantic canary 的必要证据。Sol 需要独立复核 17 个 Gemini primary ALLOW，判断 Gemini 与 Grok 在 `private_or_not_surfaceable` 上到底是哪一侧口径需要收紧/修正。

在这 17 项复审完成前，不放行 full primary run。

## 3. 撤回旧 Profile C 选择逻辑

此前：

> 在 A/B/C 中选择 primary packet count ≤120 的最小档。

该规则撤回。

原因：packet size 单位是 codepoints，而实际压缩门按 tokens；JSON 包含大量英文键、UUID、结构字符，不能假设固定 codepoint→token 比率。

Profile C 的 300k codepoints 不能再被视为安全候选；B 也不能仅凭 200k codepoints 判安全。

## 4. 容量预算必须按“完整请求”而不是资料文件

每个模型的 admission budget 必须包含：

- AGENTS / Skill；
- 当前任务指令与输出合同；
- packet JSON；
- packet identity /必要固定前缀；
- 其它该人工入口确实会进入同一上下文的可见固定材料；
- 为模型输出预留的空间；
- 对无法精确观察的平台/system overhead 保留安全余量。

不得只统计资料文件 codepoints。

优先使用 provider/native token count 或实际 usage telemetry。

若当前人工入口不提供 native token count：

- 可以使用本地 tokenizer/估算器作为 admission estimate；
- 估算器必须版本化；
- 必须带 uncertainty margin；
- 不能把某个通用 tokenizer 的结果冒充 Gemini/Grok 精确 token 数。

## 5. 裁决 2：Gemini primary 初始安全容量标准

已知约 200k tokens 会开始压缩。

M7 test-only 初始 hard safety policy：

- **full request pre-output estimate ≤ 120k tokens**；
- **额外预留至少 30k tokens 输出空间**；
- 保持现有 **max 200 modeled units / packet**；
- 两个门任一先到即换包。

也就是说，本轮不把 200k 当可用上限；先把 primary request 控制在大约压缩点的 60% 左右，并留下明显的输出与估算误差空间。

如果后续 provider-native telemetry 证明 120k request 在真实入口下非常保守，也不在 M7 pre-run 阶段继续追求把包顶到 200k 附近。M7 的目标是可执行和稳定，不是最大化单包吞吐。

## 6. 裁决 3：Grok second review 使用独立更保守的容量门

Grok 不复用 Gemini primary packet。

它只对 primary ALLOW candidates **重新打包**，并使用独立 packet schema / packet id / fingerprint。

初始 M7 test-only safety policy：

- **full request pre-output estimate ≤ 100k tokens**；
- **预留至少 20k tokens 输出空间**；
- **max 80 ALLOW candidates / packet**；
- 任一门先到即换包。

理由：

- Grok 约 218k tokens 才触发压缩，但 second review 本来就是小子集；
- 没有必要为了少几次调用把 second reviewer 推近压缩区；
- second output 虽短，也必须保证 every-candidate decision 完整。

second-review packet 可跨多个 Gemini primary packets 重组，但每个 candidate 必须保持原 frozen review_unit_id、bounded unit、selected primary/context identities 与 primary execution provenance。

## 7. token estimate 的 fail-safe 口径

若没有 provider-native count：

本轮先实现 `m5-token-budget-estimate-v1` 或等价版本化估算层。

要求：

- 对显式请求的所有组成部分一起估算；
- 不只估 packet body；
- 记录 estimator name/version；
- 估算结果额外乘安全系数（建议至少 1.20）；
- packing 依据使用加过 margin 的值。

如果栖迟已有更可靠、能离线重复的 provider-specific estimator，可以使用，但必须在 repo-safe manifest 中写明来源与限制。

## 8. 裁决 4：先做少量真实容量 probe，再重新算 full-run 调用量

**是。先 probe，不直接 full run。**

### 8.1 Gemini primary probe

在 17 项 semantic review 完成、且若 prompt 无需改动的前提下，从 full population 机械选择代表性真实 units，构造 3 个 v2 primary capacity packets：

- 约 70k estimated request tokens；
- 约 95k；
- 约 120k；

仍遵守 max 200 units。

三包都使用正式 M7 test-only primary prompt/contract。

通过标准：

- 全部 unit 恰好一个 decision；
- 无漏项/重复/unknown；
- 无明显前文遗忘、指令丢失、输出截断或被入口压缩成摘要的迹象；
- JSON 合同稳定；
- 120k 档若出现压缩/不完整，则退到最高 clean 档作为新的 hard request cap。

如果 70k/95k 已出现不稳定，立即 STOP，不继续向上探。

### 8.2 Grok second-review probe

不要求复用 Gemini packet。

优先使用：

- 当前 17 个真实 primary ALLOW；
- 加上 Gemini capacity probe 中新增的真实 primary ALLOW。

先按独立 second-review packer 做真实小批 probe。

如果真实 ALLOW 数量仍不足以接近 100k request cap，不为了“凑满上下文”复制私人正文或伪造大量 real candidates。

此时接受较小真实 probe + 机械 dry-run 作为当前 M7 pre-run evidence；Grok 因本身 ALLOW 子集稀疏，不必为了逼近压缩阈值制造人工压力测试。

## 9. 调用次数重新计算顺序

不要再用 codepoint Profile A/B/C 直接推调用数。

顺序改为：

1. Sol 完成 17 项 semantic review；
2. v2 implementation 推送并完成源码复核；
3. 用 token-budget estimator 对 full primary population dry-run；
4. 做 3 档 Gemini real capacity probe；
5. 冻结 M7 test-only Gemini request cap；
6. 重新 dry-run，得到 **exact primary packet count**；
7. full primary 只有在 Sol 再放行后才执行；
8. primary decisions 产出后，把全部 ALLOW 用 Grok 独立 gate 重打包；
9. 得到 **exact Grok packet count**；
10. second review 执行；
11. 才建立 final review sets / candidate pool。

因此 Grok 调用量不再从 Gemini packet 数线性外推。

## 10. 当前禁止

- 不按 Profile C 直接开 full run；
- 不把 B/C codepoint ceiling 转写成 token ceiling；
- 不让 Grok 继承 Gemini packet 容量；
- 不为了测试上限复制私人正文；
- 不在 token gate 未闭合前执行 23,767-unit full model run；
- 不启动 controlled delivery canary；
- 不启动 M7 natural conversation / final cutover / branch point freeze / production import。

## 11. 当前下一步

栖迟：

1. 推送 `dedf57a` 或后续等价提交；
2. 提交 v2 expansion-equivalence + A/B/C dry-run repo-safe evidence；
3. 提交 17-target private bundle 的 repo-safe bytes/SHA manifest；
4. STOP 给 Sol。

Sol：

1. 先审 17 项语义；
2. 再审 packet-v2 implementation；
3. 若两者通过，放行 Gemini 70k/95k/120k limited real capacity probe。

## 12. from → to

**Sol → 栖迟：packet v2 与 17-target bundle 保留；撤回按 codepoint Profile C 直接选 full-run 容量。Gemini primary 初始 gate 为 request≤120k estimated tokens + ≥30k output reserve + max200 units；Grok 独立重打包，request≤100k estimated tokens + ≥20k output reserve + max80 ALLOW candidates。先推送 v2/bundle evidence 并 STOP，Sol 完成 semantic+源码复核后才放行少量真实容量 probe；full run 仍锁定。**
