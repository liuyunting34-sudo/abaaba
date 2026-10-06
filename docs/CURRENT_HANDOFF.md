# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**FULL-STACK M7 READINESS ACCEPTED / RELEASED**。Sol 已完成最终复核，FS-M7-READINESS-001/002/003/004 全部 CLOSED。真实 app-server、runtime attestation、独立进程 reopen、audit 去重、teardown、native compaction raw checkpoint 跨 thread bootstrap 均已通过。readiness 阶段结束，不再追加新的 readiness 验证项。
- working branch：`qichi/full-stack-m7-readiness-20261006`。
- 当前实现提交：`bd953e253a8ab6a0c0acd80037ec3d9e6788f4fa`（004 补口；上一轮实现 `27918e78c23ba381742fb9d7fd02b30822eceeea`）。
- 当前首读：`docs/full-stack-m7/Sol_full_stack_M7_readiness最终验收与新M7启动放行_20261007.md`。004 实现记录：`docs/full-stack-m7/栖迟_full_stack_M7_native_compaction补口与真实迁移证据_20261007.md`；证据：`docs/full-stack-m7/full_stack_M7_native_compaction_evidence_20261007.json`。
- 已验证：本轮定向测试 `3/3 PASS`；真实 body-free native-compaction smoke `PASS`，exact `gpt-5.6-sol / medium / openai`、Memory OFF。一次真实 compaction 取得 raw `compaction` checkpoint，迁入 fresh destination 后一个极小 synthetic turn 通过；source/destination teardown 最终均 PASS。destination 初次 workspace EBUSY 的 partial receipt 保留，局部清理重试通过，未增加模型调用。raw `context_compaction` 兼容由窄测试证明。此前 `19/19`、`185/185` 和 001/002/003 smoke 均未重跑。
- next action：按最终放行文档顺序执行：①先将已验收 readiness 实现干净合入 `main`；②给旧 first-live M7 做 body-free closeout；③teardown 旧 M7 内容性运行状态；④旧 teardown PASS 后，使用旧 M7 的 2026-10-04 冻结资料基线创建全新的 full-stack M7 run/snapshot/thread/runtime；⑤创建完成后 STOP，等待青翎自己发送第一条自然消息。
- blocker / stop：readiness 无剩余 blocker。执行阶段仍必须串行：**已验收代码未并入 main 前不得 teardown 旧 M7；旧 M7 teardown 未 PASS 前不得创建新 run。** 新 M7 禁止导入 2026-10-04 冻结点后的主框新增对话，禁止复用旧 M7 测试生活，禁止由栖迟代发第一条自然消息；仍不得进入 M8 / M9 / M10 / W10 / W11。**风险边界新增裁决：只要 canonical / NightG 本体资料与正式运行状态不受影响，测试副本内部的错乱、失败、报废、重建都属于允许的正常踩坑，不再为保护 disposable 测试框本身增加额外多轮保护性测试。** 详见 `docs/full-stack-m7/Sol_full_stack_M7测试副本风险边界裁决_20261007.md`。
- 放行后的资料来源：按青翎裁决 `docs/full-stack-m7/Sol_full_stack_M7资料基线冻结裁决_20261007.md`，复用旧 first-live M7 的 2026-10-04 冻结资料基线，不导入当前主框冻结点后的新增对话、不做最后 catch-up。新 full-stack M7 将发行全新 run/snapshot/thread/runtime identity，但 source cutoff / logical branch point 故意锚定旧冻结基线；只复用来源资料，不复用旧运行状态。此裁决已保留，本轮未执行真实创建。
- 当前旧 M7：保持原样，未 teardown、未移动 branch point、未原地接 Web。`M7-LIVE-RECALL-001` 为 `ENGINEERING FIX ACCEPTED / DESKTOP RESTART OCCURRED / NATURAL CONFIRMATION NOT OBSERVED`，不阻塞 readiness，也不制造私人历史 probe。

## 记忆系统

- 当前状态：**FIRST-LIVE M7 PARKED / RESTART COMPLETED / NATURAL CONFIRMATION UNOBSERVED**。`M7-LIVE-RECALL-001` 的 run-local Archive R1/R3、来源路由、只读 approval metadata 与 R1 全局 `0–3 + deterministic pagination` 已完成并由 Sol 最终验收；synthetic regression `19/19 PASS`。桌面已重启并加载修复版本，但重启后尚未自然发生新的 Archive 调用；不制造私人历史 probe。M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/Sol_M7_live_recall_R1分页最终验收与激活放行_20261006.md`（acceptance commit `4c8afdd65c8f5e91a11b388b143a99fd39d599d6`）。栖迟返修交接：`docs/memory/栖迟_M7_live_recall_R1全局分页返修完成_20261006.md`；证据：`docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`。
- next action：full-stack M7 readiness 已正式放行。先完成 readiness branch → main 的干净合并；之后按最终放行文档对 first-live M7 做 body-free closeout 与 teardown。`M7-LIVE-RECALL-001` 若此前仍未自然确认，就以 NATURAL CONFIRMATION UNOBSERVED 关入旧 M7 closeout，不制造 probe。
- blocker / stop：旧 first-live M7 自身无新增工程返修 blocker。它现在进入受控 closeout；在 readiness 实现合入 main 前不要 teardown。teardown 后不得把旧测试生活内容迁入新 M7，只保留 body-free 工程证据与 receipt。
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
更新者：Sol（readiness 已 RELEASE；新增测试副本风险边界：重点保护 NightG 本体/canonical，允许 disposable M7 在隔离范围内正常踩坑、失败和重建）
