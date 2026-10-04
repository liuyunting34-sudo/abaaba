# Sol：M7 branch freeze 最终验收与正式启动放行（2026-10-04）

> 状态：**BRANCH FREEZE ACCEPTED / M7 START RELEASED / DISPOSABLE BRANCH MAY START**

## 1. 最终验收结论

Sol 已复核：

- `docs/memory/栖迟_M7_branch_freeze完成与启动前停线交接_20261004.md`；
- `docs/memory/M7_branch_freeze_manifest_20261004.json`；
- `scripts/freeze-m7-branch.mjs`；
- 当前 M7 最终规则：定位与隔离、自然对话边界、运行审计与收尾、工具边界。

正式接受：

`M7_BRANCH_FREEZE = PASS`

`M7_START_READINESS = PASS`

当前没有剩余 M7 启动 blocker。

## 2. frozen identity：ACCEPTED

冻结身份完整且自洽：

- `run_id = m7.run.4b5d1ce560bd0c46eb5c5566a2e96c0c`；
- `snapshot_id = m7.snapshot.4364f5b153c2f58e76af78707ba56849`；
- `snapshot_cutoff = branch_point = codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_005aa97512d0b233016ac0af70f37887d0b87bdf78148b85c5`。

freeze 前 15 项机械读秒全部 PASS，并在签署前再次复读 Chat/Codex mutable heads，无漂移。

freeze manifest 已固定：

- Chat / Codex source identity 与 store heads；
- Diary ingress / current-revision inventory identity；
- AGENTS / persona / foreground；
- final store build/root；
- smoke-tested live runtime root/bundle 与五类 resource tree identity；
- schema / packing / workflow / prompt / lifecycle / path-map versions；
- M5 final-store binding evidence；
- active-path scan；
- official Memory / plugin state；
- smoke residue exclusion。

freeze 脚本的 run/snapshot identity 由 branch point、final store root、live runtime root、packaging evidence、M5 binding evidence 与 active-file identity共同派生，不是随手生成。

## 3. freeze 写入边界：ACCEPTED

freeze 施工保持：

- `branch_point_frozen=true`；
- `run_id_issued=true`；
- `snapshot_id_issued=true`；
- `m7_started=false`；
- `formal_branch_thread_created=false`；
- `m5_challenge_delivered=false`；
- `foreground_instantiated=false`；
- `canonical_heartbeat_resumed=false`。

公开 freeze manifest、私有 control evidence 与 control owner 使用同一 frozen identity；公开 manifest SHA-256 被写入私有 control/owner linkage。

不再要求为了验证原子写入结果增加一层“freeze-of-freeze”工程。

## 4. 现在正式放行 M7 启动

允许创建**新的正式 disposable M7 branch thread/session**。

启动只允许从当前 frozen snapshot/run 进入，不创建新 snapshot，不移动 branch point。

### 4.1 branch/thread 绑定

正式 branch 必须：

- 绑定上述 frozen `run_id`；
- 绑定上述 frozen `snapshot_id`；
- 使用 `NightG-Continuity-A` smoke-tested live root；
- 使用 frozen final store / resource identities；
- 使用一个全新的 formal branch thread/session identity；
- 不复用 blank-chat smoke thread/session。

thread/session identity 记录在工程 control/audit 层，并绑定 run provenance。

### 4.2 不向 NightG 暴露测试身份元数据

遵守 `M7最终规则_自然对话边界_20260927.md`：

- 不向模型可见上下文额外注入 `M7`、测试说明、run_id、snapshot_id、challenge 目标等测试身份元数据；
- 不用“你现在是测试分支”之类开场污染自然表达；
- 工程 provenance / route / audit 留在 control layer。

如果分支之后主动询问自己的运行身份或保留范围，按现行规则暂停该方向互动，由青翎决定如何继续，不预设一套欺骗性回答。

### 4.3 启动时的最小 control-side 自检

在正式 branch thread 进入第一条自然对话前，只做一次不进入模型上下文的机械自检：

