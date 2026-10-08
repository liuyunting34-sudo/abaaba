# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**ARCHIVE403: 403/403 COLLECTED / SOL REVIEW ACCEPTED / FORMAL LOCATOR UPDATE RELEASED**。79/79 批有效保存，GLM 388 + Grok 15；Sol 已复核并接受 B027 / B061 两批实名 Grok 例外及 authority / 收答实现。正式 locator 尚未切换，下一步按原施工单完成 403+743 合成、新 locator 验证、active 切换、当前 formal M7 原地重新绑定、六段随机对照与清理。首读工作分支 `docs/memory/Sol_Archive403收答与Grok两批例外复核放行_20261008.md`。
- working branch：`qichi/archive403-retag-20261008`；当前实现 / 收答完成报告 commit：`984fb0af47e1d23e63d926e03ec967bd5f128039`；初始准备代码 `20589796e1462a52d1135e22ba84b84c0cbc71d5`。当前正式 M7 运行环境仍沿已完成实现 `e4b10cc8b218cc88b2842395ed312119d453a998`，本轮代码未部署到生活框，不重建 thread。旧网页间距本地修改未覆盖。
- 当前首读：`docs/memory/Sol_Archive403导航authority与SEALED_handoff解耦窄裁决_20261008.md`（commit `f77c2bb67f131e5f97dd86236ff907b3a898b15f`），再读已同步修正的 `docs/memory/Sol_Archive403最终边界导航重贴施工单_20261008.md`（当前修订 commit `d8a6944a294c7337aa957920da2fed833ab0b7bb`）。随后继续 `docs/Sol_context_reference清醒卡人物卡与资料页社交接入施工单_20261008.md`。2026-10-07 外置项目完成记录继续作为环境基线，不重开旧阶段验收。
- 唯一新 project root：`C:\Users\86130\Documents\灯下`，必须与整个 `C:\Users\86130\Documents\黑风寨养熊基地` 并列，不得嵌套。涉及两个灯下的操作全部用绝对路径，目录位置只确认一次。
- 已永久删除：`C:\Users\86130\Documents\黑风寨养熊基地\灯下` 与 `C:\Users\86130\Documents\黑风寨养熊基地\abaaba\runtime\full-stack-m7-living\20261007-03`，以及相关 disposable thread/session。没有备份或迁移它们的生活。功能框也已删除，正式框不是功能框扶正。
- 错误现场仅作工程参考：`docs/full-stack-m7/field-reconstruction-20261007/` 已在 Git；原差异、源码、今日文档和时间线保留。清理代码只针对已归档且青翎已授权丢弃的当天未提交实现，不动正式来源/其他变更。
- 正式 thread：`01a11712-1f71-7b11-a649-75e83577252a`；`gpt-5.6-sol / openai / medium`；official Memory off；该 thread 已有青翎自然对话，继续作为当前 formal M7，不因本轮增量设计自动更换身份。
- 已完成顺序：干净 main → 正确外置项目重新组装 → 一次活动绑定 PASS → 功能 thread 明示目的、主要能力成功 → 删除功能生活与错误环境 → frozen 重建正式环境 → 创建新正式 thread。canonical writeback / old-M7 writeback 为 `0 / 0`。没有强制自然 PostCompact；hook 接线及受控调用完成，自然触发留待生活观察。
- next action：栖迟按 Sol 放行继续，不再等待复核：用 403 新 labels + 743 原 labels 生成完整 current navigation；验证 1146 locator_id / start-end 不变、743 labels 不变、handoff/canonical 不变；切换新 run-local locator 并让旧 locator 退出 active 目录；必要时只重新绑定 / reopen 当前 formal M7 的 Archive provider，不换 thread；然后从 403 新导航随机抽 6 段对照，PASS 后清理临时私人批处理材料并提交最终完成交接。不得重跑 388 段或旧阶段。卡片/社交继续后置。
- 本轮实际故障：B015 起止字段名兼容已修且保存成功；B028 去除 JSON 前解释文字后保存成功；B027 / B061 多次 GLM 拒答后由青翎决定 Grok 补答，现已保存。字段别名与按批模型来源新增窄测试分别 1/1 PASS；不重跑 full suite。具体原因与证据见详细报告。
- blocker / stop：若 provider 不存在“模型可见但不成为 user / assistant / system / developer 消息”的低权限 context 通道，或实现人物卡必须启动 Archive 自动搜索，立即 STOP 给 Sol；不得用伪装消息角色绕过。若新增能力只有通过新建 thread 才能生效，也先 STOP，不得自行重建当前 M7。其余按两份新施工单的停止条件执行，不追加 full suite 或重复 smoke。
- 必须保留：canonical NightG、本 Project 正式来源、old first-live M7 / NightG-Continuity-A 历史现场、正式 frozen/pre-freeze source、Git 工程记录、`.local/windows-sandbox-backup-20261007/`。不做整个 .local 大扫荡。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

