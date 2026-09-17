# Stage 1 Codex capability probes

This directory contains narrow probes for the current local Codex app-server.
They are not the NightG web application.

Safety rules:

- Use only the fixture workspace under `fixtures/` until the build workflow explicitly enters the real-data stage.
- Do not read or write NightG diaries, archives, attachments, ledgers, persona material, or the old main task.
- Do not call external forums, delivery services, publishing tools, or OpenRouter.
- Read-only probes must sanitize account identity and thread content before printing results.
- A schema entry proves only that a method exists in the generated protocol. Runtime support must be tested separately.
- Stop after the evidence needed by the current capability-matrix row is obtained.

## Probe 01: read-only handshake

```powershell
node probes/stage1/probe-readonly.mjs
```

This probe starts `codex app-server --stdio`, initializes the protocol, and
checks only content-free or narrowly summarized read APIs. It does not create a
thread or send a model turn.

## Probe 02: synthetic thread lifecycle

```powershell
node probes/stage1/probe-thread-lifecycle.mjs
```

This probe creates two durable synthetic threads in the fixture workspace,
restarts the app-server process, and verifies read, resume, fork, and filtered
list behavior. It sends no model turn. The two synthetic threads are retained
only until the desktop-visibility probe is complete, then they should be
archived or deleted explicitly.

An empty thread may not have a durable rollout yet. `probe-stream-and-resume.mjs`
therefore completes the persistence check with one tiny synthetic model turn.

## Probe 03: stream, completion, and persisted resume

```powershell
node probes/stage1/probe-stream-and-resume.mjs
```

This probe sends one synthetic low-effort turn, records event types rather than
hidden reasoning, restarts app-server, resumes and reads the task, then forks it.
It does not call tools or access any NightG material.

## Probe 04: command approval round trip

```powershell
node probes/stage1/probe-approval.mjs
```

This probe asks a synthetic task to run one side-effect-free PowerShell output
command under the untrusted approval policy. The client records the approval
request, returns a one-time approval, and verifies the marker in visible tool
output. It does not read or write files.

If command execution fails before an approval request is emitted, run
`probe-windows-sandbox.mjs` once to inspect the app-server's read-only Windows
sandbox readiness and available permission profiles. Do not bypass the result
with full-access mode merely to make the probe green.

`probe-command-exec.mjs` separates model behavior from the Windows execution
layer by running one fixed, side-effect-free command through `command/exec`
with the workspace permission profile.

## Remaining capability probes

- `probe-catalog-and-limits.mjs` prints a sanitized model / reasoning catalog
  and quota-window shape. It omits account identity, actual percentages, and
  reset timestamps.
- `probe-compaction.mjs` resumes one existing synthetic thread and waits once
  for a real `thread/compacted` notification.
- `probe-agents.mjs` proves the fixture `AGENTS.md` affects model output by
  requesting its synthetic marker.
- `probe-memory-mode.mjs` enables the experimental memory mode only on a
  synthetic fixture thread; it does not inspect remembered content.
- `probe-protocol-errors.mjs` verifies explicit errors for an unknown method
  and an app-server disconnect without using the logged-in account.
- `probe-dynamic-tool.mjs` registers one experimental, side-effect-free dynamic
  tool, returns a fixed marker from the probe backend, and verifies the full
  `item/started` -> `item/tool/call` -> `item/completed` -> `turn/completed`
  round trip without invoking Windows shell.

Synthetic persistent tasks are retained only through the desktop-visibility
check. After that check they are archived, not deleted, so the evidence remains
recoverable without cluttering the normal task list.
