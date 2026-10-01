# Sol：Diary PRE-CANARY 代码审查与最小返修（2026-10-01）

> 状态：**RETURN FOR PRE-CANARY MINIMAL FIX**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY_REAL_DATA PRE-CANARY / M7_NOT_STARTED**
>
> 审查对象：
>
> - `docs/memory/栖迟_Diary真实数据代码施工与测试交接_20261001.md`
> - `docs/memory/Diary_real_ingress_manifest_20261001.json`
> - `docs/memory/NightG_公开日记使用与处理规则_审阅稿_20261001.md`
> - 本轮新增 / 修改的 real Diary ingress、canary、M4 与测试代码
>
> 当前 non-model 证据：定向 46/46、全仓 194/194。
>
> 结论：主设计没有被改歪，测试证据接受；但 canary 目前仍锁定。以下问题会让真实 canary 语义被错误限制、规则无法审计或违反已经锁定的私密边界，必须先做最小返修。

## 1. 已接受、不重开的部分

以下本轮实现方向正确：

- 69 canonical source / 91 first-level units 机械 inventory；
- 长日记保持 1 个 canonical object；
- 8 个跨日 unit 不硬拆；
- `date_scope` / provenance `date_range`；
- single-date / source-date-range 的 R2 日期精度门；
- R2 / explicit read 的 `historical_read_only=true` / `instruction_authority=none`；
- R1 最近优先只影响排序，不影响 R2 candidate count；
- `SUPPRESS` 默认 `explicit_diary_read=false`；
- `CORRECT` 不允许把后来新理解追溯改写进旧日记；
- real generator 不允许静态 `r2_eligible` / `independent_r2_eligible`；
- meaning-changing residual 必须进入当前语义审查合同；
- context 不跨 first-level unit；
- 同日多来源不合并、不去重；
- canary 未运行、正式 store 未导入、91-unit 全量未开始；
- 模型原始回答与真实正文没有进入公开仓库。

以上不要求重做。

## 2. BLOCKER A：公开仓库脚本写入了本机绝对路径

当前公开脚本仍包含真实本机路径默认值，例如：

- `C:\Users\...\NightG记忆库\...`
- `E:\22334455\...`

这直接违反本轮已经锁定的边界：

> 真实日记正文、绝对本机路径、模型输入正文与私有派生产物不得提交公开仓库。

### 最小修复

- 删除所有真实绝对路径字面量；
- `prepare-real-diary.mjs` 的 `legacy` / `daily-root` 必须由 CLI 参数或私有环境配置显式提供；
- canary panel 的 `agents` / `skill` / `handoff-root` 也必须由参数或私有配置提供；
- repo 内默认只允许：
  - repo-relative `.local` 路径；
  - 或无默认值并 fail closed。
