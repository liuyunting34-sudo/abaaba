# full-stack M7 环境中性化：代码准备与本机阻塞

> 后续决定：青翎已取消严格后台目录屏蔽，不停辅助程序、不更换权限执行方式。本文检查事实保留，权限 blocker 与旧下一步不再适用；当前首读 `栖迟_full_stack_M7首句前范围收敛与基础功能测试决定_20261007.md`。

日期：2026-10-07。施工者：栖迟。分支：`main`，基线 `f0036ad`，本次改动未提交/推送。

状态：**CODE PREPARED / NARROW SYNTHETIC CHECKS PASS / WINDOWS READ-BOUNDARY CHECK BLOCKED / NO FRESH THREAD CREATED**。

## 青翎授权与已完成部分

青翎确认先处理当前环境中性名称、可读工程标记，再用原冻结资料准备干净的对话框。未授权清洗历史、重做记忆或另开测试生活。

青翎随后明确确认 Windows 兼容方式：保留正常资料原样与既有读取范围（含 Archive 的 Chat/Codex 来源标签），只隐藏后台工程目录并中性化当前环境标记。不追求阻止 NightG 从必要资料自行推断测试身份；这类推断不作为新增施工或验收要求。

代码已准备：

- 将 prepared environment 可恢复地复制到中性位置，保留原 run、snapshot、cutoff、branch point、context identity、逻辑 Web 对话和账本 overlay；原树不移动、不删除。
- 只中性化当前 profile/library 清单；把工程 context-state 放在后台 cache，而不是模型工作区的 memory 目录。正常记忆/日记/AGENTS 正文不改。
- 只清空复制品里的 prepared thread binding；原线程及其记录保留。实际迁移尚未执行。
- scoped 权限配置与启动参数支持已接入；当前配置保留 `:root=read`，只屏蔽工程仓库、owner-root 与 Codex session 记录，并单独允许当前工作区与附件。修正现有 transport 将嵌套 CLI 配置误当 JSON 字符串的问题，改为 TOML inline table。没有修改用户全局配置。
- startup 脚本允许精确的中性位置 `黑风寨养熊基地/灯下`，但只有 reopen，不可在该位置用 `--create` 新开 run。

窄证据：新迁移/配置合成测试 `3/3 PASS`；直接相关既有配置/attestation 三项 `3/3 PASS`。未跑完整 readiness、模型 smoke 或全量测试。合成测试不证明真实权限生效。

## 本机具体阻塞

1. 现有 native Windows elevated sandbox 拒绝 `:root=deny` 的仅工作区读取方案，明确报错要求 effective `:root` read。
2. 替代的局部屏蔽方案保留原正常文件读取范围，只禁止工程仓库、工程 owner-root 和 Codex session 记录；配置解析成功，但 Windows 应用过程失败。
3. 最新 sandbox 日志明确指出 `cua_node/.../bin/node_repl.exe` 被另一程序占用，ACL runtime read/execute validation 报 sharing violation（os error 32）；不能据此认定局部屏蔽已经可用。
4. 已通过 Codex 普通 `:workspace` 策略请求撤回窄检查的临时 deny-read 规则；managed deny-read state 已为 `principals={}`。恢复命令仍遇同一 runtime 占用错误，未将命令执行写成 PASS。没有手工改 ACL、账号、服务或安装/升级组件。

## 未完成与停止点

真实中性目录尚未创建；原 living 树、记忆、日记、AGENTS 和账本未迁移或改写。没有新建/恢复/注入/删除真实线程，没有模型 turn；第一条自然消息仍未发送。

兼容方式已由青翎确认，相关迁移/配置合成测试再次 `3/3 PASS`。授权后真实窄权限检查仍报同一个 `node_repl.exe` sharing violation（os error 32），没有得到可读/不可读检查的执行结果；临时 deny-read 规则已再次撤回，managed state 为 `principals={}`。

青翎重开后授权继续，单项真实检查仍报相同 `node_repl.exe` sharing violation。只读进程查询显示有新启动的 `node_repl.exe` 辅助进程（父进程为 codex/node）；说明重开并未消除当前占用，尚未确认哪个进程持有导致失败的句柄。没有结束任何进程，临时 deny-read 规则再次撤回，managed state 为 `principals={}`。没有重跑代码测试或扩大资料检查。

暂停实际切换，不再重复要求同样的重启。下一步先向青翎确认其他框是否有工具任务在执行，以及是否允许临时停止占用运行文件的辅助工具进程；得到明确授权后才做针对性处理，权限检查成功后执行同一 run 的迁移并准备 fresh thread。不为自行推断测试身份增加防护，不重做资料审核或大测试。

仍沿用 readiness 与既有源资料结论。不 teardown old M7、不改变冻结点、不扫描或抑制历史、不补私人 probe、不进入 M8/M9/M10/W10/W11。本机 4318 在开始本次切换检查时已经没有监听，本次未停止或替换任何后端。

参考：[OpenAI 官方权限文档](https://learn.chatgpt.com/docs/permissions#scope-and-enforcement)。平台支持和配置解析不等于本机实际执行成功；上述 blocker 以本机返回值和最新日志为证据。
