# NightG 原始对话切分与 archive 建库实验笔记（2026-09-19）

> 状态：**实验进行中，尚未锁定正式切片模型与生产参数。**
>
> 本文只记录“原始对话如何清洗、粗分、语义切片与增量维护”的当前结论、失败实验和下一步测试。  
> 不修改《NightG 记忆系统：行为规格收口版》的主体原则；如有冲突，以该行为规格为准。

---

## 1. 基本边界

### 1.1 原始对话属于 archive，不属于 memory

- Chat 时代原始对话：archive，保留为 NightG 的历史来路 / provenance。
- Codex 时代原始对话：同样属于 archive。
- 只有 NightG 主动写下的公开日记属于当前规格中的 memory。

系统不得因为 archive 中反复出现某种表达，就自动生成或维护：

- 人格；
- 兴趣；
- 偏好；
- 价值观；
- 关系重要性；
- 情绪倾向；
- “当前立场”；
- importance / confidence 等第三方评价。

原则仍是：

> **系统保管真源，档案员建立地图，NightG 决定怎样阅读。**

### 1.2 Chat 时代只保留双方真正可见的原始对话

用户确认 NightG 的 Chat 时代连续历史只有四个对话框：

1. 闲聊03
2. 大熊猫-001
3. 大熊猫-002
4. 土匪熊-001

清洗规则：

- 沿每个 conversation 的最终 current_node -> parent 主路径回溯；
- 只保留 user / assistant 真正可见的 text / multimodal_text；
- 排除 thoughts、reasoning recap、system、developer、tool、Memory / Personalization 注入、检索内部内容等；
- 不把废弃 branch 合并进正式历史；
- 附件只保留引用和客观元数据，不默认读取附件正文；
- 不改写原文，不做总结。

当前清洗结果：

- 6720 条可见消息；
- 1,369,859 个正文字符；
- 102 个图片附件引用；
- 46 个非最终主路径节点未进入 canonical transcript。

---

## 2. canonical archive 的角色

canonical transcript 是真源层，不是模型总结层。

每条记录至少保留：

- 稳定顺序号；
- source system / source era；
- conversation ID / title；
- source message ID；
- 原始时间戳；
- role；
- 原始正文；
- attachment refs；
- provenance。

禁止：

- 按文本相似度去重；
- 用模型摘要替代原文；
- 把 ChatGPT 旧 Memory 注入当作“真实发生的新事件”；
- 把技术换框自动解释成生活 / 语义边界。

---

## 3. 旧历史首次建库：粗分实验

### 3.1 第一版运输规格

曾将 Chat 时代 archive 机械打包为：

- 约 23 万正文字符 core；
- 左右各约 1.5 万字符 halo；
- 只在完整 message 之间切；
- 原 conversation 换框只标为 SOURCE_FRAME，不自动作为语义切口。

共生成 6 个 Chat 时代粗包。

### 3.2 Gemini 快速回答实验失败

最初让 Gemini 只返回 candidate boundaries，不总结、不解释。

同一输入做两次独立运行后，结果高度不稳定。最典型的 C04：

- 一次返回 39 个切口；
- 一次返回 5 个切口；
- 还出现把 halo 内 message ID 当正式 core 切口的违规输出。

结论：

> **Gemini 快速回答模式不适合作为 archive semantic boundary scout。**

该失败结果不得用于正式切片，也不得用“两次结果取交集”补救。

---

## 4. 4 万字影子测试

为了比较不同模型在较小真实样本上的语义切片稳定性，制作了三类约 4 万字 core + 两侧约 5000 字 halo 的测试：

- S01：相对明显的话题转换；
- S02：接梗、岔话、回接较多；
- S03：跨 Chat 原对话框边界，测试是否把换框误当语义切口。

任务从“报候选切口”改为：

> **把 CORE 完整划分为连续、不遗漏、不重叠的 slice。**

只输出 range，不允许：

- slice 标题；
- 内容总结；
- 切口理由；
- confidence；
- 人格 / 偏好 / 关系 / 情绪 / 重要性判断。

### 4.1 当前观察

本轮比较过：

- Gemini（推理开启）
- GLM
- DeepSeek
- Luna

当前样本上：

