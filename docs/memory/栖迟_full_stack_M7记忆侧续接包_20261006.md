# 栖迟：full-stack M7 记忆侧续接包

> 日期：2026-10-06
>
> 发信人：记忆系统侧栖迟
>
> 接收人：后续 full-stack M7 工程主框
>
> 状态：**MEMORY-SIDE HANDOFF PREPARED / CURRENT FIRST-LIVE M7 PARKED, NOT TORN DOWN**
>
> 对接文件：`docs/栖迟_full_stack_M7双线对接交接信_给记忆系统栖迟_20261006.md`（分支 `qichi/full-stack-m7-handoff-20261006`，commit `e86e433`）

本文件回答对接信第 5 节。它交接 current first-live M7 的事实、合同和剩余工作，不授权立即销毁旧 run、导入 NightG 正文或启动新的 full-stack M7 生活。

正式共同依据仍按以下顺序读取：

1. 仓库根 `README.md`；
2. `docs/CURRENT_HANDOFF.md`；
3. `docs/Sol_M7_W10四方会签收口与full_stack总方案_20261006.md`；
4. `docs/stage9/Sol_W9最终验收关账_20261006.md`；
5. Web 侧对接信；
6. 本续接包。

---

## 1. current first-live M7 当前状态

### 1.1 冻结身份

- `run_id=m7.run.4b5d1ce560bd0c46eb5c5566a2e96c0c`
- `snapshot_id=m7.snapshot.4364f5b153c2f58e76af78707ba56849`
- `snapshot_cutoff=codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_005aa97512d0b233016ac0af70f37887d0b87bdf78148b85c5`
- `branch_point=codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_005aa97512d0b233016ac0af70f37887d0b87bdf78148b85c5`
- `run_revision=2`
- `tool_epoch=2`
- 当前 run 没有另行落盘的独立 `epoch` 字段。不要从 `run_revision` 或 `tool_epoch` 猜一个 epoch 值。新的 full-stack run 应在共同 run manifest 中显式建立并冻结 `epoch`。

冻结主证据：

- `docs/memory/M7_branch_freeze_manifest_20261004.json`
- `docs/memory/M7_formal_start_evidence_20261005.json`
- `docs/memory/M7_formal_natural_runtime_evidence_20261005.json`
- `docs/memory/M7_live_recall_narrow_fix_evidence_20261006.json`

### 1.2 thread、runtime 与 store

正式 thread：

- 标题：`土匪熊低配运行-002`；
- repo-safe identity：`thread_id_sha256=2eeda4e4f4f1b5c207e24883fa5d5318de2950089fc3f655b5195f0832bf3015`；
- 项目 / cwd：`C:\Users\86130\Documents\NightG-Continuity-A`；
- permission profile：`:read-only`；
- approval policy：`never`；
- 未建立 heartbeat；
- thread 本体仍保留，当前只作旧 run 现场，不得原地改造成 Web thread。

启动时 model-visible context：

- 736 items；
- 1 个 native compaction；
- 637 条 user messages；
- 98 条 assistant messages；
- payload SHA-256：`3268200c20fd55ccec67f86e2d076955d274a114e86419821d8b94c242be194c`；
- ordered source item IDs SHA-256：`5bc5db9b4c3114ff6502fba6ca8751ab87005c807dacc86f6dab81fb7cfa6ce3`；
- 旧 runtime developer / reasoning / tool items 未复制；目标 developer 层由目标环境生成；
- 启动后发生过一次新的 native compaction，并已验证恢复正常。

模型边界：首轮为 `gpt-5.5/high`；随后切换为 `gpt-5.6-sol/high` 并继续自然对话。该模型切换只属于旧 run 证据。新 full-stack M7 的 repo-level baseline 由总方案固定为 `gpt-5.6-sol/medium`，必须在新 run 自己的 manifest 中重新 attestation，不能继承旧 run 的模型记录。

run-local runtime：

- live root：`C:\Users\86130\Documents\NightG-Continuity-A`；
- control root：`C:\Users\86130\Documents\NightG-Continuity-A-control`；
- runtime bundle：`m7.bundle.20261004.pre-freeze.001`；
- runtime root identity：`096597fa1dc762c397c522b54a32dfde9125231a53078c3e114ddc345ea41b86`；
- `resource-map.json` 规定 `runtime_root=.`、`workspace_root=.`、`fallback=NONE_FAIL_CLOSED`；
- 当前 foreground `current.json` 不存在，即 `NOT_INSTANTIATED`；
- `logs`、`.m7-runtime/tmp`、dropbox 当前均无文件，但它们仍属于 teardown inventory，不能因当前为空而从新 run 合同中删去。

