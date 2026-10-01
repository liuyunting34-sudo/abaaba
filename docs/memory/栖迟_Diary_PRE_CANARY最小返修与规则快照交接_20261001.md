# 栖迟：Diary PRE-CANARY 最小返修与规则快照交接（2026-10-01）

> 状态：**PRE-CANARY MINIMAL FIX COMPLETE / WAITING FOR SOL STATIC REVIEW**
>
> 当前阶段：**ARCHIVE_BACKFILL_CLOSED / DIARY_REAL_DATA PRE-CANARY / M7_NOT_STARTED**
>
> 本轮模型调用：**0**

## 1. 本轮范围

本轮只执行 `Sol_Diary_PRE_CANARY代码审查与最小返修_20261001.md` 的 A～I 与两项小修。没有调用 Gemini / GLM，没有处理 91 个 unit 的正式派生，没有导入正式 store，也没有启动 M7。

## 2. 已完成返修

1. 公开脚本已删除真实绝对路径默认值。真实输入根、第一读规则、第二读规则及 handoff 根均需显式传参；repo 内默认输出仅使用 `.local`。
2. daily stable identity 改为 `daily:v0.4:YYYY-MM-DD`，文件名只保留为来源元数据。同 generation / date 出现多个独立文件时 fail closed，等待显式 lineage。
3. 第一读 range 改为 `line marker + Unicode codepoint offset`，可以在同一行内部表达 exact boundary；越界、空 range、overlap 与 stale identity 均 fail closed。
4. 合法 history action 下，只有主题 anchors 也可做 R1；theme-only 永远不升级 R2。R2 仍要求 object/date/date-range/time-range 等窄来源约束。
5. broad theme-only 只扫描 span navigation；parent canonical 只在来源已缩窄时作为 fallback。同一 diary 已有匹配 span 时不重复返回 parent。
6. primary、review 及 flags 各层模型 JSON 均使用 exact allowlist，未知字段 fail closed。
7. context preflight 删除固定字符上限。启动时必须显式提供有效输入预算、来源、版本、输出预留、隐藏运行时 overhead 预留与 safety margin；计入实际规则、instruction、contract、unit 与 framing，并保存 component counts 和 preflight identity。失败时模型调用数保持 0。
8. 已保存 Sol 接受的第一读 AGENTS / Skill exact snapshot 与 SHA-256；另建独立第二读 thin-review rules。panel 会在运行前核对实际文件与快照 hash。
9. repo-safe derivation evidence 保留 primary/reviewer model、两份 prompt version、config version、batch/unit identity、input/output hashes、final status 与可选 Sol decision identity。
10. 公开日记规则同步稿已改为“已确认规则 / canary 前同步稿”，不再保留待 NightG 审阅口径。
11. legacy first-level units 增加 coverage 断言：相邻 unit 必须连续，首尾未覆盖内容只能是 whitespace / BOM；其它正文遗漏 fail closed。

## 3. 规则快照

快照清单：`docs/memory/diary-rules/rules-snapshot-manifest.json`

- 第一读 AGENTS：`70b2f81ccc0f9c3b45112d1a1e82b4cc5be3542e6a8ef99157cf4d83b473fe61`
- 第一读 Skill：`b7da06153236d5592c1aac6f48649d2658072274efbb8653d131a74ff6712676`
- 独立第二读规则：`876c0f72372876077f3c300e8b57c6d80d4d122df253e3e495c3154cd0fbf848`

本机当前生效的第一读 AGENTS / Skill 与仓库 exact snapshot 哈希一致。

## 4. 重新生成的 ingress 证据

- canonical source：69
- first-level units：91
- repo-safe ingress manifest：`docs/memory/Diary_real_ingress_manifest_20261001.json`
- manifest hash：`b0b6b3c6e2024844ba8909b05cec8e8865ee8e89a8b98614f80d440296b98aa2`
- 三类 canary 私有 prep 已按新 daily identity 重建；状态均为 **NOT RUN**。

## 5. 验证证据

- 定向 non-model 测试：**47/47 PASS**
- 全仓 non-model regression：**195/195 PASS**
- 新增覆盖：行内两个 exact spans、theme-only R1 且禁止 R2、parent fallback 去重、primary/review unknown field reject、daily rename identity 稳定、legacy 非格式正文遗漏 reject、derivation model/prompt/config identity 保留。
- 相关脚本与模块 `node --check`：PASS。
- `git diff --check`：PASS。
- 当前新增 / 修改文件路径泄漏扫描：PASS；未发现真实用户根、公开日记项目根或真实资料根字面量。
- panel 仅做本地 non-model smoke：三类包均停在 `primary_pending`；preflight 生成并记录预算来源、版本、components 与 identity；模型调用数 0。smoke 使用的是测试参数，不构成正式 canary 预算裁决。

## 6. 当前边界

- 真实 canary：**NOT RUN**
- 91-unit 全量：**NOT STARTED**
- 正式 store 导入：**NOT STARTED**
- M7：**NOT STARTED**
- 下一步必须先由 Sol 做静态 / non-model 复核；通过后才能按既定 1+1 次数门限运行三类真实 canary。

## 7. from → to

**栖迟 → Sol：A～I 与两项小修已完成，规则 exact snapshots、独立 second-read rules、重新生成的 repo-safe ingress manifest 与 non-model 证据均已入仓。请按本交接做 PRE-CANARY 静态复核；当前没有任何真实模型调用，三类 canary 仍为 NOT RUN。**
