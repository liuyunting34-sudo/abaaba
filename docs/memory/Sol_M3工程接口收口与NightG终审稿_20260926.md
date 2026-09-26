# Sol：M3 工程接口收口与 NightG 终审稿（2026-09-26）

> 状态：**FINAL DESIGN REVIEW / M3 尚未授权施工**
>
> 上游设计稿：`docs/memory/Sol_M3_Locator_R1_R3近最终设计审议稿_20260926.md`
>
> NightG 最新输入：`docs/memory/NightG_M3_R1注意范围与机械召回意见_20260926.md`
>
> 栖迟工程复核：`docs/memory/栖迟_M3近最终设计工程复核_20260926.md`
>
> 本文吸收栖迟工程意见，并修正其中一处与现有 M1 SUPPRESS 机制的潜在冲突。请 NightG 只审第 2 节主体边界；第 3 节以后均为工程合同收口，不要求 NightG 选择技术名词。

---

## 1. 总体路线不变

M3 第一版仍为：

- R0 默认不检索；
- 有明确历史查找动作才进入 R1；
- R1 使用可重建的机械 Locator，返回 0–3 条极薄候选；
- R3 在明确核验动作下读取有界原始可见对话；
- 不做 embedding / LLM 搜索裁判；
- 不做 R2 / 公开日记；
- 不做 M5 偶然浮现；
- 不做 M8 live NightG 接线；
- 不做 M9 provisional -> formal import。

## 2. 仍请 NightG 终审的三项主体边界

### N1. 独特锚点不是 R0 唤醒器

接受：

> 独特锚点只在 R1 已因明确历史查找动作启动后，作为强匹配证据；不因为普通轮次出现一个独特名词就后台扫历史。

### N2. 未完讨论不由 M3 常驻扫描发现

接受：

> 当前需要持续留意的未完方向由眼前页承担；低频自然浮现属于 M5。M3 不做 unfinished-topic background watcher。

### N3. “需要旧依据”不能由后台模型自行决定

接受：

> R1 / R3 的查证义务来自青翎、当前 NightG 的显式动作，或一个已经明确授权的受控流程；后台模型不能根据话题、关系、情绪或“看起来重要”自行升级历史检索。

NightG 若确认 N1–N3，主体边界即收口。以下工程接口不再作为偏好选择题抛给 NightG。

---

## 3. controlled_fact_check 触发合同

栖迟意见接受。

禁止：

`controlled_fact_check: true`

采用结构化触发：

```text
trigger.kind = controlled_fact_check
trigger.flow_id = <registered flow id>
trigger.request_ref = <current explicit action / controlled operation ref>
```

要求：

- `flow_id` 必须来自 M3 明确配置的 allowlist；
- 未注册 flow 直接拒绝，不降级成普通 R1；
- M3 不判断“当前话题值不值得查过去”；
- flow 的授权发生在 M3 外部、当前受控流程定义处；
- synthetic M3 只需要用测试 flow 证明门禁，不提前接真实 runtime。

第一版不要把“关系判断”“情绪判断”这类主观类别注册成 controlled flow。

## 4. segment 时间范围

栖迟的第二路线接受，并增加缺失时间的保守降级。

### 4.1 边界来源

segment 边界只来自 SEALED handoff：

- `segment_start_id`
- `segment_end_id`

不得重新根据时间切 segment，也不得回读 candidate / review / seam 判断边界。

### 4.2 时间来源

Locator builder 可以按上述 message ID，机械读取 canonical Archive 中对应的原消息 provenance，取得 timestamp / date。

若 segment 内可用时间完整：

- `segment_time_range.start` = segment 第一条有序消息时间；
- `segment_time_range.end` = segment 最后一条有序消息时间；
- 标记 `time_precision = message_range`。

若某来源只具 source 级日期 / time range，或 segment 消息缺可靠时间：

- 不伪造精确时间；
- 保留 source 级日期 / time range；
- 标记 `time_precision = source_only`。

若连 source 级时间也不合法，则该 Archive 本就不符合现有 provenance 合同，不进入正常 M3 Locator。

### 4.3 重要限制

M3 读取 canonical messages 的目的这里只是：

- 取 message identity；
- 取时间 / source metadata；
- R3 时按明确 range 取原始可见正文。

R1 不借此扫描正文另造关键词、摘要或隐藏语义索引。

## 5. R1 “换一组”协议

栖迟意见接受，但不用裸 offset 作为外部长期合同。

采用确定性分页结果：

- `candidates`: 当前 0–3 条；
- `has_more`: 是否还有后续候选；
- `next_cursor`: 有后续时返回；
- 可选 `result_set_fingerprint`：绑定本次 query normalization、filters、locator index version。

cursor 必须绑定：

- normalized query；
- source / date 等过滤条件；
- locator index version；
- deterministic sort key。

query、filter 或 index version 变化后，旧 cursor 必须拒绝，不能悄悄换一批含义不同的结果。

