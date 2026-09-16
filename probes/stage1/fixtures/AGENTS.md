# Isolated Stage 1 Probe

This is a synthetic capability-probe workspace.

- Never read from or write to NightG's real records.
- Never access external services.
- If asked to prove an instruction was loaded, return the marker `STAGE1_FIXTURE_AGENTS_OK`.
