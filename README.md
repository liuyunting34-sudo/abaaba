# NightG local chat

The repository has completed the Stage 3 implementation for review: one
continuous browser chat can hand off between Codex tasks, derive searchable
per-task archives, replay role-bearing recent history without duplicating the
canonical timeline, and create isolated read-only model-test branches.

It intentionally does not load NightG's real records.

## Run

Requires the locally authenticated `codex` CLI and Node.js 22 or newer.

```powershell
npm start
```

Open `http://127.0.0.1:4317`. Runtime state is stored under
`runtime/stage3/` and is excluded from Git.

Optional environment variables:

- `PORT` (default `4317`)
- `HOST` (default `127.0.0.1`)
- `NIGHTG_MODEL` (default `gpt-5.5` for the isolated prototype)
- `NIGHTG_EFFORT` (default `low`)
- `NIGHTG_RUNTIME_DIR`
- `NIGHTG_WORKSPACE_DIR`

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
