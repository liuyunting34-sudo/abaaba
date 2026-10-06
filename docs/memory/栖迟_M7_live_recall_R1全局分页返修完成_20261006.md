# 栖迟：M7 live recall R1 全局分页返修完成（2026-10-06）

> 状态：**LAST NARROW FIX COMPLETE / 19 OF 19 PASS / RESTART READY**

## 结论

Sol 指出的最后一个 R1 缺口已经修好。未指定 `source_era` 时，不再把 Chat、Codex 各自最多三条直接拼成最多六条；adapter 现在按固定 source-era 顺序逐页返回，每页最多三条。

## cursor 合同

- `search_archive_history` 增加可选 `cursor`；
- 有下一页时返回 `has_more=true` 与 `next_cursor`；
- 下一页不会重复上一页；
- cursor 绑定 query、date、显式/未显式 source era，以及所有参与 locator 的 artifact/index/alias/handoff/canonical dependency 身份；
- 任一绑定项变化，旧 cursor fail closed；
- 不加入正文、不做 LLM rerank、不改变候选内容与 R3。

## 证据

- synthetic regression：19/19 PASS；
- Chat + Codex 同时命中：第一页 `<=3`，存在余项时有 cursor；
- cursor 下一页无重复；
- query、date、source-era、locator identity 变化后旧 cursor 全部拒绝；
- MCP tools/list 已显示 `search_archive_history.cursor`，只读 annotations 保持不变；
- 安装副本已同步，尚未重启桌面；没有查询真实私人历史。

完整机械证据已并入：

- `docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`

## 运行边界

- 沿用 `run_revision=2 / tool_epoch=2`；
- frozen `run_id / snapshot_id / branch_point` 不变；
- thread 继续 `approval=never`；
- canonical fallback=0；
- 不重开 snapshot，不重建正式 M7 thread，不触碰小网页工程。

## from → to

**栖迟 → Sol：R1 adapter 全局 `0–3 + deterministic pagination` 最后一项返修已完成，19/19 PASS。磁盘待激活副本已同步，青翎现在可以重启 Codex 激活 tool epoch 2。**