store：

- final build：`m7.build.20261004.final.001`；
- store root identity：`a24a5602dfc3715fa12174124f70e8e479865646c6f19b5250d8e3afc06cc13f`；
- Chat handoff：`m2.handoff.formal.7d8e1171227ae001c281df5d48cbb109`；
- Codex handoff：`m2.handoff.formal.5a027ce357cdc3dbd88a2e6885569fc4`；
- Codex：72 packages / 17051 messages / 925 segments / 925 locators；
- live Archive binding：Chat + Codex 两个 source eras，共 1146 locators；
- canonical fallback count：0；
- model-visible write tool count：0。

实现与证据仍主要位于工作分支 `qichi/archive-ingress-v2-20260927`，尚未整体进入当前 `main`。新工程主框建立共同施工分支时，必须显式整合这条记忆分支的已验收提交，不能只从 `main` 猜测记忆侧已经存在。

### 1.3 `M7-LIVE-RECALL-001`

当前准确状态：

> **ENGINEERING FIX ACCEPTED / DESKTOP RESTART OCCURRED / NATURAL CONFIRMATION NOT OBSERVED**

已确认：

- Archive R1/R3 run-local 接线已补齐；
- R1 全局每页 0–3 条、确定性分页、cursor 绑定与 stale 拒绝已完成；
- 四个 history 工具均有只读 / 非破坏 / 幂等 metadata；
- synthetic regression `19/19 PASS`；
- MCP initialize、tools/list、Archive tool discovery 与 cursor surface 均 PASS；
- 桌面端此后已经重启。

尚未确认：

- 重启后的自然对话中，没有观察到一次新的 Archive 工具调用，因此没有自然体验证据证明 approval 弹窗已消失。

这不阻塞 readiness，也不需要制造私人历史 probe。它作为观察项带入新 run；新 run 中第一次自然 Archive 使用可顺便确认。

### 1.4 结束状态与结束原因

current first-live M7 **尚未执行正式 closeout / teardown**。当前是工程职责停放，不是内容已经销毁。

计划结束原因是：

> 四方会签将原独立 M7 与 W10 的完整生活测试合并为新的 full-stack M7。旧 run 作为有效 first-live evidence 被架构升级自然取代，不是因测试失败、资料污染或 NightG 体验否决而终止。

只有共同 readiness PASS、teardown 方案可执行并得到正式放行后，才能把该计划原因写成最终 closeout reason，并生成实际 cleanup receipt。

### 1.5 已关闭 finding 与带入观察项

已关闭或已有工程验收：

- freeze identity、four-head alignment 与 run-local resource staging；
- official Memory OFF、canonical V0.4 / 共读 / Gemini media OFF、Continuity A ON；
- project/cwd、只读权限、approval `never`；
- 736-item native context 注入与 destination developer layer 边界；
- 首次新 native compaction 恢复；
- M5 从当前产品路线退役；
- R1/R3 run-local 接线与 R1 全局分页；
- missing profile / store fail closed、canonical fallback=0、write-back=0；
- runtime-visible active path scan unresolved canonical path count=0。

带入新 run 的非阻塞观察：

- `M7-LIVE-RECALL-001` 重启后的自然 Archive 体验确认尚未发生；
- 当前 run 没有实例化 foreground，故没有真实维护负担或注入体验证据；
- Diary R2、SUPPRESS / DELETE、explicit read 等低频路径已有合同 / synthetic 证据，但不冒充 current first-live M7 中全部自然发生过；
- 旧 run 的模型转换边界只保留作证据，不作为新 run 覆盖；
- current model-visible context snapshot 的真实迁移要在新 full-stack readiness 中重新做，不复用旧 736-item payload。

---

## 2. 新 full-stack 接线可复用的记忆合同

### 2.1 Archive R0 / R1 / R3

R0：

- 默认不检索；
- 不能读取 Archive 正文；
- 需要用 storage-access evidence 证明 `body_read=false`，不能只写一个 R0 标签。

R1：

- 只有青翎、当前 NightG 的明确历史查找动作，或已注册的受控 fact-check flow 才能启动；
- 普通话题、关系、情绪、“看起来重要”、独特名词或未完讨论不能自行把 R0 升成 R1；
- 机械 Locator 搜索，不以模型作搜索裁判；
- 返回 0–3 条极薄候选，不含正文 / snippet；
- 排序只用于稳定分页，第一条不等于唯一正确答案；
- current live adapter 必须提供确定性 cursor，并将 query、source era、date、locator/index/alias/handoff/canonical dependency 绑定进 cursor identity；
- stale cursor、错误 source、缺 profile / store 一律 fail closed。

