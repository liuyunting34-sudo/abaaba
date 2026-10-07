# full-stack M7：临时 Windows 备用模式与恢复交接

记录者：栖迟。日期：2026-10-07。working branch：`main`，代码/测试基线：`f0036ad` 加既有本机未提交施工。临时配置任务没有改小网页、记忆系统实现或现有未提交代码。本轮 GitHub 交接仅发布本报告、`full_stack_M7_temporary_windows_sandbox_evidence_20261007.json` 和 `docs/CURRENT_HANDOFF.md`；未提交的其他施工代码、历史本机记录、配置备份及私人资料不随本次上传。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

当前状态：**FULL RESTART VERIFIED / UNELEVATED NARROW CHECK PASS / SOL REVIEW PENDING**。原生启动阻碍在本轮窄测试中没有复现；这是临时环境偏离，不是长期决定，也不是官方根因修复。

## 原因、依据与授权

青翎转达 NightG 对当前 Codex Windows elevated sandbox 回归的判断，并明确授权这一次临时修改。此前本机 20:20 的原生文件窄补测再次在命令开始前失败，runtime 权限准备打开正在使用的 `cua_node/3dd31cfff853001c/bin/node_repl.exe` 时出现 sharing violation / os error 32；不是目标资料读写已经发生后失败。

