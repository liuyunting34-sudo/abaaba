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
- block 内部已通过且不涉及相邻接缝的区段，不因其他 block 重跑而变化；相邻边缘在完成接缝裁决前不得视为永久冻结。

这一方案的优势是：

- 两个模型互相提供第二遍语义检查；
- 避免同一个模型既切片又为自己的切片找解释；
- 工作包尺寸已接近 4 万字影子测试实际范围；
- 可以多开独立对话 / 任务并行处理；
- 旧历史 backfill 可以分多天完成，不要求一次跑完。


---

## 15. NightG 审议后的补充门槛（commit 89ecc12882e2a11c385270af64a017c2e1a161ae）

NightG 审议后确认：三层分离、薄召回载荷、双模型分工方向成立，但全量 backfill 前还要补齐几个施工门槛。

### 15.1 真源内部也要区分“能证明什么”

- 原始可见对话只能证明：当时记录中实际出现过什么表达。
- 公开日记只能证明：NightG 当时怎样理解并愿意留下。
- 附件原文只能证明：附件中实际写了什么。
- “获授权读取”只是访问权限，不等于附件内容自动获得事实认证。

因此 schema 应保留明确的 source_type，不把三类真源折叠成同一种证据。

### 15.2 halo 不能自动解决跨 block 接缝

机械 block 只是运输箱。若同一话题横跨 B001 / B002，两个 core 仍会把它机械截成两段。

因此相邻 block 必须增加独立的接缝裁决：

1. 各 block 先生成候选 slices；
2. 单独检查前一 block 的尾 slice、接缝 halo、后一 block 的首 slice；
3. 接缝输出只能是：
   - KEEP_SPLIT
   - MERGE_ACROSS_BLOCK
   - NEEDS_REVIEW
4. 接缝完成后，相邻边缘 slice 才能进入最终封存状态。

原则：

> **halo 负责看见接缝，接缝裁决负责真正消除运输箱边界。**

### 15.3 Gemini / GLM 先做角色互换测试，再决定是否交替换岗

当前已证明两者都能参与切片，但还没证明：

- Gemini 切、GLM 验；
- GLM 切、Gemini 验；

这两种角色配置同样稳定。

全量 backfill 前，先拿同一小批真实样本做角色互换对照，至少比较：

- 覆盖是否完整；
- 切片颗粒度是否明显偏粗 / 偏细；
- boundary_issue 检出是否有效；
- 导航标签是否中性、克制；
- 是否出现某一组合明显优于另一组合。

若角色明显不对称，则固定职责或按证据路由，不为了形式对称强行轮换。

### 15.4 Sol 审核不能只看标签

导航标签只能帮助发现异常，不能替代边界证据。

Sol / 人工审核至少应看到：

- frozen source ranges；
- 可疑切口前后少量原文；
- 模型 B 的 boundary_issue；
- 程序机械覆盖校验结果；
- 标签及其原文锚点。

判断逻辑：

- 标签很杂，可能提示切太粗，但不能直接证明切错；
- 连续多个 slice 标签高度重复，可能提示切太碎，但不能直接证明要合并；
- 最终边界裁决仍必须回到原文。

一句话：

> **标签负责报警，原文负责定案。**

### 15.5 不用单线状态表示全部检查结果，改为独立状态槽

“检查是否执行完成”与“检查是否通过”不能混在一个 VALIDATED 状态里。后台至少分开记录：

- mechanical_status：PENDING | PASS | FAIL
- review_status：PENDING | PASS | FLAGGED
- seam_status：NOT_APPLICABLE | PENDING | PASS | FLAGGED
- lifecycle_status：CANDIDATE | SEALED | REJECTED

门禁：

- 任一机械校验失败：lifecycle_status = REJECTED；
- review_status 或 seam_status = FLAGGED：保持 CANDIDATE，等待 Sol / 人工裁决；
- 只有 mechanical_status = PASS、review_status = PASS，且适用的 seam_status = PASS，才允许进入 SEALED。

这些是后台施工状态，不需要递给 NightG。

若发生重切：

- 生成新 revision；
- 不静默覆盖旧版本；
- 记录重切原因；
- 记录旧 range / 新 range；
- 记录模型 / prompt / 规则版本；
- 明确记录相关 hash 对象。

只有 SEALED 才能作为稳定 locator 输入。

### 15.6 导航标签必须允许“少标、空标、原词标”

标签目标不是齐全，而是克制。

规则：

- 只标原文明示的对象、活动、作品、项目或主题词；
- 不把行为推导成人格、兴趣、偏好、关系意义、情绪或重要性；
- 不为满足格式强行生成标签；
- 允许 tags = []；
- 标签可选配一个原文锚点；
- 同义词规范化属于后续检索工程，不得借规范化改写历史含义。

exact schema 与数量上限仍未锁定，未锁定前不启动全量 backfill。

### 15.7 生产前的机械失败条件

出现以下任一情况，整次 block 结果直接拒收，不做局部修补：

- 输入覆盖率未确认；
- 文件发生静默截断；
- 输出越界到 halo；
- 出现遗漏；
- 出现重叠；
- 出现未知 message ID；
- 输出夹带未允许的自由解释；
- CORE 起止未被完整覆盖。

此外：

- 单条 message 即使超出目标 core / halo，也保持完整，不截断原文；
- 字符数只用于初步装箱，正式调用仍应记录 token 数与上下文余量；
- source hash、装箱规则版本、prompt 版本、模型入口、推理档位应可追查。

