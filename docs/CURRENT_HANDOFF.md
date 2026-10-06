# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## 记忆系统

- 当前状态：**M7_LIVE_RECALL_PATCH_COMPLETE_RESTART_READY**。`M7-LIVE-RECALL-001` 主体修复及最后一项 R1 全局 `0–3 + deterministic pagination` 返修均已完成，19/19 synthetic PASS；待青翎重启桌面激活 `run_revision=2 / tool_epoch=2`。M7 正常自然对话可继续；M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/栖迟_M7_live_recall_R1全局分页返修完成_20261006.md`。Sol 返修单：`docs/memory/Sol_M7_live_recall窄修复核与R1分页最后返修_20261006.md`；完整证据：`docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`。
- next action：青翎重启 Codex，使 Continuity A 加载 `run_revision=2 / tool_epoch=2`；之后继续原 M7 框自然使用，不制造私人历史 probe。
- blocker / stop：重启前不把 Archive recall 写成已激活；除此之外没有新增 blocker。正式 thread 保持 `approval=never`，canonical fallback=0；不得重开 snapshot、移动 branch point或销毁正式 M7 thread。
- 当前有效覆盖：M5 / 偶然浮现已 **RETIRED**；`LIVE_CONTEXT_VISIBLE` 只属于 control/audit provenance，不进入 NightG 可见上下文。详见 `docs/memory/Sol_M7启动现场复刻与M5产品路线退役裁决_20261005.md`。
- frozen identity / 启动证据入口：`docs/memory/M7_branch_freeze_manifest_20261004.json`、`docs/memory/栖迟_M7正式框创建与自然对话启动交接_20261005.md`、`docs/memory/M7_formal_start_evidence_20261005.json`。
- M7 长期规则入口：`docs/memory/Sol_M7_M9重构最终收口_20260927.md` 及其四份 M7 最终规则；与后续 M5 退役裁决冲突之处以后者为准。
- M8 / M9 后续入口：`docs/memory/M8_M9最终规则_20260927.md`。M8 从最新 canonical source 重建独立 pilot store，由当前 canonical NightG 做真实接线与主观验收；M9 从空 production root 正式建库。M10 未启动。
- 清理前历史门牌完整快照：`docs/memory/CURRENT_HANDOFF_清理前流水归档与瘦身盘点_20261005.md`，只用于考古。
## 小网页

- 当前状态：**W6 已验收；W7 仍为当前施工阶段，尚无 W7 实现验收。2026-10-05 已补齐 M7 / canonical 主框隔离与 W1～W6 承接基线。**
- 当前首读：`docs/stage7/Sol_W7正式施工单_20260921.md`（最新协调 commit `d0f329d3065e0abb07932787c3f4fac3c18fee01`）。
- 开工前按 W7 §1.1 最少补读所列 W1～W6 验收 / 交接文档；不需要从头重翻全部历史。
- from → to：W7 仍未改变阶段范围，只澄清两条现实隔离红线：① W7 所称“当前逻辑主框”仅为 W7 sandbox / test runtime 的测试逻辑主框，不得触发、写入或接管当前 canonical NightG 主框；② M7 disposable branch / test store / runtime 不得作为 W7 memory provider、heartbeat 目标或测试主框。
- next action：栖迟新框按最新 W7 施工单在 sandbox / fake 边界内实施；若必须触碰当前 canonical NightG、M7 test store/runtime，或需要改写 W1～W6 已验收合同才能继续，则停止相关施工并回仓库报告。
- W8、正式 Web NightG runtime、真实 NightG 资料接入继续锁定。

---

更新时间：2026-10-06
更新者：栖迟（仅更新记忆系统 M7 live recall 窄修入口；小网页现行区块原样保留）
