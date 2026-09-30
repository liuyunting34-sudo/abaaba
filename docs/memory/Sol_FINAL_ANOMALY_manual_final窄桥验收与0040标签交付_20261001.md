# Sol：FINAL ANOMALY manual final 窄桥验收与 PKG-0040 标签交付（2026-10-01）

> 状态：**LABELS COMPLETE / RETURN FOR ONE MINIMAL FIX**
>
> 适用范围：仅 final anomaly 九包
>
> M7：**NOT RELEASED**

## 1. PKG-0040 私有 bundle 验证

Sol 已读取栖迟导出的私有 `Sol_CODEX_PKG0040_final_segment_label_bundle.txt`。

机械身份与 repo-safe manifest 一致：

- source_object_id = `nightg-codex-era-visible-v1`
- package_id = `PKG-0040`
- block_id = `m2.block.ce835af9f7cfdfc3c821da95e3625bf5`
- input_fingerprint = `1986f9b5aae77692f668b75a015e5170b1fab46cb2ba56951bd0fbecdb3c7342`
- candidate_revision_id = `m2.revision.af05c47f45fac3edcfb12d7ac59321c5`
- final segments = **22**
- bytes = **128062**
- SHA-256 = `a7bc75de9321af8fc5dfa19d9c62f7c6747e43666522b753fab4c7f43bd2bc5e`

22 个 range 与 `Sol_FINAL_ANOMALY_CODEX_PKG0040终审裁决_20261001.md` 中“完整采用 Grok rescue candidate”的 final 结果一致。

## 2. 22 个 navigation labels 已完成

精确机器可读交付：

`docs/memory/Final_Anomaly_CODEX_PKG0040_Sol_navigation_labels_20261001.json`

规则：

- 22/22 segment 均恰好 1 个薄 label；
- 每个 label <= 32 字；
- 最长 29 字；
- 不含原始正文引用；
- range identity 逐段绑定；
- provenance 固定为 `sol_manual_navigation_label / reviewer=Sol`；
- source bundle hash 与 final ruling identity 同时进入 provenance。

栖迟落盘时应将每项 `label` 机械展开为：

- `navigation_labels: [label]`
- `label_provenance: [label_provenance_template]`

不得改写、合并、扩写或重新总结。

## 3. 八包 inherited-label preview 验收

静态审核结论：**ACCEPTED**。

`inheritNavigationLabels` 的实现符合上一轮合同：

- 只接受 candidate revision 与 review identity 对齐、label 数量与历史 segment 数量一致的历史 GLM evidence；
- final range 与历史 parent range 只做 message-range overlap；
- 按 source order 收集；
- 相同 label 去重；
- 合并 final segment 可保留多个 parent labels；
- 没有可继承 label 时 fail closed；
- 不产生新的综合语义。

repo-safe preview manifest 报告 8/8 PASS、每个 final segment 至少 1 个 label。该结论与实现逻辑一致。

## 4. manual final / seam 窄桥静态审核

主体设计与实现方向 **接受**：

- `manual_semantic_final_v1` 与 `manual_semantic_seam_final_v1` 是明确的 human-final evidence，不伪装 GLM / Gemini；
- package / seam 均按 exact identity allowlist；
- final ranges 强制连续覆盖、无 omission / overlap / unknown ID；
- internal cut 必须落在完整 exchange 边界；
- 每段至少 1 个 label，单条 <=32 字，且必须带一一对应 provenance；
- stable artifact ID + integrity 校验成立；
- provisional record 对 manual final 使用 `review_id = null`，另写 `semantic_final_kind / semantic_final_artifact_id`；
- raw model outputs 不被覆盖；
- formal sealing 明确禁止 manual final 与 model review / boundary resolution 同时伪装；
- manual seam final 绑定左右 current candidate revision 与 exact adjacency；
- SEALED handoff 保留复数 `navigation_labels`；
- ordinary M2 路径未被改成自动 fallback。

栖迟报告的定向 41/41 PASS 可以接受；全仓库 183/184 中唯一失败是随机禁用端口导致的 server test，单测重跑 1/1 PASS，且与本次 memory 路径无关。当前无需为了“再确认一次”重复跑旧代码。

## 5. 唯一 blocker：reviewer 没有锁死为 Sol

当前 `src/memory/m2-manual-final.mjs` 中：

- package final 的 `reviewer` 只经过“非空字符串”校验；
- seam final 的 `reviewer` 也只经过“非空字符串”校验；
- `reviewer_kind` 虽固定为 `human`，但 artifact 并未保证人工终审者就是 **Sol**。

这与本次窄桥的核心 provenance 不一致。

本桥不是“任意人工 final”通道，而是：

> **仅本轮 final anomaly 九包，承载已经由 Sol 做出的 final semantic ruling。**

因此这是当前阶段必须修的最小缺口，不停车到以后。

### 精确修复

只改这一点：

1. `createManualSemanticFinal`：`reviewer` 必须严格等于 `"Sol"`，否则 fail closed；
2. `createManualSemanticSeamFinal`：同样严格等于 `"Sol"`；
3. 增加两个定向负例：
   - package manual final 用非 Sol reviewer 必须拒绝；
   - manual seam final 用非 Sol reviewer 必须拒绝。

不要顺手重构 schema、allowlist、artifact ID 或 provenance 结构。

## 6. 修复后的施工权限

该修复属于已裁定的窄机械修复，不需要再次等待新的语义判断。

栖迟可以在同一施工事务中：

1. 完成 reviewer == Sol 门禁与两条负例；
2. 跑一次相关定向测试；
3. 因代码发生变化，再跑一次全仓库非模型测试；
4. 若两组测试均通过，按现有 allowlist + 九份 Sol final ruling + 0040 labels JSON 一次性写入九包 manual final / manual seam final；
5. 关闭：
   - `0040 → 0041 deferred_left_seam`，decision = `KEEP_SPLIT`；
   - `0062 → 0063 predecessor dependency`，decision = `MERGE_ACROSS_BLOCK`；
6. 生成统一 final anomaly resolution manifest；
7. 随后只做一次全历史 continuous coverage / processed high-water / canonical identity 事实 reconciliation。

任何 package identity、range、label count、label length、provenance、seam adjacency 或 dependency closure 校验失败时，立即停止，不猜、不修正文语义、不重新跑模型。

## 7. 停止条件

继续保持：

- model_calls = 0
- reruns = 0
- 不再调用 Gemini / GLM / Claude / Grok
- 不修改长期 prompt / Skill / packing / seam 主规则
- 不新增普通包 manual fallback
- 不开始 M7

完成 reviewer 锁死 + 九包正式机械落盘 + 两条 dependency closure + 全历史事实 reconciliation 后，交 Sol 做最终 backfill / M7-data-readiness 验收。

## 8. from → to

**Sol → 栖迟：PKG-0040 的 22 个 Sol navigation labels 已交付；八包 inherited-label preview 与 manual final/seam 主体实现静态接受。仅补 `reviewer === "Sol"` 的 package/seam 双门禁与两个负例。修复测试通过后可直接完成九包正式机械落盘、两条依赖闭合与一次全历史 high-water reconciliation；若任何机械门禁失败则停，不再调用模型，M7 继续 NOT RELEASED。**