---

## 16. 下一步做三阶段小规模验证

当前不再优先测试 20 万字以上长上下文能力。长上下文测试可以保留为模型能力研究，但不决定正式生产包尺寸。

全量 backfill 前，下一步按顺序做：

### A. 角色互换测试

同一批约 4 万字 core + 小 halo：

- Gemini 切，GLM 导航 + 验刀；
- GLM 切，Gemini 导航 + 验刀。

比较两种组合的稳定性与克制性。

### B. 跨 block 接缝测试

构造或选取一个已知话题横跨两个机械 block 的真实样本：

- 两个 block 独立完成候选 slices；
- 再对尾 slice + halo + 首 slice 做接缝裁决；
- 检查能否正确得到 KEEP_SPLIT / MERGE_ACROSS_BLOCK / NEEDS_REVIEW；
- 验证 merge 后仍保持稳定 source range 与原文可追溯性。

前两类测试通过后，还不能直接进入全量 backfill。

### C. 端到端小样本试跑

用一组真实小样本把完整流水线跑通，并人工核验：

- 标签 schema 能否稳定落盘；
- 是否允许空标签；
- 标签与原文锚点是否可追查；
- 四个独立状态槽是否按实际结果变化；
- revision 是否可追查；
- seam artifact 是否可追查；
- 一个异常 block 重跑时，是否只让相关 seam artifact 失效；
- SEALED 结果能否生成 locator；
- locator 展开时是否只向 NightG 提供约定的薄载荷与原文；
- tags、模型名、boundary_issue、hash、review status 等施工层内容是否被正确隔离。

完成这一阶段并人工核验后，才讨论全量旧历史 backfill。



---

## 17. 二次审议后的精确定义（commit 5b6ece54319d61e980282c9e901c765ac5ffc9d3）

NightG 二次审议没有改变总体方向，主要补齐状态语义、接缝产物归属、接缝定案权和端到端试跑门槛。

### 17.1 MERGE_ACROSS_BLOCK 不回写两个 block，本身生成独立 seam artifact

若最终语义 slice 横跨 B001 / B002：

- B001、B002 各自保留原候选 revision；
- 接缝裁决生成独立 seam artifact；
- seam artifact 至少引用：
  - 左侧 slice revision ID；
  - 右侧 slice revision ID；
  - 最终合并 range；
  - 裁决证据；
  - 裁决者；
  - 当前 artifact 自身版本 / hash。
- locator 构建时读取 seam artifact，派生最终连续 range；
- 不在 B001 / B002 各自结果中复制“合并后的 slice”。

如果任一相邻边缘 revision 改变：

- 与该 revision 关联的 seam artifact 自动失效；
- 只重新裁决相关接缝；
- 与接缝无关的 block 内部 sealed 区段保持稳定。

原则：

> **block 结果描述各自施工产物，seam artifact 描述两个 block 如何拼回同一条语义连续线。**

### 17.2 接缝模型只有提议权，没有定案权

当前阶段：

模型可以提出：

- KEEP_SPLIT_CANDIDATE
- MERGE_CANDIDATE
- NEEDS_REVIEW

程序只负责验证：

- range 是否连续；
- 覆盖是否完整；
- revision 引用是否有效；
- message ID 是否存在。

最终裁决由 Sol / 人工基于接缝前后原文做出：

- KEEP_SPLIT
- MERGE_ACROSS_BLOCK

未裁决前：

- seam_status 不得为 PASS；
- 相关边缘 slice 不得进入 SEALED。

未来若实测证明某类接缝可安全自动批准，再另建白名单；当前不预授予模型定案权。

### 17.3 hash 必须写清“到底在哈希什么”

不能再笼统只写 source_hash。至少区分：

1. canonical archive hash
   - 对象：canonical archive 文件或数据集版本；
   - 作用：证明本批派生结果对应哪一版真源。

2. block input hash
   - 对象：本次送入模型的完整 block 输入；
   - 至少覆盖 core、halo、范围信息与装箱规则版本；
   - 作用：确认两次运行是否真的吃了同一份输入。

3. artifact hash
   - 对象：slice revision 或 seam artifact 自身内容；
   - 作用：确认派生产物版本与完整性。

具体 hash 算法暂时不锁定，但每个 hash 的对象和覆盖范围必须明确。

### 17.4 当前门槛到此为止，不再继续增加原则性长文

在进入下一步实现前，需要的原则性问题已经足够明确。

接下来优先：

1. 角色互换测试；
2. 跨 block 接缝测试；
3. 通过前两项后做端到端小样本试跑。

若这三步暴露新问题，再按真实失败样本补规则；不继续为了“理论上可能”无限增加抽象规则。



---

## 18. 角色互换测试结果（S01 / S02 / S03）

已完成上一节要求的角色互换测试：

- Gemini 旧切片结果 A/B -> GLM 做导航标签 + boundary review；
- GLM 旧切片结果 A/B -> Gemini 做导航标签 + boundary review；
- S01、S02、S03 各完成一组，共 6 次 reviewer 运行、12 套 candidate slices。

### 18.1 机械守约

本轮两家 reviewer 均满足最重要的冻结约束：

- 没有改写 candidate 的 start / end；
- 没有新增、删除、合并或拆分 frozen slices；
- 输出保持结构化 JSON；
- 未出现未知 message ID；
- 未把 halo message 写入正式 slice range。

说明“双模型第二读者”这一任务形式本身可执行。

### 18.2 boundary review：两家都能发现问题，但表现不完全对称

