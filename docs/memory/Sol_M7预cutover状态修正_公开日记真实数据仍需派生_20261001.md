# Sol：M7 预 cutover 状态修正：公开日记真实数据仍需派生（2026-10-01）

> 状态：**ARCHIVE BACKFILL CLOSED / DIARY REAL-DATA PREP OPEN**
>
> M7：**DATA NOT YET READY / NOT STARTED**

## 1. 修正原因

Chat + Codex Archive backfill preprocessing 已完成并通过最终验收，这一结论不撤回。

但根据当前来源 `02_记忆系统_现行方案.md`：

- 阶段 4 明确要求为每篇公开日记建立 `diary span` 与 `diary locator`；
- R2 依赖真实 diary span 的独立可读性、`context_required`、`no_auto_surface`、唯一候选与 provenance 门；
- 阶段 7 进入前要求“当时计划纳入长期记忆系统的全量历史资料”已通过预处理追近正式主线；
- M7 内部审计还必须真实覆盖 R2 的 `context_required`、attribution、`no_auto_surface` 与机械唯一性。

因此，仅完成 Archive backfill 不能单独推出 `M7_PRE_CUTOVER_READY`。

当前仓库与 CURRENT_HANDOFF 没有提供“真实公开日记全量 diary span / locator 已完成并验收”的证据。

上一份 `Sol_FINAL_ANOMALY最终验收与Backfill关账_M7预cutover放行_20261001.md` 中：

- “Backfill preprocessing CLOSED” 对 Archive 仍成立；
- “M7_PRE_CUTOVER_READY” 判定过早，现由本文修正。

## 2. 日记不是直接整篇进入 R2

完整公开日记始终保持 canonical 原文，不物理拆碎、不被摘要替代。

但为了 R2，必须建立轻量派生：

每个 diary span 至少包含：

- 原文起止边界；
- 原文引用 / 指针；
- 日期；
- 极薄导航词；
- 是否适合独立读取；
- `context_required`；
- 必要 provenance / lifecycle / suppress-delete 状态。

Diary locator 至少保存：

- 日期 / 时间；
- 极薄导航；
- diary span ID / 指针；
- 必要来源与完整性信息。

`context_required = true` 的 span 不允许作为孤立 R2 载荷自动递出。

## 3. 与 Archive 的区别

这不是第二轮 Archive backfill。

日记：

- canonical 原文整篇保留；
- 不使用 Archive 的 40k CORE / halo 打包语义；
- 不需要 block seam / SEALED segment 那套边界工程；
- 不重新解释或改写 NightG 的第一人称记忆；
- 只派生自然记忆单元与极薄导航；
- 派生结构可重建。

因此工程量应显著小于刚完成的 Chat / Codex Archive backfill。

## 4. 下一步先做事实盘点，不直接切

栖迟先盘点：

1. 两代正式公开日记 canonical source 分别在哪里：V0.4 前连续长日记、V0.4 后每日独立文档；
2. V0.4 前日期块数量 / 日期范围 / 总字数，以及 V0.4 后独立文档篇数 / 日期范围 / 总字数；
3. 是否已有任何真实 diary span / locator artifact；
4. M4 已实现的 diary span / R2 代码入口与当前 schema / validator；
5. 是否存在 suppress / delete / no_auto_surface 等正式状态；
6. 哪些日记属于计划进入 M7 的真实快照；
7. 当前公开日记在 Archive backfill verified high-water 之后是否仍有新增。

先生成 repo-safe inventory / readiness report，不把私人日记正文提交公开仓库。

## 4A. 已确认的真实公开日记来源结构

青翎已确认当前公开日记分为两代 source：

### A. V0.4 之前：连续长日记

- 每天内容持续追加在同一份长文档中；
- 有日期；
- 不保证每天都有时间；
- canonical 仍按原长文档完整保留；
- 数据派生时以**日期块作为一级自然边界**，每个日期块内部再按自然记忆单元生成 diary span；
- 缺失时间保持 `null / unknown`，禁止推算、补齐或从上下文猜测。

### B. V0.4 之后：每日独立文档

- 每天单独一个文档；
- 有日期；
- 有时间字段；
- 当前**未知该时间字段采用何种生成 / 记录规则**；
- 时间原样保留为 source metadata / provenance，但不赋予超出来源证据的语义；
- 在规则未澄清前，不把该时间解释为事件真实发生时间、写作起始时间、保存时间或其他特定含义。

### 统一 Diary 时间合同

当前 R2 第一版按以下原则：

- **date required**
- **time optional**
- 时间字段只保存，不解释；
- 时间不作为 R2 eligibility 的必需条件；
- 时间不参与第一版 R2 主召回排序；
- 主要检索依据仍是：
  - span 内容语义；
  - 日期；
  - 极薄导航；
  - 独立可读性 / `context_required`；
  - provenance / lifecycle / suppress-delete / no_auto_surface 门禁。

因此两代日记统一进入同一套 diary span / locator schema；格式差异只保留在 `source_document / source_range / source metadata`，不建立两套 R2 检索逻辑。

## 5. 盘点后施工原则

若现有 M4 工具已可直接处理真实日记：

- 复用现有 schema / validator；
- 在私有数据面生成真实 diary spans / locator；
- 不为了这次真实数据接入重写 R2 规则；
- 不调用 Archive 的 Gemini / GLM backfill 路线，除非现行 diary implementation 本身明确要求且仓库证据支持；
- 任何需要语义判断的 diary span 边界，必须按 M4 当前已验证职责执行，不让栖迟自行发挥；
- 对 `context_required` / 独立可读性 / suppress-delete / no_auto_surface 做机械门禁；
- 生成 repo-safe manifest，正文留私有数据面。

若真实日记格式或 M4 工具存在合同缺口，则先停在 blocker report，不用临时脚本猜。

## 6. M7 状态

当前状态修正为：

**ARCHIVE_BACKFILL_CLOSED / DIARY_REAL_DATA_PREP_REQUIRED / M7_NOT_STARTED**

只有真实公开日记：

- canonical inventory 清楚；
- diary spans / locator 已构建；
- R2 必要门禁通过；
- repo-safe manifest 与完整性对账通过；

之后才重新进入：

`M7_PRE_CUTOVER_READY`

再做最终 active-history delta、test store build、四水位汇合与 branch point 冻结。

## 7. from → to

**Sol → 栖迟：Archive backfill 保持 CLOSED。先不要进入 M7 cutover。请按已确认的两代公开日记结构盘点真实 canonical source：V0.4 前连续长日记按日期块识别，V0.4 后每日独立文档逐篇识别；统一采用 date required / time optional，时间原样保存但不解释、不参与第一版 R2 主排序。同步核对现有 M4 diary tooling，生成 repo-safe diary real-data readiness report；若现有工具足够，再按同一 schema 私有派生 diary spans / locator。不要提交日记正文，不要重开 Archive 旧包，不要调用额外模型。完成盘点后交 Sol 决定真实日记施工范围。**
