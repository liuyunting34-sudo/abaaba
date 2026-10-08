# Sol：Archive 403 导航 authority 与 SEALED handoff 解耦窄裁决

日期：2026-10-08  
状态：**CURRENT DECISION / RELEASES THE 403 PREPARATION BLOCKER**  
来源：栖迟在 `ee8a40c9cb234f92e6dd67964a9391e62f89c43f` 提交的《栖迟_Archive403导航重贴写回合同冲突_STOP_20261008.md》。

## 1. 结论

栖迟 STOP 正确。冲突真实存在，不能通过删除校验、同步改 handoff 或绕过 `M3Recall.load()` 继续。

本次窄裁决定死：

> **SEALED handoff 继续只承担最终 segment 边界 authority。**
>
> **SEALED locator 承担当前 navigation_labels authority。**

因此：

- handoff 的 `start_id / end_id`、segment 顺序、完整覆盖关系继续是最终边界真值；
- locator 必须继续逐段与 handoff 的 start/end、segment 数量、顺序严格一致；
- locator 的 `navigation_labels` 不再要求与 handoff 内历史封存的 `navigation_labels` 完全相等；
- handoff 里已经存在的旧 `navigation_labels` 保留原样，作为当时封存产物的一部分，不改、不删、不拿它继续覆盖新的 current locator labels；
- 不新增 navigation overlay / 第二套 current truth；
- 不重新 SEALED handoff；
- 不改变 canonical Archive；
- 不改变 1146 个 segment 的最终边界。

这不是新造一套产品语义，而是把现有实现收回到现行方案原本已经写明的职责边界：**segment 边界真值来自 SEALED handoff；Locator / Index 是极薄、可重建的机器导航层。**

## 2. 为什么不改 handoff

403 的问题发生在“最终盒子已经正确，但盒子门牌仍来自旧作用范围”。

如果为了新门牌同步修改 handoff：

- 会把“边界封存”和“导航更新”重新绑死；
- 以后每次导航模型、标签规则或门牌质量修正都可能被迫重新动 SEALED；
- 与“Locator / Index 是派生导航层”的现行设计相反；
- 还会把一次门牌返工扩大成重新封存历史。

所以不走这条路。

## 3. 代码要改什么

只改直接冲突的 M3 导航合同，不重构整个记忆系统。

### 3.1 `M3Recall.load()`

当前条件：

```text
entry.start/end == handoff.start/end
AND
entry.navigation_labels == handoff.navigation_labels
```

改为：

```text
entry.start/end == handoff.start/end
```

同时继续严格验证：

- locator entry 自身 integrity；
- locator index fingerprint；
- canonical revision dependency；
- handoff identity / range；
- segment count；
- source_order；
- previous / next adjacency；
- source era / provenance；
- message_ids 与 canonical range；
- time range；
- historical_read_only。

**只取消 labels 与 handoff labels 的相等要求。**  
不要删除整个 handoff 对齐检查。

报错文字也相应收窄，不再让“boundary differs”暗含 labels。

### 3.2 `buildM3Locator()`

现有初建路线仍可以默认从 handoff 的旧 labels 建初始 locator，保证历史测试和未返工对象无需无关改写。

同时增加一个**窄的显式 current-navigation 输入**，供本次 403 返工和未来同类导航重建使用。

要求：

- 输入必须覆盖本 handoff 的全部 segment，而不是只传 403 个后让代码猜其余；
- 每项必须带与 handoff 完全相同的 `start_id / end_id` 或同等稳定边界身份；
- 每项必须有非空 `navigation_labels`；
- 输入 segment 数、顺序、start/end 必须机械等于 handoff；
- 743 个非目标 segment 的 labels 直接机械沿用当前已接受 locator；
- 403 个目标 segment 才替换成 GLM 新结果；
- builder 不允许改变边界、顺序、locator_id 或 source metadata。

不要求新增新的长期 schema kind。  
可以在现有 builder 中增加可选参数，或写一个非常窄的 `rebuild current locator with navigation set` helper；优先选代码最少、合同最清楚的实现。

## 4. locator ID 与 artifact ID

现有 locator entry ID 的生成不包含 `navigation_labels`，因此本轮必须保持：

> **1146 个 locator_id 全部不变。**

这样既有 Archive 引用、未来清醒卡 locator 引用和相邻关系不因门牌重贴而失效。

但 locator artifact 的 `index_fingerprint` 包含 navigation，因此新门牌会自然产生：

> **新的 sealed_locator artifact_id。**

这是正确结果。

不要为了保住旧 artifact_id 强行改写其内容。

## 5. 新旧 locator 如何切换

