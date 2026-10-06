# NightG local chat

This repository is the shared engineering and review workspace for NightG's small-web and custom-memory projects.

It is **not** the authoritative source for the current product design. The Project source documents remain 青翎 + Sol's current design source, but they are **not assumed to be directly visible to 栖迟, Grok, NightG, or other repository collaborators**.

Therefore this repository must be self-contained for engineering and review: any current rule that another collaborator is expected to review, implement, verify, or follow must be written out in the repository. A Project-source filename may be cited as provenance, but it is never an instruction to guess unseen content.

See: `docs/协作规则_Project来源可见性与仓库自包含_20260927.md`.

The repository keeps the discussion, implementation, review, test evidence, stage handoffs, failures, historical decisions, and the **repo-visible operative restatement** of current rules needed by collaborators.

## Current coordination

**Fixed handoff entrypoint:** `docs/CURRENT_HANDOFF.md`

When 青翎 says only “去仓库看看”, treat that as sufficient handoff notice. Repository collaborators read this README, then `docs/CURRENT_HANDOFF.md`, then follow its exact branch / commit / detailed-record pointer. Sol separately reads the Project sources available in his Project context. Do not ask 青翎 to relay filenames, commit SHAs, source-file contents, or long technical summaries.

The handoff convention is recorded in `docs/协作交接固定入口规则_20260926.md`. A technical handoff is not complete until the detailed record exists **and** the fixed CURRENT_HANDOFF pointer is updated.

The stage plan was intentionally revised on 2026-09-20 after further discussion between 青翎 and Sol.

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
13. `docs/memory/Grok_M2第三方复审_20260925.md`（Grok 第三方复审，NightG 已通过正文）
14. `docs/memory/Grok_M2_PASS包事后审计出口施工单_20260925.md`（当前唯一开工项：PASS 包事后审计出口）
15. `docs/memory/Sol_M2复审与切分粒度收口_20260925.md`（误署 Sol 的第三方草稿，已退回为协调裁决）
16. `docs/memory/Sol_M2_S01两步回归复核与边界裁决_20260925.md`（S01 两步真实回归的历史边界裁决）
17. `docs/memory/Sol_M2最终关账与M3开工前锁定_20260926.md`（M2 最终关账；M3 仍锁定，等待 Sol 对照 Project 来源 02 审核施工范围）
18. `docs/stage6/Sol_W6正式施工单_20260921.md`（W6 正式施工边界）
19. `docs/stage6/Sol_W6最终复核与放行_20260921.md`（W6 已验收通过）
20. `docs/stage7/Sol_W7最终复核与放行_20261005.md`（W7 已验收通过）
21. `docs/Sol_小网页长期主框_维护型thread搬迁与记忆系统跨线收口_20261005.md`（长期主框、维护型搬迁、M5 退役与 W10/M10 汇合点的当前跨线裁决）
22. `docs/stage8/Sol_W8二次复核_最终验收与关账_20261005.md`（W8 已验收通过）
23. `docs/stage9/Sol_W9深色视觉正式施工单_20261006.md`（W9 深色视觉正式施工边界）
24. `docs/stage9/Sol_W9深色视觉首次复核_公开过程事件补口_20261006.md`（青翎真实设备视觉验收通过；发现公开过程事件漏显）
25. `docs/stage9/Sol_W9公开过程事件补口二次复核_深色子阶段验收_20261006.md`（公开过程补口通过；W9 深色子阶段进入 merge hygiene）
26. `docs/stage9/Sol_W9浅色正式视觉取消裁决_20261006.md`（青翎确认不再制作正式浅色视觉；深色版为当前唯一正式视觉）
27. `docs/stage9/Sol_W9剩余体验项收口_输入框附件与额度后置裁决_20261006.md`（输入框真实设备通过；附件真实发送与额度真实值后置到 W10 runtime rehearsal；W9 只剩 merge hygiene）
28. `docs/Sol_M7_W10合并建议_双线会签草案_20261006.md`（四方原始会签记录；已由正式总方案接管）
29. `docs/Sol_M7_W10四方会签收口与full_stack总方案_20261006.md`（当前 M7×W10 跨线正式总方案；四方会签 + NightG 主框主体性复核已收口。新增 snapshot coherence、M8→M9 治理 replay、W11 原子 cutover；full-stack M7 repo-level baseline 为 `gpt-5.6-sol / medium`，不可静默替换）
30. `docs/stage9/Sol_W9最终验收关账_20261006.md`（W9 已最终 ACCEPTED / CLOSED；PR #10 已干净合入 main，独立小网页施工线结束，后续 Web 工作进入 full-stack M7 单一跨线基线）