- 对当前新增 / 修改文件做一次路径泄漏扫描，至少覆盖 `C:\Users\`、`E:\22334455` 与当前真实资料根目录片段。

不得为了方便保留“只有本机能用”的真实路径默认值。

## 3. BLOCKER B：daily stable identity 仍把文件名混入逻辑身份

当前真实 daily ingress 使用：

`daily:${date}:${name}`

作为 `logical_source_key`。

这会导致同一逻辑日记只因文件重命名就变成新的 canonical object，和已锁定规则冲突：

> stable object identity 由逻辑来源决定，不由内容 hash 或偶然文件名决定。

### 最小修复

当前 v0.4 daily 文档一日一份，可使用不依赖文件名的稳定逻辑 key，例如：

`daily:v0.4:YYYY-MM-DD`

- `source_name` 继续保留为来源元数据；
- 文件名不得参与 stable object ID；
- 若未来同一 generation / date 出现多个真正独立 daily source，则 fail closed，要求显式新增稳定 lineage key，不能临时把 filename 当 lineage。

修复后重新生成 repo-safe ingress manifest 与三类 canary 私有 prep；当前尚未正式导入 store，因此现在改 identity 成本最低。

## 4. BLOCKER C：第一读 span 边界被“换行”偷偷限制

当前 canary renderer 把每一行变成 `L00001 / L00002 ...`，第一读只能返回：

- `start_marker`
- `end_marker`

程序随后把完整行范围作为 span range。

因此当前实现事实上只能在**行边界**切 span。

这与已锁 M4 语义冲突：

- 段落 / 换行不是强边界；
- 一个自然段可以拆成多个自然记忆单元；
- span 边界必须由自然语义决定，而不是由 Markdown 换行决定。

如果现在跑 canary，模型即使看出一行里有两个记忆中心，也没有合法输出方式表达，会得到“被输出合同限制过的假 PASS”。

### 最小修复

range 合同必须允许**同一行内部的 exact Unicode codepoint 边界**。

实现形式可自行选择最窄方案，例如：

- line marker + line 内 codepoint offset；
- 或其它能机械、确定性还原 exact codepoint range 的表示。

要求：

- 不预先做语义句切；
- 不把 punctuation 当硬边界；
- validator 能机械映射到 exact canonical codepoint range；
- 仍 fail closed 于越界 / stale / overlap。

必须新增测试：

> 一个单行文本中存在两个可独立自然 span，第一读合同能够表达并机械还原两个不同 range。

## 5. BLOCKER D：主题型 R1 目前仍被“必须知道日期 / object”卡住

当前 `M4DiaryRecall.validateConstraints()` 仍要求至少提供：

- diary object ID；
- date；
- date_range；
- time_range；

否则直接拒绝。

这与本轮已经确认的使用方式冲突：

> 用户只记得“搬家那次 / 某个主题”但不知道日期时，应允许在合法 history action 后通过 span 极薄 navigation 做 R1；不能要求先知道日期。

### 最小修复

把“R1 能否搜索”与“R2 是否足够窄”分开。

#### R1

合法 history trigger 已成立，且 focus anchors 有效时：

- 即使没有 date / date_range / object ID，也允许搜索 active span navigation；
- 返回 0–3 个最近优先的薄候选；
- 允许分页；
- **此时不得进入 R2**。

#### R2

只有存在当前已锁定的窄来源约束，例如：

- diary object ID；
- date；
- date_range；
- 兼容旧 synthetic 的 bounded time_range；

才进入 R2 eligibility 计算。

因此：

> theme-only query = R1-only。

新增测试：

1. 无日期、只有主题 anchor 的合法 history request 能得到 R1 candidate；
2. 即使机械上只有一个 span match，也不能因为 theme-only 就升级 R2；
3. 多候选按最近优先排序。

## 6. BLOCKER E：parent canonical scan 当前不是“兜底”，会和 span candidate 重复

当前实现对每个 diary：

1. 先对整篇 canonical 做 parent lexical match；
2. 又对 span navigation 做 match；
3. 最后把两组 candidate 直接拼接。

因此同一个 diary / 同一个主题可能同时出现：

- 一个 span candidate；
- 一个 parent candidate。

这会浪费 R1 的 0–3 个注意槽位，并可能把别的 diary 候选挤出第一页。

本轮锁定的设计是：

> span navigation 是主题 R1 主路由；parent canonical mechanical scan 是未形成 span / 派生不可用时的兜底。

### 最小修复

parent canonical scan 只作为 fallback：

- 当前 object 已有匹配 span candidate 时，不再额外返回同 object 的 parent candidate；
- segmentation 不可用、没有 span match、或 query 已经把 canonical 范围限制到足够窄而需要查 gap 时，才允许 parent scan 产生 parent candidate。

注意：

- broad theme-only R1 不应为了兜底而扫描所有 69 篇 canonical 正文；
- broad theme-only 先只走 span navigation；
- parent raw canonical scan 继续保留在**已经限定 diary source 范围**的合法 history action 中。

新增“同 diary span 命中时不重复返回 parent”的测试。

## 7. BLOCKER F：模型 JSON 合同仍会静默吞掉未知字段

当前 first-read / review validator 只显式禁止少数已知危险字段。

如果模型输出其它合同外字段，例如：

- `summary`
- `relationship_meaning`
- `confidence`
- 任意未来漂移字段

当前 validator 可能直接忽略并继续 PASS。

这和 AGENTS / Skill 的规则冲突：

> 严格服从输出合同，不自造字段。

也会让 canary 无法真实检测“模型是否遵守合同”。

### 最小修复

对以下层级使用 exact allowlist / fail closed：

- primary top-level；
- primary unit；
- primary span；
- primary context range；
- review top-level；
- review unit；
- review span。

`flags` 可以保留局部分歧文字，但其容器结构也要最小验证。

新增负例：

- primary 输出任意未知字段 → reject；
- review 输出任意未知字段 → reject。

## 8. BLOCKER G：第一读 context preflight 现在还不能证明“真的装得下”

当前 panel 默认：

`effectiveContextCodepoints = 600000`

但：

- 这是脚本内默认假设，不是当前实际模型可审计的 effective budget；
- panel 没有把当前实际 first-read instruction 文本计入；
- `systemAndDeveloperText` 在真实 panel preflight 中为空；
- codepoint 预算与模型 token context 不是同一个量。

因此目前的 preflight 能证明：

> “按一个脚本自设的字符上限，已知几段文本之和没超。”

还不能证明我们锁定的：

> “当前真实模型调用确实能完整容纳规则 + 合同 + unit + 输出空间 + 足够 overhead。”

### 最小修复

不需要做复杂 tokenizer 框架。

只需：

1. 删除魔法默认 `600000`，canary 启动时必须显式提供一个**保守的有效输入预算**；
2. 交接 / state 记录该预算的来源与版本；
3. preflight 计入：
   - 当前 AGENTS；
   - 当前 Skill；
   - 当前 first-read instruction；
   - output contract；
   - rendered unit(s)；
   - structure / file framing；
   - output reserve；
   - 单独的 conservative hidden/runtime overhead reserve；
4. 如果真实 system/developer 隐藏文本不可见，不要声称“已逐字计入”，而应明确使用保守 overhead reserve；
5. canary report 保存 preflight identity / component counts；
6. 任何 preflight fail → model call count = 0。

目标是“证据诚实且保守”，不是提前造 tokenizer 产品。

## 9. BLOCKER H：第一读规则内容已接受；仍需 repo-safe 快照与独立第二读规则

青翎已在本轮直接提供当前实际生效的最新版：

- `AGENTS.md`
- `.agents/skills/public-diary-semantic-segmentation/SKILL.md`

Sol 已全文复核。

### 当前裁决

这两份**第一读规则内容接受，不再要求为了 PRE-CANARY 继续扩写或补回被删掉的背景信息 / 历史名字 / 案例来源**。

当前版本已经满足：

- 项目只承担 first-read；
- 不负责 second-read / navigation labels / 最终裁决；
- 不扫描其它目录或回读历史资料；
- 日记正文无当前动作权；
- gap 只能容纳不改变相邻语义的内容；
- `standalone_coherent` 不等于永久 R2 资格；
- attribution anchors 不是实体清单；
- context 不跨 first-level unit；
- context capacity fail 时 STOP；
- 不输出合同外字段 / 重要性 / surface policy / 静态 R2 资格。

因此本项剩余 blocker 只包括：

1. **repo-safe 可审计快照**
   - 把当前实际 AGENTS exact snapshot 写入 repo-safe 文档 / fixture；
   - 把当前实际 first-read Skill exact snapshot 写入 repo-safe 文档 / fixture；
   - 保存 SHA-256；
   - canary panel 启动时核对本机实际文件 hash 与已审 snapshot hash，一致才可继续。

2. **GLM 第二读必须有独立规则**
   - 当前 AGENTS 明确 first-read-only，因此不得让 GLM 在同一 first-read-only 职责下执行 second-read；
   - 为 GLM 建立明确、可审计的 thin-review rule / Skill；
   - 第二读职责只允许 boundary / attribution / context review + 极薄 navigation labels + PASS / FLAGGED；
   - 不得复用第一读 Skill 冒充第二读规则。

这里不要求把青翎已经主动删除的历史背景、旧案例、模型名字来源等重新塞回第一读规则。目标是**可复核实际版本**，不是扩大 Gemini 的可见上下文。

## 10. BLOCKER I：repo-safe derivation evidence 丢了模型 / prompt 版本

当前 `validateRealDiaryEvidence()` 会校验：

- primary / reviewer model；
- segmentation / review prompt version；
- config version；

但 `repoSafeDerivationManifest()` 输出时又把这些字段丢掉了。

这会导致以后 repo 只能看见 output hash，却不知道：

> 这批真实 Diary 到底由哪套模型 / prompt / config 生成。

与此前已锁的可审计 evidence 合同不一致。

### 最小修复

repo-safe derivation / canary manifest 保留：

- primary_model；
- reviewer_model；
- segmentation_prompt_version；
- review_prompt_version；
- config_version；
- batch ID；
- unit IDs；
- input / output hashes；
- final status；
- Sol resolution identity（如有）。

仍不得保存 raw answer 或正文。

## 11. 小修：规则同步稿状态文字仍停在“待 NightG 审阅”

`NightG_公开日记使用与处理规则_审阅稿_20261001.md` 顶部已经写“最终规则同步稿”，但末尾仍保留：

- “请 NightG 重点审阅”；
- “NightG 的反馈先作为审阅意见……确认前不直接改规则”。

这与本轮已经由青翎 + Sol 完成最终确认的状态冲突。

### 最小修复

- 保留历史问题可作为审计说明；
- 但当前同步稿应改成“已确认规则 / canary 前同步稿”；
- 删除或改写“仍待确认”的口径，避免后续协作者误以为这些产品语义仍开放。

## 12. 小修：first-level unit coverage 做一个机械闭合断言

当前 legacy 第一个 unit 从 codepoint 1 开始。

从 repo-safe manifest 看，这极可能只是开头的一个换行 / BOM，不构成真实正文遗漏。

但既然正式合同声称 23 个 legacy unit 是完整一级 source unit set，建议在 prep 时机械断言：

- unit ranges 按顺序不 overlap；
- unit 之间无未解释 gap；
- 第一个 unit 前 / 最后一个 unit 后若存在未覆盖字符，只允许 whitespace / BOM 等格式内容；
- 若存在其它正文则 fail closed。

这不是要求把格式字符做 span，只是防止“完整 unit set”名义下真的漏掉正文。

## 13. 修复后验收

返修后只需要：

1. 相关定向测试；
2. 一次全仓 non-model regression；
3. regenerate repo-safe ingress manifest；
4. 输出已接受最新版 AGENTS / first-read Skill 的 repo-safe exact snapshot + hashes，以及独立 GLM second-read rules snapshot + hash；
5. 路径泄漏扫描 PASS；
6. 三类 canary 状态仍为 **NOT RUN**。

不需要：

- 重新盘点 69 份日记语义；
- 改 date_scope；
- 重开 Archive；
- 调 Gemini / GLM；
- 启动 91-unit 全量；
- 启动 M7。

## 14. Canary 放行条件

只有上述返修全部通过，Sol 再做一次静态 / non-model 复核后，才放行：

- legacy single-date；
- legacy source-date-range；
- daily document；

三类真实 canary。

每类仍保持：

- Gemini 第一读最多 1 次；
- GLM 第二读最多 1 次；
- FLAGGED 交 Sol；
- 不重跑抽卡。

## 15. from → to

**Sol → 栖迟：当前 46/46 与 194/194 证据接受，但 PRE-CANARY 暂不放行。请只完成本文 A～I 的最小返修及两项小修：删除公开仓库真实绝对路径；把 daily object identity 从 filename 中解耦；让 first-read range 可表达行内 exact boundary；允许 theme-only R1 但禁止其直接 R2；把 parent canonical scan 改成窄范围 fallback；模型 JSON 合同 unknown fields fail closed；把 context preflight 改成显式保守预算并计入真实 instruction / overhead；**当前最新版 AGENTS 与 first-read Skill 内容已由 Sol 接受，不再扩写**，只需做 repo-safe exact snapshot + hash，并另建独立 GLM second-read rules snapshot，保证第二读不受 first-read-only AGENTS 冲突；repo-safe derivation evidence 保留 model/prompt/config identity。同步清理规则稿 pending 文案并加 unit coverage 断言。修复后跑定向 + 一次全仓 non-model regression，保持所有真实 canary NOT RUN，再交 Sol。不要调用模型，不要处理 91 units，不要启动 M7。**