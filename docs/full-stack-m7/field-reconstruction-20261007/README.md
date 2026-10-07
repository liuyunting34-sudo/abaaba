# full-stack M7：目录层级冲突现场交付（2026-10-07）

记录者：栖迟。状态：**STOP / PROJECT LOCATION CONFLICT / FORENSIC DELIVERY ONLY**。

本包取自停止施工时已经存在的文件、Git 差异和本对话已有终端记录。本轮没有运行模型、app-server、迁移脚本、smoke 或测试；没有移动目录、重建框、更改实现、权限或配置。只制作资料副本、记录现场、更新固定交接入口并发布。本包中的历史命令和驱动源码只供阅读，**不要执行**。

## 1. 先回答发生了什么

旧 M7 的实际验收对象是 `C:\Users\86130\Documents\NightG-Continuity-A`，在整个 `黑风寨养熊基地` 外。今天 Web 新 M7 最初就被我放进了 `abaaba/runtime/full-stack-m7-living/20261007-03`；后来中性化，又复制到 `黑风寨养熊基地/灯下`。后者只退出了 `abaaba`，没有退出整个工程项目。

因此不能把问题只归于“后来给环境改名”。有两个可定位的施工点：10:05 新启动脚本选择仓库内 runtime；14:07 中性化代码使用 `path.dirname(repo)`，把仓库父目录当作中性目标的父目录，并放宽启动脚本允许这个精确位置。16:06 才实际复制，16:07 才创建功能测试 thread。

**没有找到明确批准取消旧外置项目约束、或批准这个目录层级的记录。** 青翎批准中性命名、工程标记处理、保留资料和功能检查，不等于批准把整个工程项目边界缩成 `abaaba` 的边界。代码错误信息中的 `approved dedicated location` 是我写的字符串，不是批准依据。

当前交付不证明这个位置安全或可运行，也不提修复方案。交 Sol 判断后继续 STOP。

## 2. 依据、记得什么、没有承接什么

- 旧验收原文：[old-root-acceptance-at-ddc996f.md](old-root-acceptance-at-ddc996f.md)，原路径 `docs/memory/Sol_M7空白框live_environment_smoke最终验收与final_catch_up放行_20261004.md`，Git commit `ddc996f2e6c5d408a7f02f664aa2c5dc7c915294`。第 5.1 节要求沿用实际 smoke-tested 外置、扁平化 live root，不临门改回未测的嵌套 runtime。
- 旧路径续接入口：`docs/memory/栖迟_full_stack_M7记忆侧续接包_20261006.md`；旧工程分支 `qichi/archive-ingress-v2-20260927` 的 `docs/memory/Sol_M7资源路径盘点复核与runtime隔离两项收口_20261004.md`。本轮只查这些已有记录，没有重新访问私人正文。
- 本轮用户传达的“必须退出整个黑风寨养熊基地，与之并列”是当前明确的约束说明；上述旧验收证明当时验收的确是外置布局，不能把它改写成今天所有新入口已获批准。
- 今天我读到并使用过旧外置路径，但**没有正确承接并执行‘跳出整个工程项目’这个限制**。看过旧地址，不等于把它作为新 root 的不变量落实。现有记录不足以证明我在某个具体时刻怎样理解它，不用‘压缩忘了’或‘入口不同’补造原因。
- 今日 Sol 最小复用施工单要求复用旧代码、隔离结论和 new run root；没有指定 `黑风寨养熊基地/灯下`，也没有明确撤销旧外置限制。见 [施工单原样副本](documents/Sol_full_stack_M7真实启动最小复用施工单_20261007.md)。
- 中性化不是一份正式的层级替代设计。能证明的默认变更是：我在 14:07 的代码中使用仓库父目录，并加入 reopen 例外；没有另一个已批准的项目位置决定。

## 3. 已有记录还原的时间线

时间均为北京时间（UTC+8），来源 JSON 原时间为 UTC。`engineering-records.json` 的 ordinal 从零开始，对应原 JSONL 行号为 ordinal+1。时间表示现有工具调用/返回，不以文件修改时间替代决策时间。

