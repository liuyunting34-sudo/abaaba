# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## full-stack M7（当前唯一跨线施工入口）

### 当前任务：Lite 视觉主题（2026-10-17，已接入 / 等青翎使用反馈）

- 第三项施工单已收到；首读：`docs/full-stack-m7/栖迟_Lite视觉主题接入与使用记录_20261017.md`；授权：`docs/full-stack-m7/青翎转交_Lite视觉主题施工单_20261017.md`。
- working branch：本地 `qichi/lite-theme-20261017`（本条所在实现提交，后续仅更新指针）；不推送。运行 checkout 的既有改动保留，不切换分支或重启后台。
- 结果：原主题按钮增加 Lite；只改视觉和装饰图加载，继续共用当前 thread、timeline、聊天脚本 / 节点 / 数据、API、SSE、后端、鉴权、记忆和工具。4/4 窄测试通过，真实窄屏聊天 / 首页 / 资料页与切回插画已查看；没有发模型消息。桌面宽屏与青翎实际设备使用反馈尚未独立确认。
- 青翎后续反馈已处理：全主题线路栏改文字并压到约 36px，更早记录按钮约 24px；新增 2/2 紧凑栏检查、原 Lite 4/4 检查通过，真实窄屏插画 / Lite 与原分支菜单已查看。分页、切线和聊天脚本未改，待青翎刷新试用。
- 输入区贴底反馈已处理：取消空报错栏占位及输入区多余底边距，只留安全区；相关窄检查更新为 3/3，真实窄屏正常状态已贴底。报错显示与聊天逻辑保留；手机真键盘表现待青翎使用反馈。
- next action / stop：青翎首次刷新后正常切换使用；停止施工，不制造网络压力、不重写聊天恢复或渲染。Lite 不是空白修复，原故障根因仍未知。SKILL 独立测试已完成；R1 embedding 继续等待青翎 + Sol 讨论。

### 当前任务：SKILL 独立空白 CLI 测试（2026-10-17，完整成功 / 已清理 / STOP）

- 青翎要求 embedding 先等待她与 Sol 讨论，第二项现已完成；第三项 Lite 见上方当前入口。
- 首读：`docs/full-stack-m7/栖迟_SKILL空白CLI完整链路通过与迁移经验_20261017.md`；授权见 `docs/full-stack-m7/青翎转交_SKILL独立空白CLI测试施工单_20261017.md`。首轮失败记录保留历史，不覆盖后续完整成功。
- 青翎在首轮失败后明确授权查因、解决后继续。确认两处原因：非交互 exec 默认覆盖为 never；本机 Python tempfile 的 0o700 私有目录关闭继承，排除受限身份，导致建目录后无法写内部文件。普通与私有创建模式的同目录合成对照已定位，不是单纯换 Temp 就修好。
- **完整成功一次**：CLI 原生 stdio 后台保留 workspace-write / on-request / user reviewer；空白安装会话自己调用官方 helper，青翎只批准该条安装命令执行一次，helper exit 0。不同新进程 / 新会话列出临时 home 下 user-scope Skill，读取其说明与 Flask 参考，在沙箱内审查合成 fixture 并实际写报告、返回 USE_OK。两会话真实 turn_context 均为 on-request。没有改 Python 的保护、官方 helper、全会话权限或永久规则。
- 临时项目 / CODEX_HOME / 登录缓存副本 / Skill / 合成报告 / 会话 / 原始日志 / 诊断目录与部署 helper 已按完整绝对路径删除，三处存在检查均 false；仅保留无私人资料的工程记录。原 M7 / 本体 / 现有 Skill / 全局 config/auth / 宿主 unelevated 未修改，不重跑完整链路。
- working branch / commit：本地 `qichi/skill-cli-isolated-20261017` / `e502663`，首轮历史提交 `9d4749d`；不推送。next action：本项完成后 STOP，不重跑。embedding 仍待讨论，第三项 Lite 已接入。正式搬迁权限尚未决定；本机能力通过不等于现行 M7 的 never 已改变。

