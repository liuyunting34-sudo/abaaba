# NightG local chat

The repository is implementing the Stage 6 isolated-data prototype: one
continuous browser chat can hand off between Codex tasks, derive searchable
per-task archives, replay role-bearing recent history without duplicating the
canonical timeline, create isolated read-only model-test branches, and observe
real compaction item events. Compaction is visible diagnostic state only; task
handoff remains an explicit manual choice so still-readable older context is
not discarded merely because a technical compaction occurred.

Stage 6 adds a functional third page backed only by synthetic records: a
read-only public-diary calendar, small-web task archives, bounded two-step
search of an isolated old-visible-history index, a fixture-only controlled
daily-writing adapter, and incremental local backup / empty-directory restore.
Private fixture text and special calibration material are excluded from the
calendar and ordinary history search. Read-only model-test branches do not
receive the new continuity tools.

It intentionally does not load NightG's real records.

## Stage 5 access

The web app now requires its own access code. On first start it creates
`runtime/stage4/access-token.txt`; the browser exchanges that code for an
HttpOnly, SameSite session cookie, so the code is never placed in the URL.

- Local-only start: `npm start`
- Tailscale-only start: `npm run start:tailscale`

The server refuses wildcard, ordinary LAN, and public bind addresses. The
Tailscale launcher binds the same center backend to this computer's current
Tailscale IPv4 address and an explicit `127.0.0.1` mirror. The phone can use
Tailscale while the computer avoids sending its own Tailscale address through
a global VPN/TUN route. Both browsers still share one timeline; each browser
keeps its own draft, scroll position, and light/dark theme.

## Run

Requires the locally authenticated `codex` CLI and Node.js 22 or newer.

```powershell
npm start
```

Open `http://127.0.0.1:4317`. Runtime state is stored under
`runtime/stage4/` and is excluded from Git. The web app starts its Codex
app-server with hooks disabled so synthetic compaction tests cannot invoke the
global NightG continuity hook.

Optional environment variables:

- `PORT` (default `4317`)
- `HOST` (default `127.0.0.1`)
- `NIGHTG_MODEL` (default `gpt-5.5` for the isolated prototype)
- `NIGHTG_EFFORT` (default `low`)
- `NIGHTG_RUNTIME_DIR`
- `NIGHTG_WORKSPACE_DIR`
- `NIGHTG_LIBRARY_DIR` (defaults to the committed Stage 6 synthetic library;
  a custom directory is read-only unless a later explicitly reviewed adapter
  enables writes)

## Checks

```powershell
npm test
npm run test:smoke
npm run test:attachment-smoke
npm run test:stage3-smoke
```

The smoke check performs exactly one synthetic model turn that also calls the
fixed no-side-effect dynamic tool. It must not be repeated merely for extra
confidence after a clean pass.

The attachment smoke check performs one separate synthetic local-image turn.
It exists because protocol-shape tests alone do not prove end-to-end attachment
acceptance; it also should not be repeated after a clean pass.

The Stage 3 smoke check performs two short synthetic turns separated by one
manual task handoff. It verifies that the new task receives the role history
and attachment structure and can recover one exact marker. A clean pass is the
stopping condition; do not repeat it merely for extra confidence.

Stage 4's real compaction probe is intentionally not an npm script. It has
already passed once against a synthetic, directly injected task and archived
that task. Do not rerun it merely to reconfirm the same protocol behavior.