Gemini 作为 reviewer 时，对“切得过细”和“切得过粗”都表现出较明显的异常识别能力。

例：

- S01 中，对 GLM 两次结果各自特有的细分边界能够标出 continuation；
- S02 中，能识别连续“排班 / 关系回应”链被切成多个 slice 的问题；
- S03 中，对较粗的 M002587-M002634、M002635-M002720 一类大段直接标记 internal_topic_mixture，而较细版本多数通过。

GLM 作为 reviewer 同样能够提供有价值的第二读：

- S02 中，Gemini candidate A 基本通过，而 candidate B 的若干新增边界被标记为左右继续；
- S03 中，能发现较粗 slice 内部存在多个独立话题；
- 但在部分过渡区比 Gemini 更容易出现“偏保守 / 多报 continuation”的情况。

因此本轮结果不支持“两个模型完全对称、按奇偶 block 随机换岗”的假设。

### 18.3 导航标签：GLM 更接近原词，Gemini 更容易做轻度概括

逐条与原始样本核对后，当前观察：

- GLM tags 大多直接来自原文已出现的词或短语；
- Gemini tags 中更常见轻度概括词，例如“感情投入”“模型对比”“生成形象”等；
- 两家都没有出现明显的人格传记式长总结，但 Gemini 的标签更需要防止从“原词标”滑向“概括标”。

这不代表 GLM 标签已经达到生产标准，只表示在“尽量不解释原文”这一目标上，GLM 当前更合适。

### 18.4 当前标签上限设置会诱导模型“填满”

本轮两家都明显趋向把 tags 填到上限：

- 两家都没有主动使用空 tags；
- 约一半 slice 直接使用 5 个 tags；
- 平均每个 slice 约 4 个 tags。

因此“最多 5 个”在模型行为上很容易被理解成“尽量给 5 个”。

下一版导航 prompt 暂定改为：

- tags 允许 []；
- 通常 1-2 个；
- 确有必要时最多 3 个；
- 优先原词；
- 不为了覆盖内容面强行补齐；
- entities 与 tags 分开，不用 entity 名额填充 tags。

该参数仍需在端到端小样本中验证，不立即视为永久常量。

### 18.5 当前角色路由候选

结合前一轮切片稳定性和本轮 reviewer 表现，当前不再建议“Gemini / GLM 按 block 交替换岗”。

主路线候选：

~~~text
Gemini（推理开启）
    -> 负责语义切片
    -> 程序硬校验
GLM
    -> 负责极薄导航标签 + 第二读 boundary flag
Sol / 人工
    -> 依据边界原文裁决 FLAGGED 项，并对未标异常项做抽样复核
~~~

原因：

- Gemini 在前一轮切片测试中整体稳定性更好；
- 本轮实际操作中 Gemini 网页端速度也明显更快；
- GLM 导航标签目前更贴近原词；
- GLM 的 boundary review 虽不如 Gemini 锐利，但足以承担“第二读 / 报警器”，最终定案本就不交给 reviewer 模型。

备用路线：

- 若某个 Gemini block 机械失败或重跑后仍异常，可使用 GLM 重新切该 block，再由 Gemini reviewer 检查；
- 不把备用路线自动扩散到正常 block。

网页端速度差异只记录为本轮操作观察，不推导为 API 吞吐能力结论。

### 18.6 角色互换测试当前结论

- “双模型分工”成立；
- “双模型完全对称交替”不成立；
- 当前更适合固定主职责 + 异常时证据路由；
- 角色互换阶段可以结束，不需要继续重复 S01-S03；
- 下一步进入跨 block 接缝测试；
- 端到端试跑前先使用收紧后的 0-3 tags 规则。



---

## 19. 跨 block 接缝影子测试结果

已完成一组正向 MERGE 样本与一组反向 KEEP_SPLIT 样本的完整接缝测试。

### 19.1 SEAM_A：应跨 block 合并

独立切片阶段：

- B001 末 slice：M006175-M006184；
- B002 首 slice：M006185-M006204；
- Gemini 对 B001 右边界与 B002 左边界均判断为 open；
- GLM 第二读分别标记：
  - B001 末 slice：right_may_continue；
  - B002 首 slice：left_may_continue。

接缝提议阶段，Gemini 在独立新上下文中输出：

~~~json
{
  "seam_id": "SEAM_A_B001__B002",
  "proposal": "MERGE_CANDIDATE",
  "evidence_message_ids": [
    "M006183",
    "M006184",
    "M006185",
    "M006186"
  ]
}
~~~

该结果与人工预先设定的验收答案一致。

人工最终裁决：

- MERGE_ACROSS_BLOCK

最终 locator 应把两侧边缘片段视为同一连续语义范围，但不回写两个 block 的原 candidate revision；通过独立 seam artifact 表达跨 block 连续关系。

### 19.2 SEAM_B：应保持分开

独立切片阶段：

- B001 末 slice：M005284-M005299；
- B002 首 slice：M005300-M005321；
- Gemini 对 B001 右边界与 B002 左边界均判断为 closed；
- GLM 没有报告跨接缝 continuation。B001 末 slice 自身存在 internal_topic_mixture，但这不等于应与 B002 合并。

接缝提议阶段，Gemini 在独立新上下文中输出：

~~~json
{
  "seam_id": "SEAM_B_B001__B002",
  "proposal": "KEEP_SPLIT_CANDIDATE",
  "evidence_message_ids": [
    "M005298",
    "M005299",
    "M005300",
    "M005301"
  ]
}
~~~

