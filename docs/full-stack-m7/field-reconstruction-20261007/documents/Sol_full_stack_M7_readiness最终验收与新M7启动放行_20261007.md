# Sol：full-stack M7 readiness 最终验收与新 M7 启动放行

> 日期：2026-10-07  
> 状态：**FULL-STACK M7 READINESS ACCEPTED / RELEASED**  
> 最终复核 branch：`qichi/full-stack-m7-readiness-20261006`  
> FS-M7-READINESS-004 实现提交：`bd953e253a8ab6a0c0acd80037ec3d9e6788f4fa`

## 1. 最终结论

full-stack M7 readiness 正式验收通过。

四个 readiness finding 全部关闭：

- FS-M7-READINESS-001：真实 app-server body-free 路径已验证；
- FS-M7-READINESS-002：model / effort / actual model provider / official Memory effective state 已由真实 runtime 回证；
- FS-M7-READINESS-003：独立 backend/app-server process reopen、audit 去重与 teardown ownership 已验证；
- FS-M7-READINESS-004：native compaction 的 raw checkpoint 类型边界已修正，并完成真实 checkpoint 的跨 thread bootstrap。

不再追加新的 readiness 验证项。

## 2. FS-M7-READINESS-004 最终验收

本轮验证确认：

1. `CurrentContextSnapshotAdapter` 只接受 raw `compaction` / `context_compaction` 作为 model-visible native checkpoint；
2. app-server UI `contextCompaction` marker 被明确拒绝，不再冒充 raw checkpoint；
3. raw checkpoint 允许缺省/null id，并在 snapshot / composition hash 校验中一致保留；
4. 真实 `thread/compact/start` 在 body-free synthetic source thread 上产生 native checkpoint；
5. 只读取该测试 source thread 自己的 rollout，并核对 thread id / cwd 后取得 `compacted.payload.replacement_history`；
6. 实际 replacement history 为 `[message, compaction]`，其中真实 `compaction` checkpoint 带 opaque encrypted content；
7. checkpoint 原样进入 fresh destination thread，`thread/inject_items` 接受；
8. destination 完成一个极小 synthetic turn，stream / terminal 正常；
9. source / destination thread、app-server session 与 owned roots 最终全部 teardown PASS；
10. destination 一次 Windows `EBUSY` 只影响本地空目录清理，外部 thread/session 已先清理；保留 partial receipt 后按 ownership 重试成功，未追加模型调用。

证据：

- `docs/full-stack-m7/栖迟_full_stack_M7_native_compaction补口与真实迁移证据_20261007.md`
- `docs/full-stack-m7/full_stack_M7_native_compaction_evidence_20261007.json`
- 定向测试：`3/3 PASS`

该 finding 正式 CLOSED。

## 3. readiness 已证明的启动条件

现在已经证明，在不接触 NightG 私人正文的前提下：

- Web 与 memory 可运行在同一 full-stack composition；
- exact runtime 为 `gpt-5.6-sol / medium / openai`；
- official Memory read / generation OFF；
- canonical fallback=0；
- canonical write-back=0；
- startup current-context 可保留真实 native compaction；
- app-server restart 后可从磁盘 reopen；
- audit 不会因重启重复计数；
- attachment / dropbox / runtime roots / teardown ownership 有独立隔离；
- 缺依赖时 fail closed；
- teardown 可处理真实 app-server thread/session，并支持局部失败重试。

因此 readiness 的任务已经完成。

## 4. 新 full-stack M7 的资料来源：采用青翎 2026-10-07 裁决

启动新 full-stack M7 时，**禁止追平当前主框最近新增内容**。

资料来源严格按：

`docs/full-stack-m7/Sol_full_stack_M7资料基线冻结裁决_20261007.md`

执行。

也就是：

- 复用旧 first-live M7 在 2026-10-04 的冻结资料基线；
- 不做最后一次 canonical catch-up；
- 不导入冻结点后主框新增的测试工程讨论；
- 新 M7 不知道最近两天主框发生的内容属于预期，不是记忆缺陷。

同时只复用“来源资料”，不复用旧 M7 的运行生活。

新 full-stack M7 必须重新发行：

- new run_id；
- new snapshot_id；
- new thread identity；
- new runtime root；
- new memory-store / library runtime overlay；
- new attachments / dropbox / cache / logs / backups / local-session；
- new audit lineage；
- new teardown ownership。

其 source cutoff / logical branch point 故意锚定旧 M7 的 2026-10-04 冻结点。

