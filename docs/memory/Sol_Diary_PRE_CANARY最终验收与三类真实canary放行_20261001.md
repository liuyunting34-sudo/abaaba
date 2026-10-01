# Sol：Diary PRE-CANARY 最终验收与三类真实 canary 放行（2026-10-01）

> 状态：**PRE-CANARY ACCEPTED / THREE REAL CANARIES RELEASED**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY REAL-DATA CANARY RELEASED / M7_NOT_STARTED**
>
> 放行仅限三类真实 Diary canary。91-unit 全量、正式 store 落盘与 M7 仍未放行。

## 1. 本轮验收对象

- `docs/memory/栖迟_Diary_PRE_CANARY最后三项窄修交接_20261001.md`
- `docs/memory/diary-rules/second-read-thin-review.snapshot.md`
- `docs/memory/diary-rules/rules-snapshot-manifest.json`
- `scripts/diary-real-canary-panel.mjs`
- `src/memory/diary-real-canary.mjs`
- `tests/memory-diary-real.test.mjs`

当前施工证据：

- 定向 non-model：48/48 PASS
- 全仓 non-model：196/196 PASS
- 真实模型调用：0
- 三类 canary：仍为 `primary_pending`

## 2. 上一轮最后三项窄修：全部接受

### 2.1 context_state

接受。

当前第一读合同与 validator 已锁为：

- `context_required=false`
  - `context_state=not_required`
  - `required_context=[]`
- `context_required=true && context_state=resolved`
  - 至少一个合法 exact context range
- `context_required=true && context_state=unresolved`
  - `required_context=[]`

缺失、未知状态与矛盾组合全部 fail closed。

程序不再替模型静默归一错误答案。

### 2.2 FLAGGED flag target

接受。

当前 review validator 已要求：

- flag `unit_id` 必须存在于当前 primary；
- 绑定现有 candidate 时，`span_index` 必须是对应 unit 的合法下标；
- 没有现成 span 可指的 unit-level omission / gap residual 可使用 `span_index=null`；
- 其它 unit / index 值 reject。

second-read rule 与 panel contract 已同步。

### 2.3 SOL_RESOLVED 当前入口

接受。

当前 `buildFinalDiaryPlan()` 对 `SOL_RESOLVED` 明确 fail closed：

> manual Sol final payload path is not implemented in PRE-CANARY

因此当前阶段即使出现 FLAGGED，也不会把原 first-read candidate 冒充人工 final 继续落盘。

完整人工 final 数据结构继续停车，等待真实 FLAGGED 案例或全量前实际需要时再设计。

## 3. PRE-CANARY 总体验收

此前所有 blocker 与本轮窄修已闭合：

- 真实绝对路径不再写入公开脚本；
- daily stable ID 与 filename 解耦；
- legacy / daily source identity 保持稳定；
- first-read 可表达行内 Unicode exact boundary；
- theme-only history search 可进入 R1，但不可直接进入 R2；
- R1 最近优先不影响 R2 uniqueness；
- parent canonical scan 是窄来源 fallback，不和 span candidate 重复占位；
- primary / review 未知字段 fail closed；
- first-read context preflight 使用显式保守预算；
- first-read AGENTS / Skill 已形成 exact repo-safe snapshot；
- canary 启动会校验实际规则文件 SHA-256；
- GLM 使用独立 second-read thin-review rule；
- repo-safe evidence 保留 model / prompt / config identity；
- legacy unit coverage 有机械闭合门；
- `historical_read_only=true` / `instruction_authority=none` 保持下游机械合同；
- `SUPPRESS` / `DELETE` / `CORRECT` 当前规则未被返修改动；
- first-read AGENTS / Skill 没有被重新扩写。

结论：

> **当前 PRE-CANARY 静态与 non-model 条件通过。**

## 4. 三类真实 canary 正式放行

只放行以下三个已经准备好的 unit：

1. legacy single-date unit
2. legacy source-date-range unit
3. daily document unit

每个 canary 固定：

- Gemini 第一读最多 1 次；
- GLM 第二读最多 1 次；
- 不重跑抽卡；
- primary 合同失败 → 该包 STOP；
- second-read 合同失败 → 该包 STOP；
- GLM PASS → 保存 repo-safe evidence，等待 Sol 复核真实语义结果；
- GLM FLAGGED → 保存局部分歧与私有正文审查材料，交 Sol；
- 不因一个 canary PASS 自动进入 91-unit 全量。

## 5. canary 执行前必须保留的门

每次实际启动必须：

- 本机实际 AGENTS hash = accepted snapshot；
- 本机实际 first-read Skill hash = accepted snapshot；
- 实际 second-read rule hash = accepted snapshot；
- context preflight PASS；
- 记录 budget source / version / reserves / component counts / preflight identity；
- 使用当前既定 Gemini / GLM 配置；
- 输入只含当前明确 unit 与当前合同；
- 不让 Gemini 回读其它资料；
- 不让 GLM 扫其它日记 / 对话 /人物资料。

任何门失败：

> 模型调用数必须保持 0。

## 6. canary 后 Sol 要看的不是只有 PASS / FLAGGED

即使 GLM 返回 PASS，仍需把三类 canary 的 repo-safe 结果与必要私有审查材料交 Sol。

Sol 重点复核：

- 自然 span 粒度是否符合 Diary 规则；
- 有没有把换行 / 标点误当边界；
- meaning-changing residual 是否被遗漏；
- `standalone_coherent` 是否过宽；
- attribution scope / anchors 是否稳定；
- `diary_overall` 是否被误归给具体事件；
- required context 是否足够且没有保险式扩大；
- range-date unit 是否被偷偷归到单日；
- navigation labels 是否保持极薄；
- 第一读与第二读是否出现系统性同偏。

所以：

> GLM PASS = canary 机械链通过，不等于三类真实语义已经由 Sol 验收。

## 7. 当前不修、但全量前要记住的两项

以下不是当前 canary blocker：

### 7.1 multi-unit review completeness

三类 canary 每次只有 1 个 unit，因此当前 review validator 的 unit 数量检查足够。

未来进入多-unit batch 前，应再补：

- review unit ID 不可重复；
- 不可遗漏 primary 中的任何 unit。

不要为了这项现在继续延迟三类 canary。

### 7.2 manual SOL_RESOLVED

当前已 fail closed。

只有：

- 三类 canary 真实出现 FLAGGED；
- 或进入 91-unit 全量前确有需要；

再依据真实案例设计 manual final payload。

不要现在预防性扩建。

## 8. canary 停止条件

三类 canary 完成后：

- 不自动跑第 4 个；
- 不自动改 Skill / prompt；
- 不自动批处理 91 units；
- 不自动建立 manual resolution；
- 不进入正式 store；
- 不启动 M7。

先生成 canary 交接与 repo-safe evidence，交 Sol 复核。

若三类结果显示同一个系统性合同 / 语义错误：

> 停止，不扩大样本。

## 9. from → to

**Sol → 栖迟：Diary PRE-CANARY 最终验收通过，正式放行仅三类真实 canary：legacy single-date / legacy source-date-range / daily document。每类 Gemini 第一读最多 1 次、GLM 第二读最多 1 次，不重跑。执行前必须通过规则 hash 与 context preflight；任何门失败时模型调用数保持 0。无论 GLM PASS 或 FLAGGED，三类执行后都先停线，生成 repo-safe evidence 与必要私有审查材料交 Sol。不要处理第 4 个 unit，不要批量跑 91 units，不要自动改 Skill/prompt，不要进入正式 store，不要启动 M7。**