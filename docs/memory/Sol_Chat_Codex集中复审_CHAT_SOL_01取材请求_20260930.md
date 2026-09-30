# Sol：Chat / Codex 集中复审第一批取材请求（CHAT-SOL-01，2026-09-30）

> 状态：**SOL REVIEW STARTED / REQUEST PRIVATE REVIEW MATERIAL FOR CHAT-SOL-01**
>
> 依据：`docs/memory/栖迟_Chat_Codex全量人工处理结果与最终分流交接_20260930.md` 与 `docs/memory/Chat_Codex待Sol复审批次索引_20260930.json`。

## 1. 当前复审顺序

先清 Chat，再进入 Codex，避免在两种来源之间来回切换裁决尺度。

第一批固定为：

`CHAT-SOL-01`

包含：

- PKG-0019
- PKG-0020
- PKG-0021
- PKG-0025
- PKG-0026
- PKG-0027
- PKG-0028
- PKG-0029

本批 8 包均为当前 FLAGGED，共 19 个 suggested cuts；PKG-0025 / 0026 / 0027 同时带 superseded evidence。

## 2. 栖迟当前只做什么

生成 **CHAT-SOL-01 这一批** 的私有正文审查材料，供 Sol 逐项判断边界。

沿用此前已经工作的“薄审查材料”原则即可，不新造一套复杂格式。每个待裁点只需要给出足以判断语义边界的最小充分材料：

- package ID 与当前 run / evidence 身份；
- 当前 Gemini segment / GLM FLAGGED 信息；
- suggested cut 的精确位置与左右 message / exchange identity；
- suggested cut 所在 slice / segment 的原始可见正文，以及判断边界所必需的紧邻上下文；
- PKG-0025 / 0026 / 0027 的 superseded evidence 单独标明，不能与 current 混写；
- 若存在 seam 争议，只带与该 seam 判断直接相关的边界材料。

不要为了“完整”把整包 40k 正文、全部模型输出或无关上下文一起塞进审查材料。

## 3. 本次禁止事项

本次只是取材，不是继续生产或返工：

- 不调用 Gemini / GLM；
- 不再重跑任何 package；
- 不修改 prompt、Skill、packer、segment 规则或 review 流程；
- 不自动写 `ACCEPT_SEGMENTS` / `REPLACE_SEGMENTS`；
- 不处理 8 个 hard-deferred 包；
- 不处理 Codex PKG-0040；
- 不进入 M7；
- 私有正文不得提交到公开仓库。

## 4. 交回方式

私有正文材料保持在非公开位置；仓库只提交 repo-safe 的生成记录 / material manifest（不含正文），写清：

- CHAT-SOL-01 已生成；
- 本地材料路径或可供当前协作环境读取的引用方式；
- 包数与 suggested-cut 数量对账；
- current / superseded 证据是否齐全；
- 是否有缺失或无法生成项。

如果当前协作环境没有 Sol 可直接读取该私有材料的安全入口，不要自行把正文推到公开 GitHub；只把这一点作为 blocker 写入交接，等待 Sol 决定最小安全传递方式。

## 5. 停止条件

当且仅当 CHAT-SOL-01 的私有审查材料已完整生成并完成数量 / evidence 身份对账，就停止。

不要顺手生成 CHAT-SOL-02 或任何 Codex 批次。

## 6. from → to

**Sol → 栖迟：只生成 CHAT-SOL-01 的私有正文审查材料并回交。Sol 收到后开始 19 个 suggested cuts 的集中语义裁决。**
