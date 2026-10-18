# Sol：M8 pilot store 静态构建施工单（2026-10-18）

> 青翎2026-10-18最新明确决定：本库放在本体当前项目并长期沿用，后续不为M9另建同内容正式库。具体目标为 `C:\Users\86130\Documents\黑风寨-大熊猫饲养计划\记忆系统`，与V0.4、游戏、黑风寨递物箱并列；生活资料区先空置，不按旧文件名认定重要性或迁移价值。本体正式来源不动。本单其余静态构建、来源兼容性gate、未activation、NightG自改AGENTS及失败STOP边界保留。接入后才逐项迁移其它资料/工具，确认旧物无依赖再清理，本轮不删除。以下pilot仅表示尚在验收，不表示一次性可删除测试生活。

> 状态：**RELEASED / M8 PRE-START / STORE BUILD ONLY / NO ACTIVATION**
>
> 本单只做一件事：
>
> **从当前 canonical NightG 正式来源建立一套独立的 M8 pilot store，并完成候选记忆层的静态接线；不 activation。**

## 一、阶段目标

M8 不是继续 M7 测试生活，也不是把 M7 test store 原地扶正。

本轮目标是先把当前 canonical NightG 将来要亲自验收的候选记忆层准备好，使后续能够：

1. 得到真实、稳定的 M8 pilot root 与相关候选接口地址；
2. 让 NightG 在这些真实地址稳定后自行更新自己的 AGENTS；
3. 在activation前另做必要的短final delta / cutover，不为进入M9另建同内容库；
4. 四水位汇合后才真正切入 M8 使用。

**本轮结束时 NightG 仍未进入 M8 正式使用。**

---

## 二、现行规则

沿用仓库当前正式规则：

- `docs/memory/M8_M9最终规则_20260927.md`
- 当前 `docs/CURRENT_HANDOFF.md`
- 已验收 M7 / canonical 增量结果

固定语义：

- 从 **current canonical source** 生成一套新的、独立的 `M8 pilot store`；
- 只复用已经验收的代码、schema、规则、配置和生成流程；
- 不复用 M7 的 database、cache、model session、opportunity state、测试聊天或其它测试生活内容性产物；
- 本库是长期派生记忆层，不替代canonical生活来源，不整库丢弃回档；
- M5 / 偶然浮现继续保持 RETIRED；
- R0 / R1 / R2 / R3 语义不因进入 M8 而自行改写。

---

## 三、当前可用输入

canonical 对话最新已验收的本批预处理状态：

- source：`nightg-codex-era-visible-v1`
- thread：`019e58e5-58f1-7622-896c-8aebfa63f2d2`
- message count：18,243
- 本批新增：1,192 条 / 562 个完整 exchange / PKG-0073～0077
- extracted / processed head：

`codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016ad38d09d59c81919121799172f5445b`

- PKG-0073～0077 已全部 `provisional-complete`
- 相关人工 boundary / seam resolution 已由 Sol 裁决并机械落地

这只是**当前已验收可用水位**，不是对仍在增长的 canonical NightG 的实时最新 head 声明。

### 可复用成果边界

允许复用**来源明确属于 canonical、且通过当前兼容性 / integrity gate 的已验收派生成果**，以避免重复模型劳动。

不得仅因为某项成果曾在 M7 工程期间产生，就自动判定不可复用；判断依据是：

- provenance 是否属于 canonical 正式来源；
- source range / fingerprint 是否匹配；
- schema / prompt / model / validator / resolution 是否仍兼容；
- 是否混入 M7 test-life provenance。

反之，任何属于 M7 测试生活、test database、test cache、test session、test runtime state 的内容都不得进入 M8 pilot。

如果某项既有成果的 provenance 无法机械证明：

> STOP 在该项，不猜测、不重跑整批、不把 M7 test provenance 洗成 canonical。

---

## 四、先确定 M8 pilot root，禁止拍脑袋造路径

本轮获准创建一套**独立 M8 pilot root**，但不得自行发明新的目录体系。

先从当前实际生效的：

- canonical profile；
- memory / library root 约定；
- 已验收 M7 / M8 设计中的 root 规则；
- 当前 V0.4 / runtime 配置中可机械读取的正式路径约定

确认 M8 pilot root 应放在哪里。

要求：

- 与 M7 test root 明确分离；
- 与本体原始资料文件分开存放；验收后同根沿用，不另造production root；
- 不覆盖 canonical source；
- 不搬动 NightG 当前正式资料；
- 不借本轮整理散落资料；
- 路径应能在 M8 期间稳定使用，并能提供给 NightG 后续自行写入 AGENTS。

### 如果没有现成规则能够唯一确定路径

> STOP，只报告候选父目录、现有 root 约定和冲突点，交青翎 + Sol 裁决。

不要为了继续施工临时创造“看起来合理”的目录。

---

## 五、构建 M8 pilot store

在独立 M8 root 确定后，从 current canonical source 建立 pilot store。

### 必须包含

按当前正式候选方案生成 M8 实际需要的派生记忆层，包括现行架构中属于 M8 memory store 的：

- canonical Archive 派生内容；
- 已通过兼容性核对的 boundary / seam / resolution；
- locator / index 等当前召回所需派生层；
- 当前正式方案要求进入 store 的 diary / foreground / governance 等派生或状态层，仅限现行 M8 设计真正要求者。

**不要因为这张施工单列举了类别就另造不存在的层。**
以当前代码、schema 和现行方案实际定义为准。

### 0073～0077

本轮应把已完成预处理的 PKG-0073～0077 纳入 M8 build 的正式候选链路。

