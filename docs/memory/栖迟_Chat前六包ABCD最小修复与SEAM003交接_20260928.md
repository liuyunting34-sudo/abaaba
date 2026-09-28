# 栖迟：Chat 前六包 A/B/C/D 最小修复与 SEAM-003 交接（2026-09-28）

> from → to：**栖迟 → Sol / 复核最小 canary 修复，并裁决唯一 D 类 SEAM-003**
>
> 上游裁决：`docs/memory/Sol_Chat前六包A_B_C_D集中语义裁决_20260928.md`
>
> working branch：`qichi/archive-ingress-v2-20260927`
>
> implementation commit：`b7cab79ab53cea639ef9ecaa390ed882ea37fcb2`
>
> M7：**NOT RELEASED**；PKG-0007：**尚未送模型**

---

## 1. 本轮完成内容

### 1.1 prompt 升版

- Gemini：`m2-manual-gemini-v1` → `m2-manual-gemini-v2`。
  - 保留短岔话、玩笑、接梗、澄清、自然回接优先同 slice；
  - 新增“新的、持续发展的、可独立检索的事件 / 任务 / 讨论”正向拆分标准；
  - 写明四类本批已证明的典型转场。
- GLM：`m2-manual-glm-v2` → `m2-manual-glm-v3`。
  - `internal_topic_mixture` 收紧为两个或更多可独立检索、各自持续发展的事件 / 任务 / 主题；
  - 明确排除直接回答与深化、同一关系问题的比喻、同一任务内学习与再练、情绪收口、同类 AI 风格比较、短玩笑与自然回接；
  - 名词变化或轻微重心移动不再足以触发 mixture。

### 1.2 seam-derived v2

派生版本升级为 `derived-from-two-step-output-v2`，同时保留 active-frontier 缺 halo 时 false / none 降为 unknown 的规则：

- `internal_topic_mixture` 对 seam 只作 orthogonal / unknown；
- 同方向 continuation 与 closed 的明确跨模型冲突继续 `FLAGGED`；
- 无冲突且存在 continuation 时可以 `MERGE_ACROSS_BLOCK`，包括两模型一致的方向性不对称结构；
- 全部已知票均 closed 时 `KEEP_SPLIT`；
- 全 unknown 时仍 `FLAGGED`。

新增 `rederiveManualSeam()`：只用冻结的 Gemini candidate、GLM review 与 halo context 重建派生 seam；旧 seam 完整写入 `superseded_seams`，原始模型输出不覆盖。

### 1.3 前六包 Sol resolution 已写入本机 provisional 队列

使用 `scripts/apply-chat-canary-sol-resolutions.mjs` 对冻结 manifest 做 identity / fingerprint / candidate / review 校验后写入：

| package | boundary | 最终 segment 数 | seam-derived v2 | 当前状态 |
|---|---:|---:|---|---|
| PKG-0001 | `REPLACE_SEGMENTS`，只采 W001 | 4 | 无左邻 seam | `provisional-complete` |
| PKG-0002 | `REPLACE_SEGMENTS`，只采 W002/W003/W004/W007 | 9 | `MERGE_ACROSS_BLOCK` | `provisional-complete` |
| PKG-0003 | `ACCEPT_SEGMENTS` | 5 | `MERGE_ACROSS_BLOCK` | `provisional-complete` |
| PKG-0004 | 原 boundary `PASS` | 1 | `FLAGGED` | `in-progress` |
| PKG-0005 | `REPLACE_SEGMENTS`，只采 W013 | 4 | `MERGE_ACROSS_BLOCK` | `provisional-complete` |
| PKG-0006 | 无需 boundary resolution | 3 | `MERGE_ACROSS_BLOCK` | `provisional-complete` |

所有 `REPLACE_SEGMENTS` child range 机械继承 parent 的现有 navigation label。resolution reason 固定记录：

`sol-approved-cut-set-20260928 | docs/memory/Sol_Chat前六包A_B_C_D集中语义裁决_20260928.md`

本机写入前备份：

`.local/m2-provisional/sources/nightg-chat-era-visible-v2/m2-provisional/state.pre-sol-abcd-20260928.json`

该备份及正式 state 都是 local-only，不进 Git。

### 1.4 SEAM-003 精确 mechanical boundary

repo-safe manifest 已补：

- `left_core_end_id`：`chat:69fc2574-806c-83e8-ab9f-c7c06af65169:bbb21830-e847-4df7-8d26-afc7685676b8`
- `right_core_start_id`：`chat:69fc2574-806c-83e8-ab9f-c7c06af65169:bb97cd93-5c38-44b9-9484-3ca6260d4d91`
- v2 seam id：`m2.seam.e4fd6a7c956604bb531f1230a5a87b78`
- 旧 v1 seam id：`m2.seam.b1fa1ee694f69c780c45a6ad86614034`，已保存在 `superseded_seams`。

原私有审查包正文及 SHA-256 均未改变。

---

## 2. 本机验证

未调用 Gemini、GLM 或其他模型。

1. 定向测试：
   - `node --test tests/memory-m2-provisional.test.mjs tests/memory-archive-incremental.test.mjs`
   - **24 / 24 PASS**。
2. 全套非模型测试：
   - `npm test`
   - **173 / 173 PASS**。
3. 真实本机队列写入脚本：
   - 返回 `SOL_CHAT_CANARY_RESOLUTIONS_APPLIED`；
   - SEAM-001/002/004 为 merge；SEAM-003 为 flagged；
   - PKG-0006 保持完成；
   - PKG-0007～0009 没有新增模型 attempt。

---

## 3. 请 Sol 复核与裁决

请按上游 §5 的 D 类语义，只对上述精确 mechanical boundary 裁决一次：

- `KEEP_SPLIT`；或
- `MERGE_ACROSS_BLOCK`。

裁决后栖迟再把 seam resolution 写入本机队列，并只把 PKG-0007 以新 Gemini v2 / GLM v3 prompt 重新置为可处理 canary。此时仍不同时放开 PKG-0008 / PKG-0009。

在 Sol 裁决 SEAM-003 前：

- 不送 PKG-0007；
- 不重跑 PKG-0001～0006；
- 不继续 Codex ingress；
- 不开始 M7。
