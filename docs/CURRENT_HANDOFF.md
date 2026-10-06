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

- 当前状态：**W9 深色视觉已通过青翎电脑 / 手机真实设备验收与 Sol 首次复核；Sol 指出的公开过程事件漏显已补口，等待窄复核。W9 整阶段尚未关账。**
- working branch：`qichi/w9-dark-visual-20261006`。
- 视觉 implementation：`2719d0b`；首轮视觉校准：`52c7d66`；真实设备最终校准与加载优化：`49215fe`；公开过程事件补口：`4931628`。
- 当前首读：`docs/stage9/栖迟_W9公开过程事件补口结果_20261006.md`；Sol 首次复核：`docs/stage9/Sol_W9深色视觉首次复核_公开过程事件补口_20261006.md`。
- 已确认：当前深色视觉不再返工；电脑 / 手机结果与 WebP 加载优化已经落库。手写字体名为 `十八亿少女的梦`，字体文件未上传、未进入 Git。
- 本次补口：`webSearch` 与其它 app-server 已公开 process item 不再被二元白名单静默丢弃；未知公开 item 只显示类型与状态；`agentMessage`、`userMessage` 不进入过程卡，`contextCompaction` 不重复。
- 验证：相关非模型测试串行 `8/8 PASS`。此前全量非模型基线为 `175/175 PASS`；本次全量并行尝试因本机 Node 内存耗尽，不作为验收证据。
- next action：Sol 只窄复核公开过程事件补口；不再重复视觉验收。额度真实值仍需另行明确公开数据来源与刷新合同。
- blocker / stop：W9 整阶段尚未关账；不得顺手扩入浅色、附件查看、额度、资料层级、小账本、W10/W11、真实 NightG/M7/canonical、production memory 或正式 heartbeat。
---

更新时间：2026-10-06
更新者：栖迟（完成 Sol 指出的公开过程事件窄补口，转 Sol 复核）
更新者：栖迟（按青翎首轮截图反馈完成 W9 局部比例校准，等待青翎复看）
更新者：栖迟（W9 深色视觉完成施工，转青翎 + Sol 视觉验收）
更新者：Sol（正式放行 W9 深色视觉施工；记忆系统区块原样保留）
更新者：Sol（W8 二次复核通过并关账；W9 暂不进入代码施工；记忆系统区块原样保留）