- 本轮 unelevated 继续，不恢复 elevated、不重审 Windows sandbox。独立恢复方案及备份仍按 `docs/full-stack-m7/栖迟_full_stack_M7临时Windows备用模式与恢复交接_20261007.md` 保留，不以 issue 关闭为恢复条件。

## 记忆系统

- 当前状态：**ARCHIVE403: SOL REVIEW ACCEPTED / FORMAL LOCATOR UPDATE RELEASED / FIRST-LIVE M7 PARKED**。首读工作分支中的 `docs/memory/Sol_Archive403收答与Grok两批例外复核放行_20261008.md`。GLM 388 段、实名 Grok 15 段已被接受为本次正式导航输入；当前正式导航尚未切换，不重跑模型、旧阶段或私人历史 probe。M8 / M9 未启动。
- working branch：`qichi/archive403-retag-20261008`；实现 commit `984fb0af47e1d23e63d926e03ec967bd5f128039`。
- 当前首读：先读 `docs/memory/Sol_Archive403最终边界导航重贴施工单_20261008.md` 与 `docs/Sol_context_reference清醒卡人物卡与资料页社交接入施工单_20261008.md`。旧 `docs/memory/Sol_M7_live_recall_R1分页最终验收与激活放行_20261006.md` 继续证明既有 R1/R3 工程能力，但其“R0 普通轮次不进入任何轻量参考”的产品边界已被 2026-10-08 新设计做窄例外：人物卡精确命中可直接读取已存在卡片，不得因此搜索 Archive。
- next action：旧 M7 永久 parked historical reference，不做破坏性 teardown。当前 memory 工作只做两件事：403 个最终边界错位门牌重贴；实现 `context_reference` 及人物卡窄例外。清醒卡 / 人物卡不改变 Archive 真源，不把触发次数变成重要性，不写回 canonical。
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
- next action：**不重开独立 W9 施工线。** 本次 Web 改动属于 full-stack M7 的当前跨线变更，按 `docs/Sol_context_reference清醒卡人物卡与资料页社交接入施工单_20261008.md` 实现：聊天页顶部现有线路栏由两格改为三格“主线 / 测试分支 / 清醒卡”，清醒卡采用二次明确动作避免误触；资料页增加“社交”子页，展示人物卡作用 / 维护规则 / 名字列表 / 人物详情；与记忆侧在同一 runtime 基线下原地增量施工。
- 当前禁止：不要重开 W9；不要在旧 W9 branch 上继续加功能；不要把人物卡做成 CRM / 人物评分系统；不要把清醒卡伪装成青翎 user message；不要把 W10 恢复成第二段完整 NightG 测试生活；不要让网页侧与记忆侧对同一共享 runtime 各自独立施工。

---

更新时间：2026-10-08
更新者：Sol（403/403 收答与两批 Grok 例外复核通过；正式 locator 更新已放行，等待栖迟完成切换、六段随机对照和清理）