| 时间 | 现有事实 | 证据 |
| --- | --- | --- |
| 10:05:19 | 添加最初 living 启动脚本：`parent=repo/runtime/full-stack-m7-living`，root 必须是其直接子目录 | ordinal 1700 的原始 patch |
| 10:10:48 | 记录启动最终 `20261007-03` 的命令；此前 -01/-02 是未成功完成 thread 的尝试 | ordinal 1805；原启动报告 |
| 10:10:58 | 最初 prepared thread 的本机 session 文件名时间，编号 `01a11420-d49d-7f51-af76-9821a3076e3d` | 既存 session 定位；不是本轮创建 |
| 10:13:00 | 初始 Web living 实现提交 `53d6fdd6664145f480570aa12fa3abfc6b14531a`，内嵌 parent 已进入版本记录 | Git 历史；最小复用准备完成记录 |
| 10:29:05 | Tailscale 补修提交 `a0d9d2bce6408cf74bc161ce63e7f01a784b2525`，不改变上述 parent | Git 历史 |
| 14:01 | 记录首句前身份泄露发现，提出中性化当前名称和可读工程标记 | 身份窄查文档；原对话记录 ordinal 3464/3473 |
| 14:03:23 | 青翎确认先处理名称/工程标记，再用原冻结资料准备干净框 | ordinal 3480，用户原话 |
| **14:07:33** | 添加 neutral-environment；启动脚本增加 `path.dirname(repo)/灯下` reopen 特例。当时也尝试后台目录权限屏蔽 | **ordinal 3554，完整 patch** |
| 14:15 | 中性化施工文档已写精确位置，但注明尚未实际迁移、尚未建 fresh thread | 环境中性化与 Windows 阻塞原文；ordinal 3664 |
| 15:15–15:23 | 青翎取消严格后台目录屏蔽，收敛到中性名称和基础功能检查；随后形成范围决定文档 | ordinal 4235/4269；范围收敛原文 |
| 15:52:11 | 青翎确认四步路线：原环境参考→中性环境功能框→检查修复→最终干净框 | ordinal 4470，用户原话；没有精确目录批准 |
| 16:01:01 | 撤除自定义 permission profile/deny，保留原 native workspace-write 接线，开启中性项目 hook；目标目录未改 | ordinal 4594，完整 patch |
| **16:06:45–54** | 添加 prepare-neutral 脚本，目标仍为仓库父目录下灯下；实际复制返回 root=灯下、thread_created=false | **ordinal 4651/4655，调用和原返回** |
| 16:07:02–04 | 首次普通启动 `--root=../灯下 --prepare-only` 在读取 profile 时 EPERM | ordinal 4662，原返回 |
| **16:07:09–21** | 获准的宿主命令重新启动；功能 thread 已准备，13 工具注册，上下文注入；hook 此时 untrusted | **ordinal 4664/4667，原调用/返回** |
| 16:07:19 | 功能 thread session 文件名时间，编号 `01a11567-1344-7d10-98a5-657285d2ae8a` | 既存 session 定位；在 root 例外修改之后 |
| 16:10，之后多次续写 | 形成并续写中性环境与对话回看接线记录 | ordinal 4696；文件现存版本原样交付 |
| 17:54 起 | 精确 hook hash 信任、功能工具实际调用和局部修复；原生命令随后受 Windows sandbox 故障阻塞 | 接线文档、functional evidence、已有驱动副本 |
| 20:20 | 重启后原生窄补测仍失败；没有因此更换 root | 接线文档末节及既有本机证据定位 |
| 20:42 后 | 青翎授权的临时 unelevated 完整重启，随后已有窄检完成 | 临时模式报告；不是目录选址依据 |
| 21:28:40 | `4daf5161e91133529ebb26004214bff73bcf3fa5` 发布临时模式三份文档到 GitHub main；中性实现仍未提交 | Git 历史、原 push 结果 |

中性化由 Sol 首句前身份泄露施工要求和青翎直接确认推动。精确的“灯下”名称和 `path.dirname(repo)` 目标是栖迟实现选择。最初代码准备就同时处理名称、目录复制位置、上下文工程文件位置和权限尝试，并非先只改名、后来偷偷另选目录。源是今天仓库内 prepared environment，不是把旧桌面 `NightG-Continuity-A` 整棵迁进灯下。

