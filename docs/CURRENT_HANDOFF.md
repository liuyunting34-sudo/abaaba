# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**THREE RUNTIME FINDINGS CLOSED / NATIVE COMPACTION BOOTSTRAP BLOCKER REMAINS**。Sol 二次复核已关闭上一轮 FS-M7-READINESS-001/002/003：真实 app-server、runtime attestation、独立 process reopen/audit dedupe 均接受。新发现唯一窄 blocker FS-M7-READINESS-004：current-context adapter 把 app-server UI `contextCompaction` marker 与 raw Responses API compaction 混型；真实 app-server smoke 也尚未迁过一个真实 native compaction checkpoint。readiness 暂不最终放行。
- working branch：`qichi/full-stack-m7-readiness-20261006`。
- 当前实现提交：`27918e78c23ba381742fb9d7fd02b30822eceeea`。
- 当前首读：`docs/full-stack-m7/Sol_full_stack_M7_readiness二次复核_native_compaction补口_20261006.md`。上一轮返修：`docs/full-stack-m7/栖迟_full_stack_M7_readiness三项返修与真实runtime补证_20261006.md`；真实 runtime 证据：`docs/full-stack-m7/full_stack_M7_runtime_repair_evidence_20261006.json`。
- 已验证：本轮相关窄测试 `19/19 PASS`；真实 body-free app-server smoke `PASS`，exact `gpt-5.6-sol / medium / openai`、Memory read/generation OFF、context injection、stream/terminal、独立进程 reopen/resume、audit 去重、teardown 均通过。两次 pre-turn 失败已 rollback PASS；成功 smoke 只发一个 synthetic model turn。原全量 `185/185` 基线未重跑。
- next action：栖迟只处理 FS-M7-READINESS-004：让 CurrentContextSnapshotAdapter 接受 raw `compaction` / `context_compaction`、拒绝或显式转换 UI `contextCompaction` marker，并用真实 app-server 的 body-free synthetic source thread 产生一个真实 native compaction checkpoint，迁入 fresh destination thread 后完成极小 turn + teardown。只跑直接相关窄测试，完成后停止交 Sol 复核。**放行后的真实新 full-stack M7 不再 catch up 当前主框新增内容，资料来源按 `docs/full-stack-m7/Sol_full_stack_M7资料基线冻结裁决_20261007.md` 复用旧 first-live M7 的 2026-10-04 冻结资料基线。**
- blocker / stop：当前唯一 readiness blocker 为 **native compaction raw checkpoint 真路径未闭合**。不得销毁旧 M7、导入当前主框冻结点后的新增对话、建立真实 full-stack NightG thread、创建真实新 snapshot/run、启动新测试生活，或进入 M8 / M9 / M10 / W10 / W11；不得为 `M7-LIVE-RECALL-001` 制造私人历史 probe；不得重跑已达到停止条件的 `185/185` 全量非模型测试；不得重开已关闭的 001/002/003。新 full-stack M7 将发行全新 run/snapshot/thread/runtime identity，但 source cutoff / logical branch point 故意锚定旧 M7 的 2026-10-04 冻结资料基线，不做最后 catch-up。
- 当前旧 M7：保持原样，未 teardown、未移动 branch point、未原地接 Web。`M7-LIVE-RECALL-001` 为 `ENGINEERING FIX ACCEPTED / DESKTOP RESTART OCCURRED / NATURAL CONFIRMATION NOT OBSERVED`，不阻塞 readiness，也不制造私人历史 probe。

## 记忆系统

- 当前状态：**FIRST-LIVE M7 PARKED / RESTART COMPLETED / NATURAL CONFIRMATION UNOBSERVED**。`M7-LIVE-RECALL-001` 的 run-local Archive R1/R3、来源路由、只读 approval metadata 与 R1 全局 `0–3 + deterministic pagination` 已完成并由 Sol 最终验收；synthetic regression `19/19 PASS`。桌面已重启并加载修复版本，但重启后尚未自然发生新的 Archive 调用；不制造私人历史 probe。M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/Sol_M7_live_recall_R1分页最终验收与激活放行_20261006.md`（acceptance commit `4c8afdd65c8f5e91a11b388b143a99fd39d599d6`）。栖迟返修交接：`docs/memory/栖迟_M7_live_recall_R1全局分页返修完成_20261006.md`；证据：`docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`。
- next action：当前 first-live M7 保持 parked，不再承担 shared runtime 施工；若未来自然发生 Archive 使用则顺便观察 no-approval，未发生则不制造 probe。等待 full-stack M7 readiness 三个 finding 完成并由 Sol 正式放行后，再执行 current M7 closeout / teardown 与新 snapshot/run 创建。
- blocker / stop：当前 first-live M7 自身无新增工程返修 blocker；`M7-LIVE-RECALL-001` 的最终 CLOSED 仍等待未来自然 Archive 使用确认，但不阻塞 readiness。正式 thread 保持 `approval=never`，canonical fallback=0；在 full-stack readiness 正式放行前不得重开 snapshot、移动 branch point 或销毁 first-live M7 thread。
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

更新时间：2026-10-07
更新者：Sol（记录青翎资料基线裁决：新 full-stack M7 使用旧 M7 的 2026-10-04 冻结资料，不同步最近主框测试讨论；readiness 仍只剩 FS-M7-READINESS-004）
