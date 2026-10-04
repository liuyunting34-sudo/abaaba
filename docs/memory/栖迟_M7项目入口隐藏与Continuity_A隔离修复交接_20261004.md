# 栖迟：M7 项目入口隐藏与 Continuity A 隔离修复交接（2026-10-04）

> 状态：**两项已修复 / 主项目未改 / FULL INTEGRATION AUDIT 仍有单项阻塞 / M7 未启动**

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

## 4. 新发现的 integration audit 单项阻塞

窄查项目插件绑定时发现：账户级 `nightg-coreading@personal` 当前启用，其 MCP 配置仍固定指向正式共读 state 与 library。派生项目如果直接继承它，仍可能碰到正式共读资料。

这不推翻上面两项修复，但意味着 **full integration audit 现在不能宣称 PASS**。

最小建议是沿用本轮做法：

1. 为派生项目生成中性命名的项目本地共读插件；
2. 绑定派生 runtime 自己的共读 state 与 snapshot library；
3. 只在派生项目禁用全局共读插件；
4. 主项目继续使用原共读插件。

该项涉及另一个工具的可见能力与资料边界，本轮没有自行修改，等待青翎讨论确认。

## 5. 当前停止点

- 已完成：递物箱入口隐藏、Gemini media 项目级禁用、V0.4 Continuity A 隔离；
- 未完成：共读插件的派生项目隔离；
- 未执行：final snapshot copy、final catch-up、四水位对齐、branch freeze、M7 启动。

**栖迟 → 后续复核者：请把本轮两项修复视为已完成，把共读插件固定正式根视为 integration audit 的一个明确待处理项；在该项闭合前，不签发 full integration audit PASS。**
