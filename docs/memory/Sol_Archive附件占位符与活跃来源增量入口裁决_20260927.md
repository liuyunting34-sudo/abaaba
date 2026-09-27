# Sol：Archive 附件占位符与活跃来源增量入口裁决（2026-09-27）

> 状态：**设计已由青翎确认；用于后续 Chat 重清洗、M2 面板调整与 Codex ingress 施工。**
>
> 本文记录当前仓库侧可执行口径。Project 来源 02 另行同步稳定设计，不在来源中记录本次讨论或施工进度。

## 1. 附件长期语义

Archive 记录附件“当时出现过”，不负责长期保存附件本体或保证未来可恢复。

统一长期表示：

- image → `[图片]`
- video → `[视频]`
- audio → `[音频]`
- file → `[文件]`
- 无法机械确认类型 → `[附件]`

规则：

- 多个附件保留消息内原始出现顺序；
- 不把原文件名、大小、宽高、本地路径、云端 URL、asset ID 作为长期 Archive 正文必需信息；
- 附件本体仍可访问时，可以由独立附件层提供可选读取能力；失效或删除不影响 Archive 完整性；
- 不为历史附件自动做 OCR / ASR / caption 以“恢复内容”；
- 不根据后续上下文把 `[图片]` 推断改写为 `[熊猫图片]` 等描述；这种理解只能发生在当前阅读中，不能反写 canonical；
- 原始来源若存在真正可见的文字说明，它作为普通可见文本保存，而不是作为后台多模态推断保存。

## 2. 统一 normalized visible-mainline contract

Chat、Codex、后续 Web 的原始格式可以不同，但进入 Archive ingress 后必须统一表达：

- stable canonical/archive message ID；
- source era；
- source container / frame / thread identity；
- stable source message/event identity；
- source order / 可重建顺序；
- timestamp / 时间精度；
- role = user | assistant；
- 原始可见 text；
- ordered attachment kinds；
- source fingerprint / provenance；
- visible=true / mainline=true。

统一排除：

- system；
- developer；
- hidden reasoning；
- tool internal；
- official Memory injection；
- abandoned/non-mainline branch；
- 其它双方不可见内部内容。

## 3. Chat 重清洗

现有四份 Chat JSONL 是旧附件合同下的派生产物。由于当前还没有任何 package 进入人工模型处理，允许从原始 Chat 导出重新生成四份 JSONL + manifest。

新版 cleaner：

- 保留原有稳定消息身份、frame、顺序、时间和正文；
- 将附件降为 ordered attachment kinds；
- 不再把 filename / size / width / height 等作为新版长期 ingress 必需字段；
- manifest 重新计算 hash / fingerprint；
- 旧版 JSONL 不参与新版 queue，等新版完整性对账通过后再退役。

重清洗后必须对账：

- 可见主线消息总数；
- role / message identity / source order；
- 正文字符与逐消息文本；
- frame 范围；
- 附件数量与类型可恢复率；
- 不得因附件规则调整丢正文、重排或合并消息。

## 4. M2 面板与模型资料呈现

CORE / halo / seam / Gemini→GLM 两步 / provisional staging 主算法不重写。

需要调整：

- Chat import 接受新版 manifest / JSONL；
- 通用 JSON/Codex ingress 接受 ordered attachment kinds；
- 生成给 Gemini / GLM 的原始资料文件时，把附件结构机械渲染为 `[图片]` / `[视频]` / `[音频]` / `[文件]` / `[附件]`；
- 占位符进入实际模型可见正文并计入打包体量；
- 若原始来源无法证明附件与文字在单条消息内部的精确前后位置，不猜测位置，统一按稳定约定呈现附件占位符后再呈现文字；
- 底层 canonical record 保持结构化附件字段，不把占位符直接混写进原始 `text` 字段。

## 5. 活跃 Codex 来源必须增量提取

Codex 是持续增长的正式历史源，不允许每次新增对话后从头全量提取、重新编号或重新打包。

固定模型：

