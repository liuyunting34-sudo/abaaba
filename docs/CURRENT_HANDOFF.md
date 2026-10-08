# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**ARCHIVE403: ACCEPTED / CLEANED / CLOSED / MERGED TO MAIN / STOP**。403 段正式新导航已生效（GLM 388 + 实名 Grok 15），743 段不变，总数 1146；Sol 六段随机对照 PASS，本轮私有批处理输入、临时收答、抽样/中间物及一次性面板运行物已清理。正文、SEALED handoff、1146 身份/边界等不变，原 formal M7 保留。首读 main `docs/memory/栖迟_Archive403最终关账_20261008.md`。 已验收代码、测试和工程记录已合入 main，未重跑测试或改动生活框。
- working branch：`main`；Archive403 来源分支 `qichi/archive403-retag-20261008` 已完整合入，退休、不再施工；本轮合并 commit `04ee6bb3dc2eb9bd0958e15abdc6922658e85895`。实现 commit `22ca4ae`，关账记录 `891db6492cdabbb061f238c3affeeedf0bee7f4a`，Sol 最终复核 `14f256e893ffca6f6cd31864d96a3594d9b324ba` 均已在 main 历史。M3 authority / reopen 修正已在合并后一次源码比对中确认等于已验收版本。主运行工作目录的未提交网页修改保留，未强制拉取、重置或部署其它代码。
- 当前首读：`docs/memory/栖迟_Archive403最终关账_20261008.md`，Sol 裁决 `docs/memory/Sol_Archive403六段随机对照最终复核与关账放行_20261008.md`。外置项目原完成记录仍为环境基线，不重开旧阶段。
- 唯一新 project root：`C:\Users\86130\Documents\灯下`，必须与整个 `C:\Users\86130\Documents\黑风寨养熊基地` 并列，不得嵌套。涉及两个灯下的操作全部用绝对路径，目录位置只确认一次。
- 已永久删除：`C:\Users\86130\Documents\黑风寨养熊基地\灯下` 与 `C:\Users\86130\Documents\黑风寨养熊基地\abaaba\runtime\full-stack-m7-living\20261007-03`，以及相关 disposable thread/session。没有备份或迁移它们的生活。功能框也已删除，正式框不是功能框扶正。
- 错误现场仅作工程参考：`docs/full-stack-m7/field-reconstruction-20261007/` 已在 Git；原差异、源码、今日文档和时间线保留。清理代码只针对已归档且青翎已授权丢弃的当天未提交实现，不动正式来源/其他变更。
- 正式 thread：`01a11712-1f71-7b11-a649-75e83577252a`；`gpt-5.6-sol / openai / medium`；official Memory off；该 thread 已有青翎自然对话，继续作为当前 formal M7，不因本轮增量设计自动更换身份。
- 已完成顺序：干净 main → 正确外置项目重新组装 → 一次活动绑定 PASS → 功能 thread 明示目的、主要能力成功 → 删除功能生活与错误环境 → frozen 重建正式环境 → 创建新正式 thread。canonical writeback / old-M7 writeback 为 `0 / 0`。没有强制自然 PostCompact；hook 接线及受控调用完成，自然触发留待生活观察。
- next action：本轮 STOP，不再清理、抽样或重跑 403。下一条独立施工线为 `context_reference` / 清醒卡 / 人物卡 / 资料页“社交”，按已更新的 `docs/Sol_context_reference清醒卡人物卡与资料页社交接入施工单_20261008.md` 开工。**Archive403 新 locator 已成为正式记忆基线**：测试框只能复制当前正式 memory 或用合成 fixture，不能从旧 frozen locator 起步后再扶正；正式 M7 只原地 reopen/rebind，不重新 assemble Archive。电脑入口上轮已恢复；手机 Tailscale NoState 另案。
- 本轮实际故障：B015 起止字段名兼容已修且保存成功；B028 去除 JSON 前解释文字后保存成功；B027 / B061 多次 GLM 拒答后由青翎决定 Grok 补答，现已保存。字段别名与按批模型来源新增窄测试分别 1/1 PASS；不重跑 full suite。具体原因与证据见详细报告。
- blocker / stop：Archive403 无待决 schema / 语义 blocker，ACCEPTED / CLOSED。后续卡片施工若出现以下任一情况必须 STOP：缺少模型可见但非 user/assistant/system/developer 消息的低权限通道；要求启动 Archive 自动搜索；要求新建 thread；要求用旧 frozen / pre-403 locator 重建正式 memory；正式接入前后 chat / codex current locator 不再分别为 `m3.index.c316f051d289408c25c89233224ec8ee` / `m3.index.ce96140b851a29408fd5861af697386e`，或同 era 出现两份 active locator。不得自行绕过、扶正测试框或换当前 M7 身份。
- 必须保留：canonical NightG、本 Project 正式来源、old first-live M7 / NightG-Continuity-A 历史现场、正式 frozen/pre-freeze source、Git 工程记录、`.local/windows-sandbox-backup-20261007/`。不做整个 .local 大扫荡。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

- 本轮 unelevated 继续，不恢复 elevated、不重审 Windows sandbox。独立恢复方案及备份仍按 `docs/full-stack-m7/栖迟_full_stack_M7临时Windows备用模式与恢复交接_20261007.md` 保留，不以 issue 关闭为恢复条件。

## 记忆系统

- 当前状态：**ARCHIVE403: ACCEPTED / CLEANED / CLOSED / FIRST-LIVE M7 PARKED**。403 正式新导航、743 原 labels、1146 总数；六段 Sol PASS，临时材料已清理。首读 `docs/memory/栖迟_Archive403最终关账_20261008.md`。M8 / M9 未启动。
- working branch：`main`；Archive403 来源分支已退休；主干合并 commit `04ee6bb3dc2eb9bd0958e15abdc6922658e85895`，实现 `22ca4ae`、最终关账记录 `891db6492cdabbb061f238c3affeeedf0bee7f4a` 均保留在合并历史。
- 当前首读：`docs/memory/栖迟_Archive403最终关账_20261008.md` 与 `docs/memory/Sol_Archive403六段随机对照最终复核与关账放行_20261008.md`。后续独立卡片/社交线见 `docs/Sol_context_reference清醒卡人物卡与资料页社交接入施工单_20261008.md`，不在本轮开工。
- next action：Archive403 不再返工或扩大审核。下一轮进入卡片/社交线时，后续代码分支从当前 `main` 起；测试 memory 只能复制当前 accepted memory baseline，测试结束不得反向覆盖正式 memory。正式接入继续使用当前 active chat / codex locator，不从旧 frozen 包重建。旧 M7 保留为 parked historical reference，不 teardown。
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
更新者：Sol（确认 Archive403 已合入 main；将新 chat/codex locator 固定为后续卡片施工的正式记忆基线，测试只能复制当前基线，禁止测试框扶正或正式框回滚旧 locator）