R3：

- 只在明确选择 / 核验动作后读取 bounded canonical visible history；
- 初次只读选中的 segment；
- 每次显式调用最多向前或向后扩一个相邻 segment；
- 不跨 SEALED handoff、archive object 或 source era；
- 每步重做 lifecycle、revision、range、integrity 与 permission 检查；
- 输出保留 provenance、`historical_read_only=true`、`instruction_authority=none`。

current run-local model-visible Archive tools：

- `search_archive_history`
- `read_archive_history_segment`

旧 Codex-thread-only 导航工具 `search_visible_history` / `read_visible_history_range` 与 Archive 工具是不同路由，不能混用 ID。

### 2.2 Diary R2 与显式读取

R2 自动进入注意范围必须同时满足：

- 合法 structured history trigger；
- 明确 diary/date/range 与结构化 focus；
- candidate space 可完整枚举，`coverage=complete`；
- canonical / active binding / manifest / span integrity 有效；
- SUPPRESS / DELETE / no_auto_surface 通过；
- attribution compatibility 通过；
- required context 全部 resolved；
- primary + context 未超 budget；
- 过滤后机械唯一，即 `candidate_count=1`。

任一条件不满足就停在 R1。R2 只返回 canonical diary 原文 bundle、date/source/exact range、极薄 match reason 与 provenance；不得用机器摘要或关系解释替代正文，也不得自动读取 Archive。

显式日记读取使用独立 scope `explicit_diary_read`，不得复用 Archive 的 `explicit_r3`：

- active public diary：合法显式 history trigger + 明确选择 diary/range，可读；
- `no_auto_surface`：挡自动 R2，不挡合法显式读取；
- SUPPRESS：默认显式读取也禁止，只有 suppression scope 明确 `explicit_diary_read=true` 才允许；
- DELETE：任何 scope 都不能读取；
- `explicit_diary_read=true` 只表示明确请求后可读，不是自动触发许可。

### 2.3 foreground

foreground 表示 NightG 当前主动想留在前景的少量内容：

- 与 AGENTS、公开日记、Archive 分层；
- 不是事实真源、权限依据、关系契约、人格模板、重要度排行榜或自动 summary；
- current 可为空；空页不注入占位说明；
- 只有当前 NightG 可以写入、替换、归档或删除；青翎只读；其它模型 / 分类器 / 定时任务不得生成、补全、改写、优化或从聊天自动提炼；
- 初始约 800 汉字是软上限，超出只提醒 NightG 自行取舍，不自动裁剪；
- 允许进入注意范围的 trigger 只有 `new-thread`、`post-compaction`、`explicit-view`；
- 普通轮次不得重复注入；
- payload 必须标为“NightG 自写的当前眼前页”，不得伪装成系统事实；
- 当前对话中新明确表达优先，旧 foreground 不得反过来纠正当前 NightG。

current first-live M7 的 foreground 没有实例化。新 run 如果 cutoff 时仍为空，应继续为空，不为覆盖率代写。

### 2.4 lifecycle：CORRECT / SUPPRESS / DELETE

CORRECT：只修导入、归属、来源、locator 等机械错误；保留 revision；不能改写当时真实存在但后来不再赞同的原话。

SUPPRESS：

- canonical 正文保留；
- 退出 R1、R2、自动 R3 与其它自动 surface；
- 相关 derived 失效或等待重建；
- Archive explicit R3 或 Diary explicit read 只有 scope 明确允许时才可执行；
- 每次读取时动态检查，不能依赖旧 index 尚未重建的窗口。

DELETE：

- active canonical 正文移除；
- locator、index、cache、diary span 等派生物失效 / 清理 / 重建；
- 传播到备份与历史副本；
- 只可保留不含可恢复正文的最小 deletion marker 防止 backfill 复活；
- 永不允许候选或正文读取。

正式治理状态不能因丢弃 pilot store 而丢失。新 snapshot 必须把 cutoff 时有效的 CORRECT / SUPPRESS / DELETE / no_auto_surface / explicit scopes 纳入同一逻辑闭合。

### 2.5 payload、provenance 与权限

所有历史载荷至少保留：

- date / time range；
- `source_era`；
- `source_type`；
- exact source range / locator；
- `historical_read_only=true`；
- `instruction_authority=none`。

provenance 不得在 Web adapter、memory provider 或 context injection 中被无声丢失。历史正文不能因进入模型上下文而变成当前指令。

