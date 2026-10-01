# Sol：Diary 双 Reviewer 正式裁决——GLM + Grok 双钥匙与 DAILY 语义分歧（2026-10-01）

> 状态：**DUAL REVIEW APPROVED / CURRENT CANARY PLAN UPDATED / 91-UNIT STILL LOCKED**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY DUAL-REVIEW CANARY REVIEW / M7_NOT_STARTED**
>
> 本文 supersede 当前 Diary 生产 reviewer 架构中“Gemini 第一读 + 单 GLM 第二读”的部分；不改变 Public Diary 产品语义、first-read AGENTS / Skill、R1/R2/lifecycle 规则。

## 1. 新证据

原正式 canary：

- SINGLE：Gemini primary → GLM FLAGGED；
- RANGE：Gemini primary → GLM PASS；
- DAILY：Gemini primary → GLM PASS。

青翎在同一批 Gemini candidate 上，独立并行执行了 Grok 的同类 second-read review，并直接提供结果：

- SINGLE：Grok PASS；
- RANGE：Grok PASS；
- DAILY：Grok FLAGGED。

因此三类对照为：

| canary | GLM | Grok | 当前解释 |
|---|---|---|---|
| SINGLE | FLAGGED | PASS | GLM 抓到 grapheme 机械非法；不是典型 semantic disagreement |
| RANGE | PASS | PASS | 双 reviewer 无 semantic flag |
| DAILY | PASS | FLAGGED | 存在真实 semantic disagreement 候选，需 Sol 看原文裁决 |

Grok 的这三次现有结果属于**设计决策证据 / external parallel observation**。它们不 retroactively 改写旧的正式 two-step evidence chain，但足以决定下一版生产 reviewer 架构。

## 2. 横向比较

### A. 继续单 GLM reviewer

不采用。

真实 canary 已证明：

- GLM 能抓到 SINGLE 的 grapheme 问题；
- 但 DAILY 上 Grok 提出了 GLM 未提出的 gap / attribution / context 语义问题。

继续只用 GLM 会保留已观察到的 reviewer blind spot。

### B. GLM 后按条件再让 Grok tie-break

不采用为默认生产结构。

虽然可以省调用，但会让两者职责不对称，并容易逐步长成“谁先判、谁像主审”的路径依赖。

若 Grok 只在 GLM FLAGGED 时出现，会漏掉 DAILY 这种“GLM PASS / Grok FLAGGED”；
若 Grok 只在 GLM PASS 时出现，则机械/语义观察链又不统一。

### C. Gemini 第一读 + GLM/Grok 独立并行第二读 + 双钥匙 gate

采用。

理由：

- 两个 reviewer 当前表现出互补盲区；
- RANGE 证明两者也可以自然双 PASS，并非一方固定偏严；
- 两边只看同一原始 unit + 同一 Gemini normalized candidate + 同一 second-read rules，不互相锚定；
- 分歧交 Sol，不做模型多数票；
- 增加的是一层独立复核，不改变 canonical truth 或 R2 产品语义。

## 3. 正式执行顺序

新的 Diary 派生链：

1. Gemini first-read；
2. **机械 validator**：
   - schema / enum；
   - unit identity；
   - range；
   - context contract；
   - unit completeness；
   - grapheme-boundary 等机械合法性；
3. 机械通过后，GLM 与 Grok 对**同一冻结 candidate**独立 second-read；
4. 两边输出分别独立机械校验；
5. dual-review consensus gate；
6. dual PASS 才可进入自动 final plan；
7. 任一 semantic FLAGGED → Sol；
8. 任一 reviewer 输出合同非法 → STOP，不把另一方 PASS 当通行证。

机械 invalid 必须在 reviewer 之前尽量拦截，不能让 reviewer 充当 Unicode / schema validator。

## 4. “意见一致”的精确定义

意见一致不等于：

- navigation labels 字面完全相同；
- 两个 JSON 除模型 identity 外逐字一致。

自动通过条件只有：

> **GLM.status == PASS && Grok.status == PASS**

即 **dual PASS**。

以下任一情况都不能自动通过：

- GLM FLAGGED + Grok PASS；
- GLM PASS + Grok FLAGGED；
- GLM FLAGGED + Grok FLAGGED；
- 任一 reviewer contract invalid；
- 任一 reviewer evidence 缺失。

