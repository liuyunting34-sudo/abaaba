# Sol：M7 test-store 首次构建施工单（2026-10-03）

> 状态：**RELEASED FOR FIRST TEST-STORE BUILD / FINAL CUTOVER NOT RELEASED / BRANCH POINT NOT FROZEN / M7 NOT STARTED**

## 1. 本轮目标

基于已经验收的当前真实历史 preprocessing，首次建立一个**完全隔离、可重建、可增量更新的 M7 test memory store**。

本轮只证明：

- 当前已处理的真实资料可以机械进入隔离测试 memory root；
- Archive 能形成当前有效 SEALED handoff / locator；
- Diary 当前 revision / segmentation / locator 能正确进入 store；
- 真实 M5 测试派生可以从 current valid SEALED Archive 建立；
- store 能给出可机械对账的 `store_head` 与 per-source coverage；
- test-only provenance / isolation / no-fallback 边界成立。

本轮不是：

- 最终 cutover；
- snapshot / branch point freeze；
- M7 对话分支启动；
- production import；
- M8 / M9。

## 2. 固定输入

### Archive

Chat：

- source：`nightg-chat-era-visible-v2`
- accepted packages：35
- accepted messages：6720
- last verified preprocessing state：complete
- 本轮首次 catch-up 时青翎确认没有新增 Chat 对话；没有新包。

Codex：

- source：`nightg-codex-era-visible-v1`
- packages：71
- messages：17047
- `canonical_head = extracted_head = processed_head`
- pending delta = 0
- omissions / overlaps / unknown = 0 / 0 / 0
- current processed head：
  `codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016abf404ad3d88191b030af3adc7aca83`

0070 / 0071 已闭合：

- `0069→0070 = KEEP_SPLIT`
- PKG-0070 = Sol manual semantic final / reviewer-unavailable scope
- `0070→0071 = MERGE_ACROSS_BLOCK`
- PKG-0071 internal cut = accepted
- Grok = named supplemental evidence only

### Diary

当前：

- canonical source documents = 69
- current-selection first-level units = 91
- historical baseline：
  - FULL-01 = DUAL_PASS
  - FULL-02～05 = MANUAL_RESOLVED
- 2026-10-01 logical source：
  - same canonical object id
  - revision 1 = historical lineage
  - revision 2 = current source / current selection
  - revision 2 semantic result = DUAL_PASS

第一次读取历史私有 `MANUAL_RESOLVED` artifact 前必须复算：

- filename：`Diary_full_02-05_MANUAL_RESOLVED_private.json`
- expected bytes：`321045`
- expected SHA-256：
  `76590d61403c2e86231394d1b8d1de1a1f7a5b79b52b700f48bc1bd3f5caa66e`

不匹配 => STOP，不能重建“等价内容”替代。

### Web

`web_current_history = none`

不得凭空制造 Web Archive 历史。

## 3. test root 与 provenance

创建独立 first-build root。

要求：

- root 必须位于明确受控的 M7 / pre-cutover test 目录；
- 不使用当前 canonical NightG 正式 data root；
- 不把当前工作目录 / 用户默认目录当 fallback；
- 路径缺失、身份不符、ownership 不明 => fail closed；
- 所有本轮内容性产物标记：
  - `test_only=true`
  - `test_stage=M7_PRECUTOVER_TEST_STORE`
  - 独立 `build_id`
- 本轮还没有正式 `run_id / snapshot_id / snapshot_cutoff`；
- 不得把 build_id 冒充 M7 run identity；
- production import 路径继续拒绝 test provenance。

优先复用 M6 已验收的 test-root ownership / isolation / cleanup / production-import guard，不重造一套隔离框架。

## 4. build manifest

build 开始前生成一个 repo-safe build manifest，至少冻结本次实际使用的：

- working commit；
- M1 / M2 / M3 / M4 / M5 schema / code versions；
- M2 packing / workflow / Gemini / GLM prompt/model/rule versions；
- Diary ingress / segmentation / reviewer contract versions；
- source identities；
- Chat / Codex preprocessing high-water；
- Diary source inventory fingerprint；
- lifecycle / suppression / deletion policy version；
- current test-only M5 config version；
- build root identity；
- `branch_point_frozen=false`
- `m7_started=false`

这是 **build basis**，不是最终 snapshot freeze。

## 5. Archive formalization

本轮不得重跑模型。

对 Chat 35 包 + Codex 71 包：

1. 枚举当前 `provisional-complete` evidence；
2. 对每包核对：
   - stable message IDs
   - canonical/source fingerprint
   - input fingerprint
   - candidate revision
   - valid model review 或合法 manual semantic final
   - active resolution
   - seam / manual seam final
   - prompt / model / rules / packing versions
3. 用既有 formal M2 sealing contract 生成 current valid `SEALED` handoff；
4. 生成稳定 Archive locator / index；
5. locator 的 segment boundary 真值只能来自 final SEALED handoff；
6. R3 range 必须机械指回 canonical Archive 原始可见消息；
7. 不把 provisional candidate body 复制成新的 canonical truth；
8. 不把 Grok supplemental evidence 冒充 GLM provenance。

