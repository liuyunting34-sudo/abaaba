import assert from "node:assert/strict";
import path from "node:path";
import { reopenReadinessComposition } from "../../src/full-stack-m7/composition.mjs";
import { executeOwnedTeardown } from "../../src/full-stack-m7/lifecycle.mjs";

const [ownerRoot, rawRun, parentPid] = process.argv.slice(2);
assert.notEqual(process.pid, Number(parentPid));
const composition = await reopenReadinessComposition({ ownerRoot, expectedRun: JSON.parse(rawRun) });
assert.equal(composition.memory.foregroundIndex().current.content, "body-free persisted foreground");
assert.equal(composition.attachments.items.size, 1);
assert.equal(composition.dropbox.list().length, 1);
const duplicate = await composition.audit.record({ correlation_id: "shared-restart", coverage_key: "shared-restart", subsystem: "memory", route: "reopen", trigger: "test", terminal_status: "PASS" });
assert.equal(duplicate.coverage_counted, false);
assert.equal((await composition.audit.entries()).filter((entry) => entry.coverage_key === "shared-restart" && entry.coverage_counted).length, 1);
const external = [];
const receipt = await executeOwnedTeardown({ profile: composition.profile, evidenceDir: path.join(ownerRoot, "..", "evidence"), externalCleanup: {
  "thread.archive": async ({ identity }) => { assert.equal(identity, "thread.synthetic.reopen"); external.push("thread"); },
  "session.close": async ({ identity }) => { assert.equal(identity, "session.synthetic.reopen"); external.push("session"); },
} });
assert.equal(receipt.status, "PASS");
assert.deepEqual(external, ["thread", "session"]);
console.log("PROCESS_REOPEN_AUDIT_DEDUPE_TEARDOWN_PASS");