双 reviewer 不投票，不做“二比一”，也不让一个 reviewer 覆盖另一个。

## 5. navigation labels 处理

为避免把两个 reviewer 的标签合并成越来越胖的导航层：

- 两边仍可按合同输出极薄 labels，供审计对照；
- **dual PASS 的正式 navigation labels 固定采用 GLM 输出**，维持当前实现连续性；
- Grok labels 进入 reviewer evidence，不与 GLM labels 取并集、不自动合并、不自动 rerank；
- 如果任一 reviewer FLAGGED，则 labels 暂不 final，等待 Sol final 路径处理。

这只是“谁提供最终薄标签”的固定工程角色，不表示 GLM 在语义审查上高于 Grok。

## 6. 独立性要求

GLM 与 Grok 必须：

- 看同一原始 unit；
- 看同一份 Gemini normalized candidate；
- 使用同一版 second-read thin-review semantic rules；
- 使用各自独立的模型调用；
- **不得看到另一 reviewer 的 raw / normalized output、PASS/FLAGGED 状态或 flags**；
- 不因另一 reviewer 的结果修改自己的输出。

并行执行可以，但核心要求是信息独立。

## 7. evidence 合同升级

现有单 reviewer evidence：

`real_diary_two_step_v1`

不得继续作为新生产批次的最终 evidence kind。

新版本建议：

`real_diary_dual_review_v1`

至少保存 repo-safe：

- primary model exact identity；
- segmentation prompt version；
- config version；
- batch ID；
- canonical input fingerprint；
- first-level unit IDs；
- primary output SHA-256；
- GLM：
  - exact model identity；
  - review rule / prompt version；
  - raw output SHA-256；
  - normalized status；
- Grok：
  - exact model identity；
  - review rule / prompt version；
  - raw output SHA-256；
  - normalized status；
- consensus status；
- final status；
- 若 Sol resolution：Sol decision identity / final payload identity。

注意：

- 不在 repo-safe evidence 存正文；
- 不把 user 当前贴出的 Grok JSON retroactively 冒充旧 panel 生成的正式 evidence；
- 新正式链从 dual-review 合同实现后开始。

建议 consensus enum：

- `DUAL_PASS`
- `SOL_REVIEW_REQUIRED`

reviewer contract invalid 不形成 final consensus，直接 STOP。

## 8. 当前三类 canary 的处理

### 8.1 SINGLE

旧 SINGLE v1：

- GLM FLAGGED；
- Grok PASS；
- GLM flag 已确认为 grapheme 机械合同 finding。

因此：

- 保留旧两边观察证据；
- 不进入 manual semantic final；
- 先按前一裁决补 grapheme-boundary validator；
- replacement SINGLE 使用**新 dual-review 链**：
  - Gemini 最多 1 次；
  - primary 机械合法后，GLM 1 次 + Grok 1 次独立 review；
  - 不重试；
  - 任一 reviewer semantic FLAGGED → Sol；
  - 再次机械非法 → STOP。

### 8.2 RANGE

当前：

- GLM PASS；
- Grok PASS。

这是双 reviewer 架构的正向 canary 证据。

但 Sol 仍需看私有正文包完成真实语义验收。

RANGE 私有审查包现在应包含：

- 原始 unit；
- Gemini raw / normalized；
- GLM raw / normalized；
- Grok raw / normalized；
- 各自 hashes / identity。

不重新调用模型。

### 8.3 DAILY

当前：

- GLM PASS；
- Grok FLAGGED。

Grok 的三个 flag 类型分别涉及：

1. unit-level gap：标题“夜里”的时序限定可能被留在全部 primary / required context 外；
2. span index 4 attribution：`single_anchor=坏猫` 可能不是该段最小准确归因锚点；
3. span index 7 standalone/context：`被她认出来` 可能缺失“她”的先行词，却被标为 standalone / no context。

这三条都属于当前 Diary semantic contract 的合法审查范围，不是合同外扩展。

但 Sol 尚未看到原文，因此当前只裁：

> **DAILY = EXTERNAL SEMANTIC DISAGREEMENT / SOL REVIEW REQUIRED**

不先判 Grok 对或错。

DAILY 私有审查包必须包含：