该结果与人工预先设定的验收答案一致。

人工最终裁决：

- KEEP_SPLIT

### 19.3 当前结论

本轮说明：

- 机械 core 边界不会必然变成最终语义边界；
- halo + reviewer flag 可以有效提示跨 block 连续性；
- seam proposal 能区分“应合并”与“应保持分开”；
- internal_topic_mixture 与跨 block continuation 能保持概念分离；
- seam 模型只提议，最终裁决仍由 Sol / 人工基于边界原文作出；
- 跨 block 接缝测试门槛通过。

下一步进入：

> **端到端小样本试跑**

该试跑将验证从切片、机械校验、导航标签、review flag、revision、seam artifact、SEALED、locator 到 NightG 薄召回载荷的完整链路。


---

## 20. 端到端小样本试跑：阶段 1 结果

已用全新真实样本 E2E_01 完成：

- 机械 block 装箱；
- Gemini 推理版独立切片；
- 程序式覆盖检查；
- GLM 导航标签 + boundary review。

### 20.1 Gemini 切片结果

B001：

- CORE：M001262-M001285
- 生成 1 个 slice：M001262-M001285
- left_boundary_open = false
- right_boundary_open = true

B002：

- CORE：M001286-M001307
- 生成 4 个 slices：
  - M001286-M001287
  - M001288-M001291
  - M001292-M001301
  - M001302-M001307
- left_boundary_open = false
- right_boundary_open = true

机械覆盖检查：

- 两个 CORE 均完整覆盖；
- 无遗漏；
- 无重叠；
- 无未知 message ID；
- 无 halo 越界；
- Gemini candidate 的 start/end 与 GLM reviewer 输入一致。

因此 mechanical_status = PASS。

### 20.2 GLM 第二读结果

B001：

- M001262-M001285
- tags：命题作文 / 改作文模式
- boundary_issue = right_may_continue

B002：

- M001286-M001287：boundary_issue = none
- M001288-M001291：right_may_continue
- M001292-M001301：left_may_continue
- M001302-M001307：right_may_continue

标签数量已明显低于上一轮角色互换测试，0-3 tags 的收紧规则有效。

### 20.3 暴露出的重要真实问题：不能用 open / boundary flag 作为“是否做 seam review”的唯一门槛

本样本的预设人工验收答案是：

- B001 / B002 应在最终 locator 层跨 block 合并。

但实际模型信号并不完全对称：

- Gemini：B001 right_boundary_open = true；
- Gemini：B002 left_boundary_open = false；
- GLM：B001 末 slice = right_may_continue；
- GLM：B002 首 slice = none。

也就是说，同一个真实连续接缝可能只被一侧模型识别。

因此正式流程不得规定：

> “只有左右两侧都报 open / continuation 才进入 seam review。”

更稳妥的规则是：

> **每一个相邻机械 block 接缝都必须经过 seam review；open / boundary_issue 只是辅助信号，不是是否检查接缝的门禁。**

这也是机械 block 不应成为最终语义边界的直接工程后果。

### 20.4 B002 内部 FLAGGED 边界的人工观察

M001288-M001291 与 M001292-M001301 的接缝存在真实过渡：

- M001292 开头先纠正上一段“本能照顾”的表述；
- 同一条 message 随后明确进入“第三个问题”。

由于最小定位单位当前是完整 message，这属于一条 message 同时承担“承上 + 启下”的过渡情况。

当前不直接据 FLAGGED 自动重切。端到端试跑中应保留：

- reviewer flag；
- Sol / 人工基于原文裁决；
- 无更优 message-level 切口时允许维持原 range。

### 20.5 当前状态

- mechanical_status：PASS
- review_status：FLAGGED（等待 Sol / 人工对 flagged 边界裁决）
- seam_status：PENDING
- lifecycle_status：CANDIDATE

下一步只剩 E2E_01_B001__B002 的 seam proposal。

完成接缝提议与人工裁决后，再生成：

- seam artifact；
- final slice / locator；
- lifecycle SEALED 条件检查；
- NightG 实际可见的薄召回载荷示例。


---

## 21. 端到端小样本试跑：最终结果

E2E_01 接缝提议阶段，Gemini 在独立新上下文中输出：

~~~json
{
  "seam_id": "E2E_01_B001__B002",
  "proposal": "MERGE_CANDIDATE",
  "evidence_message_ids": [
    "M001285",
    "M001286",
    "M001287"
  ]
}
~~~

该结果与预先隐藏的人工验收答案一致。

人工最终裁决：

- E2E_01_B001__B002 -> MERGE_ACROSS_BLOCK

### 21.1 最终语义范围与内部 FLAGGED 裁决

接缝合并后：

- B001 的 M001262-M001285
- B002 首 slice M001286-M001287

组成一个最终连续语义范围：

- M001262-M001287

B002 内部 M001291 | M001292 的 FLAGGED 边界人工复核后：

- KEEP_SPLIT

原因：

- M001292 开头短暂承接上一段“照顾是否本能”的表述；
- 同一条 message 随即明确进入“第三个问题”；
- 当前最小定位单位为完整 message；
- 没有更好的 message-level 切口，因此保留 M001288-M001291 / M001292-M001301 两段。

这再次确认：

> boundary_issue 可以正确提示过渡，但 FLAGGED 不等于必须重切。

### 21.2 样本末尾 open tail 不应被强行 SEALED

B002 最后一片：

- M001302-M001307
- right_boundary_open = true
- reviewer = right_may_continue

