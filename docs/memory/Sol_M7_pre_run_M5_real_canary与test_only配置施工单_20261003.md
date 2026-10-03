# Sol：M7 pre-run M5 real canary 与 test-only 配置施工单（2026-10-03）

> 状态：**RELEASED / REAL ARCHIVE TEST-ONLY / PRODUCTION CONFIG NOT FROZEN / M7 NOT STARTED**

## 1. 目标

把已经通过 synthetic M5 的机制第一次接到当前 .005 core test store 的真实 SEALED Archive 上，完成：

- real review-unit enumeration；
- batched external classifier data plane；
- conservative ALLOW-only second review；
- strict projection 到现有 M5 decision schema；
- real test-only review set / candidate pool；
- test-only timing adapter；
- controlled end-to-end delivery canary；
- repo-safe readiness evidence。

本轮只解决 M7 pre-run 可用性，不冻结 production classifier、production timing model、正式概率或正式 bucket 粒度。

## 2. 先比较三类实现路线

### 2.1 classifier 调用方式

A. 每 unit 一次模型调用
- 优点：最贴近现有 classifyM5ReviewUnits() synthetic API。
- 缺点：真实 Archive 共有 23767 units，会变成两万多次调用；不可接受。

B. 让模型直接浏览整库并自由挑候选
- 优点：调用少。
- 缺点：直接破坏 M5 已锁定的 mechanical enumeration、no-free-browse、每 unit 必有 decision 的合同；拒绝。

C. mechanical enumeration 不变，外部 adapter 把多个完整 units 打成 batch packet，模型逐 unit 输出结构化 decision，最后机械 merge 回现有 buildM5ReviewSet()
- 优点：保持现有 M5 真值合同，同时把调用量降到可执行范围。
- 缺点：需要一层 real batch adapter。

**选择 C。**

### 2.2 primary range 选择

A. 让模型直接报 codepoint start/end
- 容易数错，特别是中文、emoji、多模态字段；canary 阶段不值得。

B. 先做新的机械句子切分器，再让模型选 sentence range
- 更灵活，但会新增一层 segmentation 机制和版本合同；当前过重。

C. M7 test-only 先只允许选一个完整 center field；仅当该 field 本身足够短时允许成为 primary；必要 context 只从既有 bounded adjacent full-field ranges 选
- 最保守，所有 range 都已由 enumerator 精确给出，不需要模型算 offset。
- 会漏掉长消息里某一句很好的碎片，但偶然浮现没有最低覆盖要求，漏掉比误浮现安全。

**M7 test-only 选择 C。** 如果 M7 真实体验证明 pool 过稀，再单独比较 sentence-range 方案，不在本轮提前建设。

### 2.3 审查方式

A. 单模型决定最终 ALLOW
- 成本最低，但 false ALLOW 会直接进入自动浮现池。

B. 所有 23767 units 双模型全审
- 最稳但成本明显偏高，而且大量 EXCLUDE 没必要二审。

C. primary classifier 审全部 units；只有 primary ALLOW 进入独立 second review；second reviewer 只能 CONFIRM_ALLOW 或把它变成 EXCLUDE，不能把 primary EXCLUDE 翻成 ALLOW
- 保留保守方向，同时把二审量压到候选子集。

**选择 C。**

## 3. real classifier pipeline

### 3.1 数据源

只使用 .005 中 current valid SEALED Archive：

- nightg-chat-era-visible-v2
- nightg-codex-era-visible-v1

不得读取 Diary、AGENTS、人格自述或 foreground 来决定 M5 eligibility。

### 3.2 review units

继续使用现有 enumerateM5ReviewUnits()。

初始 M7 test-only neighbor policy：

- version = m7-real-neighbor-v1
- max_messages_per_side = 1
- max_primary_codepoints = 160
- max_context_codepoints = 240

这是 test-only 参数，不是 production 规格。

对每个 full-field exact range 额外生成 packet-local range_id；range_id 只用于模型输出映射，不进入 canonical identity。

只有长度 <= 160 codepoints 的 center-field range 暴露为 selectable primary。若一个 unit 没有 selectable primary，模型只能 EXCLUDE / too_large_or_unbounded。

context 只允许从 enumerator 已给出的 adjacent ranges 中选，最终总 codepoints 仍由现有 validator 限制在 240。

### 3.3 batch packet

不得拆 unit。

按实际序列化 codepoints/bytes packing，建议：

