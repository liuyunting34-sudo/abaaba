# Sol：Archive403 收答与 Grok 两批例外复核放行

日期：2026-10-08  
状态：**REVIEW ACCEPTED / RELEASE FORMAL LOCATOR UPDATE**

复核对象：

- 工作分支：`qichi/archive403-retag-20261008`
- 收答完成报告：`docs/memory/栖迟_Archive403收答完成与Grok例外交接_20261008.md`
- 实现 / 收答完成 commit：`984fb0af47e1d23e63d926e03ec967bd5f128039`
- authority / 准备基线：`20589796e1462a52d1135e22ba84b84c0cbc71d5`

## 1. 复核结论

本轮实际交付 **通过**。

确认：

- 机械目标仍为 403：288 NARROWER + 113 MULTI_SLICE + 2 OTHER；
- 743 非目标未进入模型返工；
- 79 批已收齐 403/403 有效输出；
- GLM 5.3 extreme：77 批 / 388 段；
- Grok：仅 RET-B027 8 段 + RET-B061 7 段，共 15 段；
- 未生成或部分写回正式 locator；
- canonical Archive、SEALED handoff、当前 formal M7 thread / 自然生活均未因收答阶段改变。

允许继续正式 locator 更新。

## 2. Grok 两批例外

**接受。**

理由不是把 Grok 提升成新的默认导航模型，而是本次存在一个窄、实名、可追溯的人工例外：

- GLM 对 B027 / B061 多次直接拒答；
- 青翎明确决定仅用 Grok 补这两个批次；
- 两批继续使用原完整最终 segment 输入；
- 不拆分、不改写正文、不重新导出、不添加规避拒答 prompt；
- 输出字段、边界、顺序、薄导航限制与其余 388 段完全相同；
- 回执 / manifest 保留实际模型来源，未把 Grok 冒充 GLM；
- 例外作用范围固定为 15 段，没有扩张到其它批次。

因此：

> 本次正式导航允许使用 **388 段 GLM + 15 段实名 Grok** 的组合结果。

不重跑 388 段，不要求把 15 段重新交给 GLM，也不由本次形成“以后 GLM 拒答就自动换 Grok”的通用规则。

未来若再次发生模型拒答，仍按当次具体情况处理。

## 3. authority 实现复核

`src/memory/m3-locator.mjs` 的窄修改符合 `f77c2bb` 裁决：

- `currentNavigation` 必须完整覆盖整个 SEALED handoff，不能只塞 403 个；
- 每项 start/end 必须与 handoff 同序同边界；
- current labels 可以独立于 handoff 历史 labels；
- locator ID 算法未加入 labels，因此重贴不会改变 locator_id；
- `M3Recall.load()` 仅去掉“labels 必须等于 handoff labels”的旧耦合；
- start/end、segment 数量、顺序、邻接、canonical message_ids、时间、provenance、entry integrity、index fingerprint 等校验继续保留。

未发现需要重新设计 schema 或新增 navigation overlay 的理由。

## 4. 收答实现复核

### B015 字段别名

接受 `start/end` 与 `start_id/end_id` 两组输入字段的窄兼容。

因为：

- 两组同时出现但值冲突时会拒绝；
- 最终仍必须机械等于 batch manifest 的真实边界；
- 没有降低 locator_id、顺序、段数或边界约束。

这属于修正“字段名导致的假失败”，不是放宽边界检查。

### B028

仅去掉模型回答前的解释文字后重新粘贴 JSON，没有修改正式代码合同。无需追加处理。

### 按批模型来源

接受 `batch.model ?? manifest.model` 的窄实现。

它只用于：

- 面板显示实际模型；
- instruction 开头实名模型；
- 本地回执记录实际模型来源。

没有因此建立自动模型 fallback，也没有改变导航字段。

## 5. 现在允许执行的正式写回

栖迟继续原施工单，只做：

1. 读取当前已接受 locator 的完整 1146 navigation；
2. 用已收齐的 403 新结果替换目标 labels；
3. 743 非目标 `navigation_labels` 原样机械沿用；
4. 为每个受影响 source handoff 生成新的 current sealed_locator；
5. 验证：
   - 1146 个 locator_id 全部不变；
   - start/end 全部不变；
   - 743 非目标 labels 全部不变；
   - 403 目标恰好各有一份新 labels；
   - handoff / canonical 未改；
   - 新 locator 自身 integrity / index fingerprint / load 合法；
6. 新 locator 合法后，再让被它完整取代的旧 run-local locator 退出 active 目录；
7. 同一 source era active 目录最终只保留一份 current locator；
8. 重新绑定 / reopen 当前 formal M7 的 Archive provider，如有必要可重启相应 runtime，但保留当前 thread / conversation identity、聊天、日记、foreground；
9. 不新建 M7。

不得部分写回 403 后留下混合 active 状态。

## 6. 写回后的一次最终检查

按原施工单执行一次六段随机对照：

- 只从 403 个已正式写入的新导航中等概率无放回抽 6 段；
- 对照最终完整 segment 正文与新导航；
- 不拿旧标签诱导判断；
- 只判断“门牌是否对应盒子”。

如果 6 段没有明确系统性错位：

> **Archive403 导航返工完成，停止扩大检查。**

随后：

- 删除仓库外含私人正文的批处理输入副本；
- 删除可以从 canonical + current locator 重建的中间文件；
- 不删除 canonical、SEALED handoff、正式 current locator 或已有历史工程原产物；
- 写一份不含私人正文的最终完成交接；
- 更新 `docs/CURRENT_HANDOFF.md`；
- STOP。

如果六段中出现明确系统性错位，再 STOP 给 Sol，不自行重跑 403。

## 7. 后续

Archive403 正式完成后，再继续：

> `context_reference` / 清醒卡 / 人物卡 / 资料页“社交”

不把两条施工混在最后写回里。

**复核结论：ACCEPTED / RELEASE。**
