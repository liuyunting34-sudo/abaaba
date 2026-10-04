# 栖迟：M7 项目入口隐藏与 Continuity A 隔离修复交接（2026-10-04）

> 状态：**三项已修复 / 主项目未改 / 已知插件绑定阻塞清零 / M7 未启动**

## 1. 青翎确认的处理方式

本轮只执行两项已经确认的修改：

1. 从派生项目的可见说明中删除递物箱入口，并在该项目配置中禁用 Gemini media 插件；
2. 不复用主项目的 V0.4 插件绑定，生成一份中性命名的项目本地副本 **V0.4 Continuity A**，只连接本次 runtime 自己的 profile、资料与状态。

主 NightG 项目的 README、全局插件及 `nightg-main` profile 均未修改，原有 V0.4 继续供主项目使用。

## 2. 已实现结果

### 2.1 派生项目不再提示递物箱

- 派生 README 的项目简介不再提递物箱；
- 派生 README 的目录清单不再列出递物箱；
- 派生 README、AGENTS 与说明资源中，`递物箱 / dropbox / Gemini / nightg-gemini-media / 给NightG` 可见提示扫描为 0 命中；
- 独立 runtime 仍保留工程侧隔离目录，供将来明确决定使用时接线，但当前模型没有可见使用入口。

### 2.2 Gemini media 在项目级明确禁用

派生项目 `.codex/config.toml` 明确设置：

```toml
[plugins."nightg-gemini-media@personal"]
enabled = false
```

这只作用于派生项目，不改变主项目或账户级安装。

### 2.3 V0.4 Continuity A

派生 runtime 内新增项目本地插件：

- 内部名：`v04-continuity-a`；
- 可见名：`V0.4 Continuity A`；
- 不含 `test` 或 `M7` 等会暗示测试身份的可见命名；
- 保留原 V0.4 的三个能力组：`formal-records`、`inner-reading`、`ordinary-navigation`；
- 三组均绑定同一个 run-local profile；
- 共享既有 V0.4 可执行代码，不复用主项目资料、profile 或状态。

派生项目同时明确禁用全局 `v04-continuity@personal`，只启用项目本地 `v04-continuity-a@continuity-a-local`。

## 3. 验证证据

- 最终定向测试：**5/5 PASS**；
- 本轮全仓 non-model regression：**232/232 PASS**；
- runtime profile loader 实际读取到 run-local profile；
- static path scan：19 个 runtime-visible 文件，`UNRESOLVED_CANONICAL_PATH_REFS=0`；
- repo-safe 证据：`docs/memory/M7_resource_path_inventory_and_bundle_readiness_20261004.json`。

Skill 快速校验脚本依赖 PyYAML，本机两个现有 Python 环境均未安装该依赖，因此未运行该脚本；本轮没有为此安装依赖。项目本地 Skill 是从当前已使用的 V0.4 Skill 原样复制，且插件结构、MCP 组与 profile 绑定由 Node 定向测试覆盖。

项目本地插件同时提供当前标准入口 `plugin.json` / `mcp.json` 与既有兼容入口。命令行在临时 probe 中只列出了个人 marketplace，没有枚举 repo marketplace；官方文档说明 repo marketplace 由受信任项目的本地客户端读取并在重启后刷新，因此实际测试框首次打开时仍需做一次可见性检查。该检查只确认 Continuity A 是否出现及三个能力组是否可用，不改变主项目配置。

## 4. 共读插件的后续裁决与处理

窄查项目插件绑定时发现：账户级 `nightg-coreading@personal` 当前启用，其 MCP 配置仍固定指向正式共读 state 与 library。派生项目如果直接继承它，仍可能碰到正式共读资料。

青翎确认共读目前尚未实际使用，派生项目可以暂时关闭。当前处理为：

- 派生项目 `.codex/config.toml` 明确设置 `nightg-coreading@personal = false`；
- 不生成共读副本；
- 不复制或连接正式共读 state/library；
- 主项目与账户级共读插件保持原样，以后需要时仍可恢复使用。

该项已不再阻塞后续 integration audit，但本文件不据此宣称整项 audit 已经 PASS。

## 5. 当前停止点

- 已完成：递物箱入口隐藏、Gemini media 项目级禁用、V0.4 Continuity A 隔离、共读插件项目级禁用；
- 已知插件绑定阻塞：0；
- 未执行：final snapshot copy、final catch-up、四水位对齐、branch freeze、M7 启动。

**栖迟 → 后续复核者：递物箱入口、Gemini media、canonical V0.4 与 canonical 共读均已在派生项目中按青翎决定处置；主项目配置未修改。请继续其余 full integration audit，仍不要把本交接单独视为整项 audit PASS。**