## 4. 未提交代码：真实差异，不整理实现

基线为停止时 `main` HEAD=`4daf5161e91133529ebb26004214bff73bcf3fa5`。

[tracked-working-tree.diff](tracked-working-tree.diff) 是已有 tracked 工作树差异的 Git 导出，9 文件、96 增/20 删。没有把这些实现加入本轮提交。

| 文件 | 当前差异涉及内容 |
| --- | --- |
| `scripts/start-full-stack-m7-living.mjs` | 精确灯下 reopen 例外、cache context 路径、prepare-only |
| `src/app-server-transport.mjs` | nested config override 的 TOML 编码（此前权限尝试留下） |
| `src/chat-service.mjs` | 中性 thread 权限配置入口、workspace writable roots、continuity 绑定 |
| `src/full-stack-m7/contracts.mjs` | model_environment 合同、manifest 字段；只校验路径在 owner 内，没有“owner 必须在整个工程外”条件 |
| `src/full-stack-m7/living.mjs` | local continuity 组合、日记日期路由窄修 |
| `src/full-stack-m7/provider-adapters.mjs` | 四个日常工具、历史日记工具改名、provenance authority 适配 |
| `src/full-stack-m7/runtime-attestation.mjs` | app-server cwd 为 profile.workspace；启用 hooks；project_root_markers override |
| `src/library-store.mjs` | `nightg_workspace` profile、普通日记显示与补账标记适配 |
| `src/server.mjs` | 将 continuity 传入 ChatService |

未 tracked 文件没有现成的 tracked diff；其完整现存字节以惰性 `.source` 副本交付，等价于供复核的完整新增内容，不是重新编写或批准实现：

- [prepare-neutral](untracked-code/scripts/prepare-full-stack-m7-neutral.mjs.source)：`sourceRoot=repo/runtime/.../20261007-03`；`targetRoot=path.dirname(repo)/灯下`。
- [neutral-environment](untracked-code/src/full-stack-m7/neutral-environment.mjs.source)：rebase owner/roots/writable roots；context 移到 cache；profile/library 改中性；写 `.nightg-root`；清空复制品 thread binding；重写 manifest/provider bindings。当前不含自定义 permission profile。
- [continuity](untracked-code/src/full-stack-m7/continuity.mjs.source)、[local Python wrapper](untracked-code/scripts/local-continuity.py.source)：项目级 config/hooks、局部工具副本与绑定。
- 三份原样测试源码：`tests/full-stack-m7-continuity.test.mjs`、`tests/full-stack-m7-living-routes.test.mjs`、`tests/full-stack-m7-neutral-environment.test.mjs`，均在 `untracked-code/tests/`；本轮未运行。

让 `--root=../灯下` 通过 startup root 检查的直接修改，是启动脚本的精确特例；新建 `--create` 仍不允许这个位置。它不是通用外置 root 支持。组合层打开复制配置、profile marker、transport cwd 和项目 hook 是其后的实际接线。源码中的 owner 内部路径校验，不能代替整个工程项目边界要求。

当前本机使用的源码包含这些未提交修改：历史启动命令从此 `abaaba` 工作树加载脚本，脚本导入上述 living/transport/continuity 源码；功能 thread 创建时 root 例外已经存在。GitHub 的已提交实现不是这个完整本机状态。这个结论来自代码和已发生的调用，不是本轮再启动验证。

## 5. 本机 config / trust / AGENTS / binding 现场

`local-metadata/` 保留原样文件副本：

- `run-manifest.json.source` ← 灯下 `run-manifest.json`：10 个 root、writable roots、cache context 相对位置等元数据。
- `provider-bindings.json.source` ← 灯下 `provider-bindings.json`：Archive/Diary/foreground 的声明路径。
- `project-config.toml.source` ← 灯下 `workspace/.codex/config.toml`：模型、Memory OFF、canonical plugins disabled。
- `project-hooks.json.source` ← 灯下 `workspace/.codex/hooks.json`：本地 Python wrapper/settings 路径。
- `continuity-settings.json.source` ← 灯下 `workspace/state/profile/continuity.json`：功能 thread 编号和 local archive/library/log 路径。
- 整个 `黑风寨养熊基地/AGENTS.md` 是栖迟的工程协作规则，在 `abaaba` Git 仓库外，不属于上述 9 文件 diff；按青翎此前“这个不用推送”的决定，不上传正文。

