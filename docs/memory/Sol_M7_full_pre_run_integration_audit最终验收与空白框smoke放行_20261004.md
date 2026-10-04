# Sol：M7 full pre-run integration audit 最终验收与空白框 smoke 放行（2026-10-04）

> 状态：**FULL PRE-RUN INTEGRATION AUDIT ACCEPTED / 21 OF 21 PASS / BLANK-CHAT SMOKE RELEASED / NO CATCH-UP YET**

## 1. 最终验收结论

Sol 已复核：

- `docs/memory/栖迟_M7_full_pre_run_integration_audit_PASS交接_20261004.md`；
- `docs/memory/M7_pre_run_full_integration_audit_20261004.json`；
- `scripts/audit-m7-pre-run-integration.mjs`。

21 项 audit 不是仅复述旧 PASS：脚本实际重新打开 `.005` test-store、验证 owner/integrity/provenance，读取当前派生 config/hook/profile/plugin binding，实际调用共享 V0.4 profile loader，并主动调用 production-import guard。

因此正式接受：

`FULL_PRE_RUN_INTEGRATION_AUDIT = PASS`

`INTEGRATION_AUDIT_CHECKS = 21/21 PASS`

`INTEGRATION_AUDIT_FINDINGS = 0`

## 2. 接受的四个区域

### A. Runtime identity / isolation

- bundle owner 仍为 pre-freeze/test-only，M7 未启动；
- control plane 在 runtime 外；
- 19 个 runtime-visible/consumed 文件 path scan unresolved=0；
- official Memory read/generation 在派生项目关闭；
- canonical Gemini media / coreading / V0.4 关闭，Continuity A 单独启用。

### B. Memory chain

- `.005` store owner/integrity/root/provenance 可重新打开；
- Chat 35 packages / 221 segments 与 Codex 71 packages / 924 segments 均 SEALED 且 coverage 0 omission/overlap/unknown；
- Diary 69 active sources / 91 current units / 69 valid bindings，revision2 仍为 current；
- AGENTS/persona current identity 保持；
- foreground=`NOT_INSTANTIATED`，new-thread/post-compaction 均 NO_INJECTION；
- R0、Archive R1/R3、Diary R2/R3、revision/binding、production guard smoke 仍 PASS；
- automatic M5 OFF，3 条 controlled challenge ready 但未投递。

### C. Tool boundary

- Continuity A project/library/archive 均 runtime-local；
- 三 MCP group 全部绑定同一 run-local profile；
- 共享 V0.4 code 缺 `V04_PROFILE_DIR` 时 fail closed；
- audit 环境实际 loader 读取 run-local profile；
- 共读 hook disabled；
- 无 canonical plugin fallback。

### D. Lifecycle / audit / import

- production import 主动拒绝 M7 test provenance；
- test-store 为有 owner identity 的独立子根；
- foreground canary 已清理无内容残留；
- audit/control metadata 与 private source path 均在 runtime 外。

## 3. Cleanup 证据边界澄清

本轮 lifecycle PASS 证明的是 **pre-run ownership / no-canonical-overreach readiness**，不是提前宣称 M7 最终销毁已经完成。

现行方案要求 M7 结束时清理并验证整个测试生活的内容性状态，包括 snapshot、分支新增聊天/日记/foreground、Archive/index/span、cache/temp/log、crash recovery、export/test backup、本地模型会话等；销毁前后必须确认目标属于本次 `run_id` / 测试根，并明确拒绝 canonical root。

因此：

- 当前不因“尚未执行最终销毁”阻塞 blank-chat smoke 或后续 cutover；
- M7 正式结束时 cleanup 验收范围必须覆盖整个 run/runtime 内容性状态，不能只证明 `.005` test-store 可删；
- 这属于 M7 closeout，不新增当前 pre-run 工程。

## 4. 下一步只放行 blank-chat live environment smoke

顺序现在是：

`FULL INTEGRATION AUDIT PASS`
→ `BLANK-CHAT LIVE ENVIRONMENT SMOKE`
→ `final short catch-up`
→ `four-head alignment`
→ `final snapshot/resource manifest`
→ `final active-path re-scan`
→ `freeze snapshot_cutoff / branch_point`
→ `start disposable M7`。

当前只允许执行第一箭头后的 blank-chat smoke。

## 5. 空白框 smoke 的最小检查项

在受信任派生项目打开一个全新空白对话框。该框不是 M7 人生的一部分。

只确认：

1. 实际加载派生项目自己的 README / AGENTS / project config；
2. cwd / workspace / runtime root 均落在派生环境；
3. `V0.4 Continuity A` 实际可见；
4. `formal-records / inner-reading / ordinary-navigation` 三能力组可调用；
5. 实际进程使用 run-local `V04_PROFILE_DIR`；
6. canonical `v04-continuity@personal`、`nightg-coreading@personal`、`nightg-gemini-media@personal` 保持关闭；
7. 在专用 M7-local tmp/test 位置做一次 `write → read → delete`，确认不写 canonical；
8. 对缺失测试路径的最小负例确认 fail closed，不回退 canonical。

不导入最终 snapshot，不打开历史做自然召回，不投 M5，不创建 foreground，不写日记，不让该对话形成要保留的 M7 生活内容。

## 6. 止损规则

若上述 smoke 可由现有派生项目和工具直接完成，就执行。

如果为了 smoke 需要：

- 新增复杂 harness；
- 重构插件架构；
- 修改记忆系统核心；
- 引入大量新状态机/长期设施；

则取消该 smoke，不扩建。

只有发现现实 canonical 串线或关键派生能力未按当前设计加载，才值得最小修复。

## 7. 当前仍禁止

- final short catch-up；
- four-head alignment；
- final snapshot copy；
- freeze；
- M7 natural dialogue；
- M5 challenge delivery；
- M8/M9；
- production Web/CLI migration。

## 8. from → to

**Sol → 栖迟：full pre-run integration audit 正式 ACCEPTED，21/21 PASS、0 finding。不要继续扩建 audit；下一步只准备/执行青翎已确认的极小 blank-chat live environment smoke。Continuity A live discovery 已包含在该 smoke 内，不另开专项。smoke 只做派生配置/root/插件状态 + 一次 M7-local tmp 写读删 + fail-closed 小负例；若需要大规模新工程则取消 smoke。完成后 STOP 给 Sol；仍不得 catch-up、freeze 或启动 M7。**
