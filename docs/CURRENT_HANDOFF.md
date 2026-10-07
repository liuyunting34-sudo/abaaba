# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**FIRST-DAY LIVING M7 + WEB FIXES ACCEPTED / NATURAL USE CONTINUES**。Sol 已复核今天两轮交付：真实 frozen-source living M7、手机 Tailscale、真实共享额度、小账本、系统默认字体、首页手写文字图片化均 ACCEPTED。既有 readiness 保持 CLOSED，不重开。
- working branch：`main`；已验收来源分支仍为 `qichi/full-stack-m7-readiness-20261006`。
- 当前实现提交：`0ac5ec340a577b6084dc5110716cd3c2f6abb985`（本批账本与网页呈现修复）；此前真实额度实现 `715ee572bf8b738dc8e260396daf605de52c271b` 原样沿用。
- 当前首读：`docs/full-stack-m7/Sol_full_stack_M7首日两轮提交正式复核_20261007.md`。栖迟首日交付入口仍为 `docs/full-stack-m7/栖迟_full_stack_M7网页首日补修交接_20261007.md`。
- 证据：三个合成账本测试、一个直接受影响的 W6 adapter 测试、一个首页页面/资源测试均已通过；相关样式定向检查通过。青翎的使用反馈、栖迟的技术证据与 Sol 待进行的正式复核分别记录。没有为本次推送重跑全量、模型 smoke 或旧准备检查。
- 既有新框准备依据：`docs/full-stack-m7/栖迟_full_stack_M7最小复用接线与新框准备完成_20261007.md` 与 `docs/full-stack-m7/full_stack_M7_living_startup_evidence_20261007.json`；执行依据 `docs/full-stack-m7/Sol_full_stack_M7真实启动最小复用施工单_20261007.md`。这是启动时证据，本批不重新判断自然对话或记忆验收进展。
- 既有接线：同一 root=`runtime/full-stack-m7-living/20261007-03`；未来重开使用 `node scripts/start-full-stack-m7-living.mjs --root=runtime/full-stack-m7-living/20261007-03 --tailscale`，不要带 `--create`。访问码仅在该 root 的 `runtime/access-token.txt`，不上传。本批未新建 run/snapshot/thread，也未因推送重启后端。
- next action：青翎尚未发送第一条自然消息。此前“相对路径窄查”已被 `docs/full-stack-m7/Sol_full_stack_M7首句前盲测身份泄露闭包施工单_20261007.md` 接管。先处理 model-facing cwd/AGENTS 路径中的 `full-stack-m7-living` 暴露，并对自动上下文、736-item startup context、Archive/Diary、model-readable workspace、tool 文案/错误做一次**无模型调用的身份泄露闭包**；同时完成 relative-path escape 检查。PASS 后 fresh thread 停在首句前，青翎再开始自然对话。
- blocker / stop：**第一条自然消息暂缓。** 已确认当前 prepared thread 的 model-facing cwd 名称含 `full-stack-m7-living`，而 Codex AGENTS 自动注入会携带来源目录信息，存在直接盲测身份泄露风险；workspace 内另有 `testOnly/sourceBaseline/composition-state` 等工程 metadata，历史 Archive/Diary/startup context 也需只查 direct identity leak。当前 prepared thread 无自然 turn、栖迟模型 turn=0，不抢救，修完后在中性 model-facing cwd 建 fresh thread。该闭包禁止模型 smoke、全量 regression、重新预处理或修改 canonical。旧 M7 仍为 **PARKED HISTORICAL REFERENCE / DO NOT DELETE**。
- 准备与基线：原已验证 frozen context、pre-freeze 资料身份、provider 接线与修复结论继续复用；不因换框或本批交接再做环境盘点、重新审核或已结束的验证。旧 `M7-LIVE-RECALL-001` 结论保持历史现场记录，不补私人 probe。
- 真实额度与手机接线的既有记录：`docs/full-stack-m7/栖迟_full_stack_M7真实额度显示补修_20261007.md`、`docs/full-stack-m7/栖迟_full_stack_M7手机Tailscale接线补修_20261007.md`；不作为本批新增施工重做。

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
更新者：Sol（首日交付仍 ACCEPTED；首句前发现 model-facing 工程命名/元数据可能泄露测试身份，改为一次 identity-blindness + relative-path 闭包，禁止扩大测试）
