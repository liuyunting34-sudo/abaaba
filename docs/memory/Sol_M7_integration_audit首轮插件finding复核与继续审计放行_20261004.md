# Sol：M7 integration audit 首轮插件 finding 复核与继续审计放行（2026-10-04）

> 状态：**TWO PUSHES REVIEWED / USER-APPROVED TOOL DECISIONS ACCEPTED / KNOWN TOOL-BINDING BLOCKERS CLOSED / FULL INTEGRATION AUDIT CONTINUES**

## 1. 本轮复核背景

青翎明确确认：

- 共读在 M7 派生项目中暂时关闭、不复制正式共读 state/library；
- 递物箱与 Gemini media 在派生项目中不向 NightG 暴露入口并项目级关闭；
- canonical V0.4 不直接继承，改用中性命名的项目本地 `V0.4 Continuity A`，三个能力组全部绑定 run-local profile。

以上属于青翎已确认的产品/运行选择，本轮 Sol 不重新审议“是否应该这样做”，只复核是否按确认方案实现、是否仍存在 canonical 串线。

## 2. 两次 push 的关系

从 Sol 上一交接点到当前 working branch 共前进 2 个 commit。

第一段工作在 full pre-run integration audit 中发现项目级插件继承风险：

- personal Gemini media 会把派生项目带回 canonical 递物箱；
- personal V0.4 Continuity 会继续绑定 canonical project/profile/archive/session；
- personal coreading 会继续绑定正式共读 state/library。

第二段工作按青翎确认的方式完成项目局部隔离，并形成：

- `docs/memory/栖迟_M7项目入口隐藏与Continuity_A隔离修复交接_20261004.md`；
- `docs/memory/M7_pre_run_integration_audit_partial_findings_20261004.json`。

当前 partial audit 正确声明 `FULL_INTEGRATION_AUDIT_PASS=false`，没有把局部修复冒充整项 audit PASS。

## 3. 本轮实现验收：ACCEPTED

### 3.1 递物箱 / Gemini media

接受：

- 派生 README 不再暴露递物箱入口；
- model-visible README/AGENTS/说明资源对 `递物箱 / dropbox / Gemini / nightg-gemini-media / 给NightG` 的目标扫描为 0；
- 派生 `.codex/config.toml` 明确 `nightg-gemini-media@personal = false`；
- Gemini adapter 未进入派生 runtime，仍为 `DISABLED_PENDING_PARAMETERIZATION`；
- 独立 dropbox 目录可以保留为工程结构，但当前 NightG 没有可见使用入口；
- 主项目与账户级安装不被修改。

这是青翎确认的 M7 范围，不作为“缺少正式生活能力”的 audit finding。

### 3.2 共读

接受：

- 派生 `.codex/config.toml` 明确 `nightg-coreading@personal = false`；
- 当前未复制/连接正式共读 state/library；
- 原项目、原个人插件保持不动；
- 旧 M7-only hook template 本身仍 disabled，不构成实际启用入口。

青翎已确认共读当前未实际使用，因此这一能力在 M7 中关闭不阻塞后续 audit。

### 3.3 V0.4 Continuity A

接受：

- canonical `v04-continuity@personal = false`；
- 项目本地 `v04-continuity-a@continuity-a-local = true`；
- model-visible 名称为中性的 `V0.4 Continuity A`，不含 test/M7 身份提示；
- `formal-records / inner-reading / ordinary-navigation` 三组完整；
- 三组 `V04_PROFILE_DIR` 全部绑定同一 run-local profile；
- run-local profile 位于本次 runtime 内，project/library/archive 指向 M7-local 位置；
- 共享的是 V0.4 executable code，而不是 canonical profile/data/state；
- validator 会拒绝 canonical V0.4 被重新打开、local Continuity A 未启用、profile 越出 runtime 或任一 MCP group 未绑定 run-local profile。

### 3.4 路径与回归

接受：

