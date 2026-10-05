# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## 记忆系统

- 当前状态：**M7_NORMAL_RUNNING**。M7 formal start、736-item startup-context natural consumption 与首次新增 runtime compaction resume 均已 PASS；当前无运行 blocker。M7 尚未收尾，M8 / M9 未启动。
- working branch：`qichi/archive-ingress-v2-20260927`。
- 当前首读：`docs/memory/Sol_M7正式启动自然接续与首次压缩恢复最终验收_20261005.md`。运行现场详细记录：`docs/memory/栖迟_M7正式框自然接续与首次压缩恢复确认_20261005.md`；repo-safe 机械证据：`docs/memory/M7_formal_natural_runtime_evidence_20261005.json`。
- next action：继续与正式 M7 框进行正常自然对话，不补新的启动门、不按固定天数倒计时、不人为复演整套测试矩阵；只有出现具体错召回、compaction 断裂、foreground / SUPPRESS / DELETE、权限 / 路径串线或其它实际异常时，再做窄范围排查。后续主要体验 baseline 从模型切换点起按 `gpt-5.6-sol/high` 记录。
- blocker / stop：当前无 blocker。frozen `run_id / snapshot_id / branch_point` 继续保持冻结，不静默前移；M7 测试生活不得并入 canonical。影响召回语义、载荷、权限或主体体验的实质修改按 M7 最终规则开启新的 epoch / run_revision；若发生严重历史注入、权限污染或足以影响后续判断的体验污染，从干净 snapshot 重开，不在原分支上硬续。
- 当前有效覆盖：M5 / 偶然浮现已 **RETIRED**，automatic M5 保持 OFF，controlled challenge 不再投递，也不属于 M7 / M8 / M9 的通过条件；`LIVE_CONTEXT_VISIBLE` 仅为 control/audit 来源标签，不进入 NightG 可见上下文。详见 `docs/memory/Sol_M7启动现场复刻与M5产品路线退役裁决_20261005.md`。
- frozen identity / 启动证据入口：`docs/memory/M7_branch_freeze_manifest_20261004.json`、`docs/memory/栖迟_M7正式框创建与自然对话启动交接_20261005.md`、`docs/memory/M7_formal_start_evidence_20261005.json`。历史 startup smoke / pre-freeze / store / Diary / Archive 施工流水不再放在总门牌；需要时沿这些详细记录回查。
- M7 长期仍需沿用的规则入口：`docs/memory/Sol_M7_M9重构最终收口_20260927.md`。该文继续指向 `M7最终规则_定位与隔离_20260927.md`、`M7最终规则_自然对话边界_20260927.md`、`M7最终规则_运行审计与收尾_20260927.md`、`M7最终规则_工具边界_20260927.md`；其中与 2026-10-05 M5 退役裁决冲突的旧 M5 条目，以最新退役裁决为准。
- M8 / M9 后续入口：`docs/memory/M8_M9最终规则_20260927.md`（已于 2026-10-05 清理 M5 旧门槛）。M8 从届时最新 canonical source 重建独立 pilot store，由当前 canonical NightG 做真实接线与主观验收；M9 从空 production root 正式建库，不把 M7 test root 或 M8 pilot store 原地转正。M10 当前未启动。
- 清理前历史门牌完整快照：`docs/memory/CURRENT_HANDOFF_清理前流水归档与瘦身盘点_20261005.md`。只用于考古，不得从其中恢复旧 next action / STOP / 阶段状态。

## 小网页

- 当前状态：**W9 深色视觉已完成施工，等待青翎 + Sol 视觉验收；尚未关账。**
- working branch：`qichi/w9-dark-visual-20261006`。
- implementation commit：`2719d0b3820f3c40c4ad4d1adc3d718f65226d9a`；青翎首轮视觉校准 commit：`52c7d663c19a814fc6a230cadfcac6227a23822c`。
- 当前首读：`docs/stage9/栖迟_W9深色视觉施工交接_20261006.md`；正式边界仍见 `docs/stage9/Sol_W9深色视觉正式施工单_20261006.md`。
- 已实现：正式交付包 22 个运行 PNG 原样落入 `public/assets/w9/`；首页、聊天页、资料一级页、资料子页面、响应式、消息折叠、过程卡和聊天 `+` 菜单均已收口。青翎首轮截图反馈中的首页纯黑背景、首页主图 / 入口位置与尺寸、三页顶部图标、资料日历年月位置及聊天 / 资料页侧边装饰比例已经局部校准。`src/` 后端无修改。
- 验证：全量非模型测试既有结果 `175/175 PASS`；本轮视觉校准后 W9 定向测试 `3/3 PASS`；桌面 `1440×1000` 与手机 `390×844` 六张证据截图已刷新并人工复看，证据在 `docs/stage9/evidence/`。本轮未重跑模型、外部调用或全量测试。
- 当前已知缺口：W8 没有 5 小时 / 周额度前端数据接口，顶部两类额度位置已实现但值显示 `—`，未伪造数字。若需真实值，必须先明确公开数据来源与刷新合同，不在 W9 视觉层自行扩后端。
- next action：青翎复看首轮比例校准后的本地页面；视觉仍不合适则按具体反馈继续局部调整，满意后再交 Sol 对照正式施工单复核。额度真实值是否另行放行接线由青翎 + Sol 决定。
- blocker / stop：W9 在视觉验收前不得称为关账；不得为补额度而猜测 app-server 私有接口，也不得扩入浅色正式版、真实游戏、W10/W11、真实 NightG/M7/canonical、production memory 或正式 heartbeat。
---

更新时间：2026-10-06
更新者：栖迟（按青翎首轮截图反馈完成 W9 局部比例校准，等待青翎复看）
更新者：栖迟（W9 深色视觉完成施工，转青翎 + Sol 视觉验收）
更新者：Sol（正式放行 W9 深色视觉施工；记忆系统区块原样保留）
更新者：Sol（W8 二次复核通过并关账；W9 暂不进入代码施工；记忆系统区块原样保留）
