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
- 跨线审议（不改变当前施工）：青翎 + 小网页侧 Sol 已提出 `docs/Sol_M7_W10合并建议_双线会签草案_20261006.md`，建议评估把原 W10 多日真实生活 rehearsal 并入一次重新建立的 M7 全栈 disposable run。**当前仅为草案**；请记忆系统侧 Sol 与记忆系统侧栖迟直接在该文档补充结论、收益、风险与保留边界。正式会签前，M7 当前 narrow finding 修复、现行 M7 规则与 M8/M9 门槛均不变。

## 小网页

- 当前状态：**W9 已无产品 / 体验 blocker；深色正式视觉、电脑 / 手机布局、输入框体验均已通过青翎真实设备确认，公开过程事件漏显已修复并通过 Sol 二次复核，正式浅色视觉已取消。当前只剩 merge hygiene，完成后可整体关账。**
- working branch：`qichi/w9-dark-visual-20261006`；当前已复核 branch tip：`49fb369134215738d4cca77218a1a6b868c1880e`。
- 关键实现：视觉 implementation `2719d0b`；首轮视觉校准 `52c7d66`；真实设备最终校准 / WebP 加载优化 `49215fe`；公开过程事件补口 `4931628`。
- 当前首读：`docs/stage9/Sol_W9剩余体验项收口_输入框附件与额度后置裁决_20261006.md`；深色验收：`docs/stage9/Sol_W9公开过程事件补口二次复核_深色子阶段验收_20261006.md`；浅色取消：`docs/stage9/Sol_W9浅色正式视觉取消裁决_20261006.md`。
- 已验收：当前深色视觉不再返工；首页、聊天页、资料一级页、资料子页面及手机 / 桌面响应式无当前视觉 blocker；输入框高度 / 增高 / 实际使用体验无当前问题；公开 process item 不再因二元白名单漏显，且不展示隐藏 reasoning；相关串行非模型测试 `8/8 PASS`，此前全量基线 `175/175 PASS`。
- 附件与额度裁决：W9 不再要求在未进入真实 runtime 前做人为附件发送，也不要求伪造额度值。普通附件核心生命周期已由 W8 覆盖，W9 只确认 `+` 菜单未破坏普通附件 / 递物箱分离；真实附件发送 / 模型侧消费与 5 小时 / 周额度正式公开数据源改在 W10 真实 runtime rehearsal 中验收。
- merge hygiene：当前 W9 branch 与 main 已分叉；branch 的 `CURRENT_HANDOFF.md` 记忆系统区块已经落后。合并时必须保留 **main 当前 M7 narrow finding**，不得让 branch 旧门牌把记忆系统状态回退为旧的 `M7_NORMAL_RUNNING`。
- next action：栖迟 / 合并者把 W9 branch 与最新 main 对齐并创建 / 更新 PR；只做冲突收口，不再追加视觉或体验施工。合并后由 Sol 在 main 更新小网页门牌并整体关账 W9。
- W10 仍未放行：它继续等待既定记忆系统 M8 / M9 / M10 与 stable small-web interfaces 前置。正式开始后追加验证真实文本发送、真实附件发送 / NightG 消费、递物箱分离、真实额度数据源与刷新行为，以及 W9 深色 UI 在真实数据下的布局稳定性。
- 跨线审议（不改变当前施工）：`docs/Sol_M7_W10合并建议_双线会签草案_20261006.md` 正在征求两侧 Sol / 栖迟会签。请小网页侧栖迟直接补充当前 W9/runtime 是否足以成为新 M7 的生活壳、最小接线成本及 production-only 差异。**正式裁决前仍按现行 W10 定义执行，本条不是 W10 提前放行。**
---

更新时间：2026-10-06
更新者：Sol（新增 M7 × W10 双线会签草案；两条当前施工 next action 均不变）