当前 M7 live recall 会扫描 `derived/sealed_locator/` 下的 `m3.index.*`，同一 source era 同时存在两份会被判为重复。

因此本轮每个受影响 source era 必须按以下顺序切换：

1. 从当前已接受 locator 读取 1146 范围中属于该 handoff 的完整 current navigation；
2. 仅替换目标 403 中属于该 handoff 的 labels；
3. 用完整 navigation set 生成新的 sealed locator artifact；
4. 对新 artifact 做一次直接结构加载验证；
5. 确认 locator_id、start/end、顺序、743 非目标 labels 等必要不变量；
6. **然后删除该 run-local memory store 中被新 artifact 完整取代的旧 sealed_locator artifact**；
7. active 目录最终每个 source era 仍只保留一份当前 locator。

这里删除的是：

> **可重建、已经被新 current locator 完整取代的旧派生 locator。**

不删除：

- SEALED handoff；
- canonical Archive；
- 原 GLM / Sol / Grok 已有历史产物；
- Git 工程记录；
- 403 新标签的当前正式 locator。

不为旧 locator 再建一个“历史 locator 仓库”。它没有独立长期用途。

## 6. 当前 formal M7 怎么接

当前 formal M7 已经有自然生活，继续保留。

本轮不创建新 thread，不迁移自然对话。

如果 live recall provider 只在 runtime 启动时读取 locator 目录，那么新 locator 切换完成后允许：

- 重启 / reopen 当前 memory provider 或当前 runtime；
- 重新建立 Archive live-recall binding；

但必须：

- 保留当前 thread / conversation identity；
- 保留已有聊天、日记、foreground；
- canonical / old-M7 writeback 仍为 0；
- 不因为 locator artifact_id 变化创建新的 M7。

截至本裁决，当前 formal M7 尚未自然使用 Archive recall，因此没有需要兼容的既有 R1 cursor。未来若更新时存在旧 cursor，旧 cursor 因 index fingerprint 改变而 stale 是正常行为，不做兼容层。

## 7. 403 输出如何落到 current locator

GLM 仍按原施工单只处理 403 个最终完整 segment。

收回答案后：

- 逐项确认 locator_id / start/end 对应目标集合；
- 把新极薄导航转成现有正式 `navigation_labels` 形式；
- 与当前 locator 中其余 743 项机械合成完整 navigation set；
- 不让 GLM 重写 743；
- 不让模型参与合并逻辑；
- 不新增 scene cue、关系判断、重要性或清醒卡字段。

## 8. 验收只做什么

本次代码修改后只做直接受影响验证：

1. synthetic / fixture：handoff labels 与 locator labels 不同时，只要边界和 locator 自身完整性都正确，`M3Recall.load()` 可以合法加载；
2. synthetic / fixture：start/end 不一致仍必须失败；
3. synthetic / fixture：locator 自身 labels / entry / index integrity 被篡改仍必须失败；
4. 新 current locator：目标 403 labels 已更新；
5. 743 非目标 labels 完全不变；
6. 1146 locator_id 完全不变；
7. 旧 active locator 已被新 artifact 取代，同一 source era 不出现两份；
8. 当前 formal M7 的 Archive provider 重新绑定后可正常启动；
9. canonical / handoff / 当前 thread / 已有自然生活未改写。

成功一次后停止。

不跑 full suite，不重开 M2 / M3 / M7 全阶段，不制造私人历史召回 probe。

## 9. 对原 403 施工单的修正

《Sol_Archive403最终边界导航重贴施工单_20261008.md》§6 中“不得改变 SEALED handoff”继续成立。

补充解释：

> “只允许改变 403 个目标 segment 的当前派生导航”中的“当前派生导航”，正式落点就是**新的 current sealed_locator artifact**；handoff 内历史 labels 不随之更新。

原施工单中“743 段当前导航保持不变”指的是其 `navigation_labels` 内容保持不变，不要求整个 locator artifact 文件 bit-for-bit 不变。由于 index fingerprint / artifact_id 会随 403 labels 改变，整个 locator artifact 必然重新生成。

## 10. 下一步

本裁决解除当前 STOP。

栖迟下一步：

1. 先按本裁决做最小代码合同修正与直接 fixture 验证；
2. 再机械重求 403 目标集合；
3. 准备最终范围材料与专用 GLM 收回答案面板；
4. 青翎调用 GLM 5.3 extreme；
5. 收回答案后生成新 current locator，切换掉旧 locator；
6. 只验证受影响路径；
7. 原地恢复当前 formal M7 生活；
8. 然后继续清醒卡 / 人物卡施工。

若实际代码发现“删除旧 run-local locator 会连带删除 handoff / canonical / 其它唯一资料”，立即 STOP；不得为了赶进度扩大删除范围。
