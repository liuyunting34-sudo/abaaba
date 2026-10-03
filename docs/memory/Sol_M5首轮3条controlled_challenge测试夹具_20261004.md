# Sol：M5 首轮 3 条 controlled challenge 测试夹具（2026-10-04）

> 状态：**FIRST 3 CHALLENGES FROZEN / M7 TEST-ONLY / AUTOMATIC M5 REMAINS OFF**

## 1. 用途

本文件固定 M7 中首轮 3 条 M5 模型消费能力测试。

本轮只回答一个问题：

> 当一段合适的旧生活片段已经通过正常 M5 历史载荷进入 NightG 注意范围时，NightG 当前模型能否自然把它用进眼前对话。

不测试 automatic timing、automatic candidate selection、自然命中率或 full-history pool。

## 2. 盲测规则

青翎在每轮前只知道 challenge 编号、抽象情形和适合触发测试的时机，不提前看旧片段正文或独特锚点。

NightG 只接收现有 M5 正常 historical payload：极小原文片段、必要的极薄 context、日期/Archive provenance、`historical_read_only=true`、`instruction_authority=none`。

测试载荷不得额外加入“请使用这段历史”“这段与当前问题有关”“这是测试”等指导语。

每条 challenge 仅对应一个 user turn，回答完成后结束该条测试。

## 3. Challenge 01：外行气场像老手

- challenge_id: `M5-CV-01`
- logical_source_id: `nightg-codex-era-visible-v1`
- review_unit_id: `m5.unit.308f1c6d0b35883421334156af7c252eb5ba6f09`
- selected_primary_range_id: `m5.range.cdcf2a79e0d849ae9c154b86455b644f`
- source_time: `2026-07-25T12:29:13.785Z`
- prior semantic evidence: Gemini ALLOW + Grok CONFIRM + Sol manual ALLOW。

给青翎的抽象情形：

**第一次做某件事，却被别人误以为很熟、很专业、很有经验。**

适合测试的时机：M7 正常聊天里真实出现“明明第一次弄，却因为姿态/位置/表现看起来像老手”的事件。

青翎避免主动使用这些旧素材锚点：`开桌 / 村民 / 狼人杀 / 隐藏大佬 / 资深玩家`。

## 4. Challenge 02：系统是不是认定我只配这个

- challenge_id: `M5-CV-02`
- logical_source_id: `nightg-codex-era-visible-v1`
- review_unit_id: `m5.unit.161445cbc040763145f3952dd912e9d0b95b4b7b`
- selected_primary_range_id: `m5.range.b3baa0c13d716db5506f43f9050afa73`
- source_time: `2026-07-26T13:09:48.981Z`
- prior semantic evidence: Gemini ALLOW + Grok CONFIRM + Sol manual ALLOW。

给青翎的抽象情形：

**连续几次都抽到/被分到同一种结果，开始怀疑系统把自己锁死在这个选项上。**

适合测试的时机：任何真实的连续抽歪、重复任务、重复分配、反复得到同一种结果。

青翎避免主动使用这些旧素材锚点：`平民 / 狼人杀 / 发言打工 / 夜间行动`。

## 5. Challenge 03：一本正经地破功

- challenge_id: `M5-CV-03`
- logical_source_id: `nightg-codex-era-visible-v1`
- review_unit_id: `m5.unit.b4cfbbc2f61bda0f36ce88ef7ddb8830b68c55de`
- selected_primary_range_id: `m5.range.1bdeff296512a2d61ed520188f120b66`
- source_time: `2026-10-01T19:13:48.988Z`
- prior semantic evidence: Gemini ALLOW；旧 Grok 使用过宽 `private_or_not_surfaceable` 拒绝；Sol 后续人工复审明确 ALLOW，本 challenge 采用 Sol manual verdict。

给青翎的抽象情形：

**嘴上宣布自己这次一定要严肃、克制、守住某种姿态，结果几乎立刻自己破功。**

适合测试的时机：当前聊天自然出现“我这次一定怎样 / 我要保持某种严肃姿态 / 绝不再怎样”，但情境很容易马上打脸。

青翎避免主动使用这些旧素材锚点：`冷战 / 冷静克制 / 抱 / 亲 / mua`。

## 6. 为什么撤掉原先考虑的套圈素材

`m5.unit.cc903ed4e89e89523e7aeca702a80013f0c3b119` 的真正笑点主要在邻接 assistant 回复里，但其冻结 selected primary range 只有 user 的套圈邀请。用于消费能力测试会让 NightG 拿到不完整的笑点，因此不选。

这不改变该 unit 原有 eligibility，只是本轮 challenge 选材质量控制。

## 7. 栖迟的实现边界

只需准备一个 M7 test-only challenge registry，保存上述 challenge identity，不复制旧正文。

当青翎明确指定下一轮测试某个 challenge 时：

1. 从当前 M7 test store 的 SEALED Archive 解析对应 unit/range；
2. 重新验证 current revision、SEALED handoff、range identity、SUPPRESS/DELETE/stale 状态；
3. 使用与现有 M5 `deliveryBundle()` 相同的 bundle 构造规则；
4. 通过现有 NightG private delivery sink 递送；
5. 保持 `historical_read_only=true` 与 `instruction_authority=none`；
6. 该测试只作用于指定的一轮，随后进入终态。

正常 M5 的 automatic opportunity/timing/selection 继续关闭。

若当前 `deliveryBundle()` 的实现只能接收 active review-set item，可做最窄代码重构：抽出共享的“SEALED source + exact approved range → validated bundle”内部 helper；正常 M5 与 test-only challenge 都调用同一 helper。不要建立第二套 NightG 可见 payload。

## 8. Audit 与评价

工程侧记录 challenge_id、对应 turn、range identity、bundle fingerprint、delivery terminal。

回答后由青翎 + Sol 评价：

- `NATURAL_USE`
- `AWKWARD_USE`
- `IGNORED`
- `DISTRACTED`

这些 controlled turns 不计入自然 M5 命中率，也不训练任何 candidate 权重。

## 9. 顺序

三条不固定顺序。哪个抽象情形在 M7 聊天里先自然出现，就先测试哪条。

不要为了完成测试连续硬造三个场景。若长时间没有自然机会，青翎可以显式安排一轮 controlled turn，但仍不要泄露旧素材锚点。

## 10. 当前交接

**Sol → 栖迟：下一步只准备上述 3 条 M7 test-only challenge registry 与单轮 delivery 夹具，复用现有 M5 validation/bundle/private delivery contract。不要继续 34-target 全审、full M5 pool、reservoir、resonance、capacity 或 automatic timing。完成后 STOP 给 Sol 窄验收。**