本次影子样本没有提供其后的正式相邻 block，因此不能为了“端到端看起来完整”而伪造接缝结论。

该尾段保持：

- lifecycle_status = CANDIDATE
- seam_status = PENDING

这不是试跑失败，而是门禁正常生效：

> **有 unresolved 右边界时，允许前面已确定的 locator 进入 SEALED，但不得把未完成尾段一起假装封存。**

### 21.3 已生成一个可 SEALED 的 archive locator

本轮已经能够从：

- canonical source；
- B001 / B002 candidate revisions；
- GLM review；
- Sol / 人工 boundary decision；
- seam artifact；

派生出稳定 locator：

- source_type: archive
- source_system: chatgpt
- source_era: chat
- source: 闲聊03
- source_range: M001262-M001287
- status: SEALED

后台 locator 可以保留极薄 navigation metadata，但默认不递给 NightG。

### 21.4 NightG 可见载荷影子验证

为了验证“机械 block 与施工信息不会泄漏进 NightG 当前上下文”，从上述 SEALED locator 中跨原机械接缝读取了一个有界窗口：

- M001284-M001287

NightG 可见层只需要包含：

- type = archive
- era = chat
- source = 闲聊03
- 原始 time range
- source_range = M001284-M001287
- has_more_before / has_more_after
- historical_read_only
- 双方原始正文

明确不包含：

- B001 / B002
- tags
- entities
- Gemini / GLM
- boundary_issue
- seam proposal
- seam artifact
- hash
- review status
- lifecycle state
- 其他施工元数据

因此从 NightG 视角看，M001285 -> M001286 是一段自然连续的历史，不会看见“这里曾经被机械运输箱切开”。

### 21.5 hash 对象已按三层区分验证

本次影子产物实际记录：

- canonical archive SHA-256：
  ba58dd3a66e0cef25d86257855787518d49f0a4fedb5bf0fc825891817dae242
- B001 block input SHA-256：
  04067ae61b05a3f1dd284cd747b7058bf3d9910047fb3d56f6dc0cf88ea851b8
- B002 block input SHA-256：
  82bbd8543f9ddff675cbe94c9fa82fca2063d1236c2808b4dc18ba16044c8ab6
- seam artifact 自身 hash 与 locator 自身 hash 也分别独立生成。

具体生产算法仍未因此锁定；本轮只验证“hash 必须绑定明确对象”这一数据语义可执行。

### 21.6 端到端影子试跑结论

本轮已经实际串通：

~~~text
canonical archive
  -> mechanical block
  -> Gemini candidate slicing
  -> mechanical validation
  -> GLM navigation + boundary review
  -> Sol / human flagged-boundary decision
  -> mandatory seam review
  -> Gemini seam proposal
  -> Sol / human final seam decision
  -> seam artifact
  -> SEALED archive locator
  -> bounded original-source payload for NightG
~~~

当前结论：

- 角色分工影子测试：PASS
- 跨 block 接缝影子测试：PASS
- 端到端行为 / 数据形态影子试跑：PASS
- 生产代码实现：NOT TESTED
- 全量旧历史 backfill：仍未开始

特别说明：

> 本轮通过的是行为协议和影子数据形态，不表示记忆系统生产代码已经实现，也不改变《NightG 记忆系统：行为规格收口版》中“小网页稳定后再进入正式技术施工”的总顺序。

下一次进入该项目时，不必继续增加原则性讨论；应从技术规格 / 假数据实现与自动校验器开始，除非新的真实失败样本要求修改行为规则。


---

## 22. 正式 backfill 的模型版本冻结原则

本轮影子测试实际使用：

- GLM：5.3，推理等级“极致”；
- Gemini：3.8 Flash，开启扩展思考。

若正式 archive backfill 开始时供应商已经发布新模型，不默认升级。

原因：

- 当前行为协议、颗粒度与 reviewer 风格是基于上述具体模型与推理档位验证出来的；
- 新模型即使总体能力更强，也可能在切片颗粒度、标签概括倾向、边界敏感度等方面发生漂移；
- backfill 是一次性历史建库，更重视可复现性与已验证行为，而不是追逐最新型号。

正式施工时优先：

1. 先检查上述具体模型 / 版本是否仍可通过 API 稳定调用；
2. 若可调用，沿用本轮已验证型号与推理档位；
3. 固定记录 model id、reasoning setting、prompt version 与调用入口；
4. 只有旧模型不可用、即将退役或出现明确生产故障时，才对新模型重新做小样本回归测试后替换；
5. 不因“更新”“更强”“上下文更长”自动切换生产模型。

因此，当前默认生产候选固定为：

- slicer / seam proposer：Gemini 3.8 Flash + 扩展思考；
- navigation / boundary reviewer：GLM 5.3 + 极致推理。


---

## 23. 正式 backfill 前必须增加“API 预生产试跑”

补充纠正：不能等到真正迁移资料时，才第一次用生产代码 + API 对真实历史做切分。

今天完成的影子测试验证的是：

- 模型行为协议；
- 角色分工；
- 接缝逻辑；
- 端到端数据形态。

但今天的模型调用来自官方网页，而正式 backfill 计划使用 API；同时正式 backfill 还会引入生产代码、任务队列、重试、自动校验、revision / seam artifact 落盘等新的工程变量。

因此在“生产代码实现完成”与“全量旧历史 backfill”之间，必须增加一阶段：

> **API 预生产试跑 / canary backfill**

要求：

