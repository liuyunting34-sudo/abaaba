# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**NEW FULL-STACK M7 PREPARED / WAITING FOR QINGLING FIRST NATURAL MESSAGE**。已按最小复用施工单创建新 thread、注入原冻结 736-item context，并取得本轮真实 runtime attestation PASS；第一条自然消息尚未发送。此前 readiness 保持 ACCEPTED / RELEASED，四个 finding 全 CLOSED，不重开。
- working branch：当前执行在 `main`；已验收来源分支 `qichi/full-stack-m7-readiness-20261006`。
- 当前实现提交：`715ee572bf8b738dc8e260396daf605de52c271b`（现有新框真实账号共享额度显示）；手机接线 `a0d9d2bce6408cf74bc161ce63e7f01a784b2525`，新框准备完成基线 `53d6fdd6664145f480570aa12fa3abfc6b14531a`，readiness 已合入 main `084c31134d732f3d32ef81da9f88feeaeb50d79d`。
- 当前首读：`docs/full-stack-m7/栖迟_full_stack_M7最小复用接线与新框准备完成_20261007.md`；无正文证据：`docs/full-stack-m7/full_stack_M7_living_startup_evidence_20261007.json`。执行依据为 `docs/full-stack-m7/Sol_full_stack_M7真实启动最小复用施工单_20261007.md`，旧 M7 保留规则覆盖此前 teardown 要求。
- 最新局部补修：`docs/full-stack-m7/栖迟_full_stack_M7真实额度显示补修_20261007.md`。已将正式只读 `account/rateLimits/read` 接入三个现有页面，显示账号共享的剩余百分比；无数据仍显示横线。新增窄测试 `3/3 PASS`，同一现有新框 HTTP 返回真实额度，thread/token 不变；青翎刷新后试用。不重开 readiness/W9，不追加模型 smoke 或全量检查。
- 已验证：本轮定向测试 `3/3 PASS`；真实 body-free native-compaction smoke `PASS`，exact `gpt-5.6-sol / medium / openai`、Memory OFF。一次真实 compaction 取得 raw `compaction` checkpoint，迁入 fresh destination 后一个极小 synthetic turn 通过；source/destination teardown 最终均 PASS。destination 初次 workspace EBUSY 的 partial receipt 保留，局部清理重试通过，未增加模型调用。raw `context_compaction` 兼容由窄测试证明。此前 `19/19`、`185/185` 和 001/002/003 smoke 均未重跑。
- 本轮实际验证：一次 path/tool scan 的 9 项全部 PASS，canonical refs=0、old-M7 refs=0；新 thread 已创建、736-item / 1 native compaction context 已注入。实际 `gpt-5.6-sol / medium / openai`、Memory 双 OFF、approval=never、fallback/write-back=0。两次 pre-thread 局部失败（空目录复制 / 无日期资料投影）均已最小修复，失败新副本 cleanup receipt PASS，没有 thread 或模型 turn。未重跑旧测试与 smoke。
- next action：栖迟 STOP。青翎电脑进入 `http://127.0.0.1:4318`；手机通过 Tailscale 进入 `http://100.88.210.85:4318`，使用同一新框。访问码在 `runtime/full-stack-m7-living/20261007-03/runtime/access-token.txt`，本轮未变、不上传。手机真实试用待青翎确认。不要再追加检查或记忆考试。以后发生具体故障再修复，不新增第三方审核门。
- blocker / stop：readiness 无剩余 blocker。**此前“旧 M7 teardown 后才能新建”的破坏性要求已被青翎最新裁决覆盖：旧 M7 保留，不删；通过停止写入/不再 active 来避免双 lineage。** 新 M7 禁止导入 2026-10-04 冻结点后的主框新增对话，禁止从 old M7 测试生活取新内容，禁止由栖迟代发第一条自然消息。不要新增 body-free smoke、全量 regression、第三方审核门或测试副本保护层；仍不得进入 M8 / M9 / M10 / W10 / W11。
- 当前接线：living profile/composition、薄 Diary/foreground adapter 与 Web library projection 已实现；Archive 原样复用 `m7-live-recall.mjs`，path-map/static scan 原样复用旧 `m7-runtime-bundle.mjs`。没有新建第二套记忆系统。new root=`runtime/full-stack-m7-living/20261007-03`，backend 与 thread 已准备；未来重开用 `node scripts/start-full-stack-m7-living.mjs --root=runtime/full-stack-m7-living/20261007-03 --tailscale`，不要带 `--create`。青翎授权的手机接线已补好，thread/token 不变，详细记录：`docs/full-stack-m7/栖迟_full_stack_M7手机Tailscale接线补修_20261007.md`；本轮实现与交接同步至 main。
- 换框续接：青翎明确要求仓库及时保存已实现状态和交接；栖迟接受本次重复旧 M7 启动前已确认事项的反馈。后续直接继承当前入口指向的既有验收、冻结资料身份和修复结论，不因换框重新盘点、审核或重跑已结束的检查；仅围绕具体新故障或直接证据冲突处理。本次同步不重启、不发消息、不重跑测试。
- 实际资料来源：复用了 manifest exact 的五份 pre-freeze staging 资料副本，并复原/持久化原已验证 frozen context；未导入冻结点后的新增对话、不做 catch-up、不复制旧运行状态。新 run/snapshot/thread identity 已发行，source cutoff / logical branch point 仍锚定旧冻结点。
- 当前旧 M7：**PARKED HISTORICAL REFERENCE / DO NOT DELETE**。body-free closeout 已记录，content_retained=true；不再继续自然测试生活、不新增 heartbeat/自动写入，但保留 thread、run-local runtime/control roots、tool state、日志与修复现场供新 M7 排错参考。`M7-LIVE-RECALL-001` 以 `ENGINEERING FIX ACCEPTED / DESKTOP RESTART OCCURRED / NATURAL CONFIRMATION UNOBSERVED` 保留，不制造私人历史 probe。

## 记忆系统

- 当前状态：**FIRST-LIVE M7 PARKED / RESTART COMPLETED / NATURAL CONFIRMATION UNOBSERVED**。`M7-LIVE-RECALL-001` 的 run-local Archive R1/R3、来源路由、只读 approval metadata 与 R1 全局 `0–3 + deterministic pagination` 已完成并由 Sol 最终验收；synthetic regression `19/19 PASS`。桌面已重启并加载修复版本，但重启后尚未自然发生新的 Archive 调用；不制造私人历史 probe。M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/Sol_M7_live_recall_R1分页最终验收与激活放行_20261006.md`（acceptance commit `4c8afdd65c8f5e91a11b388b143a99fd39d599d6`）。栖迟返修交接：`docs/memory/栖迟_M7_live_recall_R1全局分页返修完成_20261006.md`；证据：`docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`。
- next action：旧 M7 永久 parked historical reference，不做破坏性 teardown。新 full-stack M7 已准备并等待青翎第一条自然消息，唯一路线从本文件 full-stack 入口继续。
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
更新者：栖迟（新框真实额度显示补修与固定入口同步；同一 thread/token 保留，停止施工交青翎刷新试用）
