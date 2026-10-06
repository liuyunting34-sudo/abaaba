#!/usr/bin/env node

import path from "node:path";
import { fileURLToPath } from "node:url";
import { runBodyFreeReadinessDryRun } from "../src/full-stack-m7/dry-run.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const allowedRoot = path.resolve(process.env.FULL_STACK_M7_READINESS_ROOT ?? path.join(repositoryRoot, "runtime", "full-stack-m7-readiness"));
const result = await runBodyFreeReadinessDryRun({ allowedRoot });
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
if (result.status !== "PASS") process.exitCode = 1;
