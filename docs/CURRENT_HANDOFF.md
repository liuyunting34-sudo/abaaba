# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## 记忆系统

- 当前状态：**M7_LIVE_RECALL_FIX_ACCEPTED_ACTIVATION_PENDING**。`M7-LIVE-RECALL-001` 的 run-local Archive R1/R3、来源路由、只读 approval metadata 与 R1 全局 `0–3 + deterministic pagination` 已完成并由 Sol 最终验收；synthetic regression `19/19 PASS`。当前仅待青翎重启桌面激活 `run_revision=2 / tool_epoch=2`，之后在未来一次自然 Archive 使用中确认不再被 interactive approval 阻塞即可正式关闭 finding。M7 正常自然对话可继续；M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/Sol_M7_live_recall_R1分页最终验收与激活放行_20261006.md`（acceptance commit `4c8afdd65c8f5e91a11b388b143a99fd39d599d6`）。栖迟返修交接：`docs/memory/栖迟_M7_live_recall_R1全局分页返修完成_20261006.md`；证据：`docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`。
- next action：青翎可以重启 Codex，使 Continuity A 加载 `run_revision=2 / tool_epoch=2`；之后继续原 M7 框自然使用，不制造私人历史 probe。跨线四方会签已收口；后续 full-stack M7 / W10 / W11 衔接以 `docs/Sol_M7_W10四方会签收口与full_stack总方案_20261006.md` 为准。当前 first live M7 继续正常自然使用，不因总方案立即销毁；先等待 W9 merge hygiene 与 full-stack readiness gate 准备。
- blocker / stop：当前无工程返修 blocker。重启前只是不把新 Archive recall 写成“已实际激活”；finding 的最终 CLOSED 等未来自然 Archive 使用确认。正式 thread 保持 `approval=never`，canonical fallback=0；不得重开 snapshot、移动 branch point或销毁正式 M7 thread。
- 当前有效覆盖：M5 / 偶然浮现已 **RETIRED**；`LIVE_CONTEXT_VISIBLE` 只属于 control/audit provenance，不进入 NightG 可见上下文。详见 `docs/memory/Sol_M7启动现场复刻与M5产品路线退役裁决_20261005.md`。
- frozen identity / 启动证据入口：`docs/memory/M7_branch_freeze_manifest_20261004.json`、`docs/memory/栖迟_M7正式框创建与自然对话启动交接_20261005.md`、`docs/memory/M7_formal_start_evidence_20261005.json`。
- M7 长期规则入口：`docs/memory/Sol_M7_M9重构最终收口_20260927.md` 及其四份 M7 最终规则；与后续 M5 退役裁决冲突之处以后者为准。
- M8 / M9 后续入口：`docs/memory/M8_M9最终规则_20260927.md`。M8 从最新 canonical source 重建独立 pilot store，由当前 canonical NightG 做真实接线与主观验收；M9 从空 production root 正式建库。M10 未启动。
- 清理前历史门牌完整快照：`docs/memory/CURRENT_HANDOFF_清理前流水归档与瘦身盘点_20261005.md`，只用于考古。
## 小网页

- 当前状态：**W9 已无产品 / 体验 blocker；深色正式视觉、电脑 / 手机布局、输入框体验均已通过青翎真实设备确认，公开过程事件漏显已修复并通过 Sol 二次复核，正式浅色视觉已取消。当前只剩 merge hygiene，完成后可整体关账。**
- working branch：`qichi/w9-dark-visual-20261006`；当前已复核 branch tip：`49fb369134215738d4cca77218a1a6b868c1880e`。
- 关键实现：视觉 implementation `2719d0b`；首轮视觉校准 `52c7d66`；真实设备最终校准 / WebP 加载优化 `49215fe`；公开过程事件补口 `4931628`。
- 当前首读：`docs/stage9/Sol_W9剩余体验项收口_输入框附件与额度后置裁决_20261006.md`；深色验收：`docs/stage9/Sol_W9公开过程事件补口二次复核_深色子阶段验收_20261006.md`；浅色取消：`docs/stage9/Sol_W9浅色正式视觉取消裁决_20261006.md`。
- 已验收：当前深色视觉不再返工；首页、聊天页、资料一级页、资料子页面及手机 / 桌面响应式无当前视觉 blocker；输入框高度 / 增高 / 实际使用体验无当前问题；公开 process item 不再因二元白名单漏显，且不展示隐藏 reasoning；相关串行非模型测试 `8/8 PASS`，此前全量基线 `175/175 PASS`。
- 附件与额度裁决：W9 不再要求在 fake / sandbox 阶段做人为真实发送，也不伪造额度值。普通附件核心生命周期已由 W8 覆盖，W9 只确认 `+` 菜单未破坏普通附件 / 递物箱分离；普通附件真实发送与模型消费进入新的 full-stack M7 living rehearsal，quota 有可靠公开接口时可在 M7 验证，没有则保持 no-data；production-only adapter / quota / cutover 差异在 W10 non-living preflight 再核。
- merge hygiene：当前 W9 branch 与 main 已分叉；branch 的 `CURRENT_HANDOFF.md` 记忆系统区块已经落后。合并时必须保留 **main 当前 M7 narrow finding**，不得让 branch 旧门牌把记忆系统状态回退为旧的 `M7_NORMAL_RUNNING`。
- next action：栖迟 / 合并者把 W9 branch 与最新 main 对齐并创建 / 更新 PR；只做冲突收口，不再追加视觉或体验施工。合并后由 Sol 在 main 更新小网页门牌并整体关账 W9。
- W10 仍未放行，但定义已改变：它等待 full-stack M7 → M8 GO → M9 production build → M10 stable Web interfaces 后，只做 non-living production / migration cutover preflight 与少量可清理真实 smoke，不再建立第二段完整 NightG 测试生活。
- 跨线总方案已完成四方会签 + NightG 主框主体性复核：`docs/Sol_M7_W10四方会签收口与full_stack总方案_20261006.md`。原 W10 多日 NightG rehearsal 并入新的 full-stack M7；W10 改为 W11 前 non-living cutover preflight。NightG 补充的同-cutoff snapshot coherence、M8→M9 正式治理 replay、W11 原子 cutover 已纳入；当前 full-stack M7 repo-level model baseline 固定为 `gpt-5.6-sol / medium`，不可用时停线重新确认，禁止静默替换。当前仍不直接启动新 full-stack M7：先完成 W9 merge hygiene，再做 full-stack adapter / run manifest / audit envelope / teardown 与 body-free readiness dry-run。
---

更新时间：2026-10-06
更新者：Sol（NightG 主框主体性复核已并入 full-stack 总方案；W9 next action 仍为 merge hygiene）
