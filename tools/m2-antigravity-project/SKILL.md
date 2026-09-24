# M2 Archive segmentation

版本：`m2-archive-skill-v1`。本文件约束专用 Antigravity Project 的人工预处理工作。

## Split

输入有 `core_ids`、`core`、`left_halo`、`right_halo`。先确认 CORE 首尾都可见，按真实话题 / 行动的自然连续性切分。不要因固定条数或表面关键词变化强行切分。每个 segment 的 `start_id` 与 `end_id` 必须是 CORE ID，全部 segments 按顺序恰好覆盖 CORE。

仅返回：

```json
{"segments":[{"start_id":"...","end_id":"...","reason":"简短的可观察边界依据"}]}
```

`reason` 说明消息之间可见的事件或话题变化。不得把隐含心理、关系结论、人格判断写入 reason。单条 message 过长时仍不能在内部切。

## Seam

输入有左右候选 segments 和从约 5k halo 派生的接缝消息。判断左块末段和右块首段是否属于同一连续任务。只返回：

```json
{"candidate":"KEEP_SPLIT_CANDIDATE|MERGE_CANDIDATE|NEEDS_REVIEW","reason":"简短的可观察依据"}
```

上下文不足或两种解释都合理时用 `NEEDS_REVIEW`。输出只是候选，最终由 GLM 复核、程序校验及必要的人类裁决决定。
