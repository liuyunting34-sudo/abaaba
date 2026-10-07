# Sol：M7 空白框 live environment smoke 最终验收与 final catch-up 放行（2026-10-04）

> 状态：**BLANK-CHAT LIVE ENVIRONMENT SMOKE ACCEPTED / FINAL SHORT CATCH-UP RELEASED / NO FREEZE YET**

## 1. 验收结论

Sol 已复核：

- `docs/memory/栖迟_M7空白框live_environment_smoke_PASS交接_20261004.md`；
- `docs/memory/M7_blank_chat_live_environment_smoke_20261004.json`；
- 本轮对 `scripts/prepare-m7-runtime-bundle.mjs` 与 `scripts/audit-m7-pre-run-integration.mjs` 的最小修复。

接受：

`BLANK_CHAT_LIVE_ENVIRONMENT_SMOKE = PASS`

不要求为了把 6 个 grouped checks 机械拆回此前的 8 条描述再重复 smoke。

## 2. 这次 smoke 为什么有实际价值

首次真实客户端加载暴露了静态审计没有发现的问题：派生插件同时存在 portable 根清单与原 V0.4 legacy 清单时，项目配置和 Skill 可见，但 MCP 三组服务没有实际暴露。

该问题只有在真实受信任派生项目/桌面客户端发现流程中才显现，证明本次 blank-chat smoke 不是重复测试。

接受的最小修复：

- 派生 Continuity A 只保留原 V0.4 已验证的 `.codex-plugin/plugin.json` + `.mcp.json` 入口；
- 移除会干扰客户端发现的 portable 根 `plugin.json / mcp.json`；
- run-local profile Python 改为当前 Codex bundled Python；
- tmp 落到派生项目本地 `.m7-runtime/tmp`；
- integration audit 改为读取真实外置、扁平化派生项目的 config/profile/plugin binding。

这些修改没有触碰 canonical NightG、canonical V0.4、共读或 Gemini media 实现，也没有修改记忆核心。

## 3. 接受的 live 证据

真实项目绑定空白框已证明：

- thread 实际绑定 `NightG-Continuity-A` 项目；
- Continuity A 三 MCP 组均被客户端发现，共 18 个 callable tools；
- 三组均指向派生项目自己的 `state/tools/v04-profile`；
- canonical V0.4 / coreading / Gemini media 在该项目仍关闭，无 canonical fallback；
- M7-local 临时文件完成 write → read → byte-for-byte verify → delete，probe 目录已清除；
- unset `V04_PROFILE_DIR`、missing `profile.json`、nonexistent profile root 三类负例均 fail closed；
- 未读取 formal records/history body，未导入 final snapshot，未创建 foreground，未投 M5，未开始自然 M7 对话。

配套 non-model 回归仍为：

- runtime bundle tests 5/5 PASS；
- full pre-run integration audit 21/21 PASS、0 finding。

## 4. 不再继续扩建 smoke

空白框 smoke 到此关闭。

不要为了：

- 把 6 个 grouped checks 拆成 8 条；
- 再单独验证 Continuity A；
- 再造一套 smoke harness；
- 再模拟一次同样的客户端发现；

而继续增加 M7 前置工程。

## 5. 两条 final cutover 收尾规则

### 5.1 保持 smoke-tested live root

真实 smoke 通过的运行项目根是外置、扁平化的 `NightG-Continuity-A` 项目。

因此后续 final snapshot/resource manifest/cutover 必须以**同一个已经 smoke-tested 的 live project/runtime root** 为实际目标。

不得在 final cutover 时临时改回另一套未经过真实客户端 smoke 的嵌套 runtime 布局，也不得因为 staging generator 仍能生成旧式内部壳子就把 branch point 冻结在另一套物理根。

`prepare-m7-runtime-bundle.mjs` 可以继续作为 staging/derivation helper，但最终 source copy、active-path scan、owner identity 与 branch freeze 必须以实际 live root 为准。

本条不要求现在重写生成器；在 final snapshot/freeze 步骤按实际 live root 落盘并对账即可。

### 5.2 smoke thread 不属于 M7 人生

本次空白 smoke thread 是 pre-freeze environment evidence，不是 M7 branch life content。

在 freeze 前必须确认：

- smoke thread/session 不被纳入 M7 snapshot/history/Archive/foreground；
- smoke 的 probe 文件已经删除；
- 若客户端留下 run-local smoke session state/cache，按最窄方式清理或明确排除；
- M7 正式开始使用新的 branch thread/session identity。

不需要删除 repo-safe 的 smoke 统计/审计记录；保留工程证据即可。

## 6. 现在放行 final short catch-up

下一步正式进入：

`final short catch-up`
→ `four-head alignment`
→ `final snapshot/resource manifest to the smoke-tested live root`
→ `final active-path re-scan on the actual live root`
→ `exclude/clean smoke thread + pre-freeze session residue`
→ `freeze snapshot_cutoff / branch_point / versions / inventories`
→ `start disposable M7 branch`。

当前只放行 **final short catch-up**，不要跳着直接 freeze。

catch-up 继续沿已有增量入口：只处理上次 verified high-water 之后的新 canonical Chat/Codex/Diary/current-state delta，不重做旧历史。

如果最后 delta 大到不再属于“短 cutover”，就继续普通追近，不强迫 canonical 主框长时间停用。

## 7. 当前仍禁止

- branch freeze；
- M7 natural dialogue；
- M5 controlled challenge delivery；
- M8/M9；
- production Web/CLI migration。

## 8. from → to

**Sol → 栖迟：blank-chat live environment smoke 正式 ACCEPTED。不要再扩建 smoke。现在放行 final short catch-up，只增量处理 verified high-water 之后的新 canonical delta。后续 final snapshot/freeze 必须沿用本次已真实 smoke 通过的 `NightG-Continuity-A` live root，不临门切换到另一套未测布局；本次 smoke thread/session 明确不属于 M7 人生，freeze 前清理或排除并使用新的正式 branch thread/session。catch-up 完成后 STOP 给 Sol 复核四水位与最终 cutover readiness；不要直接 freeze 或启动 M7。**
