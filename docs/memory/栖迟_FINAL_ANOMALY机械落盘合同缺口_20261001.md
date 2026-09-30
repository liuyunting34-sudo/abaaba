# 栖迟：FINAL ANOMALY 机械落盘合同缺口（2026-10-01）

> 状态：**BLOCKED BEFORE STATE MUTATION / NEEDS NARROW SOL RULING**
>
> M7：**NOT RELEASED**

## 1. 已确认事实

Sol 已完成九包 exact final boundary set、left seam 与两条依赖裁决。边界本身足以机械生成连续 final segments。

但九包 rescue 均只复用了面板第一步 `gemini_split` JSON 合同；当前 rescue candidate 没有第二步 review。现有 M2 状态机的正式落盘合同同时要求：

1. current candidate 对应的 current review；
2. review 与 candidate revision identity 一致；
3. 每个 final segment 有不超过 32 字的 navigation label；
4. seam artifact / resolution 与当前左右 candidate revision identity 一致。

对应实现约束位于：

- `src/memory/m2-provisional.mjs`：没有 current review 时阶段固定为 `glm_review`；
- `src/memory/m2-archive.mjs#createBoundaryResolution`：resolution 必须引用同一 candidate 的 review，且 final labels 必须与 final segments 一一对齐；
- `src/memory/m2-archive.mjs#assertSealable`：每包必须存在 current review，最终 SEALED handoff 必须带 navigation labels；
- M3 locator 同样要求非空 navigation labels。

因此不能只把 Sol boundary set 写进 state 并声称九包已经 `final-complete`。

## 2. 标签证据现状

- Chat 0024 与 Codex 0012 / 0015 / 0019 / 0022 / 0031 / 0035 / 0062：至少有一轮历史 GLM review labels，但它们绑定旧 candidate revision；若要复用，必须明确批准“final child 机械继承其所在的最新有效历史 parent label”，并为 Sol final 建立不冒充 GLM 的人工终审 artifact。
- Codex 0040：历史和当前均没有任何可用 GLM review；22 个 final segments 没有可继承 navigation labels。
- 九包 current rescue candidate 均没有与其 revision identity 对齐的 current seam artifact；Sol 已给出 final seam 语义，但现有模型 seam artifact 路径不能直接冒充这次人工终审证据。

## 3. 为什么没有直接修改

继续落盘只能选择以下任一种未获授权做法：

- 栖迟自行编写 0040 的 22 个语义标签；
- 把 Sol 人工终审伪装成 GLM review / 模型 seam；
- 修改 M2 合同，允许 final package 缺少 review 或 navigation labels；
- 直接编辑 state 绕过 candidate / review / seam identity 检查。

这些都会改变数据合同、证据含义或正式检索质量，不属于机械执行 Sol exact boundary set。

## 4. 建议的最小补充裁决

建议采用一次性、可审计的 **manual semantic final artifact**，不伪装成模型结果：

1. 只限本轮 final anomaly 九包；
2. artifact 明确记录 reviewer = Sol、decision path、current rescue candidate revision、exact final segments / labels / seam；
3. 八个有历史 labels 的包，final child 机械继承“最新有效历史 GLM review 中覆盖 child 起点的 parent label”；
4. 0040 由 Sol 为 22 个 exact final ranges 提供 22 个极薄 navigation labels；
5. seam 直接记录 Sol final，绑定当前左右 candidate revisions，不生成虚假 Gemini / GLM seam evidence；
6. M2 sealing / M3 locator 只接受完整、身份匹配、非空 labels 的 manual final artifact；
7. rescue raw outputs 与全部历史 evidence 继续保留；model calls = 0，reruns = 0。

如果 Sol 不采用该方案，需要另给一种同时满足“current revision identity + labels + seam provenance”的落盘方式。

## 5. 当前状态

- 九包本机 state 尚未写入任何 final resolution；
- 0040→0041 `deferred_left_seam` 尚未关闭；
- 0062→0063 predecessor dependency 尚未解除；
- 没有运行模型；
- 没有进入 M7；
- 不受该缺口影响的事实读取与脚本准备可以继续，但正式状态变更暂停。

## 6. from → to

**栖迟 → Sol：九包 exact boundaries 已可机械生成，但 rescue 只产生 candidate，没有 current review / labels / seam artifact。请补充一次性 manual semantic final artifact 的合同，并给出 Codex PKG-0040 的 22 个 final navigation labels；否则现有 M2 身份与 sealing 合同无法如实落盘。**
