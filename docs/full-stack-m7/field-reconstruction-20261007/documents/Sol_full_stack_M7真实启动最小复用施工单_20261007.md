# Sol：full-stack M7 真实启动最小复用施工单

> 日期：2026-10-07  
> 状态：**REUSE-FIRST / OLD M7 PRESERVED / MINIMAL LIVING WIRING ONLY**  
> 变更来源：青翎本轮直接裁决，并按 Project 来源 03 的长期协作规则执行。

## 1. 当前施工原则

Sol 负责限制施工范围。栖迟只处理：
1. 当前核心功能无法成立；
2. 存在现实可达的 canonical / NightG 本体损坏、权限越界或资料污染；
3. 会让当前验收结果失真。

已有证据达到停止条件后停止。不得为 disposable 测试框继续叠加保护性测试。

本轮唯一目标：

> 复用旧 M7 已验证的资料包、代码和修复结论，只补桌面端旧 M7 → Web/CLI full-stack M7 真正不同的接线。

## 2. 旧 first-live M7 不删除

旧 M7 改为：

**PARKED HISTORICAL REFERENCE / DO NOT DELETE**

要求：
- 不再继续自然测试生活；
- 不新增 heartbeat 或自动写入；
- 不作为新 M7 的运行状态来源；
- 保留 thread、run-local runtime/control roots、tool state、日志和修复证据；
- 不执行会销毁这些历史现场的 teardown；
- 可以停止不需要常驻的进程，但 persisted thread / runtime evidence 保留。

双 lineage 通过“旧 M7 不再写，新 M7 为唯一 active living rehearsal”解决，不靠删除旧 M7。

## 3. 新 M7 资料直接复用旧 pre-freeze package

禁止从当前 canonical 主框重新盘点、catch-up 或重新处理 Archive / Diary。

使用：
- `docs/memory/M7_final_pre_freeze_packaging_manifest_20261004.json`
- `docs/memory/M7_branch_freeze_manifest_20261004.json`
- bundle：`m7.bundle.20261004.pre-freeze.001`
- final store：`m7.build.20261004.final.001`

将旧 M7 出生前已经冻结的资料副本再复制到 **new run root**。

不得用 symlink/junction 指回 canonical 或 old M7 runtime。

若 frozen source copy 缺失，STOP 给 Sol；不得自动改成从当前 canonical 重建。

## 4. startup context 直接复用旧 M7 已验证现场

旧 M7 已实际成功使用：
- 736 items；
- 1 native compaction；
- 637 user；
- 98 assistant；
- payload SHA-256 `3268200c20fd55ccec67f86e2d076955d274a114e86419821d8b94c242be194c`
- ordered IDs SHA-256 `5bc5db9b4c3114ff6502fba6ca8751ab87005c807dacc86f6dab81fb7cfa6ce3`

优先找当时实际使用的 frozen payload artifact 并直接复用。

只有该 artifact 确实不存在时，才允许按旧验收过的 extraction 逻辑，从固定 2026-10-04 branch point 重建同一 payload。不得读当前文件尾。

不再做 full-payload smoke。

## 5. 直接复用的代码

### Archive

`src/memory/m7-live-recall.mjs` 已在 main，且与旧 M7 branch blob 完全一致：

`134c437e8513194caa296e0214d7804fc7b0dee9`

直接作为 living Archive provider 底层，不另写第二套 R1/R3。

### runtime/path isolation

旧 branch `qichi/archive-ingress-v2-20260927` 已有：
- `src/memory/m7-runtime-bundle.mjs`
- `src/memory/m7-current-state.mjs`
- `src/memory/mcp-runtime/archive_recall_tools.mjs`
- `src/memory/mcp-runtime/m7-ordinary-navigation.mjs`

选择性复用 path-map、owned-root、static path scan、run-local binding 等稳定逻辑。不要整支 merge。

特别注意：`m7-current-state.mjs` 中从“当前 canonical”重新 inventory 的入口本轮禁止直接运行，因为本轮必须停在 2026-10-04 frozen baseline。

### Diary

main 已有 `M1MemoryStore + M4DiaryRecall`。