- 原始 unit；
- Gemini raw / normalized；
- GLM raw / normalized；
- Grok raw / normalized；
- 三条 Grok flags 的 exact frozen output；
- hashes / identity。

## 9. manual SOL_RESOLVED 的真实样本来源

此前 manual `SOL_RESOLVED` 是 91-unit 全量前硬 blocker。

现在：

- SINGLE 不适合作为样板，因为它是机械 grapheme invalid；
- DAILY 可能成为第一个真正 semantic disagreement 样本。

因此顺序改为：

1. 先拿 DAILY 私有包；
2. Sol 对 Grok 三条 flag 分别 ACCEPT / REJECT；
3. 若至少一条 ACCEPT：
   - 直接以 DAILY 的真实修订需要设计最小 manual final payload；
   - 不再凭空设计；
4. 若三条全 REJECT：
   - manual final hard blocker 仍保留；
   - 再等待 replacement SINGLE 或后续受控真实 semantic FLAGGED 样本；
   - 91-unit 全量仍不得绕过。

## 10. 对 second-read rules 的要求

当前 semantic rules 可以作为 GLM / Grok 共用基线。

此时**不要因为 DAILY 的 Grok flags 立刻改 rule**。

先由 Sol 看正文裁决：

- 若 Grok flags 成立，判断是 GLM 个案漏审还是规则表达不足；
- 若 Grok flags 不成立，记录 Grok false positive 类型；
- 只有证据显示是规则缺口，才最小修改 shared second-read rules。

不要让两个 reviewer 使用不同 semantic rule，否则分歧来源无法解释。

## 11. 栖迟当前施工单更新

前一首审要求继续，但按本文升级：

### 先做

1. grapheme-boundary validator；
2. dual-review evidence / state / consensus gate；
3. Grok second-read adapter / panel path；
4. 两个 reviewer 都使用同一 second-read rules snapshot；
5. 两边输入独立，互不可见；
6. dual PASS 才自动通过；
7. 正式 labels 固定取 GLM，仅在 dual PASS 时 final。

### 私有取材

机械生成 / 补齐：

- SINGLE 旧 run：Gemini + GLM + Grok 对照材料（若本机可取得青翎的冻结 Grok raw；不可取得则 repo 只记录“external observation”，不得伪造）；
- RANGE：Gemini + GLM + Grok PASS 私有审查包；
- DAILY：Gemini + GLM + Grok disagreement 私有审查包。

### replacement SINGLE

修复和 dual-review code non-model 验收后：

- Gemini 1 次；
- GLM 1 次；
- Grok 1 次；
- 不重试；
- 然后停线。

## 12. Stop

当前仍禁止：

- 91-unit 全量；
- 正式 store import；
- M7；
- 自动 rerun；
- majority voting；
- 合并 GLM / Grok labels；
- reviewer 看彼此输出；
- 因 Grok 加入就重跑旧 RANGE / DAILY；
- 在看 DAILY 原文前修改 shared second-read semantic rule；
- 在真实 semantic finding 前凭空扩建 manual final。

## 13. from → to

**Sol → 栖迟：根据三类真实对照，Diary reviewer 架构正式升级为 Gemini first-read → mechanical validation → GLM + Grok 独立并行 second-read → dual-key consensus。只有 GLM=PASS 且 Grok=PASS 才自动通过；任何一方 semantic FLAGGED 都交 Sol；任一 reviewer contract invalid 直接 STOP。两 reviewer 必须看同一 unit / 同一 Gemini normalized candidate / 同一 second-read rules，互不可见。dual PASS 时正式 navigation labels 固定取 GLM，Grok labels 只作 evidence，不合并。实现 repo-safe `real_diary_dual_review_v1` evidence/state/consensus；同时继续补 grapheme-boundary validator。RANGE/DAILY 不重跑模型，只机械补齐包含 Grok frozen result 的私有审查包；DAILY 当前标记为 external semantic disagreement / Sol review required。修复后 replacement SINGLE 使用新 dual-review 链，最多 1 Gemini + 1 GLM + 1 Grok，不重试，完成即停线。manual `SOL_RESOLVED` 仍为 91-unit 全量前硬 blocker；优先等待 Sol 对 DAILY 三条真实 Grok flags 的正文裁决，再决定最小 manual final payload。**