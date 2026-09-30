# Sol：CODEX PKG-0040 执行失败跨越与 PKG-0041 延期左 seam 裁决（2026-09-30）

> 结论：**采用“显式延期跨越”，不允许 PKG-0041 作为无 seam 的例外伪装成 provisional-complete。**
>
> 本裁决只解决工作流状态机如何跨越已正式分流的前序执行失败包；不修改 M2 语义切分、seam 判定规则、prompt、Skill 或模型调用规则。
>
> M7：**NOT RELEASED**。

## 1. 已核事实

PKG-0040 当前全量分流状态：

- route = `execution_failed`
- reason_code = `glm_web_execution_failed_without_usable_answer_reason_unknown`
- Gemini candidate 已存在，19 段；
- GLM review 不存在；
- seam 不存在；
- 当前不重跑、不在普通 Sol 复审批次中处理。

PKG-0041：

- current candidate / review 已存在；
- Sol 已完成本包内部 continuation 裁决；
- 本包内部机械结果为 7 段；
- 但其左侧相邻包正是 PKG-0040，因此 `0040 → 0041` seam 无法在当前证据下生成。

现行 `pkgStage()` 对 manual-two-step 包规定：

- 当前包有 review 后，
- 若 previous 不存在 review，或当前包不存在 seam，
- 则返回 `waiting_previous_review`。

因此当前阻塞是**前序执行失败造成的左 seam 外部依赖**，不是 PKG-0041 自身语义裁决未完成。

## 2. 裁决

### 2.1 不采用“0041 例外闭合”

禁止直接把 PKG-0041 标成普通 `provisional-complete`。

原因：

1. M2 现行不变量仍是所有相邻候选块最终都要经过 seam 判断；
2. 当前没有足够证据把 `0040 → 0041` 写成 `KEEP_SPLIT` 或 `MERGE_ACROSS_BLOCK`；
3. 若未来补完 PKG-0040 后该 seam 变成 FLAGGED，强行提前完成 0041 会要求重新打开一个已经宣称完成的 package；
4. `provisional_record` 不应暗示一个尚未存在的 seam 已经满足。

### 2.2 采用“显式 deferred_left_seam”

增加一个**工作流状态**，不是第三种 seam 语义：

`deferred_left_seam`

它表示：

- 当前 package 的内部 candidate / review / Sol boundary resolution 已经完成；
- 唯一未完成项是左侧相邻 seam；
- 左 seam 无法生成的原因是 previous package 已被正式分流为 execution_failed / deferred，而不是当前包缺少模型或人工工作；
- 不把该状态解释为 KEEP 或 MERGE；
- 不生成伪 seam artifact；
- 不生成普通 provisional_record；
- package 仍不属于严格 `provisional-complete`。

PKG-0041 当前即进入此状态。

## 3. 对 PKG-0041 的当前处理

- 保留并锁定 Sol 已裁的 7 段内部结果；
- 不重跑 PKG-0041；
- 不重新调用 Gemini / GLM；
- 不修改其 current candidate / review；
- 只增加一个左 seam 延期依赖记录，指向 PKG-0040。

建议记录至少包括：

```json
{
  "kind": "deferred_left_seam",
  "predecessor_package_id": "PKG-0040",
  "predecessor_reason_code": "glm_web_execution_failed_without_usable_answer_reason_unknown",
  "predecessor_candidate_revision_id": "<current PKG-0040 candidate revision>",
  "package_id": "PKG-0041",
  "candidate_revision_id": "<current PKG-0041 candidate revision>",
  "review_id": "<current PKG-0041 review>",
  "reason_code": "predecessor_execution_failed",
  "status": "OPEN"
}
```

不要把外部 backfill route 字符串硬编码进 seam 语义；它只作为延期理由与审计证据。

## 4. 状态机最小修改

增加一个显式动作，例如：

`deferManualLeftSeam(packageId, input)`

前置条件必须全部满足：

