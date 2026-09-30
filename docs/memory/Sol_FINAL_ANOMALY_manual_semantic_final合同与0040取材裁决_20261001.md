# Sol：FINAL ANOMALY manual semantic final 合同与 PKG-0040 取材裁决（2026-10-01）

> 状态：**BLOCKER ACCEPTED / NARROW FIX RELEASED**
>
> 适用范围：仅 final anomaly 九包
>
> M7：**NOT RELEASED**
>
> 变更来源：青翎与 Sol 当前 final-anomaly 清仓过程中的实际证据缺口。本文是一次性 backfill 收口合同，不改变正常 M2 “Gemini 1 次 + GLM 1 次 + FLAGGED 交 Sol”生产规则。

## 1. 对栖迟 blocker 的判断

`docs/memory/栖迟_FINAL_ANOMALY机械落盘合同缺口_20261001.md` 的暂停判断 **正确**。

当前九包 rescue candidate 只有 split candidate，没有与 current candidate revision 对齐的：

- GLM review；
- navigation labels；
- current-revision seam artifact。

现有 `m2-provisional` / `m2-archive` 又把 review、label、seam identity 作为正式落盘 / SEALED 门禁的一部分。

因此以下做法均禁止：

- 把 Sol final 伪装成 GLM review；
- 把 Sol seam 伪装成 Gemini / GLM seam；
- 为了过状态机直接手改 state；
- 让栖迟自行写语义 labels；
- 删除 review / label 门禁；
- 再调用模型补证据。

## 2. 采用方案：一次性 `manual_semantic_final_v1`

批准新增一个**明确的人类终审证据类型**：

`manual_semantic_final_v1`

它不是 GLM review，也不是模型输出。

只允许用于本轮 final anomaly 九个 exact package，必须由代码内 / 迁移输入中的**显式 allowlist identity**约束，不能成为普通 package 的自动 fallback。

allowlist identity 至少同时绑定：

- `source_object_id`
- `package_id`
- `block_id`
- `input_fingerprint`
- `source_fingerprint`
- current `candidate_revision_id`

任一不匹配即拒绝。

## 3. manual semantic final artifact

每包 artifact 至少包含：

- `artifact_kind = "manual_semantic_final"`
- `schema_version = "manual-semantic-final-v1"`
- `scope_id = "final-anomaly-20261001"`
- `reviewer = "Sol"`
- `reviewer_kind = "human"`
- package / block / candidate / source / input identities
- `decision_document`
- `decision_document_commit` 或可稳定核验的内容 identity
- exact `final_segments`
- 每个 final segment 的 `navigation_labels`
- 每个 label 的 provenance
- artifact integrity / stable identity

`final_segments` 必须：

- 完整覆盖 current candidate CORE；
- source order 连续；
- omission = 0；
- overlap = 0；
- unknown IDs = 0；
- 不切断完整 user→assistant exchange；
- 与 Sol 对应 final ruling 精确一致。

### 不制造假 review

`manual_semantic_final` 不写：

- GLM model；
- GLM prompt；
- fake review_id；
- fake model attempts；
- fake raw output。

原 rescue / Gemini / GLM 历史 evidence 原样保留。

## 4. 八个已有历史 GLM labels 的 package

适用：

- Chat PKG-0024
- Codex PKG-0012
- PKG-0015
- PKG-0019
- PKG-0022
- PKG-0031
- PKG-0035
- PKG-0062

不要求 Sol 再逐段重写 label。

机械继承规则：

1. 选取该 package **最新的、机械有效的历史 GLM review**；
2. 必须确认其 block / source / input canonical identity 与本轮 current package 可机械映射，不能跨 source revision 猜测；
3. 对每个 Sol final segment，收集该历史 review 中**与 final range 有 message-range overlap 的全部 navigation labels**；
4. 按 source order 去重后作为该 final segment 的 `navigation_labels[]`；
5. final segment 若只是旧 parent 的子范围，可继承该 parent label；
6. final segment 若合并多个旧 parent，则保留多个薄 labels，不强行挑一个，也不让程序创作新的综合语义；
7. 每条 label 仍须非空且单条 <= 32 字；
8. 若任一 final segment 找不到至少一个可机械继承 label，**停止该包**，回 Sol 补 label，不得猜。

这样利用正式 handoff 已支持的复数 `navigation_labels`，避免“只拿 child 起点 parent label”导致合并段丢失其余导航语义。

## 5. PKG-0040：目前不允许猜 22 个 label

PKG-0040 没有任何历史 GLM review。

当前 Sol 可读的：

`Sol_HARD-SOL-CODEX-0040_rescue_compact_review_bundle.txt`

只包含 disagreement / seam 最小窗口，**不是 22 个 final segment 的完整正文**。其中多个 consensus segment 的正文没有进入 bundle。

