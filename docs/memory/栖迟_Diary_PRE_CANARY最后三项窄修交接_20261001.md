# 栖迟：Diary PRE-CANARY 最后三项窄修交接（2026-10-01）

> 状态：**THREE NARROW FIXES COMPLETE / WAITING FOR SOL FINAL PRE-CANARY REVIEW**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY_REAL_DATA PRE-CANARY / M7_NOT_STARTED**
>
> 本轮模型调用：**0**

## 1. 本轮范围

本轮只执行 `Sol_Diary_PRE_CANARY返修复核与最后三项窄修_20261001.md` 的三项 fail-closed 窄修。没有修改 first-read AGENTS / Skill，没有扩建 manual resolution，没有调用模型，没有处理 91 units，也没有启动 M7。

## 2. 三项修改

### 2.1 `context_state` 三态严格组合

- 每个 primary span 必须显式提供 `context_state`，只允许 `not_required | resolved | unresolved`。
- `context_required=false` 时只接受 `not_required`，且 `required_context=[]`。
- `context_required=true` 时：
  - `resolved` 必须带至少一个合法 context range；
  - `unresolved` 必须保持 `required_context=[]`；
  - `not_required` 与其它值均拒绝。
- validator 不再替模型静默归一状态。
- panel 的 primary JSON contract 已同步。

### 2.2 FLAGGED flag 必须指向真实位置

- `unit_id` 必须属于当前 primary。
- 绑定现有 candidate 时，`span_index` 必须是该 unit 的有效整数下标。
- unit-level 遗漏或 gap meaning-changing residual 没有现成 span 可指时，允许 `span_index=null`。
- 其它 unit / index 值均拒绝。
- second-read thin-review snapshot 与 panel review contract 已同步。

新的 second-read snapshot SHA-256：

`ac6e62d844da10fd44896622d9b3bff689205e9d155e0a988a1c563e827e3213`

`rules-snapshot-manifest.json` 已更新，实算哈希与清单一致。

### 2.3 `SOL_RESOLVED` build path 暂时 fail closed

`buildFinalDiaryPlan()` 遇到 `final_status=SOL_RESOLVED` 时明确停止，并说明 PRE-CANARY 尚未实现 manual Sol final payload path。PASS 路径保持可用；没有提前建设人工 final 数据结构，也不会把原 first-read candidate 冒充 Sol final。

## 3. 验证

- 定向 non-model：**48/48 PASS**。
- 全仓 non-model：**196/196 PASS**。
- `node --check`：PASS。
- `git diff --check`：PASS。
- 三类本地 canary state 均为 `primary_pending`，`primary=false`、`review=false`。
- 模型调用数：**0**。
- 真实 canary：**NOT RUN**。

新增负例覆盖：

- required context 缺失 state / unknown state；
- context-free span 使用 resolved 或 unresolved；
- not-required context 非空；
- required context 错用 not_required；
- flag 指向不存在的 unit；
- flag span index 越界；
- unit-level `span_index=null` 合法；
- `SOL_RESOLVED` 在缺少 manual final payload path 时停止；
- PASS final plan 继续可构建。

## 4. 当前边界

- 三类真实 canary：**NOT RUN**
- 91-unit 全量：**NOT STARTED**
- 正式 store 导入：**NOT STARTED**
- M7：**NOT STARTED**

## 5. from → to

**栖迟 → Sol：最后三项 fail-closed 窄修已完成。定向 48/48、全仓 196/196，second-read snapshot 新哈希与 manifest 一致；三类 canary 仍为 primary_pending，模型调用数 0。请做最终 PRE-CANARY 静态复核。**