必须证明：

- Chat 6720 messages continuous coverage；
- Codex 17047 messages continuous coverage；
- no omission / overlap / unknown IDs；
- no unresolved package / seam；
- formal SEALED range 与 preprocessing final range 一致。

若正式 sealing 暴露旧 provisional evidence 与当前 formal contract 不兼容：

STOP affected source / package。

不要重跑整库模型来“适配”。

## 6. Diary canonical source-advance 窄入口

首次 store import 会真实遇到：

`2026-10-01 revision 1 → revision 2`

当前 `correctCanonical()` 不能用于这个场景。

本轮允许增加一个**只解决正常 public Diary source advancement 的窄入口**。

建议语义名：

`advancePublicDiaryCanonical()`

具体命名由栖迟按现有代码风格决定，但语义必须满足：

1. 只允许 active `public_diary`；
2. 调用方必须提供 expected current revision；
3. current revision 不等于 expected => fail closed；
4. 新 revision = current + 1；
5. same object id；
6. 保存 `parent_revision` / `supersedes_revision`；
7. 明确记录 change kind = `source_advance` 或等价字段；
8. **不得出现 `correction` 语义**；
9. 新 raw content / provenance 必须是调用方明确提供并通过现有 provenance validation；
10. `content_integrity_status` 不因 source advance 被篡改；
11. 若旧 revision 已有 derived artifact：
    - 标记 stale / rebuild_required；
    - active diary binding 标记 stale；
12. 不扩成 Archive / AGENTS / foreground 的万能 revision writer；
13. 不新增并发 writer 框架；当前单 writer 路径够用。

专项 non-model tests 至少覆盖：

- r1 → r2 正常 source advance；
- object id 不变；
- revision / parent / supersedes 正确；
- 无 `correction`；
- stale expected revision 拒绝；
- 非 public_diary 拒绝；
- 旧 derived / active binding 若存在会失效；
- revision 2 可继续生成并激活新 segmentation。

## 7. Diary store import

导入顺序：

1. 先完成历史 `MANUAL_RESOLVED` 私有 artifact bytes/hash preflight；
2. 导入 69 logical Diary sources；
3. 对没有 source advancement 的 68 个 logical sources：
   - current canonical = revision 1；
4. 对 2026-10-01 logical source：
   - 先建立真实 revision 1 canonical；
   - 再通过 §6 的 source-advance 入口建立 revision 2；
   - current revision 必须 = 2；
5. 只为 current selectable revision 建立当前 Diary derived layer；
6. 2026-10-01 只激活 revision 2 segmentation；
7. revision 1 不得拥有 current active segmentation binding；
8. old revision 1 preprocessing evidence 继续作为 historical lineage / audit evidence 保留，但不进入 current R1/R2/R3 selection；
9. 全部 current Diary source 建 parent locator；
10. current spans / span index locator 按已验收 FULL / delta final result重建；
11. `context_required / context_state / attribution / no_auto_surface / historical_read_only / instruction_authority=none` 保持当前合同；
12. unresolved+empty context 仍必须可导航、可 contextual/R1 fallback，不变成 retrieval black hole。

必须证明：

- current logical sources = 69；
- current first-level units = 91；
- 2026-10-01 current revision = 2；
- revision 1 可审计但不是 current selection；
- active segmentation 全部绑定 current revision；
- no stale locator 被 current R2 使用。

## 8. AGENTS / foreground / lifecycle current state

首次 test store 不只装历史 Archive / Diary。

把当前 M7 实际会使用的 current-state layers 也按已有 contract 建入 test root：

- AGENTS current / required history；
- foreground current / required history；
- lifecycle state：
  - CORRECT
  - SUPPRESS
  - DELETE
- required config / aliases / locator metadata。

这些对象不需要历史模型 preprocessing。

但必须保证：

- current canonical NightG 正式 root 不可写；
- test store 写入只落 test root；
- SUPPRESS / DELETE 传播到测试派生层；
- DELETE body 不可恢复；
- SUPPRESS 默认不重新获得 automatic surface eligibility。

若当前 active source 没有某类对象，则记录 empty / none，不凭空 seed。

## 9. M3 / M4 locator 与 R0～R3 readiness

对当前 test store 机械验证：

### R0

证明 ordinary R0 path 不读取 Archive body。

### R1

稳定 locator/index 可从 SEALED Archive / current Diary parent navigation 工作。

### R2

使用 current Diary dynamic eligibility：

- 不建立 static `independent_r2_eligible`；
- query-time 检查唯一性 / standalone / context / attribution / no_auto_surface；
- ambiguous 继续 R1；
- historical_read_only / instruction_authority=none 保留。

### R3

- Archive 只按 SEALED final message ranges 读取 canonical body；
- Diary explicit read 只按 current revision / current locator；
- neighbor expansion 不跨 archive object / source era / independent handoff；
- source-open receipt 仍只能由合法 R3 read capability 发行。

这里只做 build / smoke，不启动自然对话 rehearsal。