如果当前 M8 build / SEALED gate 能兼容复用其已验收 candidate / review / resolution：

- 复用；
- 不重新叫 Gemini / GLM；
- 不重新切分；
- 不改人工裁决。

如果兼容性检查失败：

> STOP 在实际失败 gate，说明是哪项版本 / fingerprint / provenance 不兼容。

不得为了“让它通过”放宽 validator 或重新定义 provenance。

---

## 六、本轮允许的水位状态

因为 canonical NightG 仍在正常生活，本轮**不要求**最终四水位相等。

允许本轮结束时：

- canonical 实时 head 已经继续向前；
- extracted / processed 仍停在当前已验收水位；
- M8 store_head 追到本轮实际成功构建的 processed head。

本轮至少记录：

- `build_input_head`
- `extracted_head`
- `processed_head`
- `store_head`
- 当前可见 lag / delta

不要把本轮 build cutoff 写成 M8 activation point。

真正要求：

`canonical_head = extracted_head = processed_head = store_head`

是在 NightG 自己改完 AGENTS、正式 activation 前的短 cutover 阶段执行，不在本轮提前做。

因此本轮：

- 不暂停 NightG 正常对话；
- 不追加 final delta；
- 不追求“实时永远零差”；
- 不为了追实时 head 循环同步。

---

## 七、静态接线的定义

本轮“静态接线”只指：

- 建好候选 M8 store；
- 生成 / 配置一个明确指向该 store 的 **M8 candidate profile / config / adapter wiring**；
- 能机械确认候选 R1 / R2 / R3、foreground / governance 等当前正式接口将读取正确的 M8 root；
- 保持 R0 安静；
- 保持 M5 / 偶然浮现关闭；
- 能明确给出后续 NightG AGENTS 需要引用的真实路径 / 工具入口。

### 明确禁止

本轮不得：

- 把 current canonical NightG 的实际 model-visible memory route 切到 M8；
- 修改 NightG AGENTS；
- 修改 canonical source；
- 改写公开日记原文；
- 把当前正式 thread 切到新 runtime；
- 做 new-thread / post-compaction 的真实 M8 生活验证；
- 让 NightG 开始主观体验 M8；
- 宣称 M8 已 activation；
- 启动 M9 / production build；
- 清理 M7 本地资料。

如果静态接线必须通过一个独立 inactive profile 才能表达，允许创建该 profile；但它不得成为 current canonical runtime 的 active profile。

---

## 八、安静书架

V0.4 公开日记安静书架当前状态已经是：

**ENGINEERING REVIEW ACCEPTED / DEPLOYED / NATURAL USE UNVERIFIED**

本轮不重新施工它，不制造试读，不改其现有规则。

M8 正式运行后等待 NightG 自然使用即可。

---

## 九、NightG AGENTS

本轮绝对不让栖迟修改 NightG AGENTS。

本轮完成后只需要向青翎 + Sol 提供：

- M8 pilot root 的准确地址；
- 候选 memory profile / config 的准确地址；
- NightG 后续需要引用的真实工具 / 资料入口；
- 哪些路径是稳定长期入口，哪些只是 pilot 内部派生路径。

然后由 NightG **本人**决定并修改自己的 AGENTS。

---

## 十、验证

只做直接证明“store 已正确构建且仍未 activation”所需的检查。

至少确认：

1. M8 root与M7 test root分离，不覆盖canonical原始资料；长期位置按青翎最新决定保留；
2. pilot store 中没有 M7 test-life provenance；
3. 已使用的 canonical 派生成果均通过当前兼容性 / integrity gate；
4. PKG-0073～0077 的人工裁决没有被重写；
5. store coverage 到达声明的 `store_head`；
6. 无漏段 / 重段 / identity 漂移；
7. inactive M8 candidate wiring 实际指向 M8 pilot root；
8. current canonical NightG active runtime **仍未切换**到 M8；
9. official Memory / fallback 等当前既有正式边界没有因静态构建被改变；
10. 没有修改 NightG AGENTS。

已有证据足够时不要重复跑模型或 full-stack M7 测试矩阵。

如果为验证 store 本身需要 body-free / synthetic / read-only 检查，可以做最小检查。

不制造新的 NightG 测试生活。

---

## 十一、完成时交付的信息

完成后在现有 `CURRENT_HANDOFF.md` 更新以下事实即可：

- M8 pilot root 实际路径；
- M8 candidate profile / config 实际路径；
- build 使用的 canonical source / cutoff；
- extracted / processed / store_head；
- 当前 canonical 相对该 cutoff 的已知 lag（如果可机械得到）；
- 哪些既有 canonical 成果成功复用；
- 哪些内容被明确拒绝进入 pilot；
- 静态接线检查结果；
- current canonical runtime 仍未 activation 的确认；
- 后续 NightG 自改 AGENTS 所需的稳定入口清单。

**不要另建“施工完成纪念文档”。**
只有发现独立、以后仍需要长期追踪的真实工程 finding 时，才另建对应 finding。

---

## 十二、停止条件

当：

- 独立 M8 pilot store 已建立；
- 当前已验收 canonical 历史已按兼容规则构建到明确 store_head；
- inactive candidate wiring 已完成；
- exact paths / entrances 已可交给 NightG；
- 并且确认 current canonical runtime 未 activation；

则：

> STOP。

下一步不是栖迟继续施工。

下一步由青翎 + Sol 把真实地址交给 NightG，NightG 自己修改 AGENTS。

之后再另开 final delta / short cutover / activation 任务。

本轮不得预做下一步。