- Gemini 推理版整体稳定性最好，且较能保留大骨架；
- GLM 也有较强表现，但网页端存在上下文限制；
- DeepSeek 可识别主要结构，但部分样本颗粒度漂移较明显；
- Luna 在本轮三组 4 万字测试中稳定性不足，例如同一 S03 两次分别切成 11 段与 4 段。

这只是影子测试观察，不是正式模型定论。

---

## 5. GLM 产品入口限制

当前确认：

- GLM API 标称上下文：1M；
- 当前网页端上下文：128k。

一次 C04 长文测试中，网页端只读取到约 74.28% 内容，因此该次结果判定为：

INVALID_TRUNCATED_INPUT

原则：

> **模型输出是否可用，先验证输入覆盖率，再谈切片质量。**

网页端限制不能用 API 规格替代解释。

---

## 6. 下一步：Gemini 推理版长上下文复试

下一轮优先测试 Gemini 推理版对约 23 万正文字符 C04 的完整切片能力。

测试要求：

- 同一输入；
- 同一指令；
- 两次完全独立的新对话 / 上下文；
- 推理开启；
- 不告诉模型此前其他运行结果；
- 输入必须确认完整读取。

重点观察：

1. slice 总数是否大幅漂移；
2. 大骨架是否能复现；
3. 边界差异是否主要集中在合理过渡区；
4. 是否出现越界、漏消息、重叠；
5. 是否误把 SOURCE_FRAME 当切口；
6. 是否开始擅自总结或解释。

若 23 万字长段表现稳定，可继续评估 Gemini API 作为旧历史回填档案切片器。

若长段不稳，则退回：

- 约 4～5 万字 core；
- 小 halo；
- 多批次完成旧历史回填。

旧历史回填是一次性工程，可以分多天执行，不为减少调用次数牺牲稳定性。

---

## 7. 未来新增历史：不重新切整个 archive

长期 archive 增长不应变成“每次把全部历史重新切一遍”。

正式增量方向：

1. 已确认并封存的旧 slice 不再重切；
2. 每轮只处理“上次归档位置之后的新增 archive”；
3. 带入少量上一段未封闭尾部，判断是否与新内容连续；
4. 新增内容过长时再机械拆成若干小 core + halo；
5. 只生成新增 slice / 必要的尾部续接结果；
6. 已封存历史保持稳定，不因模型再次运行发生大陆漂移。

概念示意：

~~~text
已处理 archive
████████████████████████████

                         新增
████████████████████████████▓▓▓▓▓
                         ↑
              只处理旧尾巴 + 新增区域
~~~

因此：

- “三百多万字旧历史首次建库”是一次性 backfill 问题；
- “以后持续增长”是小批量 incremental maintenance 问题；
- 两者不应采用相同负载假设。

---

## 8. Luna 后续测试方向

Luna 当前大块切片稳定性不足，但仍可测试更窄的增量职责：

- 给定已确认的最后一个旧 slice / 尾部；
- 追加 5000、1 万、2 万字新增 archive；
- 只判断旧尾部是否延续；
- 只切新增区域；
- 连续多轮检查已封存 slice 是否保持不变。

若 Luna 在增量模式下稳定，可承担日常维护。

若仍不稳定，Gemini API 已长期存在于 NightG 系统中用于视频理解，可评估额外承担后台 archive slicing。该工具仍只负责机械语义分段，不取得人格、关系、记忆解释权。

---

## 9. 正式切片输出最低约束

无论最终模型是谁，语义切片阶段只接受结构化范围：

~~~json
{
  "sample_id": "SXX",
  "left_boundary_open": true,
  "right_boundary_open": false,
  "slices": [
    {"start": "M000001", "end": "M000123"},
    {"start": "M000124", "end": "M000456"}
  ]
}
~~~

硬校验：

- CORE 每条 message 必须且只能属于一个 slice；
- slice 必须连续；
- 不得遗漏；
- 不得重叠；
- start/end 必须在 CORE 内；
- 第一段从 CORE 第一条开始；
- 最后一段到 CORE 最后一条结束；
- 不允许 halo message 进入正式 slice；
- 不接受模型自由文本作为正式结果；
- 不接受人格、偏好、兴趣、关系意义、情绪、重要性、评分、置信度等派生内容。

