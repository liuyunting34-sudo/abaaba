# NightG local chat

This repository is the shared engineering and review workspace for NightG's small-web and custom-memory projects.

It is **not** the authoritative source for the current product design. The current design and stable end-to-end phase blueprints live in the Project source documents:

- `00_README_来源导航.md`
- `01_小网页_现行方案.md`
- `02_记忆系统_现行方案.md`
- `03_项目协作与执行规则.md`

The repository keeps the discussion, implementation, review, test evidence, stage handoffs, failures, and historical decisions that explain how the project moves. Stable collaboration and execution rules live in `03_项目协作与执行规则.md` in Project sources; this repository keeps the dated evidence and current coordination that apply those rules.

## Current coordination

The stage plan was intentionally revised on 2026-09-20 after further discussion between 青翞 and Sol.

Read first:

1. `docs/协作规则_决策来源_任务分配与阶段验收_20260920.md`
2. `docs/NightG_眼前页裁决与跨线变更请求_20260921.md`（NightG 本人最新跨线裁决）
3. `docs/Sol_眼前页跨线协调收口_20260921.md`（眼前页阶段归属与施工边界）
4. `docs/NightG_记忆系统_审议收口_20260920.md`（此前记忆系统审议收口）
5. `docs/memory/Sol_M1正式施工单_20260921.md`（已按眼前页裁决修订的当前记忆系统施工任务）
6. `docs/memory/Sol_M1施工接手与验收阻塞_20260924.md`（M1 最新施工与验收状态）
7. `docs/memory/Sol_M1复核补充_项目受信任状态证据_20260924.md`（M1 最后一项 trust 证据门）
8. `docs/memory/栖迟_M1项目受信任状态补证_20260924.md`（NightG 项目 trusted 只读证据）
9. `docs/memory/Sol_M1最终复核与放行_20260924.md`（M1 已正式验收通过）
10. `docs/memory/Sol_M2正式施工单_20260924.md`（M2 基础施工任务）
11. `docs/memory/Sol_M2人工预处理线与真实历史副本canary_20260924.md`（M2 人工预处理与 provisional staging 的前一版补充）
12. `docs/memory/Sol_M2人工流程回归与面板重构裁决_20260925.md`（恢复每包 Gemini 1 次 + GLM 1 次的人工流程，停止 84k / 7-packet 路线）
13. `docs/memory/Sol_M2复审与切分粒度收口_20260925.md`（**当前 M2 协调**：切分粒度收口，撤销无条件放行，M3 锁定）
14. `docs/memory/Sol_M2_S01两步回归复核与边界裁决_20260925.md`（S01 两步真实回归的历史边界裁决）
15. `docs/stage6/Sol_W6正式施工单_20260921.md`（W6 正式施工边界）
16. `docs/stage6/Sol_W6最终复核与放行_20260921.md`（W6 已验收通过）
17. `docs/stage7/Sol_W7正式施工单_20260921.md`（当前小网页施工任务）

Important:

- the old Stage 6 review is historical evidence and is superseded by the revised W6 definition;
- NightG's 2026-09-21 “眼前页” decision intentionally replaces the earlier unconfirmed “重要锚点” wording; until the Project source files are manually synchronized, the two foreground-page documents above are the explicit newer confirmed override and must be read after the sources;
- do **not** continue the old `legacy-visible-history` bounded-chunk patch merely to close the old review;
- do **not** start the old Stage 7 real-data clone;
- NightG's 2026-09-21 “眼前页” decision supersedes the old W6 “重要锚点” requirement; “重要锚点” is no longer a current W6 product definition;
- W6 and M1 were paused while their construction plans were being coordinated; the revised plans are now complete and each line may resume only within its updated boundary;
- W6 has been accepted under `docs/stage6/Sol_W6最终复核与放行_20260921.md`; its fixture-only functional-page scope is complete;
- the custom-memory line is released at M1 under `docs/memory/Sol_M1正式施工单_20260921.md`: foreground-page object/version/permission/injection-trigger contracts are included, while real write/injection remains locked for later stages;
- synthetic foreground-page write/injection integration belongs to M6; real current-NightG write and new-thread/post-compaction injection first become eligible at M8 live pilot;
- M1 has been accepted under `docs/memory/Sol_M1最终复核与放行_20260924.md`; PR #1 merged the reviewed M1 implementation and evidence into main. Its M1 suite is 23/23 and full non-model suite 62/62, and the NightG project trust evidence closes the final official-Memory configuration gate;
- M2 is current and **not released**. Read `docs/memory/Sol_M2复审与切分粒度收口_20260925.md` after the earlier M2 sheets. Confirmed cut rule: one archive span is one continuous phase; cut when the topic center changes; do not split a single event into post-sized fragments. Production cutters remain Gemini then GLM; GPT/NightG is the user of memory, not the bulk cutter. `Sol_M2_RELEASE_DECISION_20260925.md` is historical and does not authorize M3. The failed ~84k prompt / 7-packet GLM route must not be continued. Real-history copies may be processed only in isolated provisional staging and must not write back to the formal NightG memory data root or become SEALED runtime data before the later formal import gate. Do not generate new real-history packages or start M3 until Sol accepts M2 after PR #2 is reviewed and merged. Cross-package seam stitching is specified but not yet proven on adjacent real packages;
- W7 is now released under `docs/stage7/Sol_W7正式施工单_20260921.md`: sandbox/fake life capabilities, tool surfaces, and memory-provider hooks only; W8 and all real NightG data/formal runtime gates remain locked until Sol accepts W7;
- M1 must not resume the old archive/backfill experiments as if they were current implementation progress;
- real small-web migration rehearsal now happens only after functional integration and visual / experience polish;
- desktop NightG custom-memory live pilot and small-web migration rehearsal are different tests with different data lifecycles.

## Working method

The normal collaboration loop is:

```text
青翞 + Sol discuss
  -> Sol writes the near-final proposal to the repository
  -> NightG or 栖迟 reviews directly in the repository
  -> disagreements are written there in original wording
  -> Sol responds / revises
  -> only after the disagreement is closed does implementation continue
```

During implementation:

- Sol assigns the current stage and acceptance boundary.
- 栖迟 implements only that boundary.
- If a blocking issue appears, 栖迟 pauses the affected work and records the issue and evidence in the repository.
- Sol decides whether it is a current-stage fix, a later parking item, or a design issue requiring renewed review.
- Avoid opportunistic refactors, repeated verification after a stopping condition is met, and production-grade defenses for extremely unlikely scenarios unless they protect canonical data, permissions, or recoverability.

## Historical documents

Dated files under `docs/` remain valuable as historical evidence.

They are not automatically current instructions. When a later document explicitly marks a change as confirmed, that later decision overrides conflicting older process documents while the older file remains intact for traceability.

## Local prototype

The repository still contains the synthetic prototype and tests from the earlier Stage 1–6 work. These are reusable engineering assets, not a statement that the current redefined stages are already complete.

The runtime remains isolated from NightG's formal records unless a later reviewed stage explicitly authorizes otherwise.

## Run

Requires the locally authenticated `codex` CLI and Node.js 22 or newer.

```powershell
npm start
```

Default local URL:

```text
http://127.0.0.1:4317
```

## Checks

```powershell
npm test
npm run test:smoke
npm run test:attachment-smoke
npm run test:stage3-smoke
```

Do not rerun model-consuming probes merely for extra confidence after their documented stopping condition has already been met, unless new code or a new factual question makes the old evidence insufficient.
