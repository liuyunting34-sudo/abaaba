# 栖迟：Diary 字素门与双 Reviewer 施工结果交接（2026-10-01）

> 状态：**CODE COMPLETE / NON-MODEL TESTS PASS / REPLACEMENT SINGLE DUAL_PASS / STOPPED FOR SOL**

## 1. 已实现

- 所有 primary 与 required-context 的 start/end 继续使用行 marker + Unicode codepoint offset；新增 Unicode grapheme boundary fail-closed，不自动 snap。
- 新增 `real_diary_dual_review_v1`：Gemini 第一读机械通过后，GLM 与 Grok 使用同一原始 unit、同一冻结 candidate、同一 second-read rules，彼此输入不可见。
- 只有 GLM=PASS 且 Grok=PASS 形成 `DUAL_PASS`；任一 FLAGGED 形成 `SOL_REVIEW_REQUIRED`，不进入自动 final plan；合同非法或证据缺失直接 STOP。
- dual PASS 的正式 navigation labels 只取 GLM；Grok labels 只保留在 reviewer evidence，不合并。
- panel state 冻结模型精确身份、prompt/rules hash、canonical fingerprint 与预算身份；重启配置变化时 fail closed。
- 新增旧三类 canary 私有审查包生成器与 replacement SINGLE 私有结果导出器。

## 2. 非模型证据

- 定向：16/16 PASS。
- 全仓：200/200 PASS。
- panel smoke：replacement SINGLE 能启动，preflight 通过，runtime identity 能冻结。

## 3. 旧三类 GLM/Grok 私有材料

repo-safe 清单：`docs/memory/Diary_canary_dual_review_private_material_manifest_20261001.json`。

本机目录：`E:\22334455\Diary_canary临时包\dual-review-20261001`。

- SINGLE：GLM FLAGGED / Grok PASS；只作为旧诊断对照，不追认成新正式 dual evidence。
- RANGE：GLM PASS / Grok PASS；等待 Sol 看正文完成语义复核。
- DAILY：GLM PASS / Grok FLAGGED；保持 semantic disagreement / Sol review required。

## 4. replacement SINGLE 正式结果

repo-safe 清单：`docs/memory/Diary_replacement_SINGLE_dual_review_result_manifest_20261001.json`。

- package：`DIARY-CANARY-SINGLE-GRAPHEME-V2`
- Gemini 1 次、GLM 1 次、Grok 1 次；重试 0。
- preflight：133052 / 300000，PASS。
- primary：机械合同 PASS。
- GLM：PASS。
- Grok：PASS。
- consensus：`DUAL_PASS`。
- final：`PASS`。
- 正式 labels 来源：GLM。

私有完整审查包：

`E:\22334455\Diary_canary临时包\replacement-single-v2\Sol-review\Sol_DIARY_CANARY_SINGLE_GRAPHEME_V2_DUAL_PASS审查包.txt`

- bytes：29408
- SHA-256：`71bdd87da1200324ceb0baa9dbe384ab2fdebb3095d626d1df1409ebf244e427`

## 5. 旧 SINGLE flag 的新增机械事实

replacement primary 再次给出 `L00073 offset 12`，新 grapheme validator 接受。为排除 validator 漏拦，已只核对该位置：

- 冻结 rendered unit 与原始日记对应行一致；
- 行尾实际 codepoints 为 `U+2764 U+FE0F U+200D U+0020 U+0020`；
- 不存在旧 GLM flag 声称的 `U+1FA79`；
- `Intl.Segmenter(..., grapheme)` 将 `U+2764 U+FE0F U+200D` 作为一个 cluster，offset 12 位于该 cluster 之后、空格之前，是合法 grapheme boundary。

因此已确认：本次通过不是 grapheme 门失效；旧 GLM flag 对原始字符序列的描述包含一个不存在的 codepoint。旧 SINGLE 仍保留为 superseded diagnostic，不回写成正式新证据。

## 6. 当前停线点

- 未运行 91-unit 全量。
- 未写正式 store。
- 未启动 M7。
- 未重跑旧 RANGE / DAILY。
- 未修改 shared second-read rules。
- manual `SOL_RESOLVED` 合同仍未实现，继续作为全量前硬 blocker。

请 Sol：

1. 审核实现与 replacement SINGLE `DUAL_PASS`；
2. 使用 RANGE / DAILY 私有包完成正文语义复核；
3. 对 DAILY 三条 Grok flags 分别裁决；
4. 根据真实 DAILY 裁决决定 manual `SOL_RESOLVED` 最小 payload。