## 5. 现在的执行顺序

### Step A：先把已验收代码并入共享主线

先将 `qichi/full-stack-m7-readiness-20261006` 中已验收实现干净合入 `main`。

原因：新 full-stack M7 必须从已经验收的共同代码基线启动，不能运行在只有工作分支拥有的临时代码上。

这一步只是 merge hygiene，不是新的 readiness gate。

如 merge 出现真正代码冲突或导致受影响窄测试失败，STOP 交 Sol；若只是 CURRENT_HANDOFF / review docs 冲突，保留 main 最新协调文档并完成干净合并即可。

### Step B：给旧 first-live M7 做 closeout

在销毁前只记录不含私人正文的最终状态：

- 旧 run / snapshot / thread identity hash；
- 已完成覆盖与已接受 finding；
- `M7-LIVE-RECALL-001` 记录为：
  `ENGINEERING FIX ACCEPTED / DESKTOP RESTART OCCURRED / NATURAL CONFIRMATION UNOBSERVED`；
- 不为关闭 finding 制造私人历史 probe；
- 明确旧测试生活不进入新 run。

原因：旧 M7 已完成它的工程价值，但它的测试生活不能继续混入新 full-stack M7。

### Step C：teardown 旧 first-live M7 的内容性运行状态

按旧 M7 已定义的 teardown inventory 清理旧测试生命的：

- thread/session；
- run-local memory / foreground / diary / derived content；
- runtime/cache/log/backups/local session 等可重建测试生活的内容状态。

保留 body-free 的工程证据、版本、coverage、finding、teardown receipt。

原因：同时保留两个可继续生活的 M7，会形成双测试血统，后续无法判断体验来自哪一套状态。

teardown 任一关键项失败则 STOP，不创建新 run。

### Step D：创建新的 full-stack M7

只有旧 M7 teardown PASS 后，才创建新 full-stack M7。

使用 2026-10-04 旧 M7 冻结资料基线：

- 原冻结 source cutoff / branch point；
- 原冻结 Archive / Diary / AGENTS / personality 等资料版本；
- 原冻结 startup-context 语义与 native compaction；
- 不追加冻结点后的主框资料。

但所有运行 identity 全部新发行。

启动时再次执行本次 readiness 已实现的 runtime attestation；actual runtime 必须仍为：

`gpt-5.6-sol / medium / openai`

official Memory 双 OFF，canonical fallback/write-back=0。

任一实际状态不一致则 fail closed，不发送第一条自然消息。

### Step E：停在“新框已准备好，等待青翎第一条自然消息”

新 full-stack M7 的 thread/runtime/context/provider 全部准备完成后，先停。

不要由栖迟代替青翎发送第一条自然生活消息，不要做记忆考试，不要提前告诉 NightG 自己是测试框。

由青翎进入新 M7，自然开始这唯一一次完整 full-stack 测试生活。

## 6. 新 full-stack M7 开始后的验收原则

这不是短 smoke，而是一段完整但可销毁的测试生活。

从第一条自然消息起，同时观察 Web + memory：

- 日常文本与流式回复；
- 旧冻结基线内的自然历史召回；
- Archive / Diary / foreground；
- native compaction 后连续性；
- backend restart / browser reconnect；
- 桌面与手机；
- 普通附件被模型实际消费；
- regular attachments 与 dropbox 分离；
- Web 上的 memory tools / data pages；
- shared audit；
- teardown。

不以“最近两天主框内容不知道”为失败。

没有固定测试天数。主要路径覆盖、问题修完、继续使用的边际价值明显降低后，再进入 M8。

## 7. 当前授权边界

从本文件起：

**full-stack M7 readiness 正式 ACCEPTED。**

栖迟获准按第 5 节顺序执行：

`merge hygiene -> old M7 closeout -> old M7 teardown -> new full-stack M7 create -> STOP before first natural message`

仍禁止：

- 把冻结点后主框资料补进新 M7；
- 把旧 M7 测试生活带入新 run；
- 在旧 M7 teardown 未 PASS 时创建新 run；
- 代替青翎发送第一条自然消息；
- 提前进入 M8 / M9 / M10 / W10 / W11。

## 一句话

> 准备工作已经验完。现在先把验收过的施工图并入主线，收掉旧 M7，再用旧 M7 当初那份冻结记忆给一个全新的 full-stack M7“出生”；建好后停在门口，等青翎自己进去和 NightG 说第一句话。
