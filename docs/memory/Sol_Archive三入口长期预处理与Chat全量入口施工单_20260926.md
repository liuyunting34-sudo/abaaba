# Sol：Archive 三入口长期预处理与 Chat 全量入口施工单（2026-09-26）

> 状态：**正式施工单**
>
> 当前只授权把 **Chat 时代四份已清洗 JSONL** 接入现有 M2 provisional 预处理面板，并把 Chat / Codex / Web 三种长期来源的统一入口合同钉死。
>
> **不授权 M3，不正式导入 memory data root，不生成正式 SEALED / locator。**
>
> 上游基线：
>
> - Project 来源 `02_记忆系统_现行方案.md`
> - `docs/memory/Sol_M2最终关账与M3开工前锁定_20260926.md`
> - `docs/memory/Sol_M2人工预处理线与真实历史副本canary_20260924.md`
> - 现有 `M2ProvisionalQueue`、40k CORE + 5k halo、manual-two-step-v1、provisional staging
> - Chat 时代既有 manifest 与四份已清洗 JSONL
>
> 本单解决的是“**原始可见历史怎样长期进入预处理线**”，不是重新设计 M2。

---

## 1. 为什么现在做

青翎需要从现在开始，边继续记忆系统阶段施工，边长期人工处理数百万字历史。

现有 M2 面板已经能：

- 按完整 message 做约 40k CORE；
- 带左右约 5k halo；
- 维护 package queue；
- 接 Gemini / GLM 人工结果；
- 做机械校验、seam、resolution；
- 落 provisional staging。

当前缺口只是：**没有一个稳定、长期的正式来源入口，把真实 Chat / Codex / Web 的可见主线整理成面板可直接消费的连续源。**

本轮先让 Chat 真正可用，同时避免未来为 Codex / Web 推倒重写。

---

## 2. 总原则：先规范“发生过什么”，再做 40k + halo

Archive 只保存青翎与 NightG **真正发生过一次的可见主线消息**。

必须严格区分两种“重叠”：

### 2.1 来源层重放 / replay

未来 Web 为了无感换框，会把旧框末尾若干轮重新注入新框当前上下文。

这些旧消息：

- 对新框的模型来说可以表现为普通历史消息；
- 但在 Archive 真源层 **不是新发生了一次**；
- 不得再次成为新的 canonical message；
- 不得因为重复注入而进入切分队列第二次、第三次。

这类重复必须在 **进入 Archive / 预处理源之前** 根据稳定来源身份排除。

### 2.2 打包层 halo

40k CORE 左右约 5k halo 是 M2 为边界判断故意制造的机械重叠。

它：

- 必须保留；
- 不属于来源重复；
- halo message 不得进入该包正式 CORE slice；
- 相邻 package 可以重复携带同一 canonical message 作为 halo。

因此处理顺序固定为：

```text
原始入口
  -> 识别真正新发生的可见主线消息
  -> 排除 context replay / transport replay
  -> 得到无来源重复的 canonical visible stream
  -> 再做 40k CORE + 5k halo
```

**禁止反过来先装包再靠文本去重。**

---

## 3. 统一入口合同：三种来源共用，适配器分开

新增一个很薄的 Archive source ingress 层。

目标不是把三种原始格式强行做成一样，而是让三个 adapter 最终输出同一种“可交给 provisional queue 的可见消息流”。

至少保留：

- 稳定 canonical / archive message ID；
- 原始 source message ID（若来源提供）；
- `source_era = chat | codex | web`；
- source frame / conversation / thread 身份；
- timestamp / time provenance；
- role；
- 原始可见正文；
- visible multimodal text；
- attachment refs 与客观元数据；
- mainline / visible 资格；
- 原始来源指纹；
- source order。

### 3.1 稳定身份规则

**不得用正文文本作为去重主键。**

两条完全相同的“哈哈哈哈”如果是两次真实发送、拥有不同原始消息身份，就必须保留两条。

只有满足以下条件时才视为 replay：

- 来源本身明确标记为 replay / injected context；或
- replay 事件明确引用既有 canonical/source message ID。

