# Sol：Diary 三类 canary 首审——字素边界机械缺口与真实语义复核取材（2026-10-01）

> 状态：**CANARY EXECUTION COMPLIANT / SINGLE RECLASSIFIED AS MECHANICAL CONTRACT FINDING / SEMANTIC REVIEW PENDING**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY CANARY CONTRACT FIX REQUIRED / M7_NOT_STARTED**
>
> 本文审查：
>
> - `docs/memory/栖迟_Diary多unit复核完整性窄修交接_20261001.md`
> - `docs/memory/栖迟_Diary三类真实canary结果与SINGLE_FLAGGED交接_20261001.md`
> - `docs/memory/Diary_real_canary_result_manifest_20261001.json`
> - 当前 `src/memory/diary-real-canary.mjs` 与相关测试

## 1. 执行纪律验收：通过

先接受执行事实：

- multi-unit second-read completeness 已按补充裁决实现：
  - review unit IDs 不重复；
  - review / primary unit set 完全相等；
  - 顺序可不同；
- 定向 49/49；
- 全仓 non-model 197/197；
- 三类 canary 执行严格为：
  - Gemini 第一读 3 次；
  - GLM 第二读 3 次；
  - rerun 0；
- 没有运行第 4 个 canary；
- 没有启动 91-unit 全量；
- 没有正式 store import；
- 没有启动 M7；
- 三类完成后已停线。

执行纪律**接受，不重开**。

## 2. 三类结果当前含义

repo-safe 结果：

- SINGLE：3 spans / GLM FLAGGED / 1 flag；
- RANGE：4 spans / GLM PASS；
- DAILY：8 spans / GLM PASS。

但当前不能直接写成：

> “2 个语义通过 + 1 个语义争议”。

因为 SINGLE 的唯一 flag 暴露的是一个**机械坐标合同缺口**。

## 3. SINGLE FLAGGED 重新分类：不是 manual semantic dispute

栖迟交接记录：

> span index 1 的右边界落在一个 multi-codepoint grapheme cluster 内部，造成一个用户可见字素被拆开，并把残留留在 gap。

Sol 静态核对当前 validator 后确认：

- first-read 坐标使用 `line marker + Unicode codepoint offset`；
- `codepointFromPosition()` 只检查 offset 是否为整数、是否位于该行 codepoint 长度范围；
- `rangeFromPositions()` 只检查 start/end 顺序与 unit source range；
- 当前**没有**检查 start/end 是否落在 Unicode grapheme cluster boundary。

因此：

> 这次 GLM FLAGGED 是 reviewer 抓到了 validator 本来应该机械拒绝的非法 range。

它不应被当成“Gemini 与 GLM 对自然记忆单元语义边界有分歧”的典型 manual `SOL_RESOLVED` 案例。

### 当前裁决

- 保留原 SINGLE run、primary hash、review hash 与 flag，作为 **diagnostic / superseded-by-contract-fix evidence**；
- 不删除、不覆盖；
- 不把它升级成 PASS；
- 不用它直接设计 manual `SOL_RESOLVED` payload；
- 不对旧模型输出做自动吸附或静默修正。

## 4. 字素安全的三种处理方案

### A. 保持 codepoint offset，只增加 grapheme-boundary validator

做法：

- 仍让模型返回现有 marker + codepoint offset；
- 程序对每个 rendered block 机械计算合法 grapheme boundaries；
- primary span start/end 与 required context start/end 必须同时满足：
  - codepoint range 合法；
  - offset 落在 grapheme boundary；
- interior grapheme offset 直接 reject。

优点：

- 改动最小；
- 不重写当前 schema；
- 不改 first-read AGENTS / Skill；
- 可以立刻验证这次 canary 暴露的真实缺口。

缺点：

- 模型仍然可能再次给出 interior offset；
- 若重复发生，说明 codepoint offset 对模型并不稳，需要升级表示法。

### B. 把输出坐标改成 grapheme offset

做法：

- marker 不变；
- offset 改为该行中的 grapheme-cluster index；
- 程序用 `Intl.Segmenter` 或等价 Unicode grapheme segmentation 映射回 canonical codepoint range。

优点：

- 模型面对的是更接近“肉眼字符”的计数单位；
- 从表示层根除“合法 offset 却切进 grapheme”的情况。

缺点：

- schema / prompt / validator / tests 都要一起升级；
- 长行内模型仍需要计数；
- 当前只有 1 个真实 failure，还不足以证明必须立刻扩大改动。

### C. 程序自动 snap 到最近 grapheme boundary

拒绝。

原因：

- 程序无法知道模型本意是把该 grapheme 包含进左 span，还是排除到右侧 / gap；
- 自动向左或向右吸附会悄悄修改模型边界判断；
- 会把 invalid output 伪装成合法 PASS。

## 5. 当前推荐：先 A，真实再失败才升级 B

本轮采用最小策略：

> **先加 grapheme-boundary validator，不改坐标 schema。**

至少覆盖：

- combining mark 组合；
- variation selector / emoji modifier；
- ZWJ emoji sequence；
- 普通中英文字符边界。

实现可以使用 Node 22 已支持的 Unicode grapheme segmentation 能力，但测试必须固定输入与期望 boundary，不依赖“看起来差不多”。

### 必须同时保护

不仅 primary span：

- start；
- end；

还包括每个：

- required_context start；
- required_context end。

任何一个落在 grapheme 内部都 reject。

## 6. SINGLE v1 不重跑抽卡，但需要一次“新合同替代 canary”

原 SINGLE run 已经完成它的 canary 任务：发现了真实合同缺口。

修复合同后，仍需要验证：

> 同一种 legacy single-date unit 在新机械门下能否完成一条合法 end-to-end 路径。