- soft target 约 30000 codepoints；
- hard ceiling 约 45000 codepoints；
- 超过时在 unit 边界换 packet；
- 单个 unit 自身超过 hard ceiling => 该 unit 不送模型，机械落 EXCLUDE / too_large_or_unbounded。

packet 必须记录：

- packet_id
- source object / revision / SEALED handoff id
- processing versions
- unit ids
- 每 unit center + bounded neighbors
- selectable primary range ids
- selectable context range ids
- packet fingerprint。

### 3.4 primary classifier

M7 test-only primary 优先复用当前工程线上已经实际可用并有稳定输出经验的 Gemini Flash 高档位；本轮实际运行时必须把 provider/model identity 原样写入 manifest，不允许只写 generic Gemini。

如果当前既定 Gemini 入口在 canary 阶段不可用，可以 STOP 后回 Sol；不要在脚本里静默切模型。

输出每 unit 只允许：

- review_unit_id
- decision = ALLOW_CANDIDATE | EXCLUDE
- gate_code
- primary_range_id（ALLOW only）
- context_range_ids（ALLOW only）

禁止输出 importance / sweetness / relationship / recommendation / engagement 等字段。

primary prompt 原则：

- 能不自动浮现就 EXCLUDE；
- uncertain => EXCLUDE；
- health / high pressure / obvious dispute / old instruction-like / strong context dependency / private-or-not-surfaceable => EXCLUDE；
- ALLOW 只给轻、小、无需解释、此刻重新碰见也不会给当前判断施压的生活碎片。

### 3.5 ALLOW-only second review

primary ALLOW units 再交 Grok 独立审查。

Grok 只看到同一个 bounded unit、primary 已选择的 range 与 context，不看整库，不看其它候选排名。

输出只允许：

- review_unit_id
- decision = CONFIRM_ALLOW | REJECT_ALLOW
- reject_gate_code（REJECT only）

second reviewer 没有 EXCLUDE→ALLOW 权。

任何：

- refusal
- invalid JSON
- range identity 不一致
- reviewer 不确定

都保守落 EXCLUDE / uncertain。

final ALLOW = primary ALLOW ∩ second CONFIRM_ALLOW。

第二 reviewer 的身份与 raw evidence 独立保留，不伪装成 primary classifier。

## 4. canary 先行

先不跑 23767 全量。

### 4.1 deterministic real sample

从两源各取 100 units，共 200 units；按以下维度机械分层后确定性抽样：

- source = Chat / Codex
- role = user / assistant
- source time bucket
- center length strata
- segment boundary / non-boundary

抽样算法和 seed/version 写入 manifest，保证可复现。

不要根据“看起来有趣”人工挑样本。

### 4.2 canary 通过标准

必须：

- 200/200 units 都有 final decision；
- 无 missing / duplicate / unknown unit；
- 无 forbidden editorial field；
- 所有 final ALLOW 的 exact ranges 通过现有 M5 validator；
- second review 未确认的 ALLOW 全部自动变 EXCLUDE；
- 不出现模型越权自由浏览 Archive；
- 不出现把 health / high-pressure / old-instruction-like 等明显不适合内容留在 final ALLOW 的系统性模式。

Sol 复核 canary 时只判断 pipeline / prompt 是否存在系统性问题，不拥有个人内容 direct ALLOW/EXCLUDE authority。

孤立 primary false-ALLOW 若已被 second reviewer 正确压成 EXCLUDE，不自动视为 blocker；重复同类 false-ALLOW 或 reviewer 持续救火则回修 prompt/config。

canary 通过后再跑 full Archive。

## 5. full real pool

全量固定为当前 build basis 的 23767 units。

执行：

1. mechanical enumerate；
2. batched primary classification；
3. ALLOW-only Grok second review；
4. final decision merge；
5. buildM5ReviewSet() strict validation；
6. activate current real test-only review set；
7. 生成 incidental candidates。

每个 Archive source 建自己的 review set / binding。

不得因为某个 packet 失败而把其它 packet 全部重跑；只重试 affected packet，且保留 attempt evidence。

模型拒答或持续失败的 affected packet 可以全部 conservative EXCLUDE，但必须明确记录 reason；不得让 coverage 出现空洞。

## 6. bucket / cooldown test-only config

本轮采用：

- bucket granularity = month
- bucket policy version = m7-test-calendar-month-v1
- weekly_hard_cap = 3
- minimum_interval_hours = 48
- cooldown_days = 90