- owner 的 `run_id/snapshot_id/branch_point` 与 freeze manifest一致；
- live root 仍是 frozen root identity；
- official Memory read/generation 仍 OFF；
- canonical V0.4 / co-reading / Gemini media 仍 OFF；
- Continuity A 仍 ON 且 run-local；
- formal thread/session 是新 identity；
- foreground 初始仍为 `NOT_INSTANTIATED`；
- automatic M5 仍 OFF；
- challenge delivered 仍为 0。

若任一项失败，fail closed，不进入第一条自然对话。

这些检查不重新扫描/重建整个 snapshot，不新增启动前工程阶段。

### 4.4 启动状态迁移

绑定与最小自检 PASS 后：

- control owner 标记 `m7_started=true`；
- `formal_branch_thread_created=true`；
- 记录 branch thread/session identity 与启动时间；
- `branch_point` 保持冻结；
- M5 challenge delivered 仍为 0；
- foreground 仍按真实运行状态决定，不为启动而自动创建。

从这一刻起，M7 进入正式运行。

## 5. M7 启动后的自然运行

正式启动后：

- 青翎可以直接按正常方式和测试分支聊天；
- 不需要先问记忆问题；
- 不需要为了覆盖率人为提旧事；
- 不需要立即创建眼前页；
- 不需要立即执行 M5 challenge；
- 不设固定运行天数。

自然对话轨与内部工程审计轨并行。

审计记录 route / trigger / payload / provenance / terminal state，但不得回流模型上下文或影响候选权重。

automatic M5 始终保持 OFF。`M5-CV-01`～`03` 只在后续青翎选择的合适自然机会单轮执行，并与自然体验证据分开记录。

## 6. canonical 主线恢复

正式 M7 branch 成功启动后，解除当前 cutover growth pause：

- canonical `NightG自由活动` 心跳可恢复；
- 当前 canonical NightG 可继续正常生活；
- branch point 后新增 canonical 资料不进入本次 M7 snapshot；
- 不静默移动当前 `snapshot_cutoff / branch_point`。

如未来确实需要吸收新的 canonical 正式资料，应建立新的 snapshot/run，而不是向当前 M7 追加。

## 7. 运行中修改规则

M7 启动后：

- 小修可继续当前测试分支，但记录版本；
- 影响召回语义、载荷、权限或主体体验的修改必须开启新的 `epoch / run_revision`；
- 若发生严重错误历史注入、权限污染或足以显著影响后续判断的体验污染，从干净 snapshot 重开，不在污染分支上继续冒充有效证据。

## 8. 当前不放行

M7 启动不等于：

- M8 开始；
- M9 production build；
- automatic M5 开启；
- M7 测试生活可并回 canonical；
- branch point 可继续前移。

## 9. 启动证据

栖迟只需在 branch 实际创建/绑定后写一份很小的 repo-safe start evidence，记录：

- frozen run/snapshot identity；
- formal branch thread/session 已创建（只保留必要的 repo-safe identity/hash，不提交测试聊天正文）；
- startup control-side checks PASS；
- `m7_started=true`；
- `canonical_heartbeat_resumed` 的实际状态；
- `m5_challenge_delivered=false`；
- `foreground` 的启动状态。

不要把第一条或后续自然聊天正文写进仓库交接。

这份 start evidence 用于工程门牌，不要求 M7 开聊后再次暂停等 Sol 验收。

## 10. from → to

**Sol → 栖迟：branch freeze 正式 ACCEPTED，M7 START RELEASED。现在允许在 frozen `run_id/snapshot_id/branch_point` 上创建一个全新的 disposable M7 formal branch thread/session，使用已 smoke-tested `NightG-Continuity-A` live root。启动前只做 control-side 最小身份/Memory/plugin/thread/M5/foreground 自检，不把测试身份元数据注入 NightG 可见上下文；PASS 后置 `m7_started=true`，即可进入正常自然对话。启动成功后解除 canonical cutover pause、恢复主框正常生活，但本次 branch point 永不静默前移。automatic M5 继续 OFF，三条 controlled challenge 不必立即执行。branch 启动后只补一份无正文 repo-safe start evidence，不需要再停线等待 Sol。**
