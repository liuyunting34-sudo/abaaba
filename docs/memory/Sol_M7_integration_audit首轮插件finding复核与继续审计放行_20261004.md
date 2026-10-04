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

## 4. 启动前 live check 改并入“空白框环境 smoke”

青翎与 Sol 后续确认：**不再单独做一轮 Continuity A 专项 live discovery**。

改为在 full integration audit 收口后、final short catch-up 之前，使用派生项目建立一个**不承载 M7 正式人生内容的空白对话框**，做一次极小 live environment smoke。这个 smoke 同时完成 Continuity A 的真实客户端发现检查。

该空白框只验证环境，不导入最终 snapshot、不开始自然聊天、不投递 M5、不形成 M7 branch life evidence；结束后可直接丢弃。

至少检查：

- 实际加载的是派生项目自己的 README / AGENTS / project config；
- cwd / workspace / runtime root 均落在派生 runtime；
- `V0.4 Continuity A` 在 trusted 派生项目重启/刷新后实际可见；
- `formal-records / inner-reading / ordinary-navigation` 三个能力组实际可调用；
- 实际进程拿到的 `V04_PROFILE_DIR` 仍为本次 run-local profile；
- canonical `v04-continuity@personal` 没有被重新启用；
- `nightg-coreading@personal` 与 `nightg-gemini-media@personal` 仍为关闭状态；
- 允许在专用 M7-local tmp/test 路径做一次“写入 → 读取 → 删除”小验证，证明写入不落 canonical；
- 测试路径缺失时 fail closed，不回退主 NightG 项目。

若 Continuity A 在该 smoke 中不可见或绑定错误：

- fail closed；
- 只修 repo-local plugin discovery/binding；
- **不得临时重新启用 canonical `v04-continuity@personal` 作为 fallback**。

止损规则：如果为了执行这个 smoke 需要新增复杂 harness、重构插件架构、改记忆系统或引入大量新状态机，则取消该 smoke，不继续扩建。它的角色只是“真实打开一次派生项目，确认门锁确实锁上”，不是新增 M7 前置工程阶段。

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

**Sol → 栖迟：两次 push 已复核接受。青翎确认的共读关闭、递物箱/Gemini 入口关闭、项目本地 `V0.4 Continuity A` 方案不再重审；当前 known tool-binding blockers=0。Continuity A 不再单独做 live discovery，改并入 full integration audit PASS 后、final catch-up 前的一次极小空白框环境 smoke；该 smoke 同时确认派生 README/AGENTS/config、cwd/workspace/runtime、Continuity A 三能力组与 run-local profile、canonical 插件关闭状态，以及一次 M7-local tmp 写读删。若为做 smoke 需要大规模新增工程则取消，不扩建。现在继续完成其余 full pre-run integration audit；仍不要 catch-up、freeze 或启动 M7。**