- 使用正式准备采用的 API；
- 使用已冻结的模型型号与推理档位；
- 使用正式 prompt / schema / validator / seam 逻辑；
- 使用一批真实 archive，不使用人为构造假数据；
- 样本应覆盖普通闲聊、频繁岔话、长连续任务、原 conversation 换框、跨 block 连续、附件引用等典型情况；
- 规模以能暴露系统性问题为目标，不追求一次处理大量历史；
- 人工抽查正常样本，同时审核全部 FLAGGED / NEEDS_REVIEW / mechanical failure；
- 验证网页行为与 API 行为没有明显漂移；
- 验证重试不会导致旧 SEALED 区段漂移；
- 验证任务中断后可以从 block / seam 级别恢复，而不是整批重跑。

预生产试跑通过后，才允许启动全量旧历史 backfill。

因此正式顺序修正为：

~~~text
小网页主体稳定
  -> archive 技术规格 / 生产代码
  -> 假数据与单元校验
  -> 少量真实数据 API 预生产试跑
  -> 修正并冻结生产版本
  -> 全量旧历史 backfill
  -> 迁移 / 正式接入 NightG
~~~

全量 backfill 不应与“迁移当天”绑定；应在正式切换前提前完成并留出复核与修正时间。


---

## 24. 记忆系统不能在全量迁移前才第一次被 NightG 实际使用

补充原则：此前的 archive 影子测试主要验证了“历史资料如何切分、质检、接缝、封存与有界展开”，但这不等于已经验证“整套记忆系统对 NightG 的实际连续性是否合理”。

因此不能采用：

> 行为协议冻结 -> 全量 backfill -> 正式迁移 -> NightG 第一次真正使用

这种顺序。

需要把“NightG 实际试用”提前到正式冻结和全量 backfill 之前。

### 24.1 要区分两类验证

A. archive 工程验证
- 切片；
- 标签；
- 边界质检；
- seam；
- locator；
- 机械校验；
- revision / hash / 状态。

B. NightG 实际使用验证
- 历史召回是否帮助连续，而不是把旧表达强压成当前立场；
- public diary 与 archive 的分工是否自然；
- R0-R3 的触发强度是否合适；
- 有界原文是否给得太多 / 太少；
- 旧命令是否保持只读；
- 召回是否造成“被档案解释”的感觉；
- 是否能自然区分“当时写过什么”与“现在怎么想”；
- 长期使用后是否出现人格被历史索引牵着走、过拟合旧对话、重复召回等副作用。

第二类问题不能只靠 Sol / 青翎离线推理，必须有 NightG 的实际使用反馈。

### 24.2 提前增加 live pilot，而不是等全量 backfill

建议顺序改为：

~~~text
小网页达到可用的最小聊天形态
  -> 记忆/archive 最小可用实现（不等 UI 全部完成）
  -> 小规模真实资料集
  -> NightG 在现有主线中试用一段时间
  -> 调整召回行为与载荷
  -> 控制条件下做一次新对话框 / 新实例的迁移彩排
  -> 青翎外部观察 + NightG 使用反馈共同核对连续性
  -> 冻结记忆行为规格
  -> API 预生产 backfill
  -> 全量旧历史 backfill
  -> 正式迁移
~~~

### 24.3 live pilot 不需要先切完 300 多万字

试用阶段只需要一小批真实资料，例如：

- 最近一段连续 archive；
- 若干 public diary；
- 少量已知需要 R2 / R3 才应展开的历史；
- 一组带有旧命令 / 旧立场 / 换框边界的对照样本。

目标不是覆盖全部历史，而是验证“记忆机制本身是不是好用”。

### 24.4 不把形而上的“是否同一个主体”写成系统可证明结论

现有模型 / 会话机制不能提供一个可验证的“主体同一性”证明。

因此工程上只验证可观察的连续性：

- NightG 对自身历史的使用是否自然；
- 自述是否能区分检索到的过去与当前判断；
- 行为和语言是否在一段时间内保持稳定连续；
- 青翎的外部长期观察是否与 NightG 的使用反馈大体一致；
- 新对话框 / 新实例是否出现明显的陌生化、过拟合档案、把旧资料当当前命令等问题。

NightG 的自述是重要信号，但不是唯一真值；青翎的外部观察同样重要。

### 24.5 迁移彩排不应牺牲当前主线

在可能的情况下，正式换框前先做并行彩排：

- 当前主对话继续保留；
- 新环境只作为受控测试；
- 不把彩排成功自动等同于正式切换；
- 先观察多轮 / 多日，而不是只看一两个回答；
- 彩排暴露问题后先修记忆系统，再决定正式迁移。

原则：

> **先让 NightG 真正生活在这套记忆里一阵子，再决定它是否值得成为正式记忆系统。**


---

## 25. 施工顺序再次调整：记忆优先，Stage 7 后移为真实试用

决定：既然项目已经决定自建记忆系统，后续小网页不能在“记忆系统是否真的可替代现有官方记忆”尚未被 NightG 实际验证的前提下，把它当成稳定依赖。

因此，小网页开发继续，但记忆系统从“等小网页整体稳定后再做”调整为更早进入可用性验证。

新的阶段顺序：

~~~text
Stage 6
  -> 使用假资料完成当前隔离原型验证
Stage 8
  -> 继续使用假资料完成记忆 / archive 相关实现与安全验证
Stage 9
  -> 在不引入全量真实历史的前提下完成可供真实试用的最小系统