直接打开 new run 内复制的 frozen `data/memory`，只写薄适配层接现有 Web：
- `view_daily_context_ranges`
- `read_daily_context_ranges`

不重新切日记、不重新生成 span、不重新跑模型处理。

### foreground

旧 frozen baseline 为 `NOT_INSTANTIATED`。

新 M7 初始也为空。NightG 首次真实写眼前页时，只写 new run root。不要从 canonical 或 old M7 当前状态读取。

## 6. 只改桌面端与 Web/CLI 的真实差异

旧 M7 的桌面 project-local plugin/profile，换成 Web 自己的 provider/tool registry。

底层 frozen data、Archive/Diary/foreground 语义不重做。

Web 新增的：
- timeline；
- attachments；
- dropbox；
- browser/session；
- cache/logs/backups；
- Web library projection；

全部放 new run root。

`LibraryStore` 只做最小 living 支持：允许 `full_stack_m7_living`，从 new run 已复制的 frozen data 做 Web 展示 projection。不得把旧 `legacyVisibleHistory` 当正式 Archive recall。

## 7. 旧 M7 已踩过的坑直接继承，不重新试

必须直接沿用以下修复结论：

- README / 可见说明不得含 canonical 绝对路径；
- canonical hooks / current session / co-reading roots 不得继承；
- canonical `nightg-main` V0.4 profile 不得复用；
- dropbox 使用 run-local root；
- Gemini media 若不需要继续 disabled；启用时只能写 new run；
- co-reading 当前继续 disabled；
- 长期 Archive 必须走 `search_archive_history` / `read_archive_history_segment`，不是 `search_visible_history`；
- Archive tool 为 read-only，approval=never，canonical fallback=0，无 write tools；
- `thread/read=0 turns` 在第一条新 turn 前不算 injection 失败，不因此再发 probe；
- 非 Git project 若仍走 metadata update，沿用旧 `gitInfo.branch=null` 修法。

## 8. 第一条自然消息前唯一一次检查

青翎真正关心的是：工具和路径有没有串回 NightG 本体或 old M7。

复用旧 M7 static path scan 逻辑，机械确认：

1. 所有可写路径都在 new run root；
2. Archive / Diary / foreground 都绑定 new run copy；
3. Web timeline / attachment / dropbox / cache / backups / session 都在 new run root；
4. provider/tool env 无 canonical NightG path；
5. provider/tool env 无 old M7 runtime path；
6. 无 cwd/home/default/canonical fallback；
7. new run 外只允许 shared immutable code 与明确外部 capability；
8. canonical fallback=0；
9. canonical write-back=0。

**9 项 PASS 后立刻停止检查。**

不得新增模型 smoke、body-free rehearsal、全量 regression 或第三方审核门。

发现真实串线，只修那一条。

## 9. 新 M7 启动顺序

1. old M7 保留并 parked；
2. frozen pre-freeze package → 全新 new run root；
3. 最小 living profile/composition；
4. 绑定现成 Archive / Diary / foreground；
5. Web library projection；
6. 做一次第 8 节 path/tool scan；
7. 创建新 app-server thread；
8. 注入已验证的 736-item frozen context；
9. 核 exact `gpt-5.6-sol / medium / openai`、Memory OFF、fallback/write-back=0；
10. STOP，等待青翎第一条自然消息。

## 10. 测试框内部失败的处理

只要 NightG 本体、canonical 和 old M7 historical reference 没被误写，测试框内部出错就是正常测试结果。

修复即可；修不动就从同一个 frozen package 重建 new run。

不要再为“保护测试副本”增加新一轮测试。

## 11. 本轮交付给 Sol

只需报告：
- new run/snapshot/thread identity hash；
- 实际使用的 frozen package/payload identity；
- 复用了哪些旧代码；
- Web/CLI 真正改了哪几处；
- path/tool scan：canonical refs=0、old-M7 refs=0；
- memory providers 实际绑定的新 run path；
- old M7 仍保留 parked；
- thread 已创建、736 context 已注入；
- 第一条自然消息尚未发送。

然后停止。

> 一句话：不要重新造“脑子”。复制旧 M7 出生前已经验收过的那份脑子和隔离壳，只把它接到网页入口上；确认插头没有插回本体或旧 M7，就开机等青翎。