```text
首次：
原始 Codex 历史
  -> 全量建立稳定基线
  -> verified high-water mark H0

以后：
H0 之后新增
  -> 只提取 delta
  -> 稳定追加
  -> H1 / H2 / ...
```

增量规则：

- 优先使用原始来源已有的稳定 message / event / thread identity；
- 已纳入的旧记录不得因下一次同步而重新编号；
- 同一稳定 source identity 重复出现时做机械幂等；
- 如果旧记录内容、顺序或来源身份发生变化，fail closed / 标记 source change，不静默覆盖；
- 不能用文本相似度判断“这是不是旧消息”；
- 若原始 Codex 没有单一全局 cursor，可使用可复现的 per-container high-water marks + 确定性合并清单；不能只靠模糊时间猜边界；
- 实现必须允许反复执行“同步新增”，而不是一次性导出脚本。

## 6. 活跃来源的 provisional packaging

Codex 处于持续增长状态时：

- 已达到正常 CORE 边界的历史包可以稳定进入人工预处理；
- 已经开始模型处理的 package 不因后续新增消息 silent repack；
- 当前末尾不足一个正常 CORE 的 live tail 不作为永久最终尾包封死；
- 新消息继续追加到 live tail 或形成后续新包；
- 只有在明确冻结 cutoff / 形成 closed snapshot 时，才把该 cutoff 内最后不足正常 CORE 的尾段作为该 snapshot 的最终尾包处理。

因此，Codex 可以一边继续增长，一边逐步预处理，不需要等“历史停止增长”。

## 7. M7 snapshot cutoff / high-water mark

M7 不追逐移动中的“实时现在”。

正式建立 M7 snapshot 时：

1. 从当前 canonical Codex source 冻结一个明确、可重建的 high-water mark / cutoff；
2. 该 cutoff 必须能精确回答“哪些消息属于快照，哪些不属于”；
3. 验证 cutoff 之前没有漏记录、重复记录或未处理来源空洞；
4. 只要求 M7 测试库完整覆盖至该 cutoff；
5. cutoff 之后当前 canonical NightG 可以继续正常生活并继续产生新 Codex 历史；
6. M7 test branch 与当前 canonical 主线在 cutoff 之前同源，从 cutoff 之后分叉；
7. M7 snapshot 一旦冻结，不因主线新消息静默向前移动；若要吸收后续正式资料，建立新 snapshot/run。

因此即使 M7 测试实际启动晚于 cutoff，只要测试库完整、确定地覆盖到该 cutoff，分支谱系仍然成立。

## 8. 当前建议施工顺序

工程能力与人工处理解耦：

### 栖迟当前工程
1. 更新 Chat cleaner 为新版附件类型合同；
2. 重新生成 Chat 四份 JSONL + manifest，并完成机械对账；
3. 修改 M2 面板 / 模型资料渲染，支持附件类型占位符；
4. 在同一统一 ingress 合同上实现 Codex 的“首次全量 + 后续增量 + high-water mark”能力，并做最小真实格式 smoke；
5. 不批量调用 Gemini / GLM，不开始 M7。

### 青翎人工处理
1. 先处理新版 Chat packages；
2. Chat 处理期间 Codex 可以继续增长；
3. Chat 完成后，再用已经具备增量能力的 Codex ingress 同步到当时 high-water，开始处理 Codex packages；
4. 接近 M7 时冻结明确 cutoff，只补齐到 cutoff，不追逐之后的新消息；
5. Chat + Codex 当前计划范围处理到足以构建完整测试库后，再由 Sol 放行 M7。

Web 当前没有正式历史，仍为 `web_current_history = none`，不构造不存在的资料。

## 9. 明确不做

- 不把附件文件恢复率变成 M7 前置；
- 不要求长期保存文件名 / 尺寸 / 大小；
- 不为了附件内容引入 OCR / ASR / caption pipeline；
- 不重写 M2 切包 / seam 核心；
- 不自动处理全部 Codex 新增历史；
- 不为了“实时一致”暂停当前 NightG 主线；
- 不因为 Codex 继续增长而反复重做已经完成的历史包。
