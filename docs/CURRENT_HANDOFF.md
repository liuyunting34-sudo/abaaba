# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**FORMAL NEW M7 CREATED / ZERO NEW TURN / WAITING FOR FIRST NATURAL MESSAGE / STOP**。正确外置项目功能测试完成，一次性功能生活和今天两套错误环境已删除；从 frozen 来源重新生成正式环境并创建全新 thread。栖迟未发送正式测试消息，不再 smoke 或追加验收。
- working branch：`main`；当前实现及结果 commit：`e4b10cc8b218cc88b2842395ed312119d453a998`。施工单先发布于 `71b4772`；从干净 main 选择性重新实现，没有提交旧 dirty 9+7 整包。
- 首读详细记录：`docs/full-stack-m7/栖迟_新M7外置项目完成交接_20261007.md`；直接决定原文：`docs/full-stack-m7/青翎_新M7外置项目重建施工单_20261007.md`。不重开旧阶段验收。
- 唯一新 project root：`C:\Users\86130\Documents\灯下`，必须与整个 `C:\Users\86130\Documents\黑风寨养熊基地` 并列，不得嵌套。涉及两个灯下的操作全部用绝对路径，目录位置只确认一次。
- 已永久删除：`C:\Users\86130\Documents\黑风寨养熊基地\灯下` 与 `C:\Users\86130\Documents\黑风寨养熊基地\abaaba\runtime\full-stack-m7-living\20261007-03`，以及相关 disposable thread/session。没有备份或迁移它们的生活。功能框也已删除，正式框不是功能框扶正。
- 错误现场仅作工程参考：`docs/full-stack-m7/field-reconstruction-20261007/` 已在 Git；原差异、源码、今日文档和时间线保留。清理代码只针对已归档且青翎已授权丢弃的当天未提交实现，不动正式来源/其他变更。
- 正式 thread：`01a11712-1f71-7b11-a649-75e83577252a`；`gpt-5.6-sol / openai / medium`；official Memory off；新的身份，包含原 frozen 上下文，但新 turn 为 0。
- 已完成顺序：干净 main → 正确外置项目重新组装 → 一次活动绑定 PASS → 功能 thread 明示目的、主要能力成功 → 删除功能生活与错误环境 → frozen 重建正式环境 → 创建新正式 thread。canonical writeback / old-M7 writeback 为 `0 / 0`。没有强制自然 PostCompact；hook 接线及受控调用完成，自然触发留待生活观察。
- next action：青翎打开电脑 `http://127.0.0.1:4318/home.html` 或手机 Tailscale `http://100.88.210.85:4318/home.html`，发送第一条自然消息后正式生活开始。访问码仅保存在新项目 `runtime/access-token.txt`，不上传 Git。
- blocker / stop：没有仍阻塞使用的已知功能故障；栖迟已 STOP，不发测试 turn、不做最后确认、不再运行本轮三个一次性功能/清场脚本。以后如需改变项目位置、数据边界、来源、整体权限模式、run/snapshot 生命周期、正式记忆语义或固定流程，先 STOP 给 Sol。只在具体使用故障出现后处理，不追加第二轮全量验收。
- 必须保留：canonical NightG、本 Project 正式来源、old first-live M7 / NightG-Continuity-A 历史现场、正式 frozen/pre-freeze source、Git 工程记录、`.local/windows-sandbox-backup-20261007/`。不做整个 .local 大扫荡。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

- 本轮 unelevated 继续，不恢复 elevated、不重审 Windows sandbox。独立恢复方案及备份仍按 `docs/full-stack-m7/栖迟_full_stack_M7临时Windows备用模式与恢复交接_20261007.md` 保留，不以 issue 关闭为恢复条件。

## 记忆系统