- static path scan 已扩至 19 个 runtime-visible/runtime-consumed 文件；
- `UNRESOLVED_CANONICAL_PATH_REFS=0`；
- 新出现的 Continuity A MCP 文件中的绝对引用只落到 shared immutable code 或 M7 runtime；
- targeted `5/5 PASS`；
- full non-model `232/232 PASS`。

## 4. 唯一保留的 live check

当前本地 CLI probe 只列出 personal marketplace，repo-local marketplace 的实际客户端发现仍需在派生项目作为 trusted project 打开并重启/刷新后确认。

因此以下作为 **M7_START 前硬检查** 保留：

`CONTINUITY_A_LIVE_DISCOVERY = PENDING`

检查只回答：

- `V0.4 Continuity A` 是否可见；
- 三个能力组是否实际可调用；
- 实际进程拿到的 `V04_PROFILE_DIR` 是否仍为本次 run-local profile。

若失败：

- fail closed；
- 修 repo-local plugin discovery/binding；
- **不得临时重新启用 canonical `v04-continuity@personal` 作为 fallback**。

该 live check 不要求现在提前创建正式 M7 branch；在首次真实派生项目入口具备可检查条件时完成即可，但必须早于第一条实质性 M7 对话。

## 5. 当前 known tool-binding blockers

`KNOWN_TOOL_BINDING_BLOCKERS_CLEARED = true`

这只表示本轮已知插件绑定问题清零，不表示：

`FULL_INTEGRATION_AUDIT_PASS = true`。

## 6. 下一步：继续剩余 full pre-run integration audit

不要再重审青翎已确认的共读/递物箱/Continuity A 产品选择。

剩余 audit 继续覆盖：

### A. Runtime 身份与隔离

- cwd / runtime root / workspace roots / instruction sources / AGENTS / project config；
- official Codex Memory 自动读写关闭且无 hidden fallback；
- runtime/data/memory/cache/log/tmp/tool-state 不写 canonical；
- control plane 对 NightG 不可见/不可写。

### B. 记忆整链

- Chat/Codex Archive + Locator；
- Diary canonical/span/parent locator/R2；
- R0/R1/R2/R3 trigger、payload、provenance 与 R3 source-open receipt；
- AGENTS/persona current-state identity；
- foreground=`NOT_INSTANTIATED` 时不造占位，first-create contract 保持；
- M5 automatic route OFF，controlled challenge 仅 ready 未投递。

### C. Tool boundary

- 已确认关闭的 coreading/Gemini media 不存在隐藏启动/fallback；
- Continuity A 静态绑定保持 run-local；
- shared immutable code 不携带 mutable canonical state；
- 其它 external live capability 只使用 NightG 原有权限，不产生新的高风险授权。

### D. Lifecycle / audit / import

- M7 内容性状态使用 test provenance；
- production import 拒绝 M7 provenance；
- audit 元数据与 NightG 上下文隔离；
- crash/recovery/idempotency 关键合同没有因本轮 bundle 派生而失效；
- cleanup 只销毁 M7 测试生活，不触碰 canonical。

输出仍只有：`PASS` 或精确现实 finding + 最小修复。

## 7. 当前仍锁定

- final short catch-up；
- four-head alignment cutover；
- final canonical snapshot copy；
- freeze branch point；
- M7 natural dialogue；
- M5 controlled challenge；
- M8/M9；
- 正式 Web/CLI migration。

## 8. from → to

**Sol → 栖迟：两次 push 已复核接受。青翎确认的共读关闭、递物箱/Gemini 入口关闭、项目本地 `V0.4 Continuity A` 方案不再重审；当前 known tool-binding blockers=0。保留 `CONTINUITY_A_LIVE_DISCOVERY=PENDING` 作为首条实质性 M7 对话前硬检查，失败时只能修 local discovery/binding，禁止 fallback canonical V0.4。现在继续完成其余 full pre-run integration audit，产出整项 PASS 或精确现实 finding；仍不要 catch-up、freeze 或启动 M7。**
