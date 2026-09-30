# Sol：最终九包 Claude 救援复核裁决（2026-09-30）

> 状态：**RELEASED / one-shot Claude rescue before Sol full-manual fallback**
>
> 本文根据青翎对 Claude 文本理解能力与 Sol 上下文负荷的重新评估，**覆盖** `Sol_CODEX_SOL_08验收与最终九包清仓裁决_20260930.md` 中“九包全部直接进入 Sol 全包人工重切 / 不引入第三模型”的对应执行部分。
>
> M7：**NOT RELEASED**

## 1. 为什么改

最终九个异常包约 45 万字。全部直接由 Sol 从 canonical full body 重切虽然可行，但会造成不必要的长上下文负担。

与此同时：

- 7 个 whole-package hard cases 已证明 Gemini + GLM 同配置继续重跑只会抽卡；
- PKG-0040 / 0062 的 GLM 在两天内多次尝试仍无 usable current result；
- Claude 可作为**一次性的异质文本理解救援模型**，其价值不在“多数投票”，而在把 whole-package hard case 尽量重新压回“局部边界复审”。

因此允许一次 Claude rescue pass。

这不是长期生产架构变更；不把三模型制写入 M2 / 日常增量规则。

## 2. 横向选择

### A. 九包全部 Sol 全人工

优点：最终语义权威单一。
缺点：约 45 万字全部压给 Sol，人工上下文成本最高；很多本可被第三种文本理解重新整理成可审核骨架的内容也要从零重切。

### B. Claude 直接读取 Gemini / GLM 结果后裁决

优点：容易快速定位既有争议。
缺点：锚定偏差很强；Claude 容易沿已有候选边界工作，异质证据价值下降。

### C. Claude 先独立 rescue，再由 Sol 看多方证据做最终裁决

优点：
- Claude 提供真正独立的第三种 whole-package 结构；
- 历史 Gemini / GLM 证据继续保留；
- 程序可以机械比较 boundary sets；
- Sol 只需重点看分歧窗，而不是默认重读整包；
- Claude 若仍失败，也只损失一次调用，立即回退 Sol 全人工。

**采用 C。**

## 3. Claude rescue 的固定合同

九包都执行，**每包至多一次 Claude 调用，且一包一上下文**：

1. Chat PKG-0024
2. Codex PKG-0012
3. Codex PKG-0015
4. Codex PKG-0019
5. Codex PKG-0022
6. Codex PKG-0031
7. Codex PKG-0035
8. Codex PKG-0040
9. Codex PKG-0062

### Claude 输入只包含

- 当前包 canonical full body；
- 稳定 item / exchange identity；
- 包的 source / package identity；
- 现行语义切分规则：
  - complete user→assistant exchange 为最小机械单位；
  - 不在 user 后、其直接 assistant reply 前切；
  - 新独立事件 / 任务 / 持续主题才切；
  - 直接回答、自然延续、深化、callback、情绪 closure、setup→payoff 不切；
  - 名词 / 对象 / 语气变化本身不构成切分；
- 严格输出合同。

### Claude 第一遍明确**不提供**

- Gemini candidate boundaries；
- GLM review / suggested cuts；
- superseded candidate / review；
- Sol 既有局部裁决；
- “哪一包很难”“GLM 为什么失败”等诊断描述。

目的：避免锚定，让 Claude 形成独立 whole-package segmentation。

## 4. Claude 输出

每包必须输出 repo-safe 可机械解析结构：

- ordered final_suggested_boundary_after_ids；
- resolved_segment_count；
- 每个 boundary 的短理由；
- uncertain_boundary_after_ids（可为空）；
- package-level result：
  - `USABLE_CANDIDATE`
  - `WHOLE_PACKAGE_UNCERTAIN`
  - `EXECUTION_FAILED_OR_REFUSED`

程序只做：

- ID 存在性；
- 顺序；
- complete-exchange 边界；
- coverage；
- duplicate；
- segment-count 算术。

程序不替 Claude 或 Sol 判断语义。

## 5. Claude 之后如何减 Sol 工作量

Claude 结果冻结后，栖迟再把它与历史证据机械对照。

### 情况 1：Claude = USABLE_CANDIDATE，差异已局部化

生成 **HARD-SOL compact review bundle**，而不是把整包默认塞给 Sol。

bundle 提供：

- Claude final boundary set；
- Gemini current boundary set；
- GLM current findings（若存在）；
- superseded evidence；
- 所有“Claude 与历史证据不一致”的最小 full-exchange windows；
- seam / dependency 窗口；
- identities / hashes。

Sol 只裁这些分歧窗与必要 seam。

**Claude 结果本身不自动成为 final。**

### 情况 2：Claude 与历史证据高度一致

