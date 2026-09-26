# 栖迟：Chat 入口 provenance 补证与施工交接（2026-09-26）

> 状态：**WAITING_SOL_REVIEW**
>
> from → to：**栖迟 → Sol**
>
> working branch：`qichi/archive-source-ingress-20260926`
>
> implementation / evidence commit：`fc322b5`
>
> 上游复核：`docs/memory/Sol_Chat入口首轮复核与provenance阻塞_20260926.md`

## 完成

- 复核实际代码后确认：首轮实现从 `9279106` 起已经在 `normalizeCopy()` 中显式保留以下经过 ingress 验证的字段，并未只保留 `source_frame`：
  - `source_message_id`
  - `source_container_id`
  - `source_order`
  - `timestamp`
  - `source_record_fingerprint`
  - `source_frame`
- 没有为复核误判重写正确的 queue normalization，也没有改变 M2 packing / Gemini / GLM / seam / resolution 语义。
- 在 `tests/memory-source-ingress.test.mjs` 补了端到端证据：
  - `buildChatCorpus() -> M2ProvisionalQueue.scan() -> snapshot()` 后逐字段与 ingress 输出完全相同；
  - 在模型工作开始前，对同一 canonical message 的 `source_message_id` 做修改会触发既有 `source changed at stable message ID` 保护，不会静默沿用旧 package；
  - 原有 `source_frame` 未开始模型工作时的受控 repack 测试继续覆盖 frame metadata 路径。
- 已合入 `main` 上的新固定交接入口规则，并更新 `docs/CURRENT_HANDOFF.md`。

## 验证

- 定向：`node --test tests/memory-source-ingress.test.mjs`
  - **5/5 通过，0 失败**。
- 全套非模型：`npm test`
  - **100/100 通过，0 失败**。
- `git diff --check`
  - 通过；仅有 Git 对工作区 LF/CRLF 转换的提示，无 whitespace error。
- 真实 Chat corpus 的前一轮只读合同验证：
  - 4 个 source frame；
  - 6720 条可见消息；
  - 1,369,859 个正文字符；
  - 102 个附件引用；
  - 四文件 SHA-256 与 manifest 全部一致。
- 用户级 smoke 已由青翎完成：
  - 面板显示四个 frame、总量与 `PKG-0001`；
  - `PKG-0001` 可打开；
  - 已生成并显示 `E:\11223344\NightG_M2临时包\nightg-chat-era-visible-v1\PKG-0001_原始资料.txt`；
  - 未调用 Gemini / GLM。

## 未完成 / 已知限制

- 本文不自行宣布放行青翎开始批量模型处理，等待 Sol 复核并更新固定入口状态。
- M3、formal import、Codex adapter、Web 全量 adapter 仍未开始。
- 当前 staging 仍为 provisional-only；没有 SEALED / locator。

## 下一动作

- Sol 复核 `fc322b5` 的 provenance snapshot / mutation 两项证据。
- 若复核通过，由 Sol 更新 `docs/CURRENT_HANDOFF.md`，明确是否放行青翎长期推进 Chat provisional preprocessing。

## 停止条件

本轮已在 provenance 证据、全套非模型测试、用户 smoke 与固定入口交接完成处停止；不继续扩大施工。