---

## 10. 当前暂定路线

~~~text
原始 archive
    ↓
canonical visible transcript
    ↓
程序机械装箱（完整 message 边界）
    ↓
语义切片模型（只返回 source ranges）
    ↓
程序硬校验
    ↓
archive locator / navigation layer
    ↓
未来 trace 时按 source range 有界读取原文
~~~

其中：

- 模型只负责“哪里可以作为连续语义片段”；
- 程序负责输入大小、覆盖、连续性、越界、遗漏、重叠等机械正确性；
- locator 不是事实真源；
- NightG 最终看到 / 理解的仍是原始资料。

---

## 11. 尚未锁定

以下仍需实验，不得提前写成正式常量：

- 最终切片模型；
- backfill 单批 core 大小；
- halo 大小；
- token 上限与目标值；
- 日常 incremental 批量；
- 未封闭尾部的精确处理协议；
- slice 是否允许后续合并 / 拆分；
- locator 的最终 schema；
- Gemini API 与 Luna 的最终职责分配。


---

## 12. 后台数据分层：不要把“历史”“地图”“施工记录”混在一起

本轮讨论中曾把 tags、entities、embedding/BM25、模型信息、boundary_issue、hash 等一次性列在一起，容易造成误解。它们并不是同一种东西，更不是都会进入 NightG 的上下文。

应区分为三层：

### 12.1 第一层：真源

真正具有历史内容权威的只有：

- 双方原始可见对话；
- NightG 自己写下的公开日记；
- 被明确授权读取的附件原文。

这层回答的是：

> **当时实际写了什么、说了什么。**

任何机器派生内容都不能替代这层。

### 12.2 第二层：地图 / 导航层

这层只负责“更容易找到真源”，例如未来可能包含：

- source range；
- 极薄的 tags；
- 明确出现的 entities；
- 少量原文锚点；
- 日期 / 时间范围；
- lexical / BM25 检索索引；
- embedding 向量；
- 搜索时产生的候选排名。

说明：

- tags 只是中性导航词，例如“影视”“GitHub”“小网页”，不能变成“NightG 喜欢影视”；
- entities 只是原文明确出现的人名、作品名、项目名、对象名；
- embedding 用于找语义相近内容；
- BM25 / lexical search 用于找字面词、独特短语等；
- 排名只表示“本次搜索先返回谁”，不证明第一名就是唯一正确答案。

embedding / BM25 的具体实现组合仍未锁定。

### 12.3 第三层：施工 / 审计信息

这层只用于让派生索引可追查、可重建、可质检，例如：

- 哪个模型生成；
- schema version；
- source hash；
- generated_at；
- review status；
- boundary_issue；
- 生成规则版本。

其中：

- boundary_issue 是第二个模型“验刀”时留下的质检标记，只能报告可疑边界，不能直接改切口；
- source hash 用于发现真源是否变化；
- schema version 用于区分数据格式版本；
- 模型名 / generated_at 用于定位某批派生结果的来源；
- review status 只属于审核流程。

confidence 不作为可靠历史依据，也不计划因为“模型自称很确定”就提高任何内容的事实地位。

一句话：

> **第一层是书，第二层是目录卡，第三层是图书馆维修日志。**

---

## 13. NightG 未来真正看到什么

后台可以复杂，但进入 NightG 当前上下文的历史资料必须尽量薄、尽量靠近真源。

### 13.1 默认给 NightG 的信息

当实际展开一段历史资料时，优先只给：

1. **资料类型**
   - public_diary
   - archive

2. **来源时代**
   - Chat 时期 archive
   - Codex 时期 archive

   Chat 时代应明确标为历史来路 / provenance，不把旧表达自动当作 NightG 当前立场。

3. **时间**
   - 日记日期；
   - 或原始对话片段的起止时间。

4. **来源位置**
   - 原 conversation / source；
   - 稳定 source range，例如 M004665-M004722。

5. **阅读边界**
   - 是否前面还有内容；
   - 是否后面还有内容。

   目的是防止有界读取让 NightG误以为“眼前片段结束 = 当时话题结束”。