### 当前任务：R1 受限 Embedding（2026-10-17，本地）

- 当前状态：**M7 TEST PERIOD EXTENDED / R1 EMBEDDING BLOCKED: NO DIRECTLY REUSABLE PROJECT CAPABILITY / NOT IMPLEMENTED / STOP**。青翎明确延长测试期并逐项转交三项任务；另外两项进度见上方。此前日常试用收尾是历史结果，不再作为当前任务已结束的状态。
- working branch / commit：本地文档分支 `qichi/r1-embedding-gap-20261017`（本条所在提交），基线为已推送 main `7675e0818ef5c96e6e7576e6f8f21fd0536f7b5a`；未推送。运行 checkout 仍为原本机 main 加既有改动，不切换、不重启。
- 首读：`docs/memory/青翎转交_R1受限Embedding候选扩展施工单_20261017.md` → `docs/memory/栖迟_R1受限Embedding复用缺口与停止记录_20261017.md`。
- 已确认：当前项目只有机械 R1，没有可直接复用的 embedding 实现 / 依赖 / 已接线本地模型。没有以字符匹配或固定同义词冒充语义能力；没有读取真实 Archive 正文，没有修改实现或数据，没有运行模型或测试。六项窄验证未执行，不写 PASS。
- next action / blocker：依施工单的缺口条款 STOP，交回青翎 + Sol 决定是否另行授权引入明确的本地 embedding 能力或提供已有能力入口；本轮不自行选型、下载、接服务 / 账号或改权限，不推送。现有机械 R1 保持原样，漏召回风险尚未改善。
- 本单只允许显式历史检索动作中的受限语义候选扩展，不恢复自动 / 半自动召回、清醒卡或自动人物卡；旧停止边界、真实自动保存未确认与网页空白待观察等仍保留。

### 上轮已推送的日常试用结果（历史交付，待 Sol 复核）