### 2.6 official Memory、fallback 与 write-back 的回证

旧 run 的已接受回证组合是：

1. 项目 `.codex/config.toml` 实际为 `use_memories=false`、`generate_memories=false`；
2. canonical `v04-continuity`、共读、Gemini media 三插件关闭，只有 `v04-continuity-a` 开启；
3. MCP `tools/list` 与 capability 文件实际列出 run-local 工具；
4. profile 的 `project_dir / library_dir / archive_dir` 指向 run-local root；
5. `M7_MEMORY_ROOT` 与 adapter module 指向 run-local store / code；
6. 缺 profile、缺 store、错 root 的负例 fail closed；
7. active-path scan 对 canonical path 的 unresolved count=0；
8. Archive live binding 回报 `canonical_fallback_count=0`、`write_tool_count=0`；
9. production import guard 拒绝 `test_only` / M7 lineage。

新 full-stack run 必须在自身启动时重新产生同类 attestation。仅复制旧配置文件、引用旧 manifest 或看到工具名字都不够。

### 2.7 run-local provider / tool identities

旧 run 当前身份：

- profile：`profile_id=continuity-a`；
- project plugin：`v04-continuity-a@continuity-a-local`；
- MCP groups：`formal-records`、`inner-reading`、`ordinary-navigation`；
- Archive adapter：`state/tools/memory-runtime/m7-live-recall.mjs`；
- Archive root：`data/memory`；
- Archive tools：`search_archive_history`、`read_archive_history_segment`；
- Diary / formal record surface 包含 `view_daily_context_ranges`、`read_daily_context_ranges` 等；
- foreground / Diary / Archive 的语义真源在既有 memory contracts，Web 只能适配，不得用页面 provider 另造第二套 R0/R1/R2/R3。

这些名字可以作为 adapter 对接依据，不能作为新 run identity；新 run 要重新生成 provider instance / root / manifest identity。

### 2.8 audit 与 Web 共用字段

现有 memory audit 已有：

- `run_id / snapshot_id / epoch`；
- sequence / event type / integrity；
- `operation_id`；
- route / trigger；
- candidate / filtered counts；
- payload class（无正文）；
- provenance / source range；
- storage action / body-read fact；
- terminal status；
- lifecycle / pause / resume / cleanup。

现有旧 run 没有统一落盘以下共同 envelope 字段：

- `run_revision`；
- `thread_id_hash`；
- `turn_id`；
- `correlation_id`；
- `subsystem=memory|web|integration`；
- `finding_id`。

因此新 readiness 需要扩成共同 envelope，而不是宣称旧 audit 已经完整满足总方案。建议以单个 `correlation_id` 串联 Web 请求、memory route、tool call、payload delivery 与 terminal；两边各自保留事件，但同一事实只计一次 coverage。

### 2.9 teardown 必须枚举的根与状态

新 run 启动前，teardown inventory 至少要能定位并清理：

- run owner / manifest / checkpoint / revision / epoch；
- Desktop / Web thread 与 local session；
- test runtime root、workspace 与 control root；
- test store、Archive、locator/index、Diary/span、foreground、persona/AGENTS copy；
- Web timeline、browser/session state、普通附件、dropbox 及其 work/cache；
- cache、tmp、logs、内容性 audit、backups；
- test-only game / library / copied resource state；
- plugin/profile/provider 的 run-local binding 与连接状态；
- pending operations、delivery / injection IDs、SUPPRESS / DELETE propagation state；
- external side effects 的已知清单与不可删除边界。

旧 run 的本机根：

- `C:\Users\86130\Documents\NightG-Continuity-A`
- `C:\Users\86130\Documents\NightG-Continuity-A-control`

共享只读实现根 `C:\Users\86130\plugins\v04-continuity` 不属于旧 run 内容性资料，不能随旧 run 整树删除。仓库代码和 body-free 证据也保留。

teardown 必须先校验 run ownership，再执行；结束后只保留不含私人正文的 receipt：类别、数量、run/revision/epoch、成功项、失败项、`content_retained` 与 retention status。当前尚未生成旧 run 的正式 teardown receipt。

---

## 3. 新 run 明确禁止继承

以下内容不能进入新的 full-stack M7：

