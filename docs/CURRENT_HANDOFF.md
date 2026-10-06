# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## 记忆系统

- 当前状态：**M7_NORMAL_RUNNING_WITH_NARROW_FINDING**。M7 formal start、startup-context natural consumption 与首次 runtime compaction 仍 PASS；现有唯一 active finding 为 `M7-LIVE-RECALL-001`：第一次自然历史核验暴露 live recall 接线/只读 approval 缺口。普通自然对话可继续，Archive 召回路径待窄修；M7 尚未收尾，M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/Sol_M7正式启动自然接续与首次压缩恢复最终验收_20261005.md`。运行现场详细记录：`docs/memory/栖迟_M7正式框自然接续与首次压缩恢复确认_20261005.md`；repo-safe 机械证据：`docs/memory/M7_formal_natural_runtime_evidence_20261005.json`。
- next action：栖迟按 `docs/memory/Sol_M7首次自然召回失败与live_recall窄修裁决_20261006.md` 只修 live recall 接线：保持 thread `approval=never`，确认/补齐绑定 M7 run-local store 的 Archive R1/R3 只读公共入口，修正只读 approval 分类，并在 model-visible Skill 中区分 current Codex visible history 与长期 Archive；只做 synthetic live regression。普通自然对话可继续，修复前 Archive 检索失败不计入召回体验结论。
- blocker / stop：`M7-LIVE-RECALL-001` 只阻塞“把 Archive 召回当成已可用能力”的判断，不阻塞普通自然对话。不得放宽整个 thread approval、不得接 canonical fallback、不得拿真实私人历史做人为 probe。修复落地后开启新的 M7 `run_revision` / tool epoch；frozen `run_id / snapshot_id / branch_point` 不变。
- 当前有效覆盖：M5 / 偶然浮现已 **RETIRED**，automatic M5 保持 OFF，controlled challenge 不再投递，也不属于 M7 / M8 / M9 的通过条件；`LIVE_CONTEXT_VISIBLE` 仅为 control/audit 来源标签，不进入 NightG 可见上下文。详见 `docs/memory/Sol_M7启动现场复刻与M5产品路线退役裁决_20261005.md`。
- frozen identity / 启动证据入口：`docs/memory/M7_branch_freeze_manifest_20261004.json`、`docs/memory/栖迟_M7正式框创建与自然对话启动交接_20261005.md`、`docs/memory/M7_formal_start_evidence_20261005.json`。历史 startup smoke / pre-freeze / store / Diary / Archive 施工流水不再放在总门牌；需要时沿这些详细记录回查。
- M7 长期仍需沿用的规则入口：`docs/memory/Sol_M7_M9重构最终收口_20260927.md`。该文继续指向 `M7最终规则_定位与隔离_20260927.md`、`M7最终规则_自然对话边界_20260927.md`、`M7最终规则_运行审计与收尾_20260927.md`、`M7最终规则_工具边界_20260927.md`；其中与 2026-10-05 M5 退役裁决冲突的旧 M5 条目，以最新退役裁决为准。
- M8 / M9 后续入口：`docs/memory/M8_M9最终规则_20260927.md`（已于 2026-10-05 清理 M5 旧门槛）。M8 从届时最新 canonical source 重建独立 pilot store，由当前 canonical NightG 做真实接线与主观验收；M9 从空 production root 正式建库，不把 M7 test root 或 M8 pilot store 原地转正。M10 当前未启动。
- 清理前历史门牌完整快照：`docs/memory/CURRENT_HANDOFF_清理前流水归档与瘦身盘点_20261005.md`。只用于考古，不得从其中恢复旧 next action / STOP / 阶段状态。

## 小网页

- 当前状态：**W6 已验收；W7 仍为当前施工阶段，尚无 W7 实现验收。2026-10-05 已补齐 M7 / canonical 主框隔离与 W1～W6 承接基线。**
- 当前首读：`docs/stage7/Sol_W7正式施工单_20260921.md`（最新协调 commit `d0f329d3065e0abb07932787c3f4fac3c18fee01`）。
- 开工前按 W7 §1.1 最少补读所列 W1～W6 验收 / 交接文档；不需要从头重翻全部历史。
- from → to：W7 仍未改变阶段范围，只澄清两条现实隔离红线：① W7 所称“当前逻辑主框”仅为 W7 sandbox / test runtime 的测试逻辑主框，不得触发、写入或接管当前 canonical NightG 主框；② M7 disposable branch / test store / runtime 不得作为 W7 memory provider、heartbeat 目标或测试主框。
- next action：栖迟新框按最新 W7 施工单在 sandbox / fake 边界内实施；若必须触碰当前 canonical NightG、M7 test store/runtime，或需要改写 W1～W6 已验收合同才能继续，则停止相关施工并回仓库报告。
- W8、正式 Web NightG runtime、真实 NightG 资料接入继续锁定。

---

更新时间：2026-10-05
更新者：Sol（CURRENT_HANDOFF 瘦身；记忆系统历史流水移入归档，小网页现行区块原样保留）
