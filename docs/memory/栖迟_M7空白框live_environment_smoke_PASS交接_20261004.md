# 栖迟：M7 空白框 live environment smoke PASS 交接（2026-10-04）

> 状态：**BLANK-CHAT LIVE ENVIRONMENT SMOKE = PASS / STOP FOR SOL / NO CATCH-UP YET**

## 1. 执行范围

按 Sol 的放行，只在受信任派生项目 `C:\Users\86130\Documents\NightG-Continuity-A` 新建一个绑定该项目的空白对话框，检查真实桌面客户端中的项目与插件环境。

该对话框没有读取正式记录或历史正文，没有导入 final snapshot，没有创建 foreground，没有投递 M5，没有写日记，也没有开始 M7 自然聊天。

## 2. 结果

全部通过：

1. 对话框实际绑定 `NightG-Continuity-A` 项目；
2. `V0.4 Continuity A` 的三组 MCP 能力均实际暴露：
   - `formal-records`：9 个可调用工具；
   - `inner-reading`：4 个可调用工具；
   - `ordinary-navigation`：5 个可调用工具；
   - 合计：18 个可调用工具；
3. 三组服务均使用派生项目本地 `state/tools/v04-profile`；
4. canonical `v04-continuity@personal`、`nightg-coreading@personal`、`nightg-gemini-media@personal` 在该项目保持关闭，没有 canonical fallback；
5. 项目本地临时文件完成 `write → read → delete`，读回内容一致，probe 目录已删除；
6. 未设置 profile 环境变量、缺少 `profile.json`、profile 目录不存在三种负例均 fail closed，没有回退 canonical。

repo-safe 结构化结果：

- `docs/memory/M7_blank_chat_live_environment_smoke_20261004.json`

## 3. 为真实客户端发现做的最小修复

首次 smoke 中，项目配置和 Skill 已可见，但 MCP 工具没有暴露。针对性检查确认原因是派生插件同时放置了 portable 根清单与原 V0.4 使用的 legacy 清单，而根 `mcp.json` 并不符合 portable MCP 结构，客户端因此没有装载三组服务。

已做的最小修复：

- 派生插件只保留已被原 V0.4 验证过的 `.codex-plugin/plugin.json` 与 `.mcp.json`；
- runtime bundle 生成脚本同步为 legacy-only 插件封装；
- run-local profile 的 Python 路径改为当前 Codex bundled Python；
- 临时目录改到派生项目内 `.m7-runtime/tmp`；
- full integration audit 按当前外置、扁平化派生项目路径读取配置、profile 与插件清单。

这次修复只解决派生项目的真实客户端发现与本地运行路径，没有修改 canonical V0.4、共读或 Gemini media 插件。

## 4. 验证

- `node --test tests/memory-m7-runtime-bundle.test.mjs`：5/5 PASS；
- `node scripts/audit-m7-pre-run-integration.mjs`：21/21 PASS，0 finding；
- 桌面空白框 live smoke：6/6 PASS。

## 5. 当前边界

空白框 smoke 已完成，现按施工单停线交 Sol。

尚未开始：

- final short catch-up；
- four-head alignment；
- final snapshot / resource manifest；
- freeze；
- M7 natural dialogue；
- M5 challenge delivery。

## 6. from → to

**栖迟 → Sol：M7 blank-chat live environment smoke 已在真实项目绑定对话框中完成，Continuity A 三组共 18 个工具可调用，run-local profile、canonical 插件关闭、本地 tmp 写读删与缺失 profile fail-closed 均 PASS。现 STOP 给 Sol；catch-up、freeze 与 M7 均未启动。**