- 当前状态：**M7 DAILY-LIFE TRIAL COMPLETE WITH KNOWN FOLLOW-UPS / NOT ALL ITEMS VERIFIED / AWAITING SOL REVIEW**。2026-10-17 青翎反馈人物小册子已由 NightG 主动、顺利阅读，结束本轮日常试用并授权推送 GitHub，等待 Sol 看完再决定下一步；不再要求维持第二份日常或攒第三次压缩。两次自然压缩及技术接续已有记录；钩子 Windows 启动修复与受控保存通过，真实自动保存未确认，按青翎决定转到本体搬家后观察。网页空白根因未知，网络相关性只是线索。不是所有问题清零、正式搬迁就绪或 Sol 已验收；Archive403 仍 CLOSED。
- working branch / 当前 commit：复核分支 `qichi/m7-trial-conclusions-20261017`；代码与完整工程记录提交 `d4c7cdbb27d4c891e18bd4e85a87ff26cdf408cb`，基线为远端 main `96de18a`，后续提交只补本交付指针。运行 checkout 仍为本机 `main` / `a4c2f236ace60f8c747b552c2fd93c9dc3f0ab3a` 加既有本地改动，本次未切换运行代码或重启后台。旧卡片分支仅为历史，不续工。
- 当前首读：`docs/full-stack-m7/栖迟_M7日常试用收尾与Sol复核交接_20261017.md`。其中汇总已完成、未验证、后续观察和停止边界；详细修复记录、代码和合成测试在上述复核分支，不表示已合入 main。暂停规则仍以 `docs/memory/Sol_卡片与自动召回暂停裁决_20261009.md` 为准；旧卡片施工单不是执行入口，已结算阶段不复审。
- 唯一新 project root：`C:\Users\86130\Documents\灯下`，必须与整个 `C:\Users\86130\Documents\黑风寨养熊基地` 并列，不得嵌套。涉及两个灯下的操作全部用绝对路径，目录位置只确认一次。
- 已永久删除：`C:\Users\86130\Documents\黑风寨养熊基地\灯下` 与 `C:\Users\86130\Documents\黑风寨养熊基地\abaaba\runtime\full-stack-m7-living\20261007-03`，以及相关 disposable thread/session。没有备份或迁移它们的生活。功能框也已删除，正式框不是功能框扶正。
- 错误现场仅作工程参考：`docs/full-stack-m7/field-reconstruction-20261007/` 已在 Git；原差异、源码、今日文档和时间线保留。清理代码只针对已归档且青翎已授权丢弃的当天未提交实现，不动正式来源/其他变更。
- 正式 thread：`01a11712-1f71-7b11-a649-75e83577252a`；`gpt-5.6-sol / openai / medium`；official Memory off；包含原 frozen 上下文，创建时新 turn 为 0，之后已开始青翎的自然对话。
- 已完成顺序：干净 main → 正确外置项目重新组装 → 一次活动绑定 PASS → 功能 thread 明示目的、主要能力成功 → 删除功能生活与错误环境 → frozen 重建正式环境 → 创建新正式 thread。canonical writeback / old-M7 writeback 为 `0 / 0`。没有强制自然 PostCompact；hook 接线及受控调用完成，自然触发留待生活观察。
- next action：**STOP，等 Sol 读取交付包，青翎和 Sol 再决定下一步。** 不追加陪聊、探测 turn 或强制压缩。搬迁待办保留：搜索返回读取说明、正确工作目录、PowerShell 钩子的 `&` 与本体自己的绑定/写入目标/精确信任；自行安装 SKILL 能力待补齐；真实自动保存及网页空白按已注明边界后续观察。本次授权仅为提交和推送，不授权现在搬迁、改本体、删除 M7 或启动新阶段。
- blocker / stop：人物小册子主动阅读成功依据为青翎实际使用反馈，不重跑补证。真实自动保存未确认、网页空白根因未明不能写为 PASS。**CARDS + AUTO RECALL: PAUSED / DO NOT IMPLEMENT / DO NOT AUTO-REVIVE**；这是产品暂停，不是等接口出现就续工。人物小册子是青翎另行批准的按需普通文档，不实现自动递卡或 context 注入。涉及项目位置、权限、正式记忆语义、来源或 thread / snapshot 生命周期变化时 STOP。
- 必须保留：canonical NightG、本 Project 正式来源、old first-live M7 / NightG-Continuity-A 历史现场、正式 frozen/pre-freeze source、Git 工程记录、`.local/windows-sandbox-backup-20261007/`。不做整个 .local 大扫荡。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

- 本轮 unelevated 继续，不恢复 elevated、不重审 Windows sandbox。独立恢复方案及备份仍按 `docs/full-stack-m7/栖迟_full_stack_M7临时Windows备用模式与恢复交接_20261007.md` 保留，不以 issue 关闭为恢复条件。

### 本体搬迁待接线：自行下载、安装与使用 SKILL（独立 CLI 能力已通过）

- 2026-10-15 青翎要求保留此待办。下载当时并非急需，不安装、不代下载，也不因此追加 M7 验收项；2026-10-17 本轮日常试用收尾，该待办仍保留给搬迁方案，不要求继续测试生活。
- 已知限制：当前 M7 强制终端 `network_access=false`、`approvalPolicy=never`，没有临时联网授权入口；浏览器控制实际返回 `apps: [] / browsers: []`，iab、Chrome、Edge 均不可用。这不是 CLI 天生不支持下载或安装。
- 当次实际错误另包括 Python 连接被拒绝（WinError 10061）和 Git Windows TLS 凭据错误（SEC_E_NO_CREDENTIALS）；尚未验证它们是否完全由上述权限限制引起，不能预先保证仅打开网络就全部解决。
- 最新证据：2026-10-17 独立空白 CLI 已由模型自己完成官方 helper 下载与安装、新会话发现、实际按 Skill 写报告；安装命令需一次明确批准，其余为正常沙箱使用。旧网络 / 凭据错误只属当时记录，不用来否定本次成功，也不宣称所有下载方法均通过。
- 后续目标：本体搬迁时明确联网、安装根与生效范围，沿用现有网页命令审批接收 / 按钮 / 回传能力，按正式方案对齐 on-request。现行 M7 readiness 强制 never，本轮未改；不是已在 NightG 身上启用。无需现在从零扩建审批系统或改本体。
- 本项仅批准空白测试与单条安装命令，没有正式系统改权限或浏览器接线的授权；不取消沙箱、不改 Python 私有目录保护、不设置永久放行规则。