若未来某种来源只有“看起来一样的文本”，却没有可证明的来源身份：

> **fail closed / 标记待处理，不做相似度去重。**

不能为了干净而误删真实历史。

### 3.2 ID 生成

优先复用来源中已经存在的稳定 archive/canonical ID。

若某来源只有稳定 source message ID，则允许由 adapter 机械派生 canonical ID，但必须：

- 确定性；
- 可重建；
- 绑定 source era + source container/frame + source message ID；
- 一旦任何 package 开始模型处理，不得重新编号。

不得使用文本 hash 代替消息身份。

---

## 4. Chat adapter：本轮真正施工范围

### 4.1 输入

当前 Chat 时代已存在四份清洗后的 JSONL：

1. `01_闲聊03.jsonl`
2. `02_大熊猫-001.jsonl`
3. `03_大熊猫-002.jsonl`
4. `04_土匪熊-001.jsonl`

顺序来自既有 manifest：

```text
闲聊03
  -> 大熊猫-001
  -> 大熊猫-002
  -> 土匪熊-001
```

manifest 已记录这四份输出文件的 SHA-256。

本轮不要重新从 47 MB `conversations.json` 清洗，也不要重新解释废弃 branch。

### 4.2 面板入口

在现有 M2 预处理面板增加一个普通用户可操作的 Chat 导入入口。

青翎的期望操作：

1. 双击现有面板入口；
2. 选择 manifest + 四份 JSONL，或一次选择对应目录中的五个文件；
3. 面板自动识别四份文件与顺序；
4. 计算并校验 hash；
5. 显示：
   - 识别到的四个 source frame；
   - 总消息数；
   - 总正文字符数；
   - 每个 frame 首尾消息身份；
   - 输入指纹；
6. 校验通过后点击“建立 Chat 预处理源 / 扫描”；
7. 面板释放少量下一批 package；
8. 后续继续沿现有 Gemini / GLM 人工流程处理。

不要求青翎：

- 运行命令行；
- 手工合并 JSONL；
- 手工生成 M000xxx；
- 自己找 40k 截止点；
- 自己补 halo；
- 编辑 manifest；
- 自己记上次做到哪里。

### 4.3 Chat 四框拼接语义

四个 JSONL 在预处理源中按 manifest 顺序拼接为一条 Chat-era 连续生活线。

但：

- 每条消息继续保留原 conversation / source frame；
- 换框边界只记录 provenance；
- **换框本身不得强制成为语义切口**；
- 40k CORE 可以跨 `闲聊03 -> 大熊猫-001` 等 frame 边界；
- Gemini / GLM 根据内容而不是 frame 名决定语义边界。

### 4.4 已知 manifest 验证

若用户选择的 manifest 与四份 JSONL 属于当前已知 Chat corpus，应校验：

- 四份文件齐全；
- 文件名 / manifest 条目对应；
- SHA-256 匹配；
- conversation order 匹配；
- stable message identity / source order 无重复、无倒序、无缺失；
- 清洗后的记录满足 visible mainline 入口规则。

如不匹配：

> 不自动“修好”，不猜用户选错哪份；显示明确错误并停止导入。

### 4.5 S01 的身份

旧 S01 / S02 / S03 继续只作为历史影子测试包。

- 不拿 S01 当全量 Chat 的开头；
- 不把 S01 已做结果塞进新 queue；
- 新 Chat queue 必须从四份正式 JSONL 的真实开头机械装包；
- 若未来某正式包范围碰巧与 S01 相同，也只在后续明确兼容复用门中判断，不在本轮偷复用。

---

## 5. Codex adapter：本轮只锁合同，不要求跑通

本轮 **不要求实现完整 Codex 导入器**。

但公共 ingress 接口不能写死成 Chat-only。

未来 Codex adapter 必须遵守：

- 只输出真正可见的 user / assistant 主线消息；
- system / developer / hidden reasoning / tool internal / official memory injection / non-mainline branch 不进入 Archive；
- 保留 Codex 自己的稳定 thread / message / event provenance；
- 真实发生的相同文本不能因文本重复被删；
- 如果以后来源中存在上下文 replay，按与 Web 相同的 stable-ID replay 规则排除；
- 不能直接把现有 app-server 的所有“canonicalEvents”当 memory Archive，因为其中包含工具、审批、错误等运行事件；Archive adapter 仍只认双方可见主线历史。

