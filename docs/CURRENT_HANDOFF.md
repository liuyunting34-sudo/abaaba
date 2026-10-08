# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**CARDS + AUTO RECALL: PAUSED / DO NOT IMPLEMENT / DO NOT AUTO-REVIVE**。青翎 + Sol 已明确暂停清醒卡、人物卡自动递入，以及低频 / 自动主动召回。当前不再把“缺通道”当成待施工 blocker，而是产品层明确暂停；旧卡片施工单保留为历史设计记录，不能据此自行复活。Archive403 正式基线保持不变。
- working branch：当前无卡片 / 自动召回 active construction branch。`qichi/context-reference-cards-20261008` 仅保留开工前对齐历史，不继续施工；不得因为分支仍存在就恢复实现。
- 当前首读：`docs/memory/Sol_卡片与自动召回暂停裁决_20261009.md`。旧 `docs/Sol_context_reference清醒卡人物卡与资料页社交接入施工单_20261008.md` 仅作历史设计记录；Archive403 最终关账与 Sol PASS 保持有效，不重开验收。
- 唯一新 project root：`C:\Users\86130\Documents\灯下`，必须与整个 `C:\Users\86130\Documents\黑风寨养熊基地` 并列，不得嵌套。涉及两个灯下的操作全部用绝对路径，目录位置只确认一次。
- 已永久删除：`C:\Users\86130\Documents\黑风寨养熊基地\灯下` 与 `C:\Users\86130\Documents\黑风寨养熊基地\abaaba\runtime\full-stack-m7-living\20261007-03`，以及相关 disposable thread/session。没有备份或迁移它们的生活。功能框也已删除，正式框不是功能框扶正。
- 错误现场仅作工程参考：`docs/full-stack-m7/field-reconstruction-20261007/` 已在 Git；原差异、源码、今日文档和时间线保留。清理代码只针对已归档且青翎已授权丢弃的当天未提交实现，不动正式来源/其他变更。
- 正式 thread：`01a11712-1f71-7b11-a649-75e83577252a`；`gpt-5.6-sol / openai / medium`；official Memory off；该 thread 已有青翎自然对话，继续作为当前 formal M7，不因本轮增量设计自动更换身份。
- 已完成顺序：干净 main → 正确外置项目重新组装 → 一次活动绑定 PASS → 功能 thread 明示目的、主要能力成功 → 删除功能生活与错误环境 → frozen 重建正式环境 → 创建新正式 thread。canonical writeback / old-M7 writeback 为 `0 / 0`。没有强制自然 PostCompact；hook 接线及受控调用完成，自然触发留待生活观察。
- next action：**不施工卡片或自动召回。** 不制作清醒卡、不扫描人物 DRAFT、不做人物卡命中 / 24h 冷却、不做“社交”页、不做固定轮次 pulse / 冷却闸门 / 当前相关即递 / 后台候选捕捉。只有青翎 + Sol 新的明确裁决才允许重开；不能因底层后来出现类似接口、旧施工单完整或某个模型认为“有帮助”就自行恢复。手机 Tailscale 另案，unelevated 继续。
- 本轮实际故障：B015 起止字段名兼容已修且保存成功；B028 去除 JSON 前解释文字后保存成功；B027 / B061 多次 GLM 拒答后由青翎决定 Grok 补答，现已保存。字段别名与按批模型来源新增窄测试分别 1/1 PASS；不重跑 full suite。具体原因与证据见详细报告。
- blocker / stop：卡片与自动召回当前不是“等待技术 blocker 解除”的施工项，而是 **PAUSED**。未经青翎 + Sol 新裁决，任何 collaborator 不得以 `additionalContext`、`thread/inject_items`、工具结果、影子 thread、自定义 patch 或其它替代方式自行恢复。
- 必须保留：canonical NightG、本 Project 正式来源、old first-live M7 / NightG-Continuity-A 历史现场、正式 frozen/pre-freeze source、Git 工程记录、`.local/windows-sandbox-backup-20261007/`。不做整个 .local 大扫荡。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

- 本轮 unelevated 继续，不恢复 elevated、不重审 Windows sandbox。独立恢复方案及备份仍按 `docs/full-stack-m7/栖迟_full_stack_M7临时Windows备用模式与恢复交接_20261007.md` 保留，不以 issue 关闭为恢复条件。

## 记忆系统

- 当前状态：**CARDS + AUTO RECALL PAUSED / EXPLICIT R1-R3 REMAIN**。清醒卡、人物卡自动递入、低频 / 自动主动召回均暂停；不是 pending construction。现有 Archive R1 / R3 显式召回、Diary、foreground 保持不变，M5 / 偶然浮现继续 RETIRED。Archive403 已 ACCEPTED / CLEANED / CLOSED / MERGED TO MAIN，403 更新 / 743 不变 / 总数 1146，不重跑；M8 / M9 未启动。
- working branch：当前无 cards / auto-recall active branch；旧 `qichi/context-reference-cards-20261008` 只作历史，不继续施工。
- 当前首读：`docs/memory/Sol_卡片与自动召回暂停裁决_20261009.md`。旧卡片施工单与开工前对齐记录只用于理解历史，不是当前执行入口。Archive403 关账和已验收能力只沿用，不复审。
- next action：维持现有显式 R1 / R3 与自然生活，观察 NightG 实际使用；需要时由青翎人工控场。当前不生成 DRAFT、不做卡片、不做自动 / 半自动 recall pulse、不接注入或 UI。未来若重新讨论，必须先有青翎 + Sol 新裁决。旧 M7 继续 parked historical reference，不 teardown。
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
- next action：**不重开独立 W9 施工线。** 原计划中的顶部“清醒卡”第三格与资料页“社交”均随卡片方案一起暂停，不施工、不做半成品入口。小网页保持当前已验收功能；未来只有青翎 + Sol 新裁决才允许恢复相关 UI。
- 当前禁止：不要重开 W9；不要在旧 W9 branch 上继续加功能；不要先做清醒卡 / 社交页空壳；不要把暂停的卡片或自动召回以别名、降级通道、实验入口重新接回；不要把 W10 恢复成第二段完整 NightG 测试生活。

---

更新时间：2026-10-09
更新者：Sol（青翎 + Sol 明确暂停清醒卡、人物卡自动递入与低频 / 自动召回；显式 R1 / R3 保留；未经新裁决不得自动复活）