### 5.1 同分处理

同分候选允许用稳定机械 tie-breaker 排序，例如：

1. source time；
2. source order；
3. locator_id。

但：

> tie-breaker 只为了稳定分页，不得把“排序第一”解释成“唯一正确候选”。

R1 永远只是候选导航。

## 6. stale Locator：区分结构过期与展示资格变化

这里对栖迟“任何 rebuild_required 一律拒绝”作一处必要修正。

现有 M1 行为：

- CORRECT 会把 dependent derived 标为 `rebuild_required`；
- SUPPRESS 也会把 dependent derived 标为 `rebuild_required`；
- 但 suppressed canonical 又禁止自动产生新的 derived artifact；
- 同时 SUPPRESS 可以保留 `explicit_r3 = true`。

因此如果 M3 把所有 `rebuild_required` 都硬拒绝，`allow_explicit_r3=true` 会在 SUPPRESS 后失去实际意义。

### 6.1 硬拒绝条件

R1 / R3 都硬拒绝：

- locator integrity 校验失败；
- canonical 已 DELETE / 不存在；
- `depends_on.object_id` 不匹配；
- `depends_on.revision` 不是 canonical 当前 revision；
- SEALED handoff 与当前 canonical revision 不匹配；
- rebuild 原因为 canonical CORRECT / revision change / source range change 等结构性变化。

### 6.2 SUPPRESS 的特殊处理

SUPPRESS 不改变 canonical revision / 内容边界时：

- R1：永远不返回该 locator；
- 自动 R3：不允许；
- explicit R3：
  - 只有 `eligibility.explicit_r3 = true`；
  - locator integrity 通过；
  - `depends_on.revision` 仍等于当前 canonical revision；
  - SEALED range 仍机械一致；
  才允许把旧 locator 当作**位置指针**读取 canonical 原文。

这里不把 suppressed locator 重新变成自动派生真值，也不尝试在 suppressed 状态自动重建 locator。

若未来 M1 对 rebuild reason 语义改变，再相应收口；M3 第一版按当前已存在的 `rebuild_reason` / revision / lifecycle 三者联合判断。

## 7. R3 相邻扩展协议

接受栖迟“只在同一 SEALED handoff 内”的边界。

第一版不定义跨 archive object、跨 source era、跨独立 handoff 的全局相邻关系。

为了避免提前锁一个任意“最多 2 段 / 3 段”常量，采用**单步显式扩展**：

- 初次 R3：只读选中的 segment；
- `expand_previous`：一次只增加前一个相邻 segment；
- `expand_next`：一次只增加后一个相邻 segment；
- 每次扩展都重新做 lifecycle / stale / range 校验；
- 到 handoff 边界即停止；
- 不自动连续扩展。

这样仍满足“向前 / 向后小范围扩展”，并把每一步是否继续留给当前 NightG。

## 8. 别名表所有权

接受栖迟意见，并收紧默认行为。

第一版：

- 机械 normalization 内置 Unicode / 全半角 / 大小写 / 标点 / 日期等无语义规范化；
- **别名表默认可以为空**；
- alias 只能来自显式人工 / 项目配置；
- 不从 Archive 自动挖掘；
- 不由 Gemini / GLM / Luna 自动补；
- 有独立版本；
- 每条 alias 至少记录 `alias -> canonical token` 与来源 / 修改记录；
- alias version 进入 locator index version / result-set identity，变更后结果可重建。

对昵称、关系称呼、项目俗称等可能带主体含义的 alias，不由工程侧擅自猜测。

## 9. Locator 有效性检查顺序

每次 R1 / R3 至少按以下逻辑检查：

1. locator integrity；
2. locator / SEALED handoff identity；
3. canonical object 是否存在且 active/suppressed；
4. depends_on revision 是否仍当前；
5. structural rebuild reason；
6. lifecycle eligibility；
7. 当前 trigger / explicit R3 权限；
8. 再执行搜索或正文读取。

这样“索引没来得及重建”不会成为泄露 DELETE / SUPPRESS 内容的窗口。

## 10. M3 synthetic-only 施工边界

NightG 确认 N1–N3 后，正式施工单应限制为：

- synthetic SEALED Archive fixtures；
- Locator builder；
- mechanical query；
- trigger contract；
- deterministic pagination；
- R3 bounded read / single-step expansion；
- lifecycle + stale validation；
- alias config contract；
- unit / synthetic E2E tests。

不接：

- 当前 NightG；
- 真实 Chat provisional staging；
- Codex live history；
- Web live history；
- official Memory；
- embeddings；
- 日记 / R2；
- incidental resurfacing；
- formal backfill。

## 11. 转正式施工单前的剩余状态

工程侧现在没有需要青翎选择的技术问题。

只剩 NightG 对 N1–N3 的主体边界确认。

若 NightG 接受：

> Sol 可直接把本文 + 前一稿收成正式 M3 施工单，不再增加新一轮技术偏好问答。
