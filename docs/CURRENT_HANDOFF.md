# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**STOP / PROJECT LOCATION CONFLICT / FORENSIC DELIVERY ONLY / SOL JUDGMENT PENDING**。Sol 指出中性环境位于整个 `黑风寨养熊基地` 内，与旧 M7 外置项目结构相悖。停止新测试、修复、迁移、重建和验证。本轮仅交付已有现场资料，不证明位置安全、不提交实现、不提出修复方案。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

- working branch：`main`；readiness 来源分支 `qichi/full-stack-m7-readiness-20261006` 保留。
- 当前现场基线 commit：`4daf5161e91133529ebb26004214bff73bcf3fa5`（此前三份临时模式报告已推送）。本次资料包和本入口由其后的文档提交发布，当前交付 commit 见 GitHub 本入口最新提交。实际中性化/continuity/窄修代码仍为 9 modified + 7 untracked 源码；发布原样 diff 和惰性源码副本，不等于实现已合并或已正式验收。
- 首读详细记录（GitHub 可读）：`docs/full-stack-m7/field-reconstruction-20261007/README.md`。同目录 `tracked-working-tree.diff`、`untracked-code/`、`engineering-records.json`、`file-inventory.json`、`local-metadata/`、`local-driver-code/` 和 `documents/` 交付原差异、源码、旧调用记录、盘点、非正文绑定及今日 25 份文档。归档驱动和历史命令仅供阅读，不执行。
- 关键现场：最初 Web 新 root 已在 `abaaba/runtime/full-stack-m7-living/20261007-03`；14:07 的未提交 patch 加入 `path.dirname(repo)/灯下` 精确 reopen 例外；16:06 复制，16:07 才创建功能测试 thread。现在的 `C:\\Users\\86130\\Documents\\黑风寨养熊基地\\灯下` 只与 `abaaba` 并列，未退出整个工程。没有找到明确批准替代旧外置限制的记录。中性命名授权不作为层级变更授权。
- 原中性接线详细记录的原样云端副本：`docs/full-stack-m7/field-reconstruction-20261007/documents/栖迟_full_stack_M7中性环境与对话回看接线_20261007.md`。原四份本机未提交文档和 functional evidence 均保留原位；本轮不重写它们的历史判断。
- 既有窄检结果：临时 unelevated 完整重启后的命令/文件和接线结果仍记录在 `docs/full-stack-m7/栖迟_full_stack_M7临时Windows备用模式与恢复交接_20261007.md` 及 evidence JSON。它们是历史窄证据，不证明目录层级符合要求。此前 13 工具实际调用、synthetic hook 捕获也不替代项目边界判断；自然 PostCompact 触发仍未观察。
- next action：Sol 从本包复核原样代码、文档、调用时间线和批准缺口，判断相悖结构的形成与影响。当前交接不再限于上一轮临时模式窄复核，也不擅自开启整套测试。等待明确结论后才另定后续。
- blocker / stop：项目位置冲突待 Sol 判断。不得运行模型/app-server/脚本/smoke/测试，不移动灯下、不重建框、不更新实现；不 teardown 旧 first-live M7、不移动旧冻结点、不导入本体私人正文、不进入后续阶段。原 prepared 树、灯下功能框与功能资料、旧桌面 M7、本体和冻结来源保持。最终干净框尚未创建，正常对话/盲测尚未开始。
- 临时配置恢复备份：本机 `.local/windows-sandbox-backup-20261007/config.toml.original-elevated` 与同目录 `RESTORE.md`；原 SHA256 `DE68233A99CCC9BB17E006824BCD012CF8C10BA530ADF259E71E7E01F01FDB4B`。完整用户配置不上传。恢复条件仍为官方修复版实际安装、单独 elevated 窄测试通过，再改回 elevated、完整重启并再验证后移除标记，不以 issue 关闭为条件。本轮不执行恢复。Sol 恢复方案结论仍 PENDING。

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
更新者：栖迟（目录层级冲突现场交付；原样资料与 diff 发布供 Sol 判断；STOP，不修改实现，临时恢复标记保留）
