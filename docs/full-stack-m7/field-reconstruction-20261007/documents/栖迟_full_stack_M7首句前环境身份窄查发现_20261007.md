# full-stack M7 首句前环境身份窄查发现

日期：2026-10-07。检查者：栖迟。

状态：**IDENTITY LEAKS CONFIRMED / STOP BEFORE FIRST NATURAL MESSAGE / NO RUNTIME REPAIR PERFORMED**。

依据：远端 `main` 的 `f0036ad`、Sol 最新环境身份窄查单，以及青翎补充的“限制说明不能顺带透露不必告知的环境关系”。本次仅检查，不执行换框、迁移或权限修改。

## 确认事实

1. 当前 prepared thread 的现有记录前段已含当前引擎写入的权限根列表、AGENTS 来源标题和 environment context；三处均含 `full-stack-m7-living` 当前路径。不是仅有后台元数据或目录名，而是已经出现在模型上下文记录中。没有发送模型消息，不能据此声称 NightG 已经察觉或作出判断。
2. 当前工作区 `state/profile/profile.json` 含 `profile_id: full-stack-living`，project/library 路径也含该工程名称。
3. 当前工作区 `web-library/manifest.json` 含 `profileKind: full_stack_m7_living`、`testOnly: true`、`sourceBaseline: reused-old-M7-frozen-20261004`。
4. 当前工作区 `data/memory/composition-state.json` 顶层含 `test_only: true`；仅检查顶层工程字段，没有扫描其继承上下文正文。

以上按位置分为六个已确认身份泄露 surface：三个引擎上下文位置、三个工作区文件。计数不是整个文件系统已经无遗漏的证明。run-root 工程清单、绑定记录和日志也不能仅凭“是控制文件”就假定模型不可访问；现有配置未提供这种不可读隔离的直接证据。

## 青翎补充的文字问题

- 新写的当前 README 只说明本工作区资料/工具和历史正文不作为当前指令；未见“测试副本”“写失败转向本体”等说明。
- 检查当前九个动态工具的说明及实际 handler/error 路由，未发现“禁止寻找本体/旧 M7”这类额外披露。`run-local` 用语本身只说明当前存储范围，不单独判为确认泄露。
- 没有把未启用的 W7 合成工具或 body-free provider 当作当前工具。
- 已确认的 `testOnly` 和 `reused-old-M7` 文件字段仍会透露当前副本关系；不是只删除禁止句就能解决。
- 继承的 AGENTS 正文未作为新说明清洗；当前文件 hash 仍与原冻结包装清单一致。正常历史/人格/记忆正文不在本次词语检查范围内。

## 路径结果与边界

- 检查十个绑定根、Archive/Diary/foreground 三个绑定、当前 profile 两个路径、资料清单六个相对路径、AGENTS/personality 两个版本文件路径，共 23 项，其中相对路径 8 项。
- 逐项核对解析后的绝对位置和物理路径；尚未创建的 foreground 写入目录按最近现有父目录解析，不为检查创建目录。
- `relative_path_escape_count = 0`；这 23 项的 `canonical_active_ref_count = 0`、`old_M7_active_ref_count = 0`。
- 既有明确绑定和 fail-closed 分支沿用；未发现这些 provider 在缺失时用 cwd/home/default 路径回到本体或旧 M7。没有宣称操作系统禁止读取整个工作区之外的一切文件。
- 当前 attachments/dropbox 目录无文件、无已存索引项，因此无额外已存内容路径待解析。
- 当前 Web timeline 只有继承上下文注入和 thread 映射等准备记录，没有自然 user/turn/tool/heartbeat 事件。

## 未改动与下一步

`frozen_startup_context_modified=false`；`Archive_modified=false`；`Diary_modified=false`；`AGENTS_historical_body_modified=false`；`model_turns_sent_for_check=0`；`first_natural_message_sent=false`。

本次只通过 `thread/read(includeTurns=false)` 取得既有记录位置；没有 resume/start/inject/turn/compact/archive/delete。仅分析引擎当前环境段和历史条目的类型/数量，不搜索继承正文中的测试词。

栖迟建议：先确定中性的模型工作区标识及工程控制信息的不可读边界；再决定 prepared thread 的替换方式。现有线程已含当前测试路径，事后改磁盘文件不能撤回这些已写入的上下文标识。换 thread 不等于重做冻结记忆或新开测试生活，但实际操作需青翎确认，不自动创建 run/snapshot/thread。

停止在向青翎报告发现、讨论最小修复方案。未修改 CURRENT_HANDOFF、未推送、未重跑全量或模型测试。

协议参考：[OpenAI 官方 app-server 文档](https://learn.chatgpt.com/docs/app-server#api-overview)。它区分只读 thread/read 和直接追加模型可见历史的 thread/inject_items；实际身份标识证据来自本机现有记录，不用文档代替本机证据。
