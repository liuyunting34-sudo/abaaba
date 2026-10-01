# 栖迟：Diary 多 unit 复核完整性窄修交接（2026-10-01）

> 状态：**MULTI-UNIT REVIEW COMPLETENESS FIX COMPLETE / THREE REAL CANARIES READY**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY REAL-DATA CANARY RELEASED / M7_NOT_STARTED**
>
> 本轮模型调用：**0**

## 1. 修改范围

只按 `Sol_Diary_canary放行补充_多unit完整性与SOL_RESOLVED全量前硬门_20261001.md` 补充 second-read review unit 集合的机械闭合断言：

- review unit ID 不得重复；
- review unit ID 集合必须与 primary unit ID 集合完全相等；
- review unit 顺序可以不同；
- 额外 unit、遗漏 unit 与重复 unit 均 fail closed。

没有修改 first-read AGENTS / Skill、second-read 语义职责、span schema、R1 / R2、panel 流程或模型 prompt，也没有扩建 manual resolution。

## 2. 测试

- primary=A/B，review=A/A：reject。
- primary=A/B，review=A/C：reject。
- primary=A/B，review=B/A：accept，并按输入顺序保留 B/A。
- 定向 non-model：**49/49 PASS**。
- 全仓 non-model：**197/197 PASS**。
- `node --check`：PASS。
- `git diff --check`：PASS。

三类真实 canary 仍为 `primary_pending`，没有 primary / review 结果；model calls=0，真实 canary 仍 NOT RUN。

## 3. 后续硬门

manual `SOL_RESOLVED` final payload 合同继续保持 fail closed，并已按 Sol 裁决成为 91-unit 全量前硬 blocker：

- 三类 canary 任何一个 FLAGGED：立即停线，先基于真实案例实现并验收 manual final 合同；
- 三类全部 PASS：仍必须在 91-unit 全量开始前完成该合同。

本轮没有提前实现该合同。

## 4. from → to

**栖迟 → 执行三类真实 canary：multi-unit review completeness 已闭合，定向 49/49、全仓 197/197，model calls=0，canary 仍 NOT RUN。依据 Sol 放行补充，无需再等静态复核，可直接运行 legacy single-date / legacy source-date-range / daily document 三类 canary；三类完成后立即停线交 Sol。**