如果机械比较显示所有现有争议点都被 Claude 明确解决，仍由 Sol 做一次薄验收，但可只看：

- consensus summary；
- 原本 FLAGGED 的局部窗；
- seam / dependency 窗口。

不要求 Sol 重读 full body。

### 情况 3：Claude = WHOLE_PACKAGE_UNCERTAIN / FAILED / REFUSED

该包立即回退到 Sol full-manual。

- 不重试 Claude；
- 不改 prompt 诱导通过；
- 不换第四模型；
- 不重新调用 Gemini / GLM。

## 6. PKG-0040 / 0062

两包不再尝试 GLM。

Claude 只作为独立 rescue model：

- 0040：若 Claude 可正常处理，则用 Claude candidate + Gemini candidate 形成局部 Sol review；若拒绝 / 失败，直接 Sol full-manual。GLM 内容审核触发仍只是高可能性假设，root cause unknown。
- 0062：同理。superseded GLM 可作为 Sol 后续历史证据，但不作为 Claude 输入，也不冒充 current review。

0040→0041 deferred_left_seam 与 0062→0063 predecessor dependency 在最终 Sol 裁决落盘前保持 OPEN。

## 7. 上下文护栏

- 不允许把 9 包约 45 万字一次性送入同一个 Claude 上下文；
- 不允许把 9 包一次性送入 Sol 上下文；
- Claude：一包一次；
- Sol：一包一个终审事务；如果 compact review 已足够，仅加载争议窗；
- 若某包最终仍需 full-manual，可按 complete exchange 做只读分页 + review ledger，但 final boundary set 仍由 Sol 在该包事务内收口；
- 每包 Sol 裁决完成立即写仓库，不依赖聊天上下文长期记忆。

## 8. 停止条件

- Claude：每包最多一次；
- Gemini / GLM：九包均不再调用；
- 不引入第四模型；
- Claude 不自动定案；
- Sol final 后不再重开模型验证；
- 不修改长期 prompt / Skill / packing / seam 规则；
- 不升级为长期三模型生产线。

全部九包与两条依赖收口后，再做最终全历史连续性 / 水位事实对账；在 Sol 验收对账前 M7 继续 NOT RELEASED。

## 9. from → to

**Sol → 栖迟：暂停直接生成九包 full-manual Sol bundles。先按本裁决对九包各做一次独立 Claude rescue pass，一包一上下文，Claude 不看 Gemini / GLM 历史答案。冻结 Claude 输出后与历史 evidence 机械对照，优先生成局部分歧 compact review bundle 给 Sol；只有 Claude 仍 whole-package uncertain / failed / refused 的包才回退 full-manual。0040 / 0062 不再尝试 GLM。**


## 10. 2026-10-01 路线修订：Claude 保留 0024，剩余改用 Grok

青翎补充现场事实：

- Chat PKG-0024 已由 Claude 成功完成一次 usable rescue segmentation；
- 随后 Antigravity 内同时启动 4 个 Claude 任务时，额度在任何一个新任务完成前耗尽；
- 当前没有其他可用 Claude 入口；
- DeepSeek / 豆包在当前环境下不能可靠承接现有 AGENTS / Skill 约束，因此不作为本轮 hard-case 主力。

因此当前执行路线修订为：

1. **Chat PKG-0024：保留 Claude 已有结果，不重跑 Claude / Grok / Gemini / GLM。** 后续只做 evidence 对照 + Sol final。
2. **剩余 8 包改由 Grok 做一次性 rescue segmentation：**
   - Codex PKG-0012
   - Codex PKG-0015
   - Codex PKG-0019
   - Codex PKG-0022
   - Codex PKG-0031
   - Codex PKG-0035
   - Codex PKG-0040
   - Codex PKG-0062
3. Grok 每包至多一次、**一包一上下文**，不并发制造无谓上下文/额度风险。
4. Grok 第一遍只看 canonical full body + stable IDs + 当前 AGENTS / Skill 规则与严格输出合同，**不提供 Gemini / GLM / Claude 历史答案**，避免锚定。
5. Grok 输出冻结后，再由栖迟机械比对 Gemini / GLM / Claude（仅 0024）历史 evidence，生成 compact Sol review。
6. Grok 若某包仍 whole-package uncertain / failed / refused，则该包直接回退 Sol full-manual；不重试 Grok，不换 DeepSeek / 豆包，不引入第四模型。
7. PKG-0040 / 0062 继续保持：**不再尝试 GLM**。
8. 本修订不把 Grok 写入长期 M2 / 日常增量生产线，只用于 final anomaly closeout。

当前实际结构：

- 0024：Claude rescue → Sol final；
- 其余 8 包：Grok rescue → Sol final；
- rescue 失败者：Sol full-manual。

