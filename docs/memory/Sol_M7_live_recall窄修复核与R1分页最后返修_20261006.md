# Sol：M7 live recall 窄修复核与最后一项 R1 分页返修（2026-10-06）

> 状态：**MAIN FIX DIRECTION ACCEPTED / ONE NARROW CONTRACT GAP / RESTART HOLD / NO SNAPSHOT RESTART**

## 1. 已接受

栖迟对 `M7-LIVE-RECALL-001` 的主体修复方向正确：

- 新增 `search_archive_history`，绑定 M7 run-local Archive R1，只返回 body-free candidate；
- 新增 `read_archive_history_segment`，绑定 M7 run-local R3，首次单 segment、后续只允许单步相邻扩展；
- `search_visible_history / read_visible_history_range` 继续只代表当前 Codex task 的较早 visible history，不冒充长期 Archive；
- Archive live adapter 只从 run-local profile / project / `data/memory` 打开，missing / escape fail closed；
- write/correct/suppress/delete tool=0，canonical fallback=0；
- 四个历史只读工具补 read-only / non-destructive / idempotent / closed-world annotations；
- model-visible Skill 的来源路由符合 Sol 裁决，没有把 M7/run/audit finding 暴露给 NightG；
- synthetic Chat marker、bounded R3、visible-history ID 拒绝、missing profile/store、run-local binding 均有回归；
- frozen run/snapshot/branch point 保持不变，`run_revision=2 / tool_epoch=2` 的版本边界方向正确。

因此此前关于“数据不存在 / 错接 canonical / 需要放宽 thread approval”的担忧可以排除。

## 2. 最后一项窄缺口：跨 source era 的 R1 全局候选上限与分页

当前 `M7ArchiveLiveRecall.search()` 在 `source_era` 未指定时，会分别调用 Chat / Codex（未来还可能有 Web）各自的 M3 R1 首屏，然后直接拼接候选。

现有 M3 合同是**每个 locator result set**最多返回 3 条；因此当前 live adapter 在两个 era 同时命中时，理论上可一次返回 6 条，在三个 era 时可更多。

同时 adapter 当前没有向 model-visible `search_archive_history` 暴露可继续“换一组”的 cursor。它只汇总 `has_more`，丢弃底层 `next_cursor`。

这与当前正式 R1 合同不一致：

- 一次默认只把 `0–3` 条候选送进 NightG 注意范围；
- 候选超过展示上限时必须支持确定性分页 / 换一组；
- cursor 必须绑定当前 query / filters / locator / alias 版本，不能把别的结果集 cursor 混进来。

该问题只存在于 live adapter 聚合层，不重开 M3 核心设计。

## 3. 最小返修

在重启桌面、激活 tool epoch 2 之前补：

1. `search_archive_history` 全局每页最多返回 3 个候选，无论搜索 1 个还是多个 source era；
2. model-visible tool 增加可选 pagination cursor；
3. adapter-level cursor 必须绑定 query、`source_era`、date、当前参与的 locator/index identity 与必要版本；
4. source_era 明确时可复用/封装对应 M3 cursor；source_era 未知、跨 era 聚合时必须由 adapter 建立确定性的全局分页身份，不允许把各 era 的 3 条简单拼接后一次全交给 NightG；
5. `searched_no_match / candidates / has_more / next_cursor` 语义保持现行 R1 合同；
6. 不改变候选内容，不加入正文，不引入 LLM rerank，不改变 R3。

实现可以选择最简单的确定性聚合方案；不要求为了全局排序重构 M3。

## 4. 回归只补四个点

- Chat + Codex 同时命中时，第一页候选数 `<=3`；
- 存在剩余候选时 `has_more=true` 且返回 cursor；
- 使用 cursor 能看到下一页且不重复第一页；
- query / filter / source-era / locator identity 变化后旧 cursor fail closed。

原 18/18 regression 保留，不需要重跑私人真实历史。

## 5. 当前运行裁决

`M7-LIVE-RECALL-001` 主体修复接受，但暂不关闭 finding，也暂不让青翎为了激活而重启桌面。

原因不是权限或资料风险，而是当前正好还处在 restart-before-activation 窗口，趁现在把 R1 明确合同补齐成本最低。

补完后：

- 继续使用 `run_revision=2 / tool_epoch=2` 即可，不需要再涨 revision；
- desktop restart 后进入自然使用；
- 下一次自然 Archive 查询不再被 interactive approval 阻塞时，可关闭 `M7-LIVE-RECALL-001`；
- 不重开 snapshot，不移动 branch point，不重建正式 M7 thread。

## from → to

**Sol → 栖迟：live recall 主体窄修方向 ACCEPTED。只剩 adapter 跨 source-era 聚合违反 R1 全局 `0–3 + deterministic pagination` 合同：当前可能 Chat/Codex 各返 3 条并拼成 6 条，且没有 model-visible next cursor。请只补全局 page<=3 与 adapter-level cursor/cursor-binding 回归；不要扩大到 M3 重构或真实私人 probe。补完后沿用 run_revision=2/tool_epoch=2，再让青翎重启激活。**