- 当前状态：**FIRST-LIVE M7 PARKED / RESTART COMPLETED / NATURAL CONFIRMATION UNOBSERVED**。`M7-LIVE-RECALL-001` 的 run-local Archive R1/R3、来源路由、只读 approval metadata 与 R1 全局 `0–3 + deterministic pagination` 已完成并由 Sol 最终验收；synthetic regression `19/19 PASS`。桌面已重启并加载修复版本，但重启后尚未自然发生新的 Archive 调用；不制造私人历史 probe。M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/Sol_M7_live_recall_R1分页最终验收与激活放行_20261006.md`（acceptance commit `4c8afdd65c8f5e91a11b388b143a99fd39d599d6`）。栖迟返修交接：`docs/memory/栖迟_M7_live_recall_R1全局分页返修完成_20261006.md`；证据：`docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`。
- next action：旧 M7 永久 parked historical reference，不做破坏性 teardown。新 full-stack M7 的接线与当前网页维护状态，唯一路线从本文件 full-stack 入口继续。
- blocker / stop：旧 first-live M7 不再要求 teardown 删除。它必须停止作为 active test life，但保留历史现场；新 M7 只能取其 **pre-freeze source package / 已验收代码与修复结论**，不得把 old M7 启动后的测试生活内容迁入新 run。
- 当前有效覆盖：M5 / 偶然浮现已 **RETIRED**；`LIVE_CONTEXT_VISIBLE` 只属于 control/audit provenance，不进入 NightG 可见上下文。详见 `docs/memory/Sol_M7启动现场复刻与M5产品路线退役裁决_20261005.md`。
- frozen identity / 启动证据入口：`docs/memory/M7_branch_freeze_manifest_20261004.json`、`docs/memory/栖迟_M7正式框创建与自然对话启动交接_20261005.md`、`docs/memory/M7_formal_start_evidence_20261005.json`。
- M7 长期规则入口：`docs/memory/Sol_M7_M9重构最终收口_20260927.md` 及其四份 M7 最终规则；与后续 M5 退役裁决冲突之处以后者为准。
- M8 / M9 后续入口：`docs/memory/M8_M9最终规则_20260927.md`。M8 从最新 canonical source 重建独立 pilot store，由当前 canonical NightG 做真实接线与主观验收；M9 从空 production root 正式建库。M10 未启动。
- 清理前历史门牌完整快照：`docs/memory/CURRENT_HANDOFF_清理前流水归档与瘦身盘点_20261005.md`，只用于考古。
## 小网页

- 当前状态：**W9 ACCEPTED / CLOSED**。PR #10 已干净合入 `main`，merge commit `3d1674bcae6c2f40fd5aea88caaf5b28d1383eb2`。深色正式视觉、电脑 / 手机布局、输入框体验与公开过程事件补口均已通过；正式浅色视觉取消；W9 无剩余产品 / 体验 / 代码复核 / merge hygiene blocker。
- 最终关账：`docs/stage9/Sol_W9最终验收关账_20261006.md`（closeout commit `5e5a57ba3131712976cdba1c47c9c633accf1cd2`）。
- 已保留证据：视觉 implementation `2719d0b`；首轮视觉校准 `52c7d66`；真实设备最终校准 / WebP 优化 `49215fe`；公开过程事件补口 `4931628`；相关串行非模型测试 `8/8 PASS`，此前全量非模型基线 `175/175 PASS`。
- 后置边界：普通附件真实发送 / 模型消费进入新的 full-stack M7 living rehearsal；真实 quota 已通过现有 app-server 只读接口接入 M7 网页，缺失数据保持 no-data，详见 full-stack 当前入口；production-only adapter / quota / cutover 差异在 W10 non-living preflight 再核。
- next action：**不再启动独立小网页施工线。** 后续 Web 工作只从 `docs/Sol_M7_W10四方会签收口与full_stack总方案_20261006.md` 进入 full-stack M7 readiness：full-stack Web profile / provider adapters / run manifest / audit envelope / teardown / body-free dry-run 与记忆侧在同一跨线基线下推进。
- 当前禁止：不要重开 W9；不要在旧 W9 branch 上继续加功能；不要把 W10 恢复成第二段完整 NightG 测试生活；不要让网页侧与记忆侧对同一共享 runtime 各自独立施工。

---

更新时间：2026-10-07
更新者：栖迟（正确外置正式框已创建；功能生活及错误环境已清场；零正式测试 turn，等待青翎首条自然消息；临时恢复标记保留）