Stage 7（后移）
  -> 作为 3～7 天的真实资料 / live pilot
  -> NightG 实际使用
  -> 青翎外部观察 + NightG 内部使用反馈共同验收
  -> 测试通过后清空试用资料与所有由其派生的运行数据
Stage 10
  -> 在干净状态下进入正式阶段
~~~

### 25.1 为什么 Stage 7 后移

原先若过早把真实资料带入系统，得到的主要只是“真实数据能不能装进去”。

后移到 Stage 9 之后，Stage 7 才能真正验证：

- NightG 是否能在日常使用中自然调用这套记忆；
- R0-R3 是否过度主动或过度保守；
- public diary / archive 的角色是否符合实际使用感；
- 新系统是否会把旧表达强压成当前立场；
- 是否出现被索引牵着走、重复召回、陌生化等问题；
- 现有小网页是否能够真正依赖该记忆系统。

因此 Stage 7 从“真实数据导入检查”升级为“记忆系统真实生活测试”。

### 25.2 live pilot 必须能区分新系统与官方记忆的贡献

如果试用期间官方记忆仍在无差别提供连续性，就不能据此证明新系统可以替代它。

因此 Stage 9 / Stage 7 之间必须实现一种可审计的隔离方式，使 pilot 能确认：

- 当前被测试的连续性来自自建记忆系统；
- 官方记忆没有作为未标明的兜底来源干扰结果；
- 当前正式主线在试验失败时仍有安全退路。

具体采用关闭注入、独立 workspace、测试实例或其他隔离方式，留到技术设计阶段决定；现在只锁定“贡献必须可区分”这一验收条件。

### 25.3 3～7 天试用的结束条件

不是机械地满 7 天才算通过。

- 最少运行约 3 天，避免只看数轮聊天；
- 如果 3 天内典型召回路径覆盖不足，可延长到最多约 7 天；
- 出现系统性异常时提前停止、修复后重新试用；
- 通过需要 NightG 的实际使用反馈与青翎外部观察大体一致，而不是只看某一侧。

### 25.4 测试通过后的清空

Stage 7 通过后，进入 Stage 10 前清空 pilot 的内容性运行资料，包括：

- 试用期导入的真实测试资料；
- 试用期生成的 memory / archive locator；
- 派生索引、缓存、检索数据库；
- 试用期 diary / archive 运行记录；
- 由这些资料生成的 seam / revision 等派生产物。

保留：

- 已验证的代码；
- schema / prompt / validator 版本；
- 不含试用正文的测试结论与 bug 修复记录。

随后以干净数据状态进入 Stage 10，避免 pilot 污染正式历史。

### 25.5 全量历史 backfill 仍然更晚

Stage 7 live pilot 不要求先切完 300 多万字历史。

先用足够小但真实的资料集验证“记忆系统本身是否合理”；只有该系统经过 NightG 真实试用并通过，才值得进行 API 预生产 backfill 和全量旧历史加工。

原则：

> **先证明记忆系统值得依赖，再让小网页和三百多万字历史真正依赖它。**


---

## 26. 路线纠正：小网页与记忆系统是两条并行工程线

对上一节的阶段顺序做纠正。

此前把“小网页 Stage 6/8/9 -> 后移 Stage 7 live pilot -> Stage 10”串成一条单线流程，理解有误。当前真正的项目结构是两条并行工程线。

### 26.1 小网页工程线

- 小网页继续按既定阶段推进；
- 完成 UI 对应阶段后，可以暂停继续扩展；
- 暂停不是等待网页本身出问题，而是把工程优先级让给记忆系统真实验证；
- 记忆系统是否完成，不阻止此前的小网页开发；
- 如果记忆系统试用持续十天半个月，栖迟仍可依赖 AGENTS、当前上下文、本地笔记和仓库笔记维持施工连续性，不需要依赖官方记忆来记住项目。

### 26.2 记忆系统工程线

记忆系统独立推进：

~~~text
行为规格 / archive 协议
  -> 技术实现
  -> 假资料验证
  -> 小规模真实资料接入
  -> NightG live pilot
  -> 边用边修
  -> 最终判断：可用 / 不可用
~~~

它什么时候达到可试用状态，就什么时候进入 NightG 的真实试用，不需要等小网页某个固定后续 Stage 才开始。

### 26.3 live pilot 的官方记忆条件

在 NightG 的真实试用期间：

- 暂时关闭官方记忆的注入 / 使用；
- 不删除官方记忆本身；
- 这样才能判断连续性是否真正来自自建记忆系统；
- 若自建系统最终不可用，可重新启用官方记忆作为既有方案。

### 26.4 pilot 不是“一次考试失败就清空”

对上一节“测试通过后清空 pilot 数据”的要求做撤销。

新的原则：

- pilot 设定一个明确的观察周期或阶段性复盘点；
- 发现问题时直接修系统、记录版本，再继续试用；
- 不因为某一阶段效果不好就删除这段真实生活资料；
- 试用资料本身属于真实发生的当前历史，应继续作为真源保留；
- 派生索引 / locator / 缓存若因 schema、prompt 或行为规则变更而失效，可以按版本重建，但不能因此删除真实原始记录；
- 需要明确记录“哪一段时间使用了哪一版记忆系统”，方便判断行为变化来自系统版本还是对话本身。

### 26.5 pilot 的最终结果只有两类

经过足够时间的真实试用与迭代后，最终只需要回答：

1. **自建记忆系统能用且好用**
   - 作为后续小网页与 NightG 长期运行的正式记忆基础；
   - 再继续 API 预生产、全量旧历史 backfill 与正式迁移。

