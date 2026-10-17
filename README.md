# NightG local chat

This repository is the shared engineering and review workspace for NightG's small-web and custom-memory projects.

It is **not** the authoritative source for current product design. 青翎 + Sol's Project source documents remain the design authority. The repository must still be self-contained for any rule that a repository collaborator is expected to implement, verify, or follow.

See: `docs/协作规则_Project来源可见性与仓库自包含_20260927.md`.

## Current coordination

**Fixed current entrypoint:** `docs/CURRENT_HANDOFF.md`

Default read order:

1. this README;
2. `docs/CURRENT_HANDOFF.md`;
3. only the detailed records directly linked by the current handoff or current task;
4. historical documents only when a concrete question requires them.

When 青翎 says only “去仓库看看”, that is sufficient handoff notice. Do not ask her to relay filenames, commit SHAs, source-file contents, or long technical summaries.

Current stage, current branch / commit, next action, blockers and STOP boundary are read from `docs/CURRENT_HANDOFF.md`. Dated documents and old stage notes are historical evidence unless the current handoff explicitly points to them. A newer explicit decision overrides conflicting older process text.

## Documentation discipline

Use **one sufficient execution truth** rather than accumulating parallel status documents.

- Update `docs/CURRENT_HANDOFF.md` when the current state changes; do not create a new status document merely to restate it.
- Create a new durable document only when it contains independent evidence, a reusable technical contract, a still-active decision, or implementation detail that future work is likely to need.
- Superseded construction orders, first-failure reports, intermediate STOP states and duplicate handoffs may be removed from the current tree once their useful facts are carried by the final result. Git history is the archive for those process states.
- Do not repeat the same conclusion across README, CURRENT_HANDOFF and multiple stage documents.
- Keep code, tests and evidence artifacts when they are the actual implementation or the only durable proof; do not prune them merely for visual tidiness.
- Do not expand a focused task into a repository-wide inventory, cleanup or re-verification pass without a concrete reason.

## Working method

The normal collaboration loop is:

```text
青翎 + Sol decide the current change
  -> Sol gives one bounded task
  -> 栖迟 implements only that task
  -> if a blocker appears, stop at the blocker
  -> Sol reviews the result
  -> only then move to the next kind of work
```

Do not preload future work into the current construction task merely to “prepare” for it. Avoid opportunistic refactors, repeated verification after a stopping condition is met, and production-grade defenses for extremely unlikely scenarios unless they protect canonical data, permissions, or recoverability.

## Historical material

Older dated files under `docs/` can still be useful for archaeology, but they are not automatically current instructions and are not part of the default read path. Superseded process notes may exist only in Git history.

## Local prototype

The repository contains reusable implementation and tests from earlier stages. Their presence does not mean an old stage is current, nor does it authorize access to NightG's formal records.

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
