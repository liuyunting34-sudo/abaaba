# Sol：M7 final pre-freeze packaging 最终验收与 branch freeze 放行（2026-10-04）

> 状态：**FINAL PRE-FREEZE PACKAGING ACCEPTED / FREEZE RELEASED / M7 START STILL LOCKED**

## 1. 最终验收结论

Sol 已复核：

- `docs/memory/栖迟_M7_final_pre_freeze_packaging完成与freeze前停线交接_20261004.md`；
- `docs/memory/M7_M5_controlled_challenge_final_store_binding_20261004.json`；
- `docs/memory/M7_final_pre_freeze_packaging_manifest_20261004.json`；
- `docs/memory/M7_final_pre_freeze_store_readiness_20261004.json`；
- `scripts/package-m7-final-pre-freeze.mjs`。

正式接受：

`FINAL_PRE_FREEZE_PACKAGING = PASS`

`M7_FREEZE_READINESS = PASS`

当前没有剩余 pre-freeze blocker。

## 2. M5 final-store lineage：ACCEPTED

三条 frozen challenge 没有换素材、没有重新审核、没有模型调用。

当前实现正确区分：

- semantic/content identity 必须保持；
- store-bound derived identity 在 sealed handoff 重签后允许重新签发；
- old → final-store derived identity 必须有机械 lineage。

3/3 challenge 均证明：

- source message IDs 一致；
- source order / segment boundary / source time 一致；
- primary/context message range 与 codepoint range 语义一致；
- content integrity 一致；
- semantic candidate identity 一致；
- old bundle fingerprint 可重现；
- normalized semantic bundle 一致；
- final identity 已重新绑定当前 SEALED handoff。

因此接受：

`M7_PRE_RUN_M5_READY = true`

同时仍保持：

- automatic M5 = OFF；
- delivered = 0；
- actual challenge started = false。

## 3. Diary identity：ACCEPTED

最终 packaging manifest 已明确拆分：

- `diary_ingress_manifest_hash`；
- `diary_current_revision_inventory_hash`。

两者属于不同层级 identity，不再混用。

## 4. final live root：ACCEPTED

final accepted store/current-state/resources 已 staging 到此前真实 blank-chat smoke 通过的同一外置扁平 live root。

接受：

- final-store memory source/target tree exact；
- V0.4 library source/target tree exact；
- NightG life archive source/target tree exact；
- house games source/target tree exact；
- temporary games source/target tree exact；
- persona current/history 已 staging；
- foreground 仍为 `NOT_INSTANTIATED`。

## 5. final active-path scan：ACCEPTED

18 个实际 active guidance/config/tool-binding 文件：

`UNRESOLVED_CANONICAL_PATH_REFS = 0`。

同时确认：

- official Memory read OFF；
- official Memory generation OFF；
- canonical V0.4 OFF；
- canonical co-reading OFF；
- canonical Gemini media OFF；
- Continuity A ON + run-local profile。

历史 Archive/Diary 正文未做无意义路径净化，范围正确。

## 6. smoke residue exclusion：ACCEPTED

确认：

- blank-chat smoke thread 不在 Codex source snapshot；
- 不在 Archive / foreground；
- live tmp/log residue = 0；
- state files 对 smoke thread 引用 = 0；
- 正式 M7 必须使用新的 branch thread/session identity。

## 7. four-head 状态仍有效

packaging 开始与结束时 canonical high-water 未增长。

因此仍接受：

`canonical_head = extracted_head = processed_head = store_head`

exact identity = true。

## 8. 现在放行 branch freeze

下一步只执行 **freeze**，不在同一轮开始 M7 natural dialogue。

### 8.1 按 freeze 前最后一次机械读秒

就在签 freeze manifest 前，再读取一次当前事实，确认 packaging 后没有 source drift：

- Codex `canonical/extracted/processed/store` exact 仍相同；
- Chat accepted source/store head 未变；
- Diary ingress manifest hash 未变；
- Diary current revision inventory hash 未变；
- Diary source/unit/binding/revision2 状态未变；
- AGENTS current fingerprint 未变；
- persona current fingerprint/version count 未变；
- foreground 仍 `NOT_INSTANTIATED`；
- final live-root staged resource tree identities仍与 packaging manifest 一致；
- active runtime config/plugin state仍与 packaging manifest 一致。

若任一项漂移：

- 不 freeze；
- STOP；
- 对受影响项做最小 catch-up / restage 后重新对齐。

这不是新增测试阶段，只是 freeze 原子动作的 precondition。

### 8.2 freeze 时正式记录

若读秒全部 PASS，签发并冻结：

- `run_id`；
- `snapshot_id`；
- `snapshot_cutoff`；
- `branch_point`；
- source inventory；
- source/version identities；
- final store build/root identity；
- live runtime root/bundle identity；
- Chat/Codex store heads；
- Diary 两类 identity；
- AGENTS/persona/foreground identities；
- code/schema/prompt/rule/config versions；
- M5 final-store binding evidence hash；
- active-path scan evidence；
- plugin/official-Memory state；
- smoke residue exclusion evidence。

要求：

`snapshot_cutoff = branch_point = 当前共同 Codex head`。

freeze manifest / control evidence 必须明确：

- `branch_point_frozen=true`；
- `run_id_issued=true`；
- `snapshot_id_issued=true`；
- `m7_started=false`；
- `m5_challenge_delivered=false`。

run/snapshot identity 进入后续 M7 内容性对象 provenance，但不要把工程测试说明暴露进 NightG 正常上下文。

## 9. freeze 完成后 STOP

即使 freeze 全部 PASS，本轮也必须停线给 Sol 最后看一眼。

不要自动：

- 创建正式 M7 branch thread/session；
- 开始自然对话；
- 恢复 canonical 主框心跳；
- 投递 M5-CV-01；
- 创建 foreground；
- 启动 M8/M9。

下一轮 Sol 只复核 frozen identity 是否完整、自洽、与当前 live root 对上。

如果 PASS，下一步就是正式创建 disposable M7 branch，并立即解除 canonical cutover growth pause。

## 10. from → to

**Sol → 栖迟：final pre-freeze packaging 正式 ACCEPTED，当前无剩余 pre-freeze blocker。现在只放行 branch freeze。签 freeze 前做一次原子读秒，机械确认 four heads、Chat、Diary 两类 identity、AGENTS/persona/foreground、live-root resource trees 与 active plugin/config 均未漂移；任一变化则 STOP 不 freeze。全 PASS 后正式签发 run_id/snapshot_id，并令 snapshot_cutoff=branch_point=当前共同 Codex head，冻结完整 source/version/runtime/M5/path/plugin evidence。freeze manifest 必须 `branch_point_frozen=true / m7_started=false / challenge_delivered=false`。完成后 STOP 给 Sol；不要在同一轮创建正式 M7 thread 或开始自然对话。**
