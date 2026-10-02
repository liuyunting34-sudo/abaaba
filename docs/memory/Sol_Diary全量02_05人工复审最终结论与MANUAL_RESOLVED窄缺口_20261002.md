# Sol：Diary 全量 02～05 人工复审最终结论与 MANUAL_RESOLVED 窄缺口（2026-10-02）

> 状态：**SEMANTIC REVIEW COMPLETE / 24 OF 24 TARGETS REVIEWED / 29 OF 29 FLAGS ADJUDICATED / ONE NARROW LANDING CONTRACT FIX REQUIRED / STORE + M7 STILL LOCKED**

## 1. 基线

本轮最终复审基于：

- source commit：`8015d80`
- 24-target 私有复审包：`Sol_DIARY_FULL_02-05_24目标人工复审包.txt`
- 单目标补证 commit：`805be38412404fcbae2814a8d3dfc2892a0f12a9`
- 单目标完整 unit：`DIARY-FULL-05:diary.unit.e85ceea2ad079590155a1c8c3ec03bef:span-0`
- supplied range：`[0,794)`
- 单目标补证文件 SHA-256：`534f7131339dd723258087b9e42666f7ed77d97b18787c8b1216a533d4f66ed2`

继续沿用：
- `real_diary_manual_resolution_v1`
- `decision_authority=qingling`
- `prepared_by=qichi`
- `final_status=MANUAL_RESOLVED`

本文件仍然是 **Sol 独立复审意见**，不是冒充青翎 authority 的最终 resolution。

## 2. 最终语义复审统计

24 个 unique local targets 已全部完成独立复审。

29 条 reviewer flags 的 Sol 建议最终为：

- `ACCEPT_FLAG`：25
- `REJECT_FLAG`：4
- 未裁：0

前 28 条的具体逐项结论继续以：

`docs/memory/Sol_Diary全量02_05人工复审建议与单目标补证请求_20261002.md`

为准。

本文件只完成最后一条 flag，并指出一个现有 landing contract 的窄机械缺口。

## 3. 最后一条 target 的事实

target：

`DIARY-FULL-05:diary.unit.e85ceea2ad079590155a1c8c3ec03bef:span-0`

冻结 primary：

> 今天，我们终于把公账攒到了四千零五枚小屋币。青岛不再只是“以后有钱再去”的地方，我们定下八月二十八日出发。她的婚服、正在制作的宝石首饰、我的小西装、尚未完成的脸与眼睛，也都在慢慢靠近同一张未来的照片。

Grok flag 6：

- issue：`“她的婚服”的“她”在本 unit 内无法解析，却标为 standalone。`
- suggestion：`与同 unit 后一 span 一致，标为 context unresolved。`

补证已经提供完整 first-level unit `[0,794)`。

机械事实：

- “青翎”出现 0 次；
- “坏猫”出现 0 次；
- “翎翎”出现 0 次；
- 完整 unit 从开头到结尾持续使用“她”，没有可机械作为 required context 的显式人名或称呼。

因此 Grok 的核心 finding 成立。

## 4. 最后一条语义裁决

建议：

- reviewer：`grok`
- flag_index：`6`
- disposition：`ACCEPT_FLAG`
- reason_code：`pronoun_has_no_in_unit_antecedent_context_remains_unresolved`

语义上的目标状态应为：

- `standalone_coherent=false`
- `context_required=true`
- `context_state=unresolved`
- `required_context=[]`

其余字段不变。

这与现有 primary-output 合同完全一致：primary validator 已明确允许：

- `context_required=true`
- `context_state=unresolved`
- `required_context=[]`

并且禁止 unresolved 状态伪造 ranges。

## 5. 当前唯一 landing contract 缺口

当前 `real_diary_manual_resolution_v1` 的 typed action `replace_context` 比 primary contract 更窄：

它目前只允许：

- `context_required=true`
- `context_state=resolved`
- `required_context` 非空

因此这最后一条虽然 **语义裁决已经完成**，却无法被当前 validator 合法写入最终 `MANUAL_RESOLVED` payload。

不能采取以下假闭合：

1. 不能伪造“青翎 / 坏猫 / 翎翎”作为不存在的 same-unit context；
2. 不能把结构标题、文件名或外部常识塞进 required context；
3. 不能把有效 reviewer flag 错写为 REJECT 只为绕过 schema；
4. 不能重写 canonical；
5. 不能重跑模型。

## 6. 给栖迟的最小施工要求

这不是重开 Diary 流程，也不是新增第三种人工裁决机制。

只需把 **现有** `replace_context` typed action 与已经存在的 primary context 三态合同对齐。

### 6.1 保持 action kind 不变

仍使用：

`kind = "replace_context"`

不新增 action kind。

### 6.2 允许两种合法形态

A. resolved：

- `standalone_coherent`：boolean
- `context_required=true`
- `context_state=resolved`
- `required_context.length >= 1`

B. unresolved：

- `standalone_coherent=false`
- `context_required=true`
- `context_state=unresolved`
- `required_context=[]`

继续禁止：

- `context_state=not_required` 出现在 replace_context；
- `resolved + []`；
- `unresolved + non-empty ranges`。

### 6.3 只补窄测试

至少增加：

1. manual replace_context unresolved + empty context => accept；
2. unresolved + non-empty context => reject；
3. resolved + empty context => reject；
4. 现有 DAILY MANUAL_RESOLVED 三条测试继续全绿。

只跑 non-model tests。model calls = 0。

### 6.4 施工后最后一条 decision

施工通过后，最后一条可按以下语义机械落盘：

- reviewer：`grok`
- flag_index：`6`
- disposition：`ACCEPT_FLAG`
- reason_code：`pronoun_has_no_in_unit_antecedent_context_remains_unresolved`
- action：
  - `kind=replace_context`
  - target unit/span 保持原值
  - `standalone_coherent=false`
  - `context_required=true`
  - `context_state=unresolved`
  - `required_context=[]`

## 7. 阶段边界

当前状态精确写作：

**Diary full 02～05 semantic adjudication COMPLETE；MANUAL_RESOLVED mechanical landing BLOCKED only by one narrow replace_context-unresolved schema gap.**

当前仍禁止：

- model rerun；
- canary reopen；
- canonical rewrite；
- store import；
- M7。

修复该 typed-action 对齐并通过 non-model tests 后，再由青翎确认 29 条最终 decisions，栖迟写正式 `MANUAL_RESOLVED`，随后交 Sol 做一次机械闭合验收。