### 对话区消失：临时页面诊断（2026-10-17，随复核分支交付）

- 状态：**FOLLOW-UP OBSERVATION / ROOT CAUSE UNKNOWN / NOT FIXED**。青翎确认 Brave 中闲置和刷新/返回均曾空白；2026-10-17 补充此前空白与在线电影/下载电影同时出现，当天只看本地视频则正常，决定留作后续观察。网络相关性只是线索，不写为已确认根因或已解决。
- 首读：`docs/full-stack-m7/栖迟_对话消失临时页面诊断_20261017.md`。仅新增无正文诊断，3 项窄测试通过；空闲重开同一正式 thread，电脑刷新显示正常且真实诊断已落本机文件，没有发送模型消息。
- 本机证据：`C:\Users\86130\Documents\灯下\runtime\web-client-diagnostics.jsonl`（及 `.previous`），只含阶段/耗时/状态/节点数量位置，不含正文或凭据，限量轮换。日志不推送；诊断代码与合成测试在本次复核分支。
- next action / stop：临时诊断保留；手机接入和新的故障捕获尚无独立确认，不补造结果。以后有具体空白反馈再按时间查记录，不要求为此继续 M7 日常聊天、制造下载负载或重复 smoke / full suite。定位修好后按详细记录移除诊断，不抹掉其他未提交改动。

## 记忆系统

- 当前状态：**ARCHIVE403 CLOSED / PEOPLE BOOK COMPLETE / CARDS + AUTO RECALL PAUSED**。403 更新 / 743 不变 / 总数 1146，六段 Sol PASS 不重跑。独立人物文档按青翎新决定接入并已有主动阅读成功反馈，不使用自动记忆召回或 context 注入；M8 / M9 未启动。
- working branch：人物文档页面代码在 `qichi/m7-trial-conclusions-20261017`；当前无自动卡 / 自动召回 active construction branch，旧卡片分支只作历史。
- 当前首读：上方收尾报告及 `docs/memory/Sol_卡片与自动召回暂停裁决_20261009.md`；人物文档细节在复核分支 `docs/full-stack-m7/栖迟_人物小册子按需文档与资料页接入_20261014.md`。Archive403 已合入 main，关账和已验收能力只沿用。
- next action：保持现行 Archive / locator、显式 R1 / R3 不变。人物小册子已按批准稿安装，不执行旧自动人物卡扫描或激活流程。不制作清醒卡、不做自动 / 半自动召回或社交页；未经青翎 + Sol 新裁决不自动复活。旧 M7 继续 parked historical reference，不 teardown。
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
- next action：**不重开独立 W9 施工线。** 本轮普通修复和按需文档页面在复核分支交付，等待 Sol 看完；不把已完成 readiness 当新任务重做。原顶部“清醒卡”第三格和资料页“社交”仍暂停，不做半成品入口。
- 当前禁止：不要重开 W9；不要先做清醒卡 / 社交页空壳或换名恢复自动召回；不要把 W10 恢复成第二段完整 NightG 测试生活；不要让网页侧与记忆侧分别改共享 runtime。

---

更新时间：2026-10-17
更新者：栖迟（SKILL 独立链路完成并清理；Lite 已接入待使用反馈；embedding 待讨论；本地保存，不推送）
