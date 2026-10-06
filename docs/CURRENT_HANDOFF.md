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

- 当前状态：**W9 深色正式视觉子阶段已通过青翎电脑 / 手机真实设备验收与 Sol 二次窄复核；公开过程事件漏显已修复。青翎已取消正式浅色视觉要求。当前进入 merge hygiene，W9 整阶段仍未关账。**
- working branch：`qichi/w9-dark-visual-20261006`；当前已复核 branch tip：`49fb369134215738d4cca77218a1a6b868c1880e`。
- 关键实现：视觉 implementation `2719d0b`；首轮视觉校准 `52c7d66`；真实设备最终校准 / WebP 加载优化 `49215fe`；公开过程事件补口 `4931628`。
- 当前首读：`docs/stage9/Sol_W9浅色正式视觉取消裁决_20261006.md`；深色验收：`docs/stage9/Sol_W9公开过程事件补口二次复核_深色子阶段验收_20261006.md`；首次复核：`docs/stage9/Sol_W9深色视觉首次复核_公开过程事件补口_20261006.md`。
- 已验收：当前深色视觉不再返工；首页、聊天页、资料一级页、资料子页面及手机 / 桌面响应式无当前视觉 blocker；公开 process item 不再因 `commandExecution / fileChange` 二元白名单漏显，且不展示隐藏 reasoning；相关串行非模型测试 `8/8 PASS`，此前全量基线 `175/175 PASS`。
- 当前正式视觉规则：**不再制作正式浅色版**。现行深色视觉是当前唯一正式视觉；不得对深色资产做 invert / hue-rotate / 简单提亮后称为浅色版。当前 theme toggle 的最终去留尚未由本裁决自动决定，不得由施工者自行删除或扩建。
- merge hygiene：当前 W9 branch 与 main 已分叉；branch 的 `CURRENT_HANDOFF.md` 记忆系统区块已经落后。合并时必须保留 **main 当前 M7 narrow finding**，不得让 branch 旧门牌把记忆系统状态回退为旧的 `M7_NORMAL_RUNNING`。
- next action：栖迟 / 合并者把 W9 branch 与最新 main 对齐并创建 / 更新 PR；只做冲突收口，不再追加视觉优化。合并后由 Sol 在 main 更新小网页最终门牌。
- 已知非 blocker：5 小时 / 周额度真实值仍无冻结公开接口，继续显示 `—`；资料历史单页下拉与小账本未单列说明块按青翎真实体验不返工。
- W9 overall 仍未关账：正式浅色视觉已从剩余范围删除；附件缩略图 / 查看体验、输入框 / 键盘最终体验、真实额度及接近正式 runtime 后的剩余体验项仍待后续收口。W10/W11、真实 NightG/M7/canonical、production memory、正式 heartbeat、真实游戏内容继续锁定。
---

更新时间：2026-10-06
更新者：Sol（青翎取消 W9 正式浅色视觉；深色子阶段状态不变；记忆系统区块原样保留）
