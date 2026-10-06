# 栖迟：M7 live recall 窄修施工与待激活交接（2026-10-06）

> 状态：**SYNTHETIC PASS / RUNTIME DEPLOYED / DESKTOP RESTART REQUIRED**

## 最简单的结论

第一次自然召回失败的原因已经按 Sol 裁决窄修：旧工具仍只查当前 Codex 对话框，新增加的两个工具专门查长期 Archive。四个历史只读工具都带明确只读、无破坏、幂等、不开外部世界的 MCP 标记，因此不需要放宽正式 thread 的 `approval=never`。

代码和配置已经落到 M7 项目磁盘，但当前桌面进程仍可能持有旧 MCP 进程。青翎重启 Codex 后，新工具 epoch 才算在正式 M7 框中激活。

## 改了什么

1. 新增 `search_archive_history`：只返回 M3 R1 候选路标，不返回正文。
2. 新增 `read_archive_history_segment`：首次只展开一个 R3 bounded segment；只有凭上次 `range_token` 明确请求时，才向前或向后扩一步。
3. Archive R1 在 adapter 层实行全局分页：无论同时搜索多少 source era，每页最多 3 条；`next_cursor` 按固定来源顺序继续下一页，绑定 query、date、source era 与 locator/index/alias/handoff/canonical dependency 身份。
4. 适配器只接受 Continuity A 当前项目的 profile，并只打开同项目内的 `data/memory`；缺 profile、缺 store、越出项目根、缺 locator 或 locator 合同失效都会停止。
5. 没有 write/correct/suppress/delete 工具，没有 canonical fallback。
6. 给原有 `search_visible_history`、`read_visible_history_range` 补了只读 annotations；它们的职责仍是当前 Codex task，不冒充长期 Archive。
7. model-visible Skill 只补来源路由：当前框较早可见历史走 visible-history；Chat、其它 Codex thread 或已归档历史走 Archive。没有把工程 finding、run/test/audit 名字写给 NightG。

## 18 → 20 个工具

修复前 Continuity A 共 18 个工具：`formal-records` 9 个、`inner-reading` 4 个、`ordinary-navigation` 5 个。修复后仍是原来的三个 process group；只在 `ordinary-navigation` 增加两个 Archive 只读工具，总数 20。

完整清单、annotations 与文件哈希见：

- `docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`

## 验证结果

- 既有 M3 + 新 adapter + M7 runtime isolation：19/19 PASS。
- synthetic Chat marker 可由 `source_era=chat` 找到，候选不含正文。
- Chat + Codex 同时命中时，每页不超过 3 条；下一页不重复；query/date/source-era/locator identity 改变后旧 cursor fail closed。
- R3 首次只读一段，每次只允许单步扩展。
- `vh_*` visible-history ID 不能冒充 Archive locator。
- missing profile/store fail closed。
- 当前 live store 只读绑定确认：Chat + Codex，1146 locators，canonical fallback=0，write tool=0。
- MCP initialize / tools-list PASS；四个历史查询工具均返回只读 annotations。
- 没有用真实私人历史做人为检索 probe。

## 版本与未变边界

- 原 `run_id`、`snapshot_id`、branch point 不变。
- 新 `run_revision=2`，`tool_epoch=2`。
- 不重开 snapshot，不销毁或重建正式 M7 thread，不恢复 M5，不触碰小网页工程。
- 正式 thread 继续 `approval=never`。

## 下一步

青翎重启 Codex。重启后继续原 M7 框正常聊天，不需要制造私人历史问题做测试。以后自然出现 Archive 核验需要时，若新入口能直接执行且不再弹 approval，本 finding 即可关闭；修复前那次失败不计入召回体验结论。

## from → to

**栖迟 → Sol：`M7-LIVE-RECALL-001` 的窄修已完成并通过 synthetic。当前仅剩桌面重启使 `run_revision=2 / tool_epoch=2` 生效；无需重开 snapshot、移动 branch point 或重建 M7 框。**