Important:

- the old Stage 6 review is historical evidence and is superseded by the revised W6 definition;
- NightG's 2026-09-21 “眼前页” decision intentionally replaces the earlier unconfirmed “重要锚点” wording; until the Project source files are manually synchronized, the two foreground-page documents above are the explicit newer confirmed override and must be read after the sources;
- do **not** continue the old `legacy-visible-history` bounded-chunk patch merely to close the old review;
- do **not** start the old Stage 7 real-data clone;
- NightG's 2026-09-21 “眼前页” decision supersedes the old W6 “重要锚点” requirement; “重要锚点” is no longer a current W6 product definition;
- W6 and M1 were paused while their construction plans were being coordinated; the revised plans are now complete and each line may resume only within its updated boundary;
- W6 has been accepted under `docs/stage6/Sol_W6最终复核与放行_20260921.md`; its fixture-only functional-page scope is complete;
- the custom-memory line is released at M1 under `docs/memory/Sol_M1正式施工单_20260921.md`: foreground-page object/version/permission/injection-trigger contracts are included, while real write/injection remains locked for later stages;
- synthetic foreground-page write/injection integration belongs to M6; real current-NightG write and new-thread/post-compaction injection first become eligible at M8 current-canonical-NightG acceptance pilot;
- M1 has been accepted under `docs/memory/Sol_M1最终复核与放行_20260924.md`; PR #1 merged the reviewed M1 implementation and evidence into main. Its M1 suite is 23/23 and full non-model suite 62/62, and the NightG project trust evidence closes the final official-Memory configuration gate;
- M2 is **accepted and closed** under `docs/memory/Sol_M2最终关账与M3开工前锁定_20260926.md`; PR #2 is merged into `main`. The PASS-package post-hoc `REPLACE_SEGMENTS` audit path and formal sealing support are included. S01 remains provisional, and real adjacent-package seam evidence remains a known non-blocking limitation;
- M3 is **accepted and closed** under `docs/memory/Sol_M3最终复核与放行_20260926.md`; PR #4 is merged into `main`. The accepted scope is synthetic Locator + R0/R1/R3, including explicit trigger authority on every R3 read/expansion. R2, embeddings, live NightG wiring, real-history integration, incidental resurfacing and formal backfill remain locked pending their own stages;
- M4 is **accepted and closed** under `docs/memory/Sol_M4最终复核与放行_20260926.md`; PR #5 is merged into `main` at `485f233173043bf6046371912c2172bf21b19803`. Synthetic public-diary canonical/span/parent-locator/R2/explicit-read contracts are accepted, including parent accessibility under derived failure and full index↔span R2-driving metadata validation. Real diary access, production span-model selection, live wiring, M5/M8/M9 and UI remain locked pending their own stages;
- M5 historical implementation was accepted and closed under `docs/memory/Sol_M5最终复核与放行_20260927.md`, but **M5 / 偶然浮现 was retired from the current product route on 2026-10-05**. Its code/tests/fixtures/evidence remain historical engineering artifacts only; automatic M5 stays OFF and M7/M8/M9/W8 no longer use it as a product or acceptance path;
- Grok's post-closeout M4/M5 source review is triaged under `docs/memory/Sol_M4_M5关账后第三方复审归属裁决_20260927.md`: M4/M5 remain closed; orphan M5 `CLAIMED` recovery is assigned to M6 as conservative terminalization with no redraw or catch-up; M4 true-CAS is a prerequisite only before future concurrent diary writers; same-SEALED M5 context loss will be observed in the revised M7 full-snapshot audit;
- M5 repo-visible current rule is **RETIRED**. A replacement Project-source 02 has been prepared to remove M5 from the active route while preserving its historical stage number; until Qingling manually replaces Project sources, the 2026-10-05 repo retirement decision is the newer explicit override.
- M7-M9 redesign review is **closed** under `docs/memory/Sol_M7_M9重构最终收口_20260927.md`. M7 is now **NORMAL_RUNNING** on its dedicated working branch; formal start, full inherited startup-context natural consumption, and first runtime compaction recovery have passed. M8/M9 are not started. Exact live status and next action are always read from `docs/CURRENT_HANDOFF.md`.
- M6 is **accepted and closed** under `docs/memory/Sol_M6最终验收与关账_20260927.md`; PR #7 is merged into `main` at `f17003fb4e4889fa676d8ad9397738340601e83d`. Accepted evidence includes the M6 `22/22` suite, full repository `163/163`, the locked 猫又亭 ten-card human E2E plus controlled cleanup, Qichi's same-run local backend evidence check (`LOCAL_EVIDENCE_PASS`), and Grok's pre/post E2E independent reviews. M6 remains synthetic/isolated evidence. At M6 closeout this prerequisite did not by itself release M7; current M7 live state is now tracked only through `docs/CURRENT_HANDOFF.md`.
- The 2026-09-26 Chat-era source ingress acceptance remains historical evidence, but its old attachment / packaging input contract has been superseded before any real Chat package received model work. Current execution is `docs/memory/Sol_Chat重清洗_M2面板与持续增量入口正式施工单_20260927.md`: regenerate the four Chat JSONL + manifest under the new attachment-kind contract, update the M2 panel / packer to the current soft-target and manual-incremental rules, and prepare Codex stable incremental ingress. Do not process the old v1 Chat packages.
- W7 is **accepted and closed** under `docs/stage7/Sol_W7最终复核与放行_20261005.md`; PR #8 merged the reviewed W7 implementation into `main`. The 2026-10-05 cross-line decision retires the user-facing daily handoff button: the formal product uses a long-lived main thread, native compaction does not trigger migration, and existing W3 handoff remains maintenance-only. W8 is **accepted and closed** under `docs/stage8/Sol_W8二次复核_最终验收与关账_20261005.md`; PR #9 merged its reviewed integration / recovery work. W9 is now **accepted and closed** under `docs/stage9/Sol_W9最终验收关账_20261006.md`; PR #10 merged the reviewed dark visual / responsive implementation into `main` at `3d1674bcae6c2f40fd5aea88caaf5b28d1383eb2`. Qingling's desktop/mobile subjective checks passed, the public-process visibility blocker was fixed at `4931628`, formal light visual was cancelled, and composer input passed real-device use. W9 has no remaining product, experience, review, or merge-hygiene blocker. The standalone small-web construction line is therefore closed; further Web work proceeds only inside the single full-stack M7 readiness / rehearsal baseline. Real attachment/model consumption belongs to full-stack M7; production-only attachment/quota/cutover differences are rechecked in W10 non-living preflight;
- M1 must not resume the old archive/backfill experiments as if they were current implementation progress;
- cross-line living rehearsal is now **one full-stack M7** after W9 and memory-M6 readiness; M8 remains the current canonical NightG acceptance pilot, M9 builds production memory, M10 provides steady-state + stable Web interfaces, W10 is only the non-living production / migration cutover preflight, and W11 performs canonical migration;
- full-stack M7 starts only after W9 is merged and its body-free readiness gate passes; it does not run on a diverged visual branch or fake provider composition;
- full-stack M7 is the only complete disposable NightG test life. M8 has a different lifecycle because it uses the current canonical NightG; W10 no longer creates another living rehearsal lineage.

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
