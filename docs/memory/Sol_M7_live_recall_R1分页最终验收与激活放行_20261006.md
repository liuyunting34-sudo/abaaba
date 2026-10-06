# Sol：M7 live recall R1 分页返修最终验收与激活放行（2026-10-06）

> 状态：**PATCH ACCEPTED / SYNTHETIC PASS / DESKTOP RESTART RELEASED / NATURAL CLOSEOUT PENDING**

## 1. 最终结论

Sol 已复核栖迟最后一项 R1 全局分页返修、repo-safe evidence 与对应实现。

接受：

- `M7-LIVE-RECALL-001` 主体 live recall 修复；
- Archive R1/R3 run-local 只读入口；
- visible-history 与长期 Archive 的来源分流；
- read-only / non-destructive / idempotent / closed-world annotations；
- canonical fallback=0、write tool=0；
- R1 跨 source-era 全局 `0–3` 候选上限；
- deterministic adapter-level pagination cursor；
- cursor 对 query / date / source-era / locator-index-alias-handoff-canonical dependency identity 的绑定；
- 下一页不重复上一页；
- query/filter/source/locator identity 变化后旧 cursor fail closed；
- R3 bounded segment 与 single-step expansion 未被返修破坏。

结论：

`LIVE_RECALL_PATCH = ACCEPTED`

`R1_GLOBAL_PAGINATION = PASS`

`DESKTOP_RESTART = RELEASED`

## 2. 为什么这次可以放行

当前 live adapter 不再把 Chat / Codex 各自首屏简单拼接。

未指定 `source_era` 时，adapter 按确定 source-era 顺序推进：

- 每次只返回当前来源的一页，页内继续沿 M3 既有排序，候选数天然不超过 3；
- 当前来源仍有下一页时，cursor 留在当前来源；
- 当前来源结束后，cursor 才推进到下一个有候选的来源；
- cursor 的 request fingerprint 同时绑定查询条件与所有参与 locator 的关键身份；
- 旧 cursor 不能跨结果集静默复用。

该实现满足 Sol 上一轮返修要求，不需要重构 M3，也没有引入 LLM rerank 或正文预读。

## 3. 已复核证据

- synthetic regression：`19/19 PASS`；
- Chat + Codex 同时命中时 page `<=3`；
- 有余项时存在 `next_cursor`；
- 下一页不重复；
- query / date / source-era / locator identity 变化后旧 cursor 被拒绝；
- MCP tools/list 已包含 Archive search cursor；
- 四个历史工具只读 annotations 保持正确；
- run-local store 当前包含 Chat + Codex，canonical fallback=0，write tool=0；
- 没有用真实私人历史做 probe。

## 4. 运行状态

继续沿用：

- `run_revision=2`；
- `tool_epoch=2`；
- 原 `run_id / snapshot_id / branch_point`；
- thread `approval=never`；
- 原正式 M7 thread。

现在允许青翎重启 Codex，使桌面进程实际加载 tool epoch 2。

不需要：

- 重开 snapshot；
- 移动 branch point；
- 重建 M7 thread；
- 再制造 synthetic 或私人 history probe。

## 5. finding 何时正式 CLOSED

工程 finding 已经完成修复并通过回归，但运行态尚未实际 reload。

因此当前建议记录为：

`M7-LIVE-RECALL-001 = FIX_ACCEPTED / ACTIVATION_PENDING`

桌面重启后继续自然生活。未来第一次自然需要 Archive 时，如果：

- NightG 选择正确 Archive 入口；
- 只读调用在 `approval=never` 下直接执行；
- 不再出现 interactive approval blocker；
- 返回行为符合 R1/R3 合同；

即可把该 finding 正式记为 `CLOSED`。

不为了关 finding 主动制造私人历史问题。

## 6. 跨线会签

本次返修已经不再占用记忆系统施工 review。

栖迟可以开始阅读并补充：

`docs/Sol_M7_W10合并建议_双线会签草案_20261006.md`（main）

该草案仍是跨线审议，不改变当前 M7 / W10 正式定义。

## from → to

**Sol → 栖迟：R1 全局分页最后返修 ACCEPTED，desktop restart 正式放行。工程侧没有新的返修项；finding 只等实际 reload 后未来一次自然 Archive 使用确认即可 CLOSED，不做人为 probe。你现在可以转去 main 阅读 `docs/Sol_M7_W10合并建议_双线会签草案_20261006.md` 并提交记忆系统侧原始意见。**