青翎指定的 [openai/codex#51601](https://github.com/openai/codex/issues/51601) 已读取，公开报告的 elevated 模式、运行中 exe/DLL 权限检查及重启无效现象与本机错误一致。公开报告中的 `MAXIMUM_ALLOWED` 底层解释仍标为推测，不冒充维护者已经确认的源码根因。当前版本未修复的本机直接证据是重启后新二进制/新 runtime 的上述失败，版本标识 `26.1002.52244` 来自青翎转达，本轮不重新运行更新检查或下载安装。

[OpenAI Docs：Windows sandbox](https://learn.chatgpt.com/docs/windows/windows-sandbox#configure-the-windows-sandbox) 支持在默认原生 sandbox 不可用时采用 `unelevated` fallback；本次按青翎批准的路线执行，不重新审核整个 M7。

## 已执行：备份与唯一配置修改

- 对象：`C:\Users\86130\.codex\config.toml`。
- 原值：`[windows] sandbox = "elevated"`；新值：`[windows] sandbox = "unelevated"`。
- 修改前完整备份：`C:\Users\86130\Documents\黑风寨养熊基地\abaaba\.local\windows-sandbox-backup-20261007\config.toml.original-elevated`。
- 同目录 `RESTORE.md` 记录原值、修改原因和恢复条件。完整配置可能包含私人配置，备份与本机细节不上传 Git。
- 原配置/备份 SHA256：`DE68233A99CCC9BB17E006824BCD012CF8C10BA530ADF259E71E7E01F01FDB4B`，复制后相同。
- 修改后 SHA256：`384B40D2F1EB60E7A8631E3258C7028A3479AFB0FAECD327D4E7113089894340`。
- 使用 `apply_patch` 修改；修改当时，忽略 CRLF/LF 差别后全文严格等于原备份仅替换上述一项的结果。
- 完整重启后应用自动刷新 `SKY_CUA_NATIVE_PIPE_DIRECTORY`，当前 SHA256 为 `C02865F679B654636D1E2403F5439A594B61D9554D1DC67E724FA08E722787A4`。与备份比较只有该自动通信地址和 sandbox 值不同；不是栖迟新增配置修改。完整备份仍保留原样。
- 没有手工修改 ACL、替换二进制、停止 `node_repl.exe` 或更改项目实现。现有钩子命令、信任 hash、项目接线和资料路径没有主动修改；验证结果见下文。

## 第 3 步：完整重启已确认

青翎确认已完整重启；宿主查询确认桌面 app-server PID 10496 于本机 20:42:54 新启动。磁盘配置仍为 `unelevated`，随后与网页相同的原生 CLI transport 的 `config/read` 也返回 `unelevated`。不把桌面工具可用或仅重连一个 app-server 当作网页原生模式验证。

重启后仍有活动的 `node_repl.exe`；本轮宿主查询见 10 个。它们存在时下面的原生启动、读写仍成功，因此进程数量不是通过条件，也不能当成固定六通道容量证据。没有手工停掉它们。

## 第 4 步：重启后最小验证顺序

1. 核对磁盘配置仍为 `unelevated`，用新启动进程/日志确认完整重启，不重盘点所有工程。
2. 建立一个独立、空白的功能框，在测试工作区中执行普通只读命令、用原生文件修改工具创建一个合成检查文件、再用原生命令读回。使用原有 workspace-write 范围，不使用 `require_escalated` 或 full-access 绕过被测工具，不导入 NightG 完整私人资料；记录实际工具返回结果，不只相信模型口头说成功。
3. 仅在第 2 项通过后，恢复现有中性环境的后台连接做窄验证：startup/工具注册、钩子 trusted/enabled 与绑定、当前 workspace/日记/记忆/附件/递物箱路径，以及所需路径的实际读写。沿用已成功的十三个工具证据，不再逐项重跑；用合成资料覆盖直接受权限模式影响的启动与写入路径。钩子受控捕获证据与自然 PostCompact 触发证据继续区分，不制造自然测试生活来证明它。
4. 打开小网页，确认既有页面和必要接口可用；只补测与模式切换直接相关的故障，不重跑全量 readiness、185/185 或所有视觉体验验证。
5. 如出现新故障，先判断模式切换是否导致连锁影响，停止依赖它的后续步骤，查清后再给方案；不连续追加权限绕过。

### 本轮实际结果

全部检查均在完整重启后进行。本轮仓库可读证据：`full_stack_M7_temporary_windows_sandbox_evidence_20261007.json`，与本报告一起给出窄复核需要的结果。原失败及十三工具详细记录仍保留在本机未发布的 `full_stack_M7_functional_check_evidence_20261007.json`，不覆盖历史；Sol 不需要访问本机文件才能阅读本次报告。本轮是临时环境切换的结果交接，不是未提交 M7 实现的正式代码交付。

- 空白、ephemeral 功能框仅发送一个模型 turn：原生普通命令 exit 0、原生 `apply_patch` 创建合成文件成功、原生命令读回 exit 0；检查的是实际工具结果。使用 `workspaceWrite`、网络禁用、approval never，无 full-access。本机证据 `.local/windows-unelevated-blank-evidence-20261007.json`。
- 现有灯下功能框零新增模型 turn，沿用同一 run/snapshot/branch point 和冻结资料。startup attestation PASS；13 个工具注册一致，既有实际模型调用结果沿用，不重复调用整套工具。
- workspace、runtime、memory_store、library、attachments、dropbox 六处原生创建/读回合成标记成功；已有文件未覆盖，本体路径不写回。实际执行 Python 本地工具成功。
- 钩子仍 trusted/enabled，原定义及 session 绑定不变；原生 Python 捕获两个合成可见消息，动态回看读回成功。未强制压缩，真实自然 PostCompact 仍未观察，不能写成自然触发已验证。
- 首页、聊天、资料页在浏览器正常打开，没有发送对话或打开私人文档；health 与 quota 接口 HTTP 200，activeTurn 为空、持久化正常。网页实际显示 5 小时剩余 28%、本周剩余 73%（仅当时读数）。打开网页后六处原生读回仍成功。
- 检查驱动的结果收集曾误用 ephemeral 历史接口及不存在的 `/chat.html`；只修检查驱动和收集记录，没有重复模型 turn、原生写入或钩子捕获。错误退出时另见一次 Node `UV_HANDLE_CLOSING` assertion；正确网页检查后的正常关闭已返回并 exit 0，未复现。其根因及与模式变化的关系尚未证实，不把它当成官方 sandbox 根因已修复；若复发先查关闭链路，不追加绕过。

宿主命令的额外授权仅用于启动检查后端或只读诊断；被验证的原生操作由 app-server 的 `workspaceWrite` 策略执行，不把宿主权限当成测试成功依据。详细本机证据 `.local/windows-unelevated-integration-evidence-20261007.json` 保留。未重跑全量 readiness 或 185/185；新增合成文件和区间仅留在功能副本，后续按既有基线恢复路线处理，最终干净框尚未创建。

## 已知隔离差异与适用边界

依 [OpenAI Docs 权限说明](https://learn.chatgpt.com/docs/permissions#how-enforcement-works)：

- `elevated` 使用专用低权限 sandbox 用户、文件权限边界及防火墙规则；`unelevated` 使用从当前用户派生的受限 token 和 ACL 文件边界，网络离线控制主要在环境层，隔离较弱。
- `unelevated` 不能执行所有精细的读/写例外组合；不支持的策略可能直接拒绝。本轮实际 workspace-write、所需本地路径与接线通过；这不证明所有未测策略或其他工程都不受影响。
- 这不是 full-access；本次没有修改 workspace-write、approval policy、writable roots、钩子或 provider 合同。不能声称两种模式的隔离完全等价。
- 用户级配置可能影响所有重新启动的原生 Windows Codex 对话/CLI，不只小网页；既存进程是否使用其覆盖值不能仅从磁盘配置推断。窄验证发现具体影响后再处理，不启动无关全环境体检。
- 原先严格后台目录隐藏已取消；本次不重新引入它，也不降低 NightG 本体资料边界或移动源资料。

## 恢复条件与操作顺序

issue 关闭 **不是** 恢复条件。仅在以下条件同时满足后恢复：

1. 官方明确修复该故障的新版本已经实际安装，而非只有发布通知或 issue 状态变化。
2. 在单独空白工作区的窄测试中，显式使用 `elevated`，普通命令、原生文件创建/读回和相关工具均正常启动；保留实际结果。此测试不先改变当前全局备用设置，不碰 NightG 正式资料。
3. 上述测试通过后，只将当前 `config.toml` 的 `[windows] sandbox` 改回 `elevated`，完整重启 Codex，并再次窄验证普通命令、原生读写及相关接线。
4. 全部通过才移除 CURRENT_HANDOFF 的醒目临时标记，记录恢复版本与结果，再结束临时偏离。

恢复时不以整份旧备份覆盖后来其他合法配置变更；通常只恢复这一项。完整备份用于核对与异常恢复，不是永久配置模板。如恢复窄测试失败，保留临时标记、准确记录实际状态与失败，先调查，不自行增加新的绕过。

## 第 6 步：Sol 窄复核与本轮停止点

重启及窄验证已完成。先前直接转达过消息，但没有把报告推送 GitHub，不能当作云端仓库交接完成；青翎指出后，本轮补做上述三份文档的提交与推送。云端正式读取入口是 `main` 上的 `docs/CURRENT_HANDOFF.md`，不是本机路径或消息发送回执。

Sol 只复核此次临时切换是否影响现有系统、已知隔离差异是否明示、恢复条件与操作是否完整；不重审整个 M7，也不重开已验收测试。Sol 的结论目前 **PENDING**，报告发布不等于复核通过。

本轮实施停止点是临时切换的验证交接，不推进最终干净框或正常对话启动。本体、旧桌面 M7、原冻结恢复来源、run/snapshot/branch point 不动；不读写 NightG 完整私人正文，不进入后续阶段。
