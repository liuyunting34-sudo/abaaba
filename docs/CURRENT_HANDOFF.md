# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

- 当前状态：**FULL RESTART VERIFIED / UNELEVATED NARROW CHECK PASS / SOL REVIEW PENDING**。青翎授权的临时配置已备份并单项修改，完整重启已确认；空白功能框原生命令、文件创建/读回及新 M7 必要接线窄检通过。原生启动阻碍本轮未复现，不等于官方故障已修复。此前 FIRST-DAY FIXES 和十三个实际动态工具成功结果沿用，最终干净框尚未创建，readiness 不重开。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

- working branch：`main`；已验收来源分支仍为 `qichi/full-stack-m7-readiness-20261006`。
- 当前代码基线 commit：`f0036ad`；本轮临时切换报告、窄证据和本入口由其后的 `main` 文档提交发布，具体提交见 GitHub 的本入口最新提交。中性化、对话回看和窄修代码仍未提交/推送，不把本轮报告当作该批代码已交付。此前账本/网页修复 `0ac5ec340a577b6084dc5110716cd3c2f6abb985`、真实额度实现 `715ee572bf8b738dc8e260396daf605de52c271b` 继续沿用。
- 当前首读（GitHub 可读）：`docs/full-stack-m7/栖迟_full_stack_M7临时Windows备用模式与恢复交接_20261007.md`（原值/备份、实际窄检结果、隔离差异及恢复条件）。本轮报告与窄证据已完整写出云端复核需要的内容；`docs/full-stack-m7/栖迟_full_stack_M7中性环境与对话回看接线_20261007.md` 是本机未发布的实现记录，不是本轮 Sol 必须读取的入口。此前范围决定、身份发现与原 Windows 占用记录保留为历史；严格目录屏蔽/停进程已取消。Sol 首日两轮验收仍沿用，不重开。
- 当前窄证据：`docs/full-stack-m7/full_stack_M7_temporary_windows_sandbox_evidence_20261007.json`。独立空白临时框一个模型 turn 验证原生命令/文件；现有灯下功能框零新增 turn，startup attestation、13 工具注册、六处必要路径原生读写、Python 工具、合成钩子捕获/回看、浏览器页面和打开后原生读回 PASS。钩子 `trusted/enabled` 与原绑定不变，真实自然触发仍未观察。重启后宿主见 10 个 node_repl，存在时仍能原生读写，不以数量作为验收或固定六通道证据。旧失败和实际十三工具成功证据仍保留在 `docs/full-stack-m7/full_stack_M7_functional_check_evidence_20261007.json`。
- 既有新框准备依据：`docs/full-stack-m7/栖迟_full_stack_M7最小复用接线与新框准备完成_20261007.md` 与 `docs/full-stack-m7/full_stack_M7_living_startup_evidence_20261007.json`；执行依据 `docs/full-stack-m7/Sol_full_stack_M7真实启动最小复用施工单_20261007.md`。这是启动时证据，本批不重新判断自然对话或记忆验收进展。
- 当前接线：中性 root=`C:\Users\86130\Documents\黑风寨养熊基地\灯下`；原 `runtime/full-stack-m7-living/20261007-03` 仍完整保留作恢复参考。重开中性环境使用 `node scripts/start-full-stack-m7-living.mjs --root=../灯下 --tailscale`，不要带 `--create`；准备检查可加 `--prepare-only`。访问码复制保留，只在本机 `runtime/access-token.txt`，不上传。本轮创建的是功能测试 thread，同一 run/snapshot/frozen identity 不变；尚未启动供正常对话的网页后端。
- next action：Sol 从 GitHub `main` 的本入口读取临时切换报告和窄证据，只复核临时切换的系统影响、隔离差异与恢复方案；结论 PENDING，不重审 M7。此前只转达消息未发布报告的交接缺口，由本轮三份文档发布补齐。本轮停止施工；最终干净框、恢复功能资料与正常对话留待后续原路线，不重做全量验收。
- blocker / stop：Sol 窄复核仍 PENDING；本轮原生启动检查通过。检查驱动错误退出曾出现一次 Node `UV_HANDLE_CLOSING` assertion，根因及与模式关系未知；正确网页检查的正常关闭 exit 0 未复现。若再次出现，先查关闭链路，不增加绕过、不写成系统永久解决。仍不手改 ACL、不替换二进制、不停辅助程序、不改网页/记忆代码。功能資料、原小网页、本体/旧桌面 M7/冻结来源均保留，最终干净框和盲测未开始，不进入后续阶段。
- 临时配置备份：本机 `.local/windows-sandbox-backup-20261007/config.toml.original-elevated` 与同目录 `RESTORE.md`；原 SHA256 `DE68233A99CCC9BB17E006824BCD012CF8C10BA530ADF259E71E7E01F01FDB4B`。完整用户配置不上传。恢复不以 issue 关闭为条件：官方修复版实际安装 → 独立 elevated 窄测试通过 → 仅改回 elevated → 完整重启并再验证 → 才移除此临时标记。Sol 恢复方案复核结论仍 PENDING。
- 准备与基线：原已验证 frozen context、pre-freeze 资料身份、provider 接线与修复结论继续复用；不因换框或本批交接再做环境盘点、重新审核或已结束的验证。旧 `M7-LIVE-RECALL-001` 不重开；新 M7 复制环境的基础功能检查可使用已复制的真实资料，权限来自青翎本轮直接决定，不冒充此前 Sol 验收。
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
更新者：栖迟（完整重启和临时 unelevated 窄验证完成；本輪发布三份报告文档供云端 Sol 窄复核；恢复标记保留，未创建最终干净框，其他施工代码仍未提交/推送）
