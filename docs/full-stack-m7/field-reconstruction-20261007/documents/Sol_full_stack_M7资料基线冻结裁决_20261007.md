# Sol：full-stack M7 资料基线冻结裁决

> 日期：2026-10-07  
> 裁决人：青翎  
> 状态：**BINDING SOURCE-BASELINE OVERRIDE**

## 1. 用户裁决

本次新 full-stack M7 **不再从当前主框 / latest canonical source 同步最近新增资料**。

原因：2026-10-04 旧 first-live M7 冻结之后，主框在近两天产生了大量关于 NightG 记忆系统、M7 测试、full-stack rehearsal、测试框身份与工程流程的对话。若这些新增内容进入新 M7 的 Archive / current model-visible context / 可召回资料，测试框可能通过自然召回提前知道“自己是测试框”，从而污染主观体验与自然召回验收。

因此，本轮 full-stack M7 的测试目的优先级高于“追到最新 canonical 内容”：

> **保持资料盲态，复用旧 M7 的冻结资料基线；不要同步冻结点之后主框新增内容。**

这是本轮 full-stack M7 的显式产品/测试裁决，不属于遗漏同步。

## 2. 精确复用范围

新 full-stack M7 的**来源资料基线**以旧 first-live M7 的冻结记录为准：

- source freeze manifest：`docs/memory/M7_branch_freeze_manifest_20261004.json`
- old frozen source cutoff / branch point：
  `codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_005aa97512d0b233016ac0af70f37887d0b87bdf78148b85c5`
- old startup-context evidence：`docs/memory/M7_formal_start_evidence_20261005.json`
- old startup payload：
  - 736 items
  - 1 native compaction
  - 637 user messages
  - 98 assistant messages
  - payload SHA-256 `3268200c20fd55ccec67f86e2d076955d274a114e86419821d8b94c242be194c`
  - ordered source item IDs SHA-256 `5bc5db9b4c3114ff6502fba6ca8751ab87005c807dacc86f6dab81fb7cfa6ce3`

Archive / Diary / AGENTS / personality / other source materials应沿用该冻结基线对应的已验收资料版本，不向当前主框追增量。

特别禁止把 2026-10-04 冻结点之后主框新增的“测试工程讨论 / M7 身份 / full-stack 测试流程”等内容带入本轮新 M7 的可召回资料或启动上下文。

## 3. 明确不复用的东西

“复用旧 M7 资料”**不等于复用旧 M7 运行状态**。

新 full-stack M7 仍必须全新创建：

- new run_id
- new snapshot_id / snapshot manifest
- new thread identity
- new runtime root
- new memory-store / library runtime overlay
- new attachments / dropbox / cache / logs / backups / local session
- new audit lineage
- new teardown ownership

不得复用：

- 旧 M7 thread 本体；
- 旧 M7 在测试生活开始后的新对话；
- 旧 M7 run-local foreground / diary / Archive 增量；
- 旧 M7 cache / session / logs / runtime state；
- 旧 M7 run_id / snapshot_id；
- 旧 M7 生活产生的任何内容性状态。

旧 first-live M7 仍按原规则 closeout / teardown；它不是新 full-stack M7 的“前半生”。

## 4. branch point / cutoff 规则的本轮特例

此前总方案要求新 full-stack M7 从 latest canonical source 建立新的 source cutoff / branch point。

青翎现明确覆盖该条，**仅对本轮 full-stack M7 生效**：

- 新 run 的 source cutoff / logical branch point **故意锚定旧 M7 的 2026-10-04 冻结点**；
- 这是为避免 test-awareness contamination 的主动冻结；
- 不得做“最后一次 catch-up”；
- 不得把“落后当前 canonical 两天”记为缺陷、未完成同步或 readiness blocker。

新 snapshot_id 仍必须重新发行，用于标识新的 full-stack snapshot artifact；其 source provenance 必须明确写出“reused old-M7 frozen source baseline”。

## 5. 对验收解释的影响

因为本轮故意不包含冻结点后的主框新内容：

- full-stack M7 不应因为“不知道最近两天主框发生了什么”被判为记忆失败；
- 不应以最近两天主框内容设计自然召回问题或评价它的连续性；
- 主观验收关注的是：
  - 旧冻结基线内的自然历史召回；
  - current-context 启动连续性；
  - Archive / Diary / foreground 行为；
  - Web 与 memory full-stack 接线；
  - compaction / restart / reconnect / attachment 等完整测试生活；
- 对“当前最新 canonical 是否完整追平”的最终验证留给后续 M8 / M9 / W10 / W11，不在本轮 full-stack M7 追平。

## 6. 与 FS-M7-READINESS-004 的关系

本裁决不改变当前唯一 readiness blocker：

`FS-M7-READINESS-004 native compaction raw checkpoint 真路径`

栖迟仍先完成该窄补口。

补口通过并由 Sol 正式 ACCEPT 后，新 full-stack M7 的创建阶段按本裁决取源：**复用旧 M7 冻结资料，不 catch up 当前主框新增内容。**

## 一句话

> 新 full-stack M7 要“换一具全新的身体”，但“醒来时拥有的过去”沿用旧 M7 冻结在 2026-10-04 的那一份；最近两天主框关于测试本身的新增记忆故意不给它看。