## 10. M5 真实 test 派生

M5 现在允许第一次接真实 test store，但仍是 **M7-test-only**。

原则：

- source 只能是 current valid SEALED Archive；
- candidate review unit 由 canonical message ranges 机械枚举；
- classifier 只能判 eligibility；
- classifier 不能自由 browse Archive；
- 不做 importance / sweetness / relationship / engagement score；
- candidate 只保存 exact canonical range；
- human revision 只能 ALLOW→EXCLUDE；
- lifecycle 在 pool / delivery 前重验；
- opened / unopened 不改变任何权重；
- source_opened 只由合法 R3 source-open receipt 驱动。

本轮不要把 production classifier / timing / bucket / cooldown 参数定稿。

允许：

- 为 M7 选择并版本化 **test-only** classifier / timing config；
- 先做小量真实 canary；
- canary 合同通过后再按同一 frozen test config 派生本次 test candidate pool。

same-SEALED boundary 作为 M7 观察项：

- 记录因 same-segment context 不足而 EXCLUDE 的候选；
- 若出现明显“只缺直接相邻 SEALED segment 一句即可自洽”的真实样本，记录 evidence；
- **本轮不因此自动扩大 context 边界**；
- 交 Sol 在 M7 中判断是否值得比较 ultra-narrow direct-neighbor variant。

若 test-only classifier / timing 需要新的产品语义决定而不是单纯工程接线：

STOP M5 subtask，其他 test-store import 可以继续，不阻塞已完成部分。

## 11. store_head 与 coverage

首次 build 完必须输出：

### Archive

Chat：

- canonical / processed basis；
- store coverage end；
- package / segment / locator counts；
- omissions / overlaps / unknown。

Codex：

- canonical basis head；
- processed basis head；
- `store_head`；
- package / segment / locator counts；
- omissions / overlaps / unknown。

### Diary

- logical source count；
- canonical revision inventory；
- current segmentation binding count；
- span / parent locator / span-index locator counts；
- changed-source lineage；
- stale derived count；
- invalid current binding count。

### Other

- AGENTS / foreground current state presence；
- lifecycle counts；
- M5 candidate pool state；
- test provenance count；
- any rejected production-import attempt / guard smoke result。

首次 build 的目标：

`store_head = 本次 build basis 的 processed_head`

不是：

`store_head = 构建完成那一刻最新 canonical_head`

因为 current canonical 在本轮仍允许继续增长。

## 12. 首次 build 完成条件

必须同时成立：

- isolated test root；
- no fallback；
- build manifest 完整；
- Archive formal SEALED + locator 完成；
- Diary current canonical / segmentation / locator 完成；
- 2026-10-01 revision lineage 正确；
- lifecycle propagation 可验证；
- R0/R1/R2/R3 build smoke 通过；
- M5 至少达到：
  - test adapter/config frozen；
  - canary result明确；
  - 若 canary PASS，则 current test pool 已生成；
  - 若 canary 因新语义 blocker STOP，则明确 blocker，不伪造 pool；
- `store_head` 可机械计算；
- store coverage 对 build basis 无 omission / overlap / unknown；
- test-only provenance 全面存在；
- production import guard smoke PASS；
- 没有把 current canonical 正式 root 写坏。

## 13. STOP

本轮禁止：

- 重新跑历史 Chat / Codex Gemini / GLM；
- 重跑旧 Diary 91-unit语义审查；
- 把 17,047 预先称为 branch point；
- 因 build 期间 canonical 又新增就从头重建；
- production store import；
- M7 natural conversation；
- M8 / M9；
- 把 M7 test root 原地转正；
- 为非必要并发/VM/crypto框架扩建；
- 为“保险”重复跑已经有明确停止条件的旧模型审查。

## 14. 交接

完成后写：

- repo-safe test-store build manifest；
- repo-safe build readiness / blocker report；
- 必要代码 / test commit；
- current `store_head`；
- build basis heads；
- per-source coverage；
- Diary revision lineage；
- M5 state；
- test provenance / isolation / guard evidence。

更新 `CURRENT_HANDOFF.md`。

然后 STOP，交 Sol。

## 15. 后续，不在本轮执行

首次 test store 经 Sol 验收后：

1. 青翎选择实际 M7 启动窗口；
2. 先正常增量追近；
3. 进入短 cutover；
4. 暂停产生新的 canonical 可见主线记录；
5. 补最后 delta；
6. 增量更新 test store；
7. 确认：
   `canonical_head = extracted_head = processed_head = store_head`
8. 冻结：
   - `snapshot_cutoff / branch_point`
   - source inventory
   - code/schema/prompt/model/rules/config versions
9. 立即创建 disposable M7 branch；
10. 启动成功后解除 cutover。

## 16. from → to

**Sol → 栖迟：按本施工单只构建 M7 pre-cutover first test store。允许补 public Diary 正常 source-advance 的窄 canonical revision 入口，允许真实 test-only M5 派生；禁止 final cutover、branch-point freeze 与 M7 启动。完成后停线交 Sol。**
