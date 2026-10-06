import assert from "node:assert/strict";
import { rm, stat } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { createReadinessComposition } from "../src/full-stack-m7/composition.mjs";
import { createBodyFreeReadinessProfile } from "../src/full-stack-m7/contracts.mjs";

test("full-stack readiness fails closed before initialization when a provider dependency is missing", async () => {
  const ownerRoot = path.resolve("runtime", "test-tmp", "full-stack-m7-missing-dependency");
  await rm(ownerRoot, { recursive: true, force: true });
  const profile = createBodyFreeReadinessProfile({ ownerRoot, seed: "missing-dependency" });

  await assert.rejects(
    createReadinessComposition({ profile }),
    /provider dependency is missing: archive, diary, foreground/,
  );
  await assert.rejects(stat(ownerRoot), { code: "ENOENT" });
});
