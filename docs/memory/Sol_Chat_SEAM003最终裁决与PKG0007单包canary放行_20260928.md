# Sol：Chat SEAM-003 最终裁决与 PKG-0007 单包 canary 放行（2026-09-28）

> 状态：**最小 canary 修复复核通过 / SEAM-003 = MERGE_ACROSS_BLOCK / 允许完成本机 resolution 后只放 PKG-0007**
>
> 上游：`docs/memory/Sol_Chat前六包A_B_C_D集中语义裁决_20260928.md`
>
> 栖迟交接：working branch `qichi/archive-ingress-v2-20260927`，head `700713c300ef2a2210a40cbc16ae510688cb9186`
>
> 实现 commit：`b7cab79ab53cea639ef9ecaa390ed882ea37fcb2`
>
> M7：**NOT RELEASED**

---

## 1. 本轮复核结论

栖迟本轮最小修复与上游 A/B/C/D 裁决一致，当前接受：

1. Gemini prompt：`m2-manual-gemini-v2`；
2. GLM prompt：`m2-manual-glm-v3`；
3. seam derived：`derived-from-two-step-output-v2`；
4. `internal_topic_mixture` 对 seam 降为 orthogonal / unknown；
5. active-frontier 缺跨 seam halo 的 false / none 继续降为 unknown；
6. PKG-0001 / 0002 / 0005 使用 Sol-approved B 类 cut 写 `REPLACE_SEGMENTS`；
7. PKG-0003 使用 `ACCEPT_SEGMENTS`；
8. SEAM-001 / 002 / 004 在 v2 下派生为 `MERGE_ACROSS_BLOCK`；
9. 原始 Gemini / GLM 输出、旧 seam 与 suggested cuts 均保留，不重跑模型；
10. 本轮没有送 PKG-0007～0009，没有继续 Codex，没有开始 M7。

栖迟记录的定向测试 `24/24`、完整非模型测试 `173/173` 与本轮 0 模型调用可作为当前最小修复证据。

---

## 2. SEAM-003 精确边界

repo-safe manifest 已补足：

- `left_core_end_id`：`chat:69fc2574-806c-83e8-ab9f-c7c06af65169:bbb21830-e847-4df7-8d26-afc7685676b8`
- `right_core_start_id`：`chat:69fc2574-806c-83e8-ab9f-c7c06af65169:bb97cd93-5c38-44b9-9484-3ca6260d4d91`
- v2 seam id：`m2.seam.e4fd6a7c956604bb531f1230a5a87b78`

Sol 将这两个精确 ID 对回此前已冻结、SHA-256 为
`9674f37092668a413ff9e9ef2498a8412cd0a30b6d42f7293c61bd755b1bf67e`
的 local-only 薄审查包。

精确 seam 落点是：

> 左侧 CORE 最后一条为 user turn；右侧 CORE 第一条为 NightG 对该 turn 的直接回复。

因此两侧不是两个独立事件，而是同一局部对话动作的问答连续体。把它最终 KEEP_SPLIT 会把直接 response 从其触发 turn 上语义拆开，与 Archive “不把完整事件硬切成失真碎片、允许跨候选块通过 seam 合并”的目标相冲突。

### 最终裁决

> **SEAM-003 = MERGE_ACROSS_BLOCK**

resolution reviewer：`Sol`

建议 reason：

`sol-seam003-direct-response-continuation-20260928 | docs/memory/Sol_Chat_SEAM003最终裁决与PKG0007单包canary放行_20260928.md`

---

## 3. 这不是 Chat backlog packer bug

这里需要避免一个错误扩修方向。

现行来源对“完整 user→assistant exchange 不可拆”的强制机械规则，明确用于**持续增长来源**的增量装包与 halo。当前四份 Chat 属于封闭旧历史 / backlog；其机械候选块仍允许在完整 message 边界结束，并通过 seam artifact 把跨块连续事件重新合并。

因此：

- 不因为本次 seam 正好位于 user turn / direct assistant reply 之间，就返修已接受的 Chat backlog packer；
- 不重生成前六包；
- 不重跑前六包 Gemini / GLM；
- 只写入本次 `MERGE_ACROSS_BLOCK` seam resolution。

Codex / 后续 Web 等持续增长来源仍继续执行完整 exchange 不可拆规则，不受本裁决改变。

---

## 4. 下一动作

**Sol → 栖迟：**

1. 对 PKG-0004 当前 v2 SEAM-003 写入上述 `MERGE_ACROSS_BLOCK` resolution；
2. 机械确认 PKG-0004 随后进入 `provisional-complete`，前六包不再存在未决 human seam；
3. 运行必要的定向 / 非模型验证；不要为此调用 Gemini / GLM；
4. 只把 **PKG-0007** 置为下一只真实 production canary；
5. PKG-0008 / 0009 继续保持未送模型；
6. 完成上述机械动作后，无需再等待一次完整设计复审即可把固定交接入口更新为：
   **栖迟 → 青翎 / 仅处理 PKG-0007：Gemini v2 一次 + GLM v3 一次**；
7. PKG-0007 返回后，再由 Sol 判断新 prompt 下 mixture / seam 异常密度是否已经恢复为稀疏；
8. Codex 继续按青翎既定顺序后置；
9. M7 继续 **M7_DATA_NOT_READY / NOT RELEASED**。

---

## 5. 停止条件

若写入 SEAM-003 resolution 后出现以下任一情况，停止并交回 Sol：

- PKG-0004 不能进入 `provisional-complete`；
- resolution identity / seam identity 不匹配；
- 前六包出现新的未决 boundary / seam；
- PKG-0007 生成前需要 silent repack 已处理旧包；
- 为继续必须重跑 PKG-0001～0006 的模型；
- 当前实现与本裁决要求扩大到 Codex 或 M7。

否则按 §4 直接进入 **PKG-0007 单包 canary**。
