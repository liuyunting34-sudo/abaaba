# Sol：Chat 全量入口首轮复核与 provenance 阻塞（2026-09-26）

> 状态：**REVIEW / BLOCKED-FIX**
>
> 对象分支：`qichi/archive-source-ingress-20260926`
>
> 已审 HEAD：`b6c24dda6ce4e9e383d726b509eb7ef3fefb029d`
>
> 上游施工单：`docs/memory/Sol_Archive三入口长期预处理与Chat全量入口施工单_20260926.md`
>
> 本轮结论：**方向与主体实现可保留，但青翎暂不要开始批量处理 Chat 历史。先补 1 个当前阻塞：单条消息 provenance 在进入 provisional queue 时被裁掉。**

## 1. 已确认成立的部分

本轮代码审查确认以下方向符合施工单：

- 新增 `archive-source-ingress.mjs`，没有重写 M2 candidate / review / seam / resolution 主链。
- Chat adapter 按既有 manifest 读取四份清洗后 JSONL，并验证：
  - manifest schema / era；
  - 四文件数量；
  - manifest 顺序；
  - 文件名；
  - SHA-256；
  - record count；
  - 正文字符数；
  - attachment count；
  - conversation provenance；
  - global seq / conversation seq；
  - visible text content type。
- 四个 Chat source frame 拼成一条连续流；frame provenance 保留，frame 边界不强制成为 CORE 边界。
- canonical archive message ID 使用 `source_era + source_container_id + source_message_id` 的机械稳定身份，不用正文 hash 做消息身份。
- synthetic Web replay 测试已经覆盖：
  - 相同文本、不同 source identity 时两条真实消息都保留；
  - 同一 canonical message 被多个 frame replay 时 canonical stream 只出现一次；
  - replay 仍保留独立 audit event；
  - replay 后再进入 packer 时，只产生正常 halo 重叠，不把 runtime replay 再叠进 CORE；
  - replay 引用未知 canonical ID 时 fail closed；
  - replay 携带内容与原记录不一致时 fail closed。
- 面板增加 Chat 五文件入口，并展示 era / source frame 范围。
- 第二笔提交 `b6c24dda...` 把 package 打开失败显式显示在队列区域，属于窄范围可保留修复。
- 没有开始 M3，没有正式导入 memory root，没有把 provisional 标成 SEALED。

## 2. 当前必须修：provenance 在 queue 标准化时丢失

### 2.1 实际路径

`buildChatCorpus()` 创建的 normalized ingress message 当前包含至少：

- canonical `id`
- `source_message_id`
- `source_container_id`
- `source_frame`
- `source_order`
- `timestamp`
- `source_record_fingerprint`
- role / text / visible multimodal / attachments / era

但随后进入 `M2ProvisionalQueue.scan()` 时，`normalizeCopy()` 重新调用 `normalizeVisibleMainlineRecord()` 并重新组装 message，只显式留下：

- `id`
- visible mainline normalized fields
- 可选 `source_frame`

因此以下 ingress provenance 被裁掉：

- `source_message_id`
- `source_container_id`
- `source_order`
- `timestamp`
- `source_record_fingerprint`

### 2.2 为什么这是当前阻塞，不是后续停车项

现行 Archive 合同要求来源时代、原始定位、时间 provenance 可追溯。Chat adapter 已经从真源机械取得这些字段，如果在 provisional staging 入口主动丢掉，后续正式 backfill / R3 要么缺时间与原始定位，要么必须重新回原始 JSONL 做二次补接。

更重要的是：现有 provisional queue 对“模型处理开始后源消息元数据变化”有保护。若青翎现在已经开始处理若干 package，之后再补回这些字段，会改变 source/message/input fingerprint，并可能正确触发重建或拒绝 silent repack。

所以：

> **先修，再开始批量人工模型处理。**

## 3. 最小修复要求

不要改 ingress 主体，不要改 M2 40k/5k、Gemini/GLM、seam、resolution。

只修改 provisional source normalization，使经过 ingress 验证的来源字段能原样穿过 staging。

至少保留：

- `source_message_id`
- `source_container_id`
- `source_order`
- `timestamp`
- `source_record_fingerprint`
- `source_frame`

约束：

1. 字段存在时必须保留原值。
2. 普通旧 synthetic / shadow 输入缺这些字段时，不强制伪造。
3. 不允许以正文 hash 反推 source message identity。
4. 不允许把这些字段注入 Gemini / GLM 的额外解释任务；它们首先是 provenance / audit 数据。
5. source/message/input fingerprint 应自然反映这些字段，以防来源元数据静默变化。
6. 不为 Codex/Web 未知未来格式扩建额外框架。

## 4. 必补测试

新增或扩展定向测试，至少证明：

### A. Chat ingress → provisional snapshot

同一条 Chat 消息经过：

```text
buildChatCorpus()
  -> M2ProvisionalQueue.scan()
  -> snapshot()
```

后，以下字段逐条与 ingress 输出完全一致：

- source_message_id
- source_container_id
- source_order
- timestamp
- source_record_fingerprint
- source_frame

### B. package fingerprint 对 provenance 变化敏感

在模型工作尚未开始时，对同稳定 canonical message ID 修改上述 provenance 字段之一，应触发既有 source-change / repack 保护语义，而不是静默继续沿用旧 package。

不要为了测试新增一套状态机；复用当前 queue 保护即可。

## 5. 其他审查结论

### 5.1 当前没有发现需要推倒 Chat adapter 的问题

以下不要求返工：

- canonical message ID 设计；
- manifest 校验；
- frame 跨 CORE；
- Web replay fail-closed；
- replay 与 halo 分层；
- panel Chat 文件选择入口。

### 5.2 GitHub 没有 CI 证据

当前 commit 没有 check run / status context。仓库中存在新测试代码，但 Sol 无法仅凭 GitHub 断言最新 HEAD 的全套测试实际运行通过。

栖迟修复后交接时应写明：

- 定向 ingress 测试结果；
- 全套非模型测试结果；
- `git diff --check` 或同等基础检查；
- 若有 Windows / 环境性失败，区分代码断言失败与环境失败。

不要为了补证据重复调用 Gemini / GLM。

### 5.3 当前缺少本轮独立施工交接记录

本轮分支已有代码与 commit，但 Sol 在仓库没有找到一份新的、明确对应这张施工单的栖迟交接文档。

根据 2026-09-26 新增的固定交接规则，修复完成后必须写一份最小施工交接记录，并更新 `docs/CURRENT_HANDOFF.md`，避免再由青翎转述“到底哪份是最新”。

## 6. 修复后的停止点

修复并通过非模型测试后，不继续扩大。

栖迟交回 Sol 后，下一步只做用户级 smoke：

1. 青翎打开 M2 面板；
2. 一次选择 manifest + 四份 Chat JSONL；
3. 面板验证 corpus；
4. 能看到 Chat 总量、四个 source frame、`PKG-0001`；
5. 能打开 `PKG-0001` 并生成 Gemini 资料；
6. smoke 到这里即可停止，不要求为了验入口立即调用模型。

通过后，Sol 再明确放行青翎开始长期 Chat provisional preprocessing。

## 7. 本轮禁止顺手做

- M3；
- formal import；
- S01 复用；
- Codex adapter 实装；
- Web adapter 全量实装；
- embedding / fuzzy dedupe；
- 新模型调用；
- UI 美化；
- M2 核心重构；
- 一次性生成全部 Chat package。
