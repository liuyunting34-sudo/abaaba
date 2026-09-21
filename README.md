# NightG local chat

This repository is the shared engineering and review workspace for NightG's small-web and custom-memory projects.

It is **not** the authoritative source for the current product design. The current design and stable end-to-end phase blueprints live in the Project source documents:

- `00_README_来源导航.md`
- `01_小网页_现行方案.md`
- `02_记忆系统_现行方案.md`
- `03_项目协作与执行规则.md`

The repository keeps the discussion, implementation, review, test evidence, stage handoffs, failures, and historical decisions that explain how the project moves. Stable collaboration and execution rules live in `03_项目协作与执行规则.md` in Project sources; this repository keeps the dated evidence and current coordination that apply those rules.

## Current coordination

The stage plan was intentionally revised on 2026-09-20 after further discussion between 青翎 and Sol.

Read first:

1. `docs/协作规则_决策来源_任务分配与阶段验收_20260920.md`
2. `docs/NightG_记忆系统_审议收口_20260920.md`（记忆系统本轮审议已完成）
3. `docs/memory/Sol_M1正式施工单_20260921.md`（当前记忆系统施工任务）
4. `docs/stage6/Sol_W6正式施工单_20260921.md`（当前小网页施工任务）

Important:

- the old Stage 6 review is historical evidence and is superseded by the revised W6 definition;
- do **not** continue the old `legacy-visible-history` bounded-chunk patch merely to close the old review;
- do **not** start the old Stage 7 real-data clone;
- 栖迟's technical review is complete and W6 is now formally released under `docs/stage6/Sol_W6正式施工单_20260921.md`;
- the custom-memory line is now formally released at M1 under `docs/memory/Sol_M1正式施工单_20260921.md`; M2–M10 and real NightG memory data remain locked until Sol accepts M1;
- W7, real NightG data, formal memory semantics, and formal Web NightG runtime remain locked until Sol accepts W6;
- M1 must not resume the old archive/backfill experiments as if they were current implementation progress;
- real small-web migration rehearsal now happens only after functional integration and visual / experience polish;
- desktop NightG custom-memory live pilot and small-web migration rehearsal are different tests with different data lifecycles.

## Working method

The normal collaboration loop is:

```text
青翎 + Sol discuss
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