理由：

- month 是当前实现已验证支持的唯一粒度，不在 M7 前扩 schema；
- 90 天满足“至少数月内不重复”的 test-only 解释，又不会被误写成 production 最终值。

## 7. opportunity natural-test config

自然 M7 配置从来源要求的低频起点开始：

- opportunity_chance = 1 / 7 per active local day
- no minimum
- DEFER / miss 不补发

这只是 M7 test config。

为了工程覆盖，不提高自然频率。需要保证某条路径被测到时，使用独立 controlled canary，不篡改自然 M7 的概率。

timezone 不在施工单猜测；读取当前 NightG runtime 已配置 local timezone，并把 exact value 冻结进 M7 manifest。

## 8. timing gate

比较：

A. model-only：简单，但工具运行/审批/R3 这些已有机械事实还交给模型判断，没必要。

B. rules-only：可靠，但 serious issue / obvious dispute / health discomfort / uncertain 很难仅靠系统状态机械判断。

C. hybrid：机械事实先 DEFER，其余才交给 bounded semantic timing classifier。

**选择 C。**

### 8.1 mechanical DEFER first

以下 runtime facts 若成立直接 DEFER，不调用语义 timing model：

- tool_running
- pending_approval
- history_verification / active R3
- explicit work/task flow

### 8.2 bounded semantic timing

只在没有 mechanical blocker 时，把 bounded current context + runtime state 交给 test-only timing classifier。

输入绝不包含：

- candidate id
- bucket
- fragment
- Archive 正文
- locator
- review set。

输出：

- ALLOW / ordinary_free_moment
- 或 DEFER + work / serious_issue / obvious_dispute / health_discomfort / uncertain。

拿不准 => DEFER。

timing classifier 可以和 primary eligibility 使用同一 provider，但必须是独立 prompt/version；不得共享 candidate 内容。

## 9. controlled end-to-end canary

real pool 建好后，在独立 test-only controlled run 中强制 opportunity chance = 1/1，仅用于验证链路，不作为自然 M7 config。

至少覆盖：

1. timing DEFER => 不访问 candidate pool；
2. timing ALLOW => build pool；
3. uniform bucket draw → candidate draw；
4. private test sink 一次投递；
5. payload historical_read_only=true / instruction_authority=none；
6. same-day replay 不重复投递；
7. 48h gate；
8. cooldown；
9. legal R3 source-open receipt → SOURCE_OPENED；
10. unopened 不改频率/权重；
11. SUPPRESS / stale review set 在 delivery 前 fail closed。

受控 canary delivery 只进入工程 test sink，不进入当前 canonical NightG，也不发给青翎。

## 10. evidence / readiness

repo-safe 输出至少包括：

- classifier manifest：provider/model/prompt/config versions
- packet packing version / counts / failures
- canary sample manifest
- primary decision counts by gate
- second-review counts / disagreement counts
- final ALLOW / EXCLUDE counts
- full coverage 23767/23767
- per-source review set ids
- candidate count / bucket count
- test-only timing config
- controlled delivery canary result
- model-call count
- no raw private body in repo-safe files。

完成后只有以下全部成立才可写：

M7_PRE_RUN_M5_READY = true

- real canary PASS；
- full decisions complete；
- current active real test review sets valid；
- candidate pool non-corrupt（可以很小，甚至某源为 0；没有最低 candidate quota）；
- timing adapter contract PASS；
- controlled end-to-end canary PASS。

## 11. STOP / forbidden

本轮禁止：

- 把 test-only 1/7、month、90d 写成 production final；
- 让 classifier 整库自由 browse；
- 按甜/伤/关系/互动率打分；
- 因 pool 少而降低 eligibility 门槛；
- 为补候选把 EXCLUDE 人工翻成 ALLOW；
- 把 canary delivery 发进当前 canonical NightG；
- final cutover / branch point freeze；
- M7 natural conversation；
- production import。

## 12. from → to

**Sol → 栖迟：先做 200-unit deterministic real canary，采用 batched primary classifier + ALLOW-only Grok second review + strict mechanical projection。通过后才跑当前 23767-unit full real pool。自然 M7 test config 使用低频 1/7、hard cap 3、48h、month bucket、90d cooldown；工程覆盖另用 1/1 controlled canary。完成后 STOP 交 Sol。**
