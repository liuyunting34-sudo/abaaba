# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**READINESS IMPLEMENTED / DOCUMENTARY REVIEW LOOKS GOOD / FORMAL CODE REVIEW PENDING**。Web profile、provider adapters、shared manifest、startup attestation、共同 audit envelope、context snapshot adapter、teardown/rollback 与 body-free synthetic dry-run 已完成；Sol 的文档复核未发现方向错误或越阶段施工。
- working branch：`qichi/full-stack-m7-readiness-20261006`。
- 当前实现提交：`eda488d58523e37b406bbdc6cab53f000a367ca6`。
- 当前首读：`docs/full-stack-m7/full_stack_M7_readiness_integration_map_20261006.md`；证据：`docs/full-stack-m7/full_stack_M7_readiness_evidence_20261006.json`。
- 已验证：新增 missing-dependency fail-closed 定向测试 `1/1 PASS`，且在创建 owned root 前拒绝；此前 full-stack readiness 窄测试 `8/8 PASS`、受影响 Web / memory 非模型回归 `35/35 PASS`、全量非模型测试 `185/185 PASS` 本次未重跑；正式 dry-run `PASS`，current-context bootstrap、startup failure rollback 与最终 teardown receipt 均为 `PASS`。
- next action：由 Sol 直接读取 GitHub 工作分支代码与测试并进行正式 code review；栖迟停止扩大施工，等待 Sol 的复核结论和后续明确放行。
- blocker / stop：当前无已知实现 blocker；正式 code review 尚未完成，因此仍停在正式放行门前。不得销毁旧 M7、移动旧 branch point、导入或读取 NightG 完整私人正文、建立真实 full-stack NightG thread、创建新 snapshot/run、启动新测试生活，或进入 M8 / M9 / M10 / W10 / W11；不得为 `M7-LIVE-RECALL-001` 制造私人历史 probe。
- 当前旧 M7：保持原样，未 teardown、未移动 branch point、未原地接 Web。`M7-LIVE-RECALL-001` 为 `ENGINEERING FIX ACCEPTED / DESKTOP RESTART OCCURRED / NATURAL CONFIRMATION NOT OBSERVED`，不阻塞 readiness，也不制造私人历史 probe。

## 记忆系统

- 当前状态：**M7_LIVE_RECALL_FIX_ACCEPTED_ACTIVATION_PENDING**。`M7-LIVE-RECALL-001` 的 run-local Archive R1/R3、来源路由、只读 approval metadata 与 R1 全局 `0–3 + deterministic pagination` 已完成并由 Sol 最终验收；synthetic regression `19/19 PASS`。当前仅待青翎重启桌面激活 `run_revision=2 / tool_epoch=2`，之后在未来一次自然 Archive 使用中确认不再被 interactive approval 阻塞即可正式关闭 finding。M7 正常自然对话可继续；M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/Sol_M7_live_recall_R1分页最终验收与激活放行_20261006.md`（acceptance commit `4c8afdd65c8f5e91a11b388b143a99fd39d599d6`）。栖迟返修交接：`docs/memory/栖迟_M7_live_recall_R1全局分页返修完成_20261006.md`；证据：`docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`。
- next action：青翎可以重启 Codex，使 Continuity A 加载 `run_revision=2 / tool_epoch=2`；之后继续原 M7 框自然使用，不制造私人历史 probe。跨线四方会签已收口；后续 full-stack M7 / W10 / W11 衔接以 `docs/Sol_M7_W10四方会签收口与full_stack总方案_20261006.md` 为准。当前 first live M7 继续正常自然使用，不因总方案立即销毁；先等待 W9 merge hygiene 与 full-stack readiness gate 准备。
- blocker / stop：当前无工程返修 blocker。重启前只是不把新 Archive recall 写成“已实际激活”；finding 的最终 CLOSED 等未来自然 Archive 使用确认。正式 thread 保持 `approval=never`，canonical fallback=0；不得重开 snapshot、移动 branch point或销毁正式 M7 thread。
- 当前有效覆盖：M5 / 偶然浮现已 **RETIRED**；`LIVE_CONTEXT_VISIBLE` 只属于 control/audit provenance，不进入 NightG 可见上下文。详见 `docs/memory/Sol_M7启动现场复刻与M5产品路线退役裁决_20261005.md`。
- frozen identity / 启动证据入口：`docs/memory/M7_branch_freeze_manifest_20261004.json`、`docs/memory/栖迟_M7正式框创建与自然对话启动交接_20261005.md`、`docs/memory/M7_formal_start_evidence_20261005.json`。
- M7 长期规则入口：`docs/memory/Sol_M7_M9重构最终收口_20260927.md` 及其四份 M7 最终规则；与后续 M5 退役裁决冲突之处以后者为准。
- M8 / M9 后续入口：`docs/memory/M8_M9最终规则_20260927.md`。M8 从最新 canonical source 重建独立 pilot store，由当前 canonical NightG 做真实接线与主观验收；M9 从空 production root 正式建库。M10 未启动。
- 清理前历史门牌完整快照：`docs/memory/CURRENT_HANDOFF_清理前流水归档与瘦身盘点_20261005.md`，只用于考古。
## 小网页

- 当前状态：**W9 ACCEPTED / CLOSED**。PR #10 已干净合入 `main`，merge commit `3d1674bcae6c2f40fd5aea88caaf5b28d1383eb2`。深色正式视觉、电脑 / 手机布局、输入框体验与公开过程事件补口均已通过；正式浅色视觉取消；W9 无剩余产品 / 体验 / 代码复核 / merge hygiene blocker。
- 最终关账：`docs/stage9/Sol_W9最终验收关账_20261006.md`（closeout commit `5e5a57ba3131712976cdba1c47c9c633accf1cd2`）。
- 已保留证据：视觉 implementation `2719d0b`；首轮视觉校准 `52c7d66`；真实设备最终校准 / WebP 优化 `49215fe`；公开过程事件补口 `4931628`；相关串行非模型测试 `8/8 PASS`，此前全量非模型基线 `175/175 PASS`。
- 后置边界：普通附件真实发送 / 模型消费进入新的 full-stack M7 living rehearsal；quota 有可靠公开接口时可在 M7 验证，没有则保持 no-data；production-only adapter / quota / cutover 差异在 W10 non-living preflight 再核。
- next action：**不再启动独立小网页施工线。** 后续 Web 工作只从 `docs/Sol_M7_W10四方会签收口与full_stack总方案_20261006.md` 进入 full-stack M7 readiness：full-stack Web profile / provider adapters / run manifest / audit envelope / teardown / body-free dry-run 与记忆侧在同一跨线基线下推进。
- 当前禁止：不要重开 W9；不要在旧 W9 branch 上继续加功能；不要把 W10 恢复成第二段完整 NightG 测试生活；不要让网页侧与记忆侧对同一共享 runtime 各自独立施工。

---

更新时间：2026-10-06
更新者：栖迟（full-stack M7 readiness 已完成补证并交回 Sol 正式代码复核；固定交接入口同步到 main）
