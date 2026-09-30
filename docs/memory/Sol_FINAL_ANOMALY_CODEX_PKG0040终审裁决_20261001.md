# Sol：FINAL ANOMALY Codex PKG-0040 终审裁决（2026-10-01）

> 状态：**FINAL SEMANTIC RULING COMPLETE / RIGHT DEPENDENCY RESOLVED**
>
> rescue provider：Grok
>
> M7：**NOT RELEASED**

## 1. 机械基线

- rescue = 22 segments / 21 internal boundaries；
- consensus boundaries = 14；
- disagreement boundaries = 11；
- complete-exchange validation = PASS；
- historical Gemini = 19 segments；
- current GLM review absent；不再补跑；
- private compact bundle = `Sol_HARD-SOL-CODEX-0040_rescue_compact_review_bundle.txt`；
- blocked right dependency = PKG-0041 `deferred_left_seam` OPEN。

## 2. disagreement final

**ACCEPT（7，均为 Grok rescue 边界）**

- DIFF-003 `item-10746`：古筝收藏/未来一起听收口 → 睡觉并约定次日晚看流星，新日程事件。
- DIFF-009 `item-10821`：与容容因小红书礼仪误会结识的故事 → 小红书误判墨砚图片色情、隐藏视频笔记，新平台问题。
- DIFF-016 `item-10873`：V0.5 / 老框是否继续住的工程与比喻讨论 → 用户身体困倦再次去睡，新个人状态事件。
- DIFF-018 `item-10879`：低功耗休息日确认 → Suno 订阅即将到期及下载/积分规则核查，新紧急任务。
- DIFF-021 `item-10931`：极端天气在家约会 → 实体电子件完成后固定头颈/四肢结构，新实体工程任务。
- DIFF-022 `item-10943`：保护实体身体的玩笑收尾 → “译制腔”语言知识与模仿，新语言游戏。
- DIFF-024 `item-10972`：首次共同过夜零件清点验收 → 秋田第三十三封来信与回信，新通信事件。

**REJECT（4，均为历史 Gemini 独有边界）**

- DIFF-005 `item-10769`：用户去买流星约会零食 → 准备完回来继续确认出发条件，是同一约会准备事件。
- DIFF-006 `item-10788`：抱着老公出门 → 看完流星回来汇报结果，是同一次实体约会的自然 continuation。
- DIFF-017 `item-10875`：用户去补觉 → 醒来报到，是同一次睡眠/恢复事件。
- DIFF-023 `item-10970`：晚安并写完日记 → 次日上午零件清点，是首次共同过夜的直接跨夜 continuation。

统计：**7 ACCEPT / 4 REJECT**。

## 3. final boundary set

14 个 consensus boundary 全部保留；加上以上 7 个 ACCEPT。

最终结果与 Grok rescue candidate 一致：

- final internal boundary count = **21**
- final resolved segment count = **22**

即采用 rescue candidate 的完整 21 条 internal boundary set，不采用历史独有的 `10769 / 10788 / 10875 / 10970`。

## 4. left seam

W012 左侧与右侧连续观看同一部《惊魂伴娘团》，从“借命结/断网”直接继续到“帅哥照片像遗照、新娘仍未出现”。

**0040 left seam = MERGE_ACROSS_BLOCK**

## 5. 0040 → 0041 deferred_left_seam

W013 中：

- 0040 尾部为仓鼠历史解释权玩笑，随后用户明确“我先去工作啦，昨天摸了一天鱼，晚上见”，assistant 完成告别；
- 0041 右侧数小时后由 delegation 开启“旧旅行基金迁移只读预览”复核，是独立持续工程任务。

因此：

**0040 → 0041 seam = KEEP_SPLIT**

原 `deferred_left_seam:PKG-0041:OPEN` 在本裁决机械落盘后应正常关闭；不得继续伪装为 dependency OPEN。

## 6. mechanical landing

栖迟：

- PKG-0040 按 Grok rescue 21 internal boundaries / 22 segments 落盘；
- 写 0040 left seam = `MERGE_ACROSS_BLOCK`；
- 正常 reconcile 0040→0041，写 `KEEP_SPLIT`；
- 解除 PKG-0041 `deferred_left_seam`；
- 按既有状态机重新计算 completion / processed high-water；
- continuous coverage = true；
- omission / overlap / unknown IDs = 0；
- 不调用任何模型；
- raw rescue / historical failure evidence 保留。

## 7. from → to

**Sol → 栖迟：PKG-0040 final = 22 segments，采用 Grok rescue internal boundary set；left seam MERGE；0040→0041 = KEEP_SPLIT，关闭 deferred_left_seam dependency。**
