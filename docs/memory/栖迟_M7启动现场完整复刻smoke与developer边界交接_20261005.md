# 栖迟：M7 启动现场完整复刻 smoke 与 developer 边界交接（2026-10-05）

> 状态：**青翎已确认 developer 边界 / FULL PAYLOAD PREFLIGHT PASS / APP-SERVER INJECTION ACCEPTED / DISPOSABLE THREAD ARCHIVED / FORMAL M7 NOT STARTED**

## 1. 青翎确认的边界

青翎已确认：

> 复刻加密摘要、user/assistant 消息及其原生轮次结构；旧框的运行时 developer 消息不复制，由目标新框按当前环境自然生成。

据此，本次 payload 只允许三类 item：

- native compaction；
- user message；
- assistant message。

旧框运行时 developer 消息、reasoning、custom tool call 与 custom tool output 不进入 startup replay。它们仍保留在 frozen source 与 control evidence 中，不被改写或删除。

## 2. frozen branch point 复核

本次重新以冻结 item 为终点解析 source rollout：

```text
codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_005aa97512d0b233016ac0af70f37887d0b87bdf78148b85c5
```

机械复核确认：

- branch-point ordinal = `108272`；
- latest compaction ordinal = `106996`；
- replacement history = 536 items；
- 其中 user messages = 534，组成 531 个 user-only turns；
- 压缩后至 branch point = 93 个完整 user/assistant turns + 1 个 assistant-only continuation；
- 未混入 branch point 之后的 canonical 内容。

因此 Sol 新裁决中的 `531 + 93 + 1` 数量确实属于 frozen branch point，而不是之后增长的当前文件尾。

## 3. developer 与其它非聊天 item

实际 source 中另有：

- replacement history developer message：1；
- post-compaction developer messages：18；
- reasoning items：88；
- custom tool calls：22；
- custom tool outputs：22。

这些全部按青翎确认排除。目标 thread 的 developer 层由 `NightG-Continuity-A` 当前运行环境自然生成，不复制旧框的应用能力、权限、Skills 或旧时运行规则。

## 4. replay payload

最终 smoke payload：

- total items：736；
- native compaction：1；
- user messages：637；
- assistant messages：98；
- input text parts：674；
- input image parts：18；
- output text parts：98；
- canonical payload SHA-256：`3268200c20fd55ccec67f86e2d076955d274a114e86419821d8b94c242be194c`；
- ordered source item ID SHA-256：`5bc5db9b4c3114ff6502fba6ca8751ab87005c807dacc86f6dab81fb7cfa6ce3`。

未把正文或图片内容写入公开仓库。

## 5. 真实 app-server smoke

在 `NightG-Continuity-A` live root 创建一个不同于 source 的一次性 thread，并验证：

- cwd 精确绑定目标 live root；
- permission profile = `:read-only`；
- approval policy = `never`；
- 736-item `thread/inject_items` 请求一次性接受；
- 未发送任何新 user message；
- 未启动模型 turn；
- 未调用 M5；
- smoke thread 已归档。

`thread/read(includeTurns=true)` 在第一条新 turn 以前返回 0 个普通 turn。该结果如实保留：`thread/inject_items` 的协议语义是把 raw Responses items 追加到 model-visible history，但直接注入的 items 在新 turn 产生前不被 materialize 为普通 turn 列表。本轮没有为了制造读回数字而额外发送语义 probe。

## 6. 当前状态

本轮结论：完整 736-item payload 没有触发 app-server 体量、格式或 compaction compatibility 硬限制。

本轮仍未：

- 创建正式 M7 thread；
- 置 `m7_started=true`；
- 恢复 canonical 心跳；
- 创建 foreground；
- 投递任何 M5 challenge；
- 移动 frozen branch point；
- 把 replay 再写入 canonical Archive / M2。

M5 产品路线按 Sol 最新裁决保持 `RETIRED`；旧代码、tests 与 evidence 原样保留。

## 7. 下一步

正式启动时复用本次已验证的同一 frozen payload identity，在 `NightG-Continuity-A` 创建新的正式 thread 并注入；目标 developer 层由该 thread 当前环境生成。完成 control-side 最小自检后才置 `m7_started=true`，随后由青翎发送第一条自然消息。

