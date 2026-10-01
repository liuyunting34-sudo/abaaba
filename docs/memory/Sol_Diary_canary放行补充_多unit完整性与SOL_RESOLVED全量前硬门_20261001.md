# Sol：Diary canary 放行补充——多-unit 完整性与 SOL_RESOLVED 全量前硬门（2026-10-01）

> 状态：**ONE TINY PRE-CANARY FIX + ONE FUTURE HARD BLOCKER**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY REAL-DATA CANARY RELEASED CONDITIONALLY / M7_NOT_STARTED**
>
> 本文补充：
>
> - `docs/memory/Sol_Diary_PRE_CANARY最终验收与三类真实canary放行_20261001.md`
>
> 不改变已经验收的 Diary 产品语义、first-read AGENTS / Skill、三类 canary 范围或模型次数上限。

## 1. 为什么现在补

三类 canary 每次只有 1 个 unit，因此上一轮允许把 multi-unit review completeness 留到全量前。

青翎随后明确希望：

> 不要把一个很小、已经知道必需的问题留到以后靠人记忆。

因此本轮把两件事拆开处理：

1. **multi-unit second-read completeness**：工程量小，现在就补；
2. **manual `SOL_RESOLVED` final payload**：不能凭想象提前扩建，但必须成为以后无法绕过的硬门。

## 2. 现在就补：multi-unit second-read completeness

当前 `validateDiaryReviewOutput()` 已检查：

- review unit 数量与 primary unit 数量一致；
- 每个 review unit ID 必须能在 primary 找到。

但在未来 multi-unit batch 下，仅靠“数量相等 + 每个 ID 都存在”仍可能允许：

- 同一个 unit ID 重复出现；
- 另一个 primary unit 因此被遗漏。

### 最小修复

在 second-read review validator 增加机械闭合断言：

- review unit ID 不得重复；
- review unit ID 集合必须与 primary unit ID 集合**完全相等**；
- 顺序可以不同；
- 不允许额外 unit；
- 不允许漏 unit。

至少补两个负例：

1. primary = A/B，review = A/A → reject；
2. primary = A/B，review = A/C → reject。

以及一个正例：

3. primary = A/B，review = B/A → accept，只要各自 candidate hashes / span counts 正确。

### 范围限制

只改：

- review validator；
- 对应测试。

如果实现需要极小辅助函数可以加，但不得改：

- first-read AGENTS / Skill；
- second-read 语义职责；
- span schema；
- R1 / R2；
- canary panel 流程；
- 模型 prompt。

### 通过条件

- 相关定向测试 PASS；
- 一次全仓 non-model regression PASS；
- 三类真实 canary 仍为 NOT RUN；
- model calls = 0。

如果仅发生上述窄改且测试全部通过：

> **无需再等一轮 Sol 静态复核，可直接按既有放行文执行三类 canary。**

这是为了避免一个已完全定义的小机械断言再制造一次交接往返。

## 3. 以后必须补：manual SOL_RESOLVED final payload

当前 `buildFinalDiaryPlan()` 已对：

`final_status = SOL_RESOLVED`

明确 fail closed。

这个状态保持。

### 不现在实现的原因

真正的 manual final 合同需要回答：

- Sol 修改的是 boundary、context、attribution，还是多项同时变化；
- 最终 payload 如何绑定原 primary / review / flag；
- 如何保存人工裁决 identity；
- 如何验证最终 exact ranges；
- 如何保证 repo-safe evidence 与私有正文分离；
- 如何落盘后仍可重建和审计。

在还没有真实 FLAGGED Diary 案例时预造完整结构，容易基于假想案例过度设计。

因此：

> 现在不扩建 manual resolution pipeline。

## 4. 但不能忘：把它钉成全量前硬 blocker

从本文开始，以下规则正式成立：

### 情况 A：三类 canary 中任何一个出现 FLAGGED

立即停止 canary 扩展。

下一步必须先：

1. Sol 查看真实 flag 与必要私有正文；
2. 基于真实案例设计最小 manual final payload；
3. 实现 / 测试 `SOL_RESOLVED` 正式路径；
4. Sol 验收后，才能处理该 FLAGGED canary 的 final 落盘或讨论后续全量。

不得：

- 重跑 Gemini / GLM；
- 把 FLAGGED 当 PASS；
- 跳过人工 final 直接进全量。

### 情况 B：三类 canary 全部 PASS

可以先完成 canary 语义验收。

但在任何 **91-unit 全量真实 Diary 派生** 开始之前：

> **manual `SOL_RESOLVED` final payload contract = REQUIRED / BLOCKING**

也就是说：

- 没实现 → 不得启动 91-unit batch；
- 不得以“目前 canary 没 FLAGGED”为理由跳过；
- 不得把当前 fail-closed stub 当成最终实现。

原因：

> 全量阶段出现 FLAGGED 是正常可预期路径，正式生产流程必须有合法人工裁决出口。

## 5. CURRENT 阶段门

因此当前阶段顺序变为：

1. 栖迟先补 multi-unit review completeness 小检查；
2. non-model 测试通过；
3. 直接运行已放行的三类 canary；
4. 三类后立即停线交 Sol；
5. 若 FLAGGED → 立即实现 manual `SOL_RESOLVED`；
6. 若全 PASS → Sol 先验收三类真实语义；
7. **在 91-unit 全量前，无论如何都必须完成 manual `SOL_RESOLVED` 正式合同。**

## 6. 三类 canary 原放行条件不变

仍然只有：

- legacy single-date；
- legacy source-date-range；
- daily document。

每类：

- Gemini 第一读最多 1 次；
- GLM 第二读最多 1 次；
- 不重跑；
- hash / context preflight 门保持；
- 三类完成后停止；
- 不自动改规则；
- 不进正式 store；
- 不启动 M7。

## 7. from → to

**Sol → 栖迟：在已放行三类 canary 前先补一个极小机械检查：second-read review unit IDs 必须无重复，且集合与 primary units 完全相等；补 A/A reject、A/C reject、B/A accept 测试，并跑定向 + 一次全仓 non-model regression。若仅此窄改且测试全过、model calls=0、canary 仍 NOT RUN，则无需再等 Sol，可直接按既有放行执行三类 canary。另将 manual `SOL_RESOLVED` final payload 写死为 91-unit 全量前硬 blocker：若三类 canary 先出现 FLAGGED，则立即提前实现；若三类全 PASS，也必须在全量开始前完成。不要现在预防性扩建 manual resolution。**