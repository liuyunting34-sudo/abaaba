# Sol：CODEX PKG-0031 单次 Grok 救援放行（2026-10-01）

> 状态：**RELEASED / ONE-SHOT GROK RESCUE**
>
> M7：**NOT RELEASED**

## 1. 为什么允许再跑一次

PKG-0031 的 Claude rescue 不是因为语义结果已被证明不可救，而是因为 3 条 boundary 违反 complete user→assistant exchange 机械合同，导致整个 rescue candidate 不可采用。

同时，本轮 Grok 已处理 6 个 hard cases，6/6 通过 complete-exchange 机械检查并形成 usable candidate。

因此，0031 允许一次异质 provider 的独立救援，有实际信息增量，不视为重复同模型抽卡。

## 2. 固定规则

- 仅 PKG-0031；
- Grok 只跑一次；
- 独立上下文；
- 第一遍不提供 Claude / Gemini / GLM 旧边界与裁决；
- 使用与其余 Grok rescue 相同的 canonical full body + stable IDs + AGENTS / Skill + 严格输出合同；
- 结果先做 ID / 顺序 / coverage / complete-exchange / duplicate / segment-count 机械检查；
- 若 PASS，生成新的 0031 compact disagreement review bundle，Claude 失败结果保留为 superseded evidence；
- 若 FAIL / REFUSED / whole-package uncertain，则停止所有模型，0031 正式进入 Sol full-manual；
- 不允许第三次 rescue；
- 不换 DeepSeek / 豆包；
- 不重跑 Gemini / GLM；
- 不修改长期规则。

## 3. 并行关系

Sol 不等待 0031。

青翎已将其余 8 份 private compact review bundle 上传到 Sol 可读文件面，Sol 可立即按既定顺序开始逐包 final。

0031 Grok 结果完成后再插入最终队列；若形成 compact bundle，则按 compact review；否则维持 full-manual。

## 4. from → to

**Sol → 栖迟：仅对 Codex PKG-0031 做一次 Grok independent rescue；其余包不再调用模型。Sol 同时开始终审已收到的 8 份 private bundle。**
