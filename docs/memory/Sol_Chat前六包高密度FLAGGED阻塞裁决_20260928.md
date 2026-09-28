# Sol：Chat 前六包高密度 FLAGGED 阻塞裁决（2026-09-28）

> 状态：**CANARY_PAUSE_CONFIRMED / 先取本机薄证据，不继续模型处理**
>
> 对应栖迟阻塞：`docs/memory/栖迟_Chat前六包异常密度与裁决流程阻塞_20260928.md`
>
> 审核基线：Project 来源 `02_记忆系统_现行方案.md` §3.1～3.4、§13.2；`03_项目协作与执行规则.md`；当前正式施工单 `docs/memory/Sol_Chat重清洗_M2面板与持续增量入口正式施工单_20260927.md`。
>
> 本裁决不开始 M7，不放行 Codex backlog，不要求青翎继续处理 `PKG-0007`～`PKG-0009`。

---

## 1. 结论

栖迟此次暂停是正确的。

前六包中：

- `5/6` 进入 Sol 人工裁决；
- `4/6` 出现 `internal_topic_mixture`，共 7 处；
- 已形成的相邻 seam 中，`PKG-0002`～`PKG-0005` 连续 4 处 `FLAGGED`；
- 只有 `PKG-0006` 正常形成 `MERGE_ACROSS_BLOCK` 并直接完成。

这已经不符合当前 M2 的产品假设：`FLAGGED / NEEDS_REVIEW` 是稀疏异常出口，而不是普通包的常规第三道人工工序。

Project 来源 §13.2 还明确要求：真实约 40k canary 一旦表现出明显模型行为漂移，就停止扩大处理规模，先修 prompt、模型选择或流水线。因此本批应按 **真实 canary 失败** 处理，而不是把五个包排队让 Sol 逐包硬审后继续生产。

当前保持：

> **`PKG-0007`～`PKG-0009` 不送 Gemini / GLM。**

---

## 2. 现在不能仅凭统计判定“谁错了”

当前仓库记录足以证明异常密度过高，但不足以证明以下任一根因：

- GLM 对自然岔话 / 回接过敏；
- Gemini 冻结 slice 普遍过粗；
- 当前 seam 派生规则过严；
- 真实历史本身恰好包含较多应拆边界。

尤其 7 处 `internal_topic_mixture` 是否成立，必须看 GLM 建议切点附近的真实语义；只看数量、range 或 reason 不能替代语义判断。

因此本轮**不直接选择**栖迟列出的 1～4 任一解释，也不以高异常率本身作为“全部误报”证据。

---

## 3. 现有六包先冻结，不做的事

在下一轮证据审查完成前：

- 不批量写 `ACCEPT_SEGMENTS`；
- 不把 GLM `suggested_cuts` 自动升级为 active resolution；
- 不修改或覆盖已有 Gemini candidate、GLM review、原始模型回答；
- 不重新调用 Gemini；
- 不重新调用 GLM；
- 不修改 `internal_topic_mixture` 语义；
- 不为了降低红灯率直接放宽现有 seam 判定；
- 不处理 `PKG-0007`～`PKG-0009`；
- 不开始 M7。

前六包继续保留为本次 canary 的原始证据。

---

## 4. 下一步只做一个“本机 Sol 薄审查包”

栖迟下一步不要继续跑模型，只从本机已经保存的六包原始资料、candidate、review、seam evidence 机械生成一个 **local-only / read-only** 的审查文件。

目的不是再造一套工作流，而是让 Sol 一次看完真正需要语义判断的少量窗口，避免青翎逐包搬正文。

建议文件名：

`Sol_Chat_PK0001-0006_FLAGGED_review_bundle.txt`

放在现有本机私有工作目录下；**不得提交 GitHub，不得进入正式 Archive 数据根。**

### 4.1 每个 internal_topic_mixture 条目

每条只包含：

- package id；
- Gemini 冻结 slice 的 start / end message ID；
- GLM `suggested_cuts` 的 `after` ID 与 reason；
- prompt / model / input fingerprint；
- 每个建议切点附近的最小可读原文窗口。

原文窗口按完整 exchange 提取：

- 至少保留切点左右紧邻的完整 exchange；
- 可再向两侧各扩 1～2 个完整 exchange 以便判断自然回接；
- 不截断切点左右紧邻 exchange；
- 若外扩后明显过长，可优先丢弃最外层 exchange，不把整个 40k package 塞进审查包。