实现时复用公共 normalized contract，不另造第二套 package queue。

---

## 6. Web adapter：必须从设计上解决“重叠区 + 重叠区”

这是长期合同，**现在不要求实现 Web 全量导入**，但未来 Web 换框机制必须遵守。

### 6.1 无感换框的 runtime 行为

假设旧框末尾：

```text
A B C D
```

新框启动时为了连续性，把 `C D` 注入给 NightG，让新框感觉这两轮本来就在当前上下文里。

之后新框真实产生：

```text
E F
```

Archive 真源必须是：

```text
A B C D E F
```

而不是：

```text
A B C D C D E F
```

如果再下一次换框把 `D E F` 注入第三框，Archive 仍然只增加后续真正新发生的消息。

### 6.2 persistence 规则

无感注入可以在模型输入里重建成普通 role/message 形式，但持久层必须能区分：

- `original_visible_message`
- `context_replay`

推荐行为：

- 原消息第一次真实发生时获得稳定 canonical ID；
- 后续换框注入只保存 `context_replay` 事件，引用原 canonical IDs；
- replay 不再生成新的 canonical message ID；
- runtime 需要拼上下文时，可按这些 ID 读取原文重建；
- archive ingress 明确忽略 replay 事件。

现有 `src/history-builder.mjs` 已有“`kind === "context_replay"` 不进入 canonicalEvents”的雏形，可继续沿这个方向，但 memory Archive 不能直接照搬其中工具 / 审批等事件分类。

### 6.3 replay 完整性

如果 replay 事件同时携带文本副本：

- 必须能追溯到原 canonical ID；
- 可校验 replay 文本 / 内容指纹与原记录一致；
- 不一致时显式报错；
- 不允许把被改写的 replay 当成新历史或静默覆盖原文。

### 6.4 禁止相似度去重

禁止：

- 文本完全相同就删；
- 前后 N 轮相似就猜是 replay；
- 用 embedding / fuzzy match 判定是否重复；
- 用时间接近作为唯一 replay 依据。

原因：真实聊天里完全可能重复说同一句话。

### 6.5 与 5k halo 的关系

Web replay 去重发生在 canonical stream 形成之前。

只有完成 replay 排除后的唯一 canonical stream，才进入 40k + halo 打包。

因此未来即使 Web 每次换框都回放 10 轮、20 轮，M2 halo 仍只针对**唯一 canonical 历史**重新派生，不会把 runtime replay 再叠一遍。

---

## 7. 公共入口与现有 M2 queue 的边界

本轮优先增加：

```text
source adapter
  -> normalized visible stream
  -> source validation / fingerprint
  -> existing M2ProvisionalQueue.scan()
  -> existing 40k + 5k packing
  -> existing manual-two-step workflow
```

不要重写：

- M2 candidate / review / seam / resolution；
- Gemini / GLM prompts；
- 40k / 5k 当前生产参数；
- provisional staging 语义；
- PASS 包人工审计出口；
- formal sealing 逻辑。

若发现为了接入 Chat 四文件必须重写上述 M2 核心合同：

> 停止施工并写 blocker，由 Sol 重新裁决。

---

## 8. package 与进度

继续沿用现有规则：

- 完整 message 边界；
- 约 40k CORE；
- 左右约 5k halo；
- 最多约 3 个在途包；
- 完成一个再释放后续；
- closed Chat corpus 可以最终释放尾部短包；
- package / source / input fingerprint 稳定；
- 已开始模型处理后不允许 silent re-pack。

建议 package UI 同时显示 source era / source frame 范围，例如：

```text
PKG-0007
era: chat
source frames: 大熊猫-001 -> 大熊猫-002
CORE: Mxxxxxx-Mxxxxxx
```

只用于 provenance，不暗示 frame 边界就是切口。

---

## 9. 验收测试