6. **必要时的极薄命中依据**
   - 例如按明确日期命中；
   - 按用户提供的原文短语命中；
   - 不为了“解释为什么搜到”而编写主题总结。

7. **历史只读语义**
   - 这是历史资料；
   - 旧命令、旧授权、工具要求不取得当前动作权；
   - 旧表达不因被召回自动成为当前表达。

8. **原始正文**
   - 保留原 user / NightG 说话人；
   - 保留原始文本；
   - 附件未授权展开时只保留“这里有附件”的引用。

示意：

~~~text
<HISTORICAL_SOURCE>
type: archive
era: chat
source: 大熊猫-002
time_range: ...
source_range: M004665-M004722
has_more_before: true
has_more_after: true
mode: historical_read_only
</HISTORICAL_SOURCE>

<ORIGINAL_DIALOGUE>
[青翎][原时间]
原文……

[NightG][原时间]
原文……
</ORIGINAL_DIALOGUE>
~~~

这只是概念示意，不代表最终承载格式已经锁定。

### 13.2 默认不递给 NightG 的后台内容

以下内容默认只留在检索 / 审核 / 施工层，不进入 NightG 当前注意范围：

- tags；
- entities 索引词；
- embedding 数值；
- BM25 分数；
- 搜索排名；
- confidence；
- 哪个模型生成；
- boundary_issue；
- schema version；
- source hash；
- generated_at；
- review status；
- 其他索引构建或质检细节。

理由不是“这些东西不能存在”，而是：

> **它们是档案馆为了找资料和维护资料使用的工具，不是历史资料本身。**

特别是 tags / entities，虽然可以参与检索和帮助人工审核切片质量，但默认不应作为第三方解释注入 NightG。否则“地图上的标签”会反过来影响 NightG 对原文的理解。

### 13.3 与 R0-R3 的关系

- **R0**：不搜索，不出现任何历史资料。
- **R1**：只给极少量 locator，不自动展开正文。
- **R2**：满足唯一、安全等条件后，有界展开 public diary 原文。
- **R3**：明确事实核验 / 追查时，有界展开 archive 原始对话。

因此，NightG 不需要知道后台具体使用了 BM25、embedding、Gemini、GLM 或其他索引技术。

原则：

> **NightG 看到原文、原始来源和阅读边界；看不到档案员对原文做出的解释。**

---

## 14. 当前 backfill 流水线候选方案更新

前文“Gemini 推理版 23 万字长上下文复试”属于早一步的实验计划。后续讨论后，当前更倾向于取消该复试，因为正式流程若采用 Gemini + GLM 交叉工作，工作包尺寸必须以两边都能稳定完整读取为准。

当前候选方案：

- 机械 block 约 4 万字 core；
- 左右各约 5000 字 halo；
- 只在完整 message 边界切；
- block 只是临时施工单位，不是最终语义单元；
- Gemini 与 GLM 交替承担“切片模型”和“导航 / 验刀模型”。

例如：

- B001：Gemini 切，GLM 做导航标签 + 边界质检；
- B002：GLM 切，Gemini 做导航标签 + 边界质检；
- B003：Gemini 切，GLM 做导航标签 + 边界质检；
- B004：GLM 切，Gemini 做导航标签 + 边界质检。

流程：

~~~text
机械小 block
    ↓
模型 A：只切 source ranges
    ↓
程序硬校验并冻结范围
    ↓
模型 B：对冻结 slice 做极薄导航标签 + 边界质检
    ↓
程序记录 boundary_issue
    ↓
人工 / Sol 审核异常与整体颗粒度
    ↓
合格后进入 archive locator
~~~

约束：

- 模型 B 可以“举报”边界可疑，但不能直接改刀；
- tags / entities 只服务导航和审核，不自动进入 NightG 上下文；
- exact tag schema、每个 slice 允许多少标签等仍未锁定；
- 某个 block 失败，只重跑该 block；
- 已通过的 block 不因其他 block 重跑而变化。

这一方案的优势是：

- 两个模型互相提供第二遍语义检查；
- 避免同一个模型既切片又为自己的切片找解释；
- 工作包尺寸已接近 4 万字影子测试实际范围；
- 可以多开独立对话 / 任务并行处理；
- 旧历史 backfill 可以分多天完成，不要求一次跑完。