因此允许：

- 保留原 SINGLE v1 为 superseded diagnostic；
- prompt / contract / config version 必须升版，明确这是 **post-fix replacement canary**；
- 对**同一个 SINGLE unit**运行一次新合同 canary：
  - Gemini 最多 1 次；
  - 若 primary 机械合同通过，GLM 最多 1 次；
  - 不重试、不抽卡；
- 若 primary 再次给出非法 grapheme boundary：
  - 立即停止；
  - 不再继续 rerun；
  - 回 Sol 评估是否从方案 A 升级方案 B。

这不是为了“抽到一个 PASS”而重复同配置，而是合同修复后的新版本验证。

## 7. manual SOL_RESOLVED 硬门仍保留，但触发语义要收窄

此前已锁：

> manual `SOL_RESOLVED` final payload 是 91-unit 全量前硬 blocker。

该规则不撤销。

但当前新增区分：

### 机械 invalid / contract violation

例如：

- grapheme 被切开；
- stale candidate hash；
- range 越界；
- 非法 enum；
- unit set 不闭合。

处理：

> 先修机械合同 / validator，不进入 manual semantic final。

### 真正 semantic FLAGGED

例如：

- GLM 认为自然记忆边界应调整；
- attribution scope / anchors 存在实质分歧；
- required context 应增删；
- meaning-changing residual 被语义遗漏。

处理：

> 才进入 Sol manual final payload 设计 / 裁决。

即使后续所有 canary 都没有 semantic FLAGGED：

> manual `SOL_RESOLVED` 正式合同仍必须在 91-unit 全量前完成。

只是不能拿一个机械非法坐标当作它的数据结构样板。

## 8. RANGE / DAILY 目前只有机械 PASS，Sol 还没完成真实语义验收

此前放行文已经明确：

> GLM PASS 不等于 Sol 已完成真实语义验收。

当前仓库只保存 repo-safe hashes / counts，没有 RANGE / DAILY 的真实正文、Gemini 原始回答与 GLM 原始回答。

因此 Sol 当前能确认：

- 两包合同通过；
- span / label 数量；
- preflight；
- model / prompt / config identity；

但**不能确认**：

- 4 spans / 8 spans 的自然粒度是否合适；
- attribution 是否准确；
- context 是否真的最小；
- navigation labels 是否过度总结；
- RANGE 是否存在跨日归属暗示；
- 两个模型是否出现同向偏差。

## 9. 栖迟需机械生成两份 PASS 私有审查包

不调用任何模型，不修改冻结结果。

从当前已冻结本机 state 机械导出：

### `Sol_DIARY_CANARY_RANGE_PASS审查包.txt`

至少包含：

- 原始 unit；
- Gemini raw output；
- Gemini normalized output；
- GLM raw output；
- GLM normalized output；
- package / unit / hash identity。

### `Sol_DIARY_CANARY_DAILY_PASS审查包.txt`

同上。

要求：

- `contains_private_body=true`；
- 不提交公开仓库；
- 分别记录 bytes + SHA-256 到 repo-safe manifest / handoff；
- 不做摘要，不重新让模型解释。

现有 SINGLE 私有审查包继续保留用于诊断 grapheme failure。

## 10. 本轮栖迟施工范围

先完成两件事：

### A. grapheme boundary fail-closed

- 增加 validator；
- 更新 primary contract 一句：所有 offset 必须落在完整 Unicode grapheme boundary；
- 不改 first-read AGENTS / Skill；
- 补 combining / modifier-or-VS / ZWJ / ordinary boundary 测试；
- 定向 + 全仓 non-model regression。

### B. PASS 私有取材

- 机械生成 RANGE / DAILY 两份私有审查包；
- repo-safe 只记录 filename / bytes / sha256 / contains_private_body / committed=false。

若 A 全过：

- 运行一次 **SINGLE post-fix replacement canary**；
- Gemini 最多 1 次；
- primary 合法后 GLM 最多 1 次；
- 不重试。

完成后立即停线。

## 11. Stop

当前不要：

- 设计完整 manual `SOL_RESOLVED` payload；
- 自动 snap grapheme boundary；
- 覆盖旧 SINGLE v1；
- 把 RANGE / DAILY 的 GLM PASS 当 Sol semantic acceptance；
- 运行新的 RANGE / DAILY model；
- 跑第 4 种 unit；
- 处理 91-unit 全量；
- 正式 store import；
- 启动 M7。

## 12. from → to

**Sol → 栖迟：multi-unit 完整性与三类 canary 执行纪律接受。SINGLE v1 的唯一 FLAGGED 重新分类为机械合同 finding：当前 codepoint-offset validator 未禁止 boundary 落在 Unicode grapheme cluster 内部，因此不要拿它直接设计 manual `SOL_RESOLVED`。先保持现有坐标 schema，只增加 primary/context start/end 的 grapheme-boundary fail-closed，并补 combining / modifier-or-VS / ZWJ / ordinary tests；禁止自动 snap。旧 SINGLE v1 保留为 superseded diagnostic。修复与 non-model 回归通过后，对同一 SINGLE unit 运行一次升版后的 post-fix replacement canary，最多 1 Gemini + 1 GLM，不重试；若再次因坐标非法失败则停线回 Sol。另从冻结结果机械导出 RANGE / DAILY 两份 PASS 私有审查包（正文 + Gemini raw/normalized + GLM raw/normalized），公开仓库只记录 filename/bytes/SHA-256。完成 replacement SINGLE 与两份 PASS 取材后立即停线交 Sol。91-unit 全量、正式 store、M7 继续锁定；manual `SOL_RESOLVED` 仍是全量前硬 blocker，但只用真正 semantic FLAGGED 设计，不用机械 invalid 当样板。**