不要复制 tags / entities / anchor，除非它们是复现某个 validator 问题所必需。

### 4.2 每个 FLAGGED seam

每条包含：

- seam 左右 package / block / candidate identity；
- seam 两侧最靠近接缝的完整 exchange 原文窗口；
- Gemini：左包 `right_boundary_open`、右包 `left_boundary_open`；
- GLM：左包末 slice 与右包首 slice 的 `boundary_issue`；
- 左包当时是否实际拥有跨该 seam 的 right halo；
- 右包是否实际拥有跨该 seam 的 left halo；
- 当前派生得到 `FLAGGED` 的机械理由。

若多个 seam / mixture 共用同一原文窗口，可以在文件内复用编号，不必重复正文。

### 4.3 仓库只留机械清单

栖迟可以另补一份 repo-safe 记录，仅写：

- 审查包生成时间；
- 六包 input fingerprints；
- 7 个 mixture 条目与 FLAGGED seam 的 range / identity 清单；
- local bundle 的整体 hash；
- 不含任何历史正文。

这样 Sol 后续拿到本机审查包时可以核对它确实对应当前六包，不需要把私有正文推到公开仓库。

---

## 5. 有一处 seam 规则可以现在就确认，不必等语义审查

Project 来源已经明确：

> 后续新 package 到来时，可以利用其 left halo 完成跨 frontier seam 判断，不因此重新处理旧 CORE 或改变旧消息身份。

因此，当前 seam 派生逻辑不能把“旧 frontier package 当时没有未来 right-halo 上下文”机械解释成一个明确的 split 反对票。

栖迟可在**不影响当前六包既有证据**的前提下做一个最小机械修正：

1. seam 派生时记录每个边界信号是否拥有实际跨 seam halo 上下文；
2. 缺少跨 seam halo 的一侧，其旧 `boundary_open=false` / `boundary_issue=none` 不作为反对 continuation 的有效证据；
3. active frontier 后续新增 package 到来时，允许使用新 package 的 left halo 证据完成该 seam；
4. 若 seam 两侧当时都拥有真实跨 seam 上下文，则本次不自动放宽，仍保留当前证据，等待 Sol 看薄审查包后再决定是否调整派生规则。

这条修正来自现行设计本身，不是为了让当前红灯“变绿”。

---

## 6. Sol 看完薄审查包后的分流标准

下一次只做一次集中裁决：

### A. 大多数 mixture 是误报

若实际只是短岔话、玩笑、补充说明或自然回接，却被 GLM 标为 `internal_topic_mixture`：

- 判定为 GLM 薄合同过敏；
- 收紧 GLM prompt；
- 再决定是否只 supersede / 重跑受影响的 GLM review；
- 不重跑 Gemini，除非新证据表明 candidate 本身也需要变化。

### B. 大多数 mixture 是真实切分遗漏

若建议切点确实把两个应独立定位的自然事件混在一个 frozen slice：

- 判定 Gemini candidate 粒度偏粗；
- 再制定最小 Gemini prompt / candidate version 调整；
- 不允许程序直接采用 GLM suggested cuts 代替 Gemini。

### C. seam 多数只是派生规则造成的假冲突

若两模型实际语义判断并不矛盾，只是当前四个 edge signal 的组合规则把“未表态 / 单边证据”当作明确反对票：

- 只修 seam 派生规则；
- 已保存的 Gemini / GLM 原答优先复用；
- 不为了改派生规则重跑模型。

### D. seam 是真实模型分歧

若 Gemini 与 GLM 在相同上下文上确实分别支持 merge / split：

- 保留 `FLAGGED`；
- 这些才进入真正稀疏的 Sol 人工 seam resolution。

---

## 7. 当前 from → to

**Sol → 栖迟 / 只生成前六包 local-only 薄审查包 + 修正“无跨 seam halo 不算反对票”的 frontier 机械语义。**

完成后：

- 更新 worker branch 的详细记录；
- repo 只提交机械清单 / hash，不提交历史正文；
- 更新 `docs/CURRENT_HANDOFF.md` 指向新记录；
- 不跑新模型；
- 不继续 Chat 0007～0009；
- Codex 增量入口仍可保持此前未完成状态，不在本次顺手扩工；
- M7 继续 **NOT RELEASED**。