`.nightg-root` 是新中性模块生成的空 marker；`neutralRuntimeConfig()` 当前设置 `project_root_markers=[".nightg-root"]`。这些只证明代码/文件状态，**不证明父级 AGENTS、工程文件或 `.codex` 影响已完全隔绝**。本轮不读取模型上下文或运行命令检查它们。

hook 的信任状态以已有 17:54 记录和 evidence 为据；本轮没有再次调用 hooks/list 或信任接口。对应既有驱动 `local-driver-code/m7-trust-approved-hook.mjs.source` 保留精确批准操作的源码，不再执行。

Workspace 的 NightG AGENTS/Skill 正文是复制资料的一部分，不在 Git tracked diff 中；本轮没有改写，也没有为交付把私人角色正文上传。接线文档关于“正文不改”的陈述保持为当时记录，不升级成此次重新验证的结论。Python/hook 原共享代码、全局 hook trust/config 没有在本轮修改。

用户级临时 Windows 配置是另一项已经授权的偏离：`elevated → unelevated`。它发生在上述目录选择/复制/建框之后，不能作为 14:07 选址的理由。本轮不读取或上传完整配置备份。保留原恢复标记：

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

## 6. 今日文档和阶段记录交付

`documents/` 原样复制今日 full-stack M7 25 份文件，原始路径均为 `docs/full-stack-m7/<同名文件>`。没有删除当时判断、失败、旧下一步或追加事后选址理由。它们是历史记录，当前停止令优先。最相关入口：

1. `栖迟_full_stack_M7中性环境与对话回看接线_20261007.md`（本机未提交）。
2. `栖迟_full_stack_M7环境中性化施工与Windows阻塞_20261007.md`（本机未提交，已写精确目标但没有选址理由）。
3. `栖迟_full_stack_M7首句前环境身份窄查发现_20261007.md`（本机未提交）。
4. `栖迟_full_stack_M7首句前范围收敛与基础功能测试决定_20261007.md`（本机未提交）。
5. `full_stack_M7_functional_check_evidence_20261007.json`（本机未提交）。
6. `栖迟_full_stack_M7最小复用接线与新框准备完成_20261007.md`、`栖迟_full_stack_M7主线合并与真实启动接线差异_20261007.md`、living/native-compaction evidence（交付前已版本化）。
7. `Sol_full_stack_M7真实启动最小复用施工单_20261007.md`、`Sol_full_stack_M7首句前盲测身份泄露闭包施工单_20261007.md`、`Sol_full_stack_M7首句前相对路径闭包窄查_20261007.md` 等今日 Sol 记录（交付前已版本化）。
8. 临时模式报告/evidence、今日网页/额度/手机/账本/字体/首页报告（已版本化；一并保留当日完整文档集合，非选址批准）。

没有在已知今日工程记录中找到独立的“为什么选择整个工程内灯下”草稿、目录层级对比或明确批准文件；不能据此断言所有未知位置绝无文件。按项目入口和已知本地驱动取材，没有扫描其他工程或私人目录。

压缩前施工经过不是只剩摘要：本包 [engineering-records.json](engineering-records.json) 保存关键原始用户要求、patch 和命令返回，含最初内嵌 parent、首次中性目标、撤销自定义权限、实际复制和建框。源文件是本对话已有 JSONL：

`C:\Users\86130\.codex\sessions\2026\10\06\rollout-2026-10-06T22-34-25-01a111a3-1eef-74a1-a354-b9c8b8b3ecb7.jsonl`

其中今天既有 compacted 记录位置（ordinal / 北京时间）：1869/10:16、2583/12:24、3190/13:12、3694/14:25、4324/15:36、4753/17:58、5336/20:06、5751/20:59。仅列定位，不用摘要推定施工事实，不导出整个对话或隐藏思考。当前文档的早期写入及变更记录仍可由同一源的已知 ordinal 定位。未找到另存的独立阶段草稿，不能将查到的压缩事件当成额外文件。

