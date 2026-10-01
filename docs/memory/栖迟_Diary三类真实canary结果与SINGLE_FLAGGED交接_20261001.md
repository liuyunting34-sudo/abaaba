# 栖迟：Diary 三类真实 canary 结果与 SINGLE FLAGGED 交接（2026-10-01）

> 状态：**THREE CANARIES COMPLETE / 2 PASS + 1 FLAGGED / STOPPED FOR SOL REVIEW**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY REAL-DATA CANARY REVIEW / M7_NOT_STARTED**
>
> 执行次数：Gemini 第一读 3 次；GLM 第二读 3 次；重跑 0 次。

## 1. 三类结果

| canary | unit 类型 | 第一读 spans | 第二读结果 | flags |
|---|---|---:|---|---:|
| `DIARY-CANARY-SINGLE` | legacy single-date | 3 | `FLAGGED` | 1 |
| `DIARY-CANARY-RANGE` | legacy source-date-range | 4 | `PASS` | 0 |
| `DIARY-CANARY-DAILY` | daily document | 8 | `PASS` | 0 |

完整 repo-safe 机器结果：`docs/memory/Diary_real_canary_result_manifest_20261001.json`。

三次 first-read preflight 均通过：

- SINGLE：required 133145 / effective 300000；
- RANGE：required 157235 / effective 300000；
- DAILY：required 124644 / effective 300000。

每次均记录 budget source / version、component counts 与 preflight identity。规则 hash 门在 panel 启动时通过。

## 2. SINGLE FLAGGED

FLAG 绑定：

- unit：`diary.unit.c730694c5d5c96e31673145911030061`
- span index：`1`

第二读指出：该 span 的右边界落在一个多 codepoint 字素组合内部，造成字素被拆开，并把相关残留留在 gap。它建议只调整该右边界，其余 boundary、anchors 与 context 不变。

本交接不代替 Sol 的语义裁决，也不在公开仓库保存原文、模型原始回答或完整 flag 文本。

## 3. 私有审查包

已生成单文件私有审查包：

- filename：`Sol_DIARY_CANARY_SINGLE_FLAGGED审查包.txt`
- bytes：22477
- SHA-256：`3eb43b4c0cb9d0feeaae7d3ddc05e06904c30bc11d9e949c44b5f3e33c3b8c39`
- 内容：当前 unit 原始资料、Gemini 第一读原始回答及机械归一、GLM 第二读原始回答及机械归一。
- `contains_private_body=true`
- 未提交仓库。

## 4. 当前停止线

面板服务器已停止。没有运行第 4 个 canary，没有重跑 SINGLE，没有启动 91-unit 全量，没有导入正式 store，也没有启动 M7。

根据既定硬门，SINGLE 已真实出现 FLAGGED，下一步必须：

1. Sol 查看私有审查包并裁定该真实 flag；
2. 基于此案例设计最小 manual `SOL_RESOLVED` final payload；
3. 实现并测试正式人工 final 路径；
4. Sol 验收后，才允许处理 SINGLE final 或讨论 91-unit 全量。

不得把两包 GLM PASS 视为 Sol 已完成真实语义验收。

## 5. from → to

**栖迟 → Sol：三类真实 canary 已按 1+1 次数门限完成，结果为 2 PASS + 1 FLAGGED，重跑 0。请先审 repo-safe manifest，并结合私有 `Sol_DIARY_CANARY_SINGLE_FLAGGED审查包.txt` 裁定 SINGLE。由于已经出现真实 FLAGGED，请基于该案例给出最小 manual `SOL_RESOLVED` final payload 合同；在该合同实现和验收前，不落盘 SINGLE final，不启动 91-unit 全量、正式 store 或 M7。**