除既有 M2 测试外，新增 source ingress 测试至少覆盖：

### 9.1 Chat 真实结构

- 四文件顺序正确时合并成功；
- manifest hash 不匹配时拒绝；
- 少一个文件时拒绝；
- 文件顺序错误时不静默接受；
- source frame 保留；
- frame 边界可以落在同一个 CORE 内；
- 全部 source messages 在 CORE 覆盖中恰好一次；
- halo 只作为 package 边界上下文重复。

### 9.2 真重复 vs replay

构造 synthetic 输入：

1. 两条文本完全相同但拥有不同 original source IDs：
   - 两条都必须保留。

2. 同一 original message 被两个后续 Web frame replay：
   - canonical stream 只出现一次；
   - replay 事件仍可审计。

3. Web replay 区刚好又落入下一 package 的 halo：
   - 来源层 replay 已排除；
   - packer 只产生正常 halo 重叠；
   - 不出现“replay 重复 × halo 重复”的复合复制。

4. replay 引用不存在的 canonical ID：
   - 拒绝 / FLAG，不猜。

5. replay 携带内容与原 canonical 内容不一致：
   - 拒绝，不覆盖。

### 9.3 稳定性

- 重扫完全相同输入不重新编号；
- 已处理 package 前的源消息被修改 / 删除 / 重排时明确失败；
- 新增来源只能按既定增长语义追加，不能静默改旧历史；
- staging 仍保持 provisional-only。

---

## 10. 用户级 smoke

完成后由栖迟自己先用 synthetic fixtures 验证。

再让青翎只做一次最小人工 smoke：

1. 打开现有 M2 面板；
2. 选择 Chat manifest + 四份 JSONL；
3. 面板识别为 Chat-era corpus；
4. 青翎能看见总量、四个 frame、校验通过与 `PKG-0001`；
5. 打开 `PKG-0001` 能获得 Gemini 资料；
6. 不要求本轮真的把 `PKG-0001` 发给模型，确认“能够开始处理”即可作为入口施工停止证据。

若入口 smoke 通过，就停止本轮工程施工。

之后青翎可以按空闲时间自行长期推进 Chat provisional preprocessing。

---

## 11. 本轮明确不做

- 不实现 M3 locator / R1 / R3；
- 不把 Chat 处理结果写入正式 memory data root；
- 不把 provisional 结果标成 SEALED；
- 不重新清洗 `conversations.json`；
- 不重跑 S01；
- 不完整实现 Codex source adapter；
- 不完整实现 Web source adapter；
- 不做 embeddings / 文本相似去重；
- 不改 Gemini / GLM 模型职责；
- 不为了长期兼容提前造大型 ingestion framework；
- 不批量自动调用外部模型；
- 不一次性生成全部历史 package。

---

## 12. 交接要求

建议施工分支：

`qichi/archive-source-ingress-20260926`

完成后只交：

- 分支 / commit；
- 新增或修改文件；
- Chat adapter 如何读取四份 JSONL；
- 公共 normalized ingress contract；
- Web replay synthetic tests；
- 定向测试结果；
- 完整非模型测试结果；
- 用户 smoke 需要青翎执行的唯一动作；
- 是否发现必须重新讨论的 schema / M2 核心冲突。

如果遇到以下任一项，停止并写仓库，不顺手扩大：

- 四份 JSONL 实际 schema 与旧 manifest / 已知导出规则对不上；
- stable message identity 无法机械恢复；
- 需要修改 M2 核心切分 / seam / resolution 语义；
- Web replay 只能靠文本相似判断；
- Codex / Web 的未确定未来格式迫使当前 Chat 入口做大量猜测性框架。

---

## 13. 阶段关系

```text
M2  PASS / CLOSED
 │
 ├─ 长期 provisional 预处理线
 │    ├─ 本轮：Chat source ingress  ← 现在施工
 │    ├─ 后续：Codex source adapter
 │    └─ 后续：Web source adapter / context replay
 │
 └─ M3
      └─ 仍锁定，另行审议与施工
```

本单施工完成后，不需要等待 M3，青翎即可开始长期处理 Chat 时代历史。