因此现在直接写 22 个 label 会成为无证据猜测。

### 栖迟只做一次机械取材

请从 canonical PKG-0040 按 Sol final 22 个 exact ranges 生成私有：

`Sol_CODEX_PKG0040_final_segment_label_bundle.txt`

每段只含：

- ordinal 1..22
- exact `start_id`
- exact `end_id`
- canonical full visible body within that final range
- package / source / input / candidate fingerprints
- bytes + SHA-256

要求：

- final ranges 精确来自 `Sol_FINAL_ANOMALY_CODEX_PKG0040终审裁决_20261001.md`
- 不重新切分
- 不写 label
- 不做摘要
- 不调用任何模型
- 不提交私密正文到公开仓库
- repo 只提交 manifest（22 ranges + bytes + sha256）

材料进入 Sol 可读非公开文件面后，Sol 一次性给出 22 个 <=32 字 navigation labels。

这不是重开语义终审，只是补正式检索层缺失的导航文字。

## 6. manual seam final

另新增一次性：

`manual_semantic_seam_final_v1`

用于记录 Sol 已裁的 seam，而不是制造 current model seam artifact。

必须绑定：

- left package / block / current candidate revision
- right package / block / current candidate revision
- exact adjacent canonical boundary
- `decision = KEEP_SPLIT | MERGE_ACROSS_BLOCK`
- `reviewer = Sol`
- 对应 Sol final ruling document
- `scope_id = final-anomaly-20261001`

禁止填写 Gemini / GLM review basis。

九包 current rescue identity 改变后，其对应 left seam 均走该人工 final seam provenance。

特殊依赖：

- `0040 → 0041 = KEEP_SPLIT`
- `0062 → 0063 = MERGE_ACROSS_BLOCK`

均由 manual seam final 绑定当前左右 active candidate identities 后，再走既有 dependency closure / stale identity 检查。

## 7. 状态机 / sealing 的最小兼容

实现只做“第二种合法终审证据”的窄扩展。

对于 allowlist 九包：

- ordinary `review + boundary resolution` **或**
- valid `manual_semantic_final`

二选一作为最终语义证据。

对于 seam：

- ordinary current seam artifact + optional seam resolution **或**
- valid `manual_semantic_seam_final`

二选一。

普通 package 不在 allowlist 时，行为必须与当前代码完全相同；不能因为新增 manual final 而跳过 GLM。

`provisional_record` / 后续 sealing handoff 必须如实记录实际 provenance，例如：

- `semantic_final_kind = manual_semantic_final`
- `semantic_final_artifact_id`
- `review_id = null`（若 current 没有真实 review）

不得为了兼容旧字段伪造 GLM `review_id`。

SEALED 输出继续只暴露最终 ranges 与 `navigation_labels` 给 Locator；施工 provenance 留在内部，不暴露给 NightG。

## 8. 0040 标签到达前可施工的部分

栖迟现在可以：

- 实现 / 测试 manual final + manual seam final 窄路径；
- 对八个有历史 GLM labels 的包机械生成 inherited label preview；
- 做 identity / range / label contract validation；
- 生成 0040 22 段私有 label bundle；
- 不修改正式九包 state。

PKG-0040 22 labels 由 Sol 返回、且窄路径测试通过后，才一次性做九包 state mutation。

## 9. 最小验收

因为会改代码，允许且要求一次定向测试 + 一次全仓库非模型测试。

至少覆盖：

1. 非 allowlist package 不能使用 manual final；
2. candidate / input / source / block identity 任一不符即拒绝；
3. final segments omission / overlap / unknown / exchange violation 任一即拒绝；
4. 每个 final segment 至少 1 个 navigation label，单条 <=32；
5. 历史 GLM label 只做 overlap inheritance + source-order dedupe，不生成新语义；
6. 无可继承 label 时 fail closed；
7. manual seam 左右 revision / adjacency 不匹配即拒绝；
8. ordinary M2 two-step path 回归不变；
9. 0040→0041 dependency 可由 KEEP_SPLIT 正常关闭；
10. 0062→0063 predecessor dependency 可由 MERGE 正常解除；
11. raw model evidence 不被覆盖；
12. model_calls = 0 / reruns = 0。

达到上述停止条件后不追加“顺便重构”。

## 10. from → to

**Sol → 栖迟：blocker 判定成立。实现仅限 final anomaly 九包的 `manual_semantic_final_v1` + `manual_semantic_seam_final_v1` 窄路径；八包 labels 按历史 GLM overlap 机械继承。PKG-0040 先机械导出 22 个 exact final segment 私有正文给 Sol，不得猜 label。实现与取材完成后暂停，交 Sol 补 0040 labels 与验收，不进入 M7。**
