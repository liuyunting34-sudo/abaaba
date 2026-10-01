# Sol：Diary PRE-CANARY 返修复核与最后三项窄修（2026-10-01）

> 状态：**ACCEPTED EXCEPT THREE NARROW FAIL-CLOSED FIXES / CANARY STILL LOCKED**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY_REAL_DATA PRE-CANARY / M7_NOT_STARTED**
>
> 审查对象：
>
> - `docs/memory/栖迟_Diary_PRE_CANARY最小返修与规则快照交接_20261001.md`
> - `docs/memory/diary-rules/*`
> - 本轮 real Diary ingress / canary / M4 / tests
>
> 当前证据：
>
> - 定向：47/47 PASS
> - 全仓 non-model：195/195 PASS
> - 模型调用：0
> - 三类真实 canary：NOT RUN

## 1. 上一轮 A～I 与两项小修的验收结果

上一轮返修主体**接受**。

已确认：

- 公开脚本不再含真实本机绝对路径默认值；
- 当前仓库检索未发现 `C:\Users\`、`E:\22334455`、真实资料根等已知路径片段；
- daily stable identity 已改为 `daily:v0.4:YYYY-MM-DD`，filename 只保留来源元数据；
- 同 generation/date 多文件会 fail closed；
- first-read boundary 已支持 `line marker + Unicode codepoint offset`，可以表达同一行内部 exact boundary；
- theme-only 合法 history query 已可进入 R1；
- theme-only 明确不能升级 R2；
- broad theme-only 不扫 69 篇 canonical 正文；
- parent canonical scan 已变成 narrow-source fallback，且同 object 有 span match 时不重复 parent candidate；
- primary / review JSON 已改成 exact allowlist；
- context preflight 已去掉魔法 600k 默认值，改为显式预算、来源、版本、output reserve、hidden overhead reserve、safety margin；
- first-read AGENTS / Skill exact snapshot 已入 repo-safe 规则快照；
- panel 启动时会对本机实际 first-read AGENTS / Skill / second-read rules 做 SHA-256 一致性门禁；
- second-read 已有独立 thin-review rules，不再置于 first-read-only AGENTS 职责中；
- derivation evidence 已保留 model / prompt / config identity；
- 规则同步稿 pending 文案已清理；
- legacy first-level unit set 已增加首尾与相邻 coverage 断言；
- 当前真实 canary 仍未运行。

以上不重开。

## 2. 最后窄修 A：`context_state` 目前仍可能接受矛盾 / 缺失状态

当前 first-read validator：

- `context_required=true` 时，如果 `context_state` 缺失或写成其它未知值，并不会立即 fail closed；
- `context_required=false` 时，即使模型输出 `context_state="resolved"` / `"unresolved"`，程序会静默归一成 `not_required`。

这会造成：

> 模型实际没有严格遵守合同，但 canary 仍可能被程序“修好后”继续通过。

这与本轮“canary 要真实验证模型是否遵守合同”的目标冲突。

### 最小修复

不改 AGENTS / first-read Skill 产品语义，只收紧输出合同：

- 每个 primary span 必须显式输出 `context_state`；
- `context_required=false` → **只能** `context_state="not_required"`，且 `required_context=[]`；
- `context_required=true && context_state="resolved"` → 必须有至少一个合法 context range；
- `context_required=true && context_state="unresolved"` → `required_context=[]`；
- 其它组合全部 reject。

同时更新 panel 的 primary JSON contract，把 enum 写成：

`not_required | resolved | unresolved`

新增负例：

1. required=true + missing state → reject；
2. required=true + unknown state → reject；
3. required=false + resolved/unresolved → reject；
4. not_required + non-empty context → reject。

## 3. 最后窄修 B：FLAGGED 的 flag 位置必须真实可指向

当前 review validator 虽然要求 flag 包含：

- unit_id
- span_index
- issue
- suggestion

但没有验证：

- unit_id 是否属于当前 primary；
- span_index 是否真的落在对应 unit 的候选 span 范围内。

因此 GLM 即使返回：

> 一个不存在的 unit / 不存在的 span index

当前仍可能形成合法 FLAGGED review。

这会让后续 Sol 收到一张“指出问题但位置不存在”的错题纸。

### 最小修复

把 flag 位置合同收紧为：

- `unit_id` 必须存在于当前 primary；
- `span_index`：
  - 若问题绑定现有 candidate，必须是 `0 <= index < span_count` 的整数；
  - 若问题本身是“遗漏了一个自然单元 / gap 中存在未被任何现有 span 承载的 meaning-changing residual”这种**没有现成 span 可指**的 unit-level 问题，允许 `span_index=null`；
- 其它值 reject。

同步最小修改：

- second-read thin-review snapshot；
- rules snapshot hash manifest；
- panel review contract；
- validator；
- 定向测试。

不要改变 second-read 的职责，不增加全文替换输出。

## 4. 最后窄修 C：当前 `SOL_RESOLVED` 落盘入口应先 fail closed

当前 `buildFinalDiaryPlan()` 接受：

`final_status = SOL_RESOLVED`

但函数没有接收“Sol 最终修改后的 span / boundary / metadata”这一份真实 final payload。

如果未来 GLM FLAGGED、Sol 改了某个 boundary，而程序只看到：

- 原 first-read candidate；
- FLAGGED review；
- `SOL_RESOLVED` evidence；

当前函数仍可能把**原 candidate**当 final plan 继续构建。

这不是 canary 本身的模型调用 blocker，但属于当前代码中已经存在的危险入口。

### 当前阶段只做 fail-closed，不扩建 manual resolution 系统

本轮不要顺手实现完整 Sol resolution pipeline。

只需：

- `buildFinalDiaryPlan()` 遇到 `SOL_RESOLVED` 时明确 STOP；
- 错误信息说明：manual Sol final payload path 尚未在 PRE-CANARY 阶段实现；
- PASS 路径继续工作；
- FLAGGED canary 仍按既定规则交 Sol，人类裁决后再决定正式 manual-final 数据结构。

完整 `SOL_RESOLVED` 落盘合同停车到：

> 三类 canary 若真实出现 FLAGGED，或全量 91-unit 施工前的必需补口。

这样既避免当前错误落盘，又不在 canary 前提前造一套尚未被真实案例验证的人工裁决框架。

## 5. attribution anchors 本轮不新增 blocker

静态复核时注意到：

- validator 当前只严格约束 `single_anchor=1`、`multi_anchor>=2`；
- 没有强制 `self_contained / diary_overall / unclear` anchors 必须为空。

但当前 AGENTS / Skill 已明确：

> anchors 只保留准确归因所需的最小锚点，不是实体清单。

这一项先让三类 canary 提供真实模型证据。

原因：

- 目前没有真实模型输出证明该规则仍系统性失效；
- 现在预防性继续扩 enum/validator，容易把语义合同收得过早；
- 若 canary 出现 `self_contained + 无必要 anchors` 等稳定混淆，再基于真实证据做最小修正。

因此本项**观察，不阻塞 canary**。

## 6. context preflight 当前接受范围

当前 preflight 采用 codepoint accounting + 显式保守预算，而不是声称知道隐藏 system/developer 的精确长度。

本轮接受这种证据形式，前提是正式 canary 启动参数必须记录：

- budget source；
- budget version；
- effective input budget；
- output reserve；
- hidden runtime overhead reserve；
- safety margin；
- component counts；
- preflight identity。

这不是 token-level 精确证明，而是当前 canary 的保守 fail-closed 门。

不要求在 canary 前建立 tokenizer 产品。

第二读 context-capacity 的完整生产化门暂不扩建；三类 canary 每次仅一个 first-level unit，先观察真实输出与体量。全量 batching 前再按真实 canary 证据决定是否需要同样门禁。

## 7. 修复后验收

栖迟只需完成 §2～§4 三项窄修：

1. context_state 组合 fail closed；
2. FLAGGED flag 指向合法 unit/span，允许 unit-level `span_index=null`；
3. `SOL_RESOLVED` 当前 build path 明确 fail closed。

然后：

- 更新受影响的 second-read snapshot / hash；
- 跑相关定向测试；
- 跑一次全仓 non-model regression；
- node syntax check；
- 证明三类 canary 仍 **NOT RUN**；
- 模型调用数仍 0。

无需：

- 重做 ingress inventory；
- 改 daily identity；
- 改 date_scope；
- 改 first-read AGENTS / Skill；
- 改 R1/R2 产品语义；
- 调 Gemini / GLM；
- 建完整 manual-resolution pipeline；
- 处理 91 units；
- 启动 M7。

## 8. Canary 放行条件

上述三项通过后，若没有新的真实合同冲突：

> **PRE-CANARY ACCEPTED / THREE REAL CANARIES RELEASED**

放行范围仍只有：

- legacy single-date；
- legacy source-date-range；
- daily document。

每类：

- Gemini 第一读最多 1 次；
- GLM 第二读最多 1 次；
- FLAGGED 交 Sol；
- 不重跑；
- canary 验收前不进入 91-unit 全量。

## 9. from → to

**Sol → 栖迟：上一轮 A～I 与两项小修主体接受。当前只剩三项 PRE-CANARY 窄修：收紧 `context_state` 三态组合；校验 FLAGGED flag 必须指向真实 unit/span，并允许 unit-level omission 用 `span_index=null`；在完整 manual-final 合同尚未设计前，让 `buildFinalDiaryPlan()` 对 `SOL_RESOLVED` fail closed。修完后跑定向 + 一次全仓 non-model regression，保持真实 canary NOT RUN / model calls=0，再交 Sol。不要改 first-read AGENTS / Skill，不要扩建 manual resolution，不要跑 91 units，不要启动 M7。**