1. 当前为 `manual-two-step-v1`；
2. 当前 package 已有 candidate + review；
3. 若 current boundary review = FLAGGED，则已经存在 Sol boundary resolution；
4. 当前 package 尚无 seam；
5. previous package 存在，且与 input 指定 predecessor 完全一致；
6. previous package 已有 candidate、但没有 review；
7. input 明确给出受批准的延期 reason；
8. 不允许已有 unresolved seam resolution 或其他冲突状态。

成功后：

- 写 `left_seam_deferral`；
- `pkgStage()` 对这组精确依赖返回 `deferred_left_seam`；
- package 本身保持非 `provisional-complete`；
- 不生成 provisional_record。

### active / queue

`deferred_left_seam` 是已完成当前可完成工作的等待态：

- 不计入 active/in-flight；
- 不计入 `needs_sol_*`；
- 不阻塞后续普通 package 的模型/人工处理。

### processed high-water

**不得跨过 PKG-0040。**

当前连续 processed high-water 继续停在 PKG-0039（或实际最后一个连续严格 complete 包）。

这很重要：局部后续包可以继续清仓，不等于 canonical → processed 连续链已经跨过缺口。

## 5. 0040 后续补完时的恢复

将来最后处理 PKG-0040 时：

1. 0040 获得有效 review；
2. 现有 `reconcileManualSeams` 重新检查相邻边；
3. 生成 `0040 → 0041` seam；
4. 将 0041 的 `left_seam_deferral.status` 标记为 RESOLVED / superseded，并保留审计记录；
5. 如果 seam 自动为 KEEP/MERGE，则 0041 可进入真正 `provisional-complete`；
6. 如果 seam 为 FLAGGED / NEEDS_REVIEW，则 0041 正常进入 `needs_sol_seam_resolution`；
7. 处理完成后重新计算连续 processed high-water。

不得因为当前已经知道 0041 内部是 7 段，就预判未来 seam 结果。

## 6. CODEX-SOL-05 批次状态

SOL-05 的 **Sol 语义复审已经 CLOSED**。

机械层允许使用明确的批次状态，例如：

`CLOSED_WITH_DEFERRED_LEFT_SEAM_DEPENDENCY`

其中：

- PKG-0041 = internal resolved 7 / `deferred_left_seam`；
- PKG-0042～0048 按 Sol 裁决正常闭合；
- deferred dependency = `PKG-0040 → PKG-0041`；
- 该依赖归入 PKG-0040 最终处理阶段，不重新进入普通 SOL-05 语义复审。

**允许在上述延期状态落盘并通过回归测试后生成 CODEX-SOL-06。**

不要求为了等待 PKG-0040 而冻结普通 0042～0069 清仓。

## 7. 回归测试

至少新增以下测试：

1. previous 无 review 且没有显式 deferral 时，仍返回 `waiting_previous_review`；
2. 满足前置条件并写 deferral 后，返回 `deferred_left_seam`；
3. deferred 状态不计 active/in-flight；
4. deferred 状态不生成 provisional_record，也不推进连续 processed high-water；
5. predecessor / candidate / review ID 任一变化时，旧 deferral 不得静默继续生效；
6. previous 后续获得 review 时，可重新派生 seam 并关闭 deferral；
7. 新 seam 为 FLAGGED 时，当前包进入 `needs_sol_seam_resolution`，不能直接 complete；
8. 新 seam 自动明确时，当前包才进入严格 `provisional-complete`；
9. 普通没有缺口的 package 行为保持不变。

## 8. 禁止项

- 不给 0040 伪造 GLM review；
- 不手写 KEEP_SPLIT / MERGE_ACROSS_BLOCK 代替缺失证据；
- 不把 0041 直接标成普通 provisional-complete；
- 不重跑 0041；
- 不因为该工作流补丁修改 Gemini / GLM prompt、Skill 或 seam 语义；
- 不现在处理 PKG-0040；
- 不释放 M7。

## 9. from → to

**Sol → 栖迟：实现通用但窄范围的 deferred_left_seam 工作流状态与测试；把 PKG-0041 的 7 段结果锁定为“内部已完成、左 seam 延期”，完成 SOL-05 其余包机械闭合。该补丁验收通过后允许继续生成 SOL-06；PKG-0040 与 0040→0041 seam 留到延期包/执行失败包最终阶段处理。**