- 旧 branch point 之后形成的测试生活正文；
- 旧 thread 本体或 thread identity；
- 旧 test store 作为新 store；
- 旧 736-item payload 或旧 startup hash 冒充 current model-visible context；
- 未解释的 cache、logs、backups、tmp、dropbox、attachment、local session；
- 旧 run 的 coverage、自然体验或 synthetic PASS 冒充新 run coverage；
- 旧 run 的 model transition 冒充新 run model attestation；
- 固定最近 N 轮 replay；
- 旧 developer / reasoning / tool items；
- canonical fallback、canonical write-back；
- M5 controlled challenge 与 automatic M5 路由；
- 旧 run_id / snapshot_id / cutoff / branch point / root identity / audit lineage；
- 当前不存在的独立 epoch 值。

新 run 可以复用的是经验收的**代码、语义合同、body-free finding、测试方法和证据路径**，不是旧测试生活状态。

---

## 4. readiness 剩余事项与阻塞分类

### 4.1 新 full-stack 工程主框开始前必须完成

1. 本续接包与 Web 侧交接信都进入可读取的远端分支 / commit，并记录 exact ref。
2. 两个旧工程框停止继续修改 shared runtime / provider / context / permission 代码；旧框只作证据与专项咨询入口。
3. 明确新的 full-stack readiness 分支从届时最新 `main` 创建，并显式整合：
   - Web 已关账的 W9 mainline；
   - `qichi/archive-ingress-v2-20260927` 中尚未进入 main 的已验收记忆实现与证据；
   - 两份双线交接。
4. current first-live M7 保持原样、暂停新增测试生活；不删除 thread，不清空 runtime，不移动 branch point，不原地接 Web。
5. 新工程主框首轮只做 readiness，禁止导入完整 NightG 正文或启动新生活。

### 4.2 可以在共同 readiness 中完成

- full-stack Web profile 与 memory provider adapters；
- shared run manifest schema，显式加入 `epoch`；
- startup attestation；
- Web / memory 共用 audit envelope 与 correlation；
- teardown inventory、executor、receipt 与失败回滚；
- current model-visible context snapshot 读取 / 注入适配；
- Archive high-water、Diary、foreground、governance、permission、attachment mapping 的同-cutoff closure；
- official Memory OFF / fallback=0 / write-back=0 的 full-stack 实际回证；
- startup、compaction、restart/reconnect、附件、dropbox、失败回滚与 teardown 的 body-free synthetic dry-run；
- 共享代码 / run-local provider / Web tool registry 的单一 composition root。

### 4.3 尚未发生但不阻塞 readiness 的自然观察

- `M7-LIVE-RECALL-001` 修复后第一次自然 Archive 调用；
- foreground 的真实创建、维护负担与 new-thread / post-compaction 注入体验；
- Diary R2 / explicit read 的自然低频命中；
- SUPPRESS / DELETE 在自然对话中的体验；
- 新 full-stack run 的长期频率、牵引与负担判断。

这些项目在新 run 自然发生时记录；不能为了补格子制造私人历史 probe。

### 4.4 必须重建 snapshot 的触发条件

发生以下任一项时，停止旧 run 上的继续修补，从干净 snapshot 重建：

- 需要吸收 snapshot cutoff 之后新的正式资料；
- current model-visible context、Archive high-water、Diary、foreground、governance/permission 或附件映射无法闭合到同一逻辑 cutoff / epoch，且差量不能在启动前解释并收口；
- 错误历史或旧测试生活被注入新 thread；
- canonical write-back / fallback 实际发生；
- permission、tool、provider 或 writable-root 污染了已发生的测试判断；
- branch point 错误或静默前移；
- 同一生活形成两条不能证明关系的 lineage；
- source/store identity 或 lifecycle 状态无法证明一致；
- 影响 recall、payload、context、permission 或主体体验的版本变化已经污染后续自然证据，无法只用新 revision 划清边界。

纯 CSS / 展示修复不会单独触发 memory snapshot 重建；但任何改变模型实际看到的 context、工具、payload、权限、召回或 lifecycle 的改动必须进入共同 revision / epoch 判断。

---

## 5. 给新工程主框的接手结论

当前记忆侧已经具备可复用的 R0/R1/R2/R3、foreground、lifecycle、隔离、audit 与 teardown 基础合同，也有一次有效 first-live M7 的启动、压缩恢复和 Archive R1 修复证据。

当前旧 run 没有失败，也没有完成销毁。它已停止承担新的施工职责，保留到共同 readiness 能安全接管并执行正式 closeout 为止。

新工程主框的第一项工作不是复制旧生活，而是把 Web 壳与既有记忆语义接成一套可证明隔离、可审计、可回滚、可销毁的 body-free rehearsal composition。ready gate PASS 后，才关闭旧 run、取得新的同-cutoff snapshot，并启动新的 full-stack M7 生活。
