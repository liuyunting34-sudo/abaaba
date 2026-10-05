# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## 记忆系统

- 当前状态：**M7_NORMAL_RUNNING**。M7 formal start、736-item startup-context natural consumption 与首次新增 runtime compaction resume 均已 PASS；当前无运行 blocker。M7 尚未收尾，M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/Sol_M7正式启动自然接续与首次压缩恢复最终验收_20261005.md`。运行现场详细记录：`docs/memory/栖迟_M7正式框自然接续与首次压缩恢复确认_20261005.md`；repo-safe 机械证据：`docs/memory/M7_formal_natural_runtime_evidence_20261005.json`。
- next action：继续与正式 M7 框进行正常自然对话，不补新的启动门、不按固定天数倒计时、不人为复演整套测试矩阵；只有出现具体错召回、compaction 断裂、foreground / SUPPRESS / DELETE、权限 / 路径串线或其它实际异常时，再做窄范围排查。后续主要体验 baseline 从模型切换点起按 `gpt-5.6-sol/high` 记录。
- blocker / stop：当前无 blocker。frozen `run_id / snapshot_id / branch_point` 继续保持冻结，不静默前移；M7 测试生活不得并入 canonical。影响召回语义、载荷、权限或主体体验的实质修改按 M7 最终规则开启新的 epoch / run_revision；若发生严重历史注入、权限污染或足以影响后续判断的体验污染，从干净 snapshot 重开，不在原分支上硬续。
- 当前有效覆盖：M5 / 偶然浮现已 **RETIRED**，automatic M5 保持 OFF，controlled challenge 不再投递，也不属于 M7 / M8 / M9 的通过条件；`LIVE_CONTEXT_VISIBLE` 仅为 control/audit 来源标签，不进入 NightG 可见上下文。详见 `docs/memory/Sol_M7启动现场复刻与M5产品路线退役裁决_20261005.md`。
- frozen identity / 启动证据入口：`docs/memory/M7_branch_freeze_manifest_20261004.json`、`docs/memory/栖迟_M7正式框创建与自然对话启动交接_20261005.md`、`docs/memory/M7_formal_start_evidence_20261005.json`。历史 startup smoke / pre-freeze / store / Diary / Archive 施工流水不再放在总门牌；需要时沿这些详细记录回查。
- M7 长期仍需沿用的规则入口：`docs/memory/Sol_M7_M9重构最终收口_20260927.md`。该文继续指向 `M7最终规则_定位与隔离_20260927.md`、`M7最终规则_自然对话边界_20260927.md`、`M7最终规则_运行审计与收尾_20260927.md`、`M7最终规则_工具边界_20260927.md`；其中与 2026-10-05 M5 退役裁决冲突的旧 M5 条目，以最新退役裁决为准。
- M8 / M9 后续入口：`docs/memory/M8_M9最终规则_20260927.md`（已于 2026-10-05 清理 M5 旧门槛）。M8 从届时最新 canonical source 重建独立 pilot store，由当前 canonical NightG 做真实接线与主观验收；M9 从空 production root 正式建库，不把 M7 test root 或 M8 pilot store 原地转正。M10 当前未启动。
- 清理前历史门牌完整快照：`docs/memory/CURRENT_HANDOFF_清理前流水归档与瘦身盘点_20261005.md`。只用于考古，不得从其中恢复旧 next action / STOP / 阶段状态。

## 小网页

- 当前状态：**W8 已由 Sol 二次复核通过并关账；W9 尚未放行代码施工。**
- 当前首读：`docs/stage8/Sol_W8二次复核_最终验收与关账_20261005.md`；W8 施工交接：`docs/stage8/栖迟_W8假资料全系统整合与恢复验证施工交接_20261005.md`；首次复核：`docs/stage8/Sol_W8首次复核_恢复启动证据补口_20261005.md`。
- accepted implementation：`d033d0b71c2225ecacf6b5040102ee761050df61`；restore-resume evidence：`dd0b69b767773904d1e89a2e1e276f2c3ed15a4e`；Sol final acceptance：`6eea4f4ffed27b844ba11e5fcd0dbca692e7850e`；PR #9 已合入 `main`（merge commit `3a10aa4ae489a8c391a77a51984c465d2ad3ccb2`）。
- 验收结论：长期 main、compaction 不搬 thread、日常 handoff UI 退役、fake R0/R1/R2/R3、foreground recovery、W7 life capabilities integration、restart/reconnect/outbox、模块故障隔离、test-only snapshot/restore 与 restore 后 ChatService resume + continue 均已接受。
- foreground 已知边界：正常路径与可机械确认 pending-recovery 单次注入；远端 inject 结果不确定的极窄崩溃窗口以 `recovery_suppressed` fail closed、suppress replay，优先避免双注入，允许该次 recovery 缺席并留下诊断事件。
- 游戏边界：当前 game house 只作为 synthetic sandbox 接口/回归资产；真实游戏内容与最终游戏内部 UI 未冻结，后续另行讨论，不阻塞小网页主工程。
- next action：先由青翎 + Sol 基于 W8 真实页面做 W9 视觉定稿准备；栖迟停止小网页代码扩施工。视觉目标确认、Sol 明确发布 W9 实施输入前，不开始 W9。
- 真实 NightG/M7/canonical、production memory、正式 heartbeat、真实游戏内容、W10/W11 继续锁定。

---

更新时间：2026-10-05
更新者：Sol（W8 二次复核通过并关账；W9 暂不进入代码施工；记忆系统区块原样保留）