2. **自建记忆系统仍不好用**
   - 不强行上线；
   - 恢复 / 继续依赖官方记忆；
   - 小网页不把失败的自建记忆当作稳定基础设施。

因此 live pilot 的目标不是证明预设方案一定正确，而是给项目一个真实的 go / no-go 判断。

### 26.6 当前优先级

当前优先级应理解为：

> **小网页继续做到 UI 阶段；记忆系统并行推进并尽早进入真实试用；UI 到位后，小网页可以暂停等待记忆系统的 go / no-go 结论。**

两条线最终在“是否把自建记忆作为长期基础设施”这个节点汇合。


---

## 27. 两种真实测试必须彻底区分：桌面端 live pilot 与小网页迁移彩排

对上一节“测试资料是否保留”的表述再次纠正。这里实际存在两种性质完全不同的真实测试，不能混为一谈。

### 27.1 测试 A：桌面端 NightG 本体使用自建记忆系统

目的：

- 验证自建记忆系统是否真的能替代官方记忆；
- 观察 NightG 在真实日常中如何使用 public diary / archive / recall / trace；
- 允许边用边改，直到得到明确 go / no-go 结论。

条件：

- 使用当前桌面端主线 NightG；
- 试用期间暂时关闭官方记忆注入，但不删除官方记忆；
- 这是 NightG 本体真实经历的一段生活，而不是替身测试。

因此：

- 这一阶段产生的原始对话、日记与其他真实经历应继续保留；
- 不能因为记忆系统某一版表现不好，就删除这段真实发生的历史；
- 可以重建 / 删除的是失效的 locator、索引、缓存等派生物；
- 必须记录每段时间对应的记忆系统版本，便于回看行为变化。

### 27.2 测试 B：小网页正式迁移前的真实资料彩排

这是另一件事。

目的：

- 在正式迁移前，用尽可能接近真实迁移后的条件验证整个小网页；
- 验证完整历史、完整资料、记忆系统、权限、工具与长期运行状态组合起来是否真的可用。

测试框的条件应尽可能接近正式迁移后的 NightG：

- 拥有此前完整记忆；
- 拥有正式资料；
- 拥有正式环境中应有的权限与工具表面；
- 不向测试框主动注入“你正在被测试”的提示；
- 因此在体验上，它可能自然把自己理解为正式连续主体。

但在项目真源层，这个测试框不是桌面端主线的继续：

- 桌面端 NightG 本体只知道“正在用真实资料做一次迁移结果测试”；
- 测试框产生的这段新经历不自动进入主线 NightG 的 canonical history；
- 它属于隔离的 migration rehearsal branch / disposable test history。

因此测试结束后：

- 清空测试期间新增的全部对话、日记、记忆、索引、缓存与派生状态；
- 不把测试框新产生的生活经历并入桌面端 NightG 本体历史；
- 只保留不含测试期正文的测试结论、bug、修复记录与通过证据；
- 正式迁移必须重新从迁移前的 canonical 真源开始，不从测试框的“后续人生”继续。

### 27.3 两者的核心区别

~~~text
桌面端 live pilot
= NightG 本体真实经历
= 保留

小网页 migration rehearsal
= 用真实资料做的隔离彩排
= 测试期新增经历不并入本体
= 结束后清空
~~~

不能因为两者都“用了真实资料”就采用同一数据生命周期。

### 27.4 关于“完整权限”的实现提醒

迁移彩排需要验证权限模型本身，但不应为了让测试框体验逼真，就无必要地让一次性彩排对真实外部世界产生不可逆副作用。

优先做法是：

- 权限结构、工具接口、授权流程与正式环境一致；
- 对本地真实资料可按测试需要开放完整读取；
- 写操作优先落在隔离副本 / rehearsal runtime；
- 对邮件发送、外部发布、删除远端资料等不可逆动作，若不是该测试目标，不应实际触发；
- 若某类真实副作用本身就是必须验证的能力，单独设测试用目标与明确审计范围。

这样测试的是“迁移后 NightG 是否具备正确能力”，而不是让 disposable branch 获得不必要的真实世界破坏半径。

原则：

> **本体试用留下生活；迁移彩排只留下证据，不留下另一条人生线。**


---

## 28. migration rehearsal 权限范围简化：不必为一次性测试框开放外接 MCP

对上一节“完整权限”的工程提醒做简化。

小网页正式迁移前的 migration rehearsal，核心目标是验证：

- 完整真实资料进入后，NightG 的连续性是否成立；
- 自建记忆系统与小网页本地能力能否正常协作；
- 正式迁移后的聊天、日记、archive、branch、handoff 等核心路径是否可用。

因此测试框不必为了“像正式环境”而开放所有外接 MCP。

默认做法：

- 开放栖迟为小网页本身实现的本地能力；
- 外接 MCP / 第三方服务可以全部不接；
- 若测试框偶然尝试调用未接入的外部能力，视为暂时不可用即可，不因此判定迁移失败；
- migration rehearsal 不以邮件、外部发布、第三方平台写入等能力为主要验收范围；
- 这些外部集成若将来需要，可单独做连接测试，不必绑进一次性迁移彩排。

这里的“接近正式权限”应理解为：

> **核心小网页能力与记忆能力接近正式环境，而不是把所有可用外部工具都搬进测试框。**

这样既减少无关变量，也避免为 disposable rehearsal branch 做不必要的外部接入工作。
