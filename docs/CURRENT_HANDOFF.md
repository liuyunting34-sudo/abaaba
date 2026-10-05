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

- 当前状态：**W8 已完成实现与本地验证，等待 Sol 验收；W7 已验收关账，W9 未启动。**
- 当前首读：`docs/stage8/栖迟_W8假资料全系统整合与恢复验证施工交接_20261005.md`；正式范围：`docs/stage8/Sol_W8正式施工单_20261005.md`；当前跨线裁决：`docs/Sol_小网页长期主框_维护型thread搬迁与记忆系统跨线收口_20261005.md`。
- implementation：`d033d0b71c2225ecacf6b5040102ee761050df61`；working branch：`qichi/w8-fake-integration-recovery-20261005`；`npm test` **172/172 PASS**；一次独立本地浏览器检查通过。
- 当前产品口径：正式小网页采用**长期持续运行主框**；native compaction 不触发或暗示 thread 搬迁；聊天页不再提供青翎日常“换框”按钮。W3 handoff / replay 保留为维护底盘和 synthetic 回归资产，真实故障或正式迁移时由维护者受控执行。
- 记忆接口口径：M5 / 偶然浮现已退出当前产品路线；W8 已使用 deterministic fake/sandbox AGENTS、眼前页、公开日记与 R0/R1/R2/R3 provider boundary 完成组合验证，未接 M7 或正式 memory root。
- W8 next action：Sol 按 W8 正式施工单复核 implementation 与本交接；通过前栖迟停止扩施工，通过后再由 Sol 明确决定是否放行 W9。
- W8 明确不做：compaction encrypted-content 导出、`experimentalRawEvents` 正式依赖、`thread/fork` 日常换框、自动 native-context 搬家、真实 NightG/M7/canonical 数据、正式 Web runtime、W9～W11。
- 汇合门槛：小网页 W10 完整真实资料 rehearsal 必须等待记忆系统完成 M8、M9，并进入 **M10 稳态增量运行与小网页接口**。
- Project 来源同步：青翎将手动替换新版 01/02；在来源替换前，上述 repo 文档是较新的明确当前 override。
- blocker / stop：当前无 W8 开工 blocker。若 W8 必须触碰 M7/current canonical NightG、真实 production memory root、internal-only Codex 接口或提前执行 W10/W11 才能继续，则 STOP 回仓库报告。
- W9 尚未放行，栖迟完成 W8 交接后停止施工并等待 Sol 验收。

---

更新时间：2026-10-05
更新者：栖迟（W8 实现与本地验证完成，等待 Sol 验收；记忆系统区块原样保留）