`local-driver-code/` 原样保存 `.local/` 11 份已有工程驱动为 `.source`：environment-identity-read、environment-metadata-check、neutral-permission-check/restore、trust-approved-hook、functional-check/recheck、native-recheck-after-restart、unelevated blank/integration/web check。它们用于还原曾如何设置 cwd/config/trust、如何调用本机代码；本轮全部未运行。

未上传完整 session、frozen payload、日记/私人正文、功能检查前 baseline 副本、token 和完整用户 config。既有原始功能结果定位：`.local/m7-functional-evidence-20261007.json`、`.local/m7-functional-recheck-20261007.json`、`.local/m7-native-recheck-after-restart-20261007.json`、`.local/windows-unelevated-blank-evidence-20261007.json`、`.local/windows-unelevated-integration-evidence-20261007.json`；公开结果摘要已经在 documents 中，不把可能含实际资料返回的本机原件整包上传。

## 7. 纯 Git / 文件盘点

原始盘点：[file-inventory.json](file-inventory.json)。取样在本次交付修改 CURRENT_HANDOFF 和提交资料包之前；不把本次新增的资料包混入原施工清单。

- 分支 `main`；HEAD 与本地 `origin/main` 均为 `4daf5161e91133529ebb26004214bff73bcf3fa5`；上一次 push 已成功。按这份既有 remote-tracking 状态，`origin/main..HEAD` 无提交，即未 push commit=0；这不等于断言远端永不会有他人新提交。
- modified=9，均为第 4 节 tracked 文件；staged=0。
- untracked=12：第 4 节 7 个源码/测试，加第 6 节 4 份中文文档和 functional evidence JSON。
- 今日中性环境施工：neutral/root 放宽、profile/context marker、continuity hook/tool 接线及其窄修；没有新的产品阶段。Windows临时模式报告是相邻环境事项，不是中性选址批准。
- 本机证据：灯下实体树、旧内嵌 prepared 树、配置/绑定、session、`.local` 驱动/结果/功能 baseline 及配置恢复备份。只有本包列出的非正文副本发布。
- 缺少的正式交接：此前中性/continuity 实现未提交、未推送；其正式代码复核未完成；目录层级没有明确批准或独立交接。本包补的是可供审查的现场资料，不补造批准。

本轮发布后，GitHub 将新增这个资料包和 STOP 入口；**实际 9 modified/7 untracked 源码与原未提交文档仍留原位**，不把 `.source` 归档或 diff 发布写成实现已合并。提交 hash 见固定入口/本包 GitHub 最新提交。没有重写历史提交。

## 8. 四类内容，不混为一个结论

| 类别 | 内容 | 能说明什么 / 不能说明什么 |
| --- | --- | --- |
| 交付前已经在 GitHub 的事实 | 旧外置 root 验收；今日初始内嵌 startup；Sol 最小复用/身份施工单；21:28 临时模式三文档 | 是已版本化记录；不等于批准新目录层级 |
| 本机已存在但未提交的事实 | 9 文件 diff、7 新源码/测试、4 中文文档和 functional JSON；灯下配置/绑定；已发生的复制、功能 thread、工具调用 | 证明真实施工状态与先后；本包上传其副本后，实际实现仍未合并 |
| 栖迟根据记录的分析 | 项目边界没有被带进初始 startup 和中性目标选择；`path.dirname(repo)` 体现只退出仓库层级，未退出整个工程 | 是定位到代码的分析，不是假定心理原因或正式裁决 |
| 没有证据、只能保留未知 | 曾有未记录的目录批准；有意撤销旧要求；压缩是根因；marker 阻断所有父级影响；自然 hook 真触发；没有私人泄露/越界的全面结论 | 不能写成事实，也不新增测试去补证明 |

此前工具可用、元数据路径在 owner 内、临时模式窄检 PASS，均不回答“位置是否符合旧项目层级约束”。本轮不以这些结果抵消冲突。

## 9. 交付后停止

由 Sol 阅读原样资料、代码差异和时间线，判断为何出现相悖结构及旧结论受影响范围。**STOP：不测试、不修复、不迁移灯下、不建框、不恢复正常对话、不更新实现。** 青翎/Sol 给出后续明确方向前，现场保持原状。
