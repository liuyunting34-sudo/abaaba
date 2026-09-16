import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient, threadIdOf } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");

function instructionBasenames(result) {
  const sources = Array.isArray(result?.instructionSources)
    ? result.instructionSources
    : [];
  return sources.map((source) => path.basename(String(source)));
}

const first = new AppServerClient({ cwd: fixtureCwd });
let originalId;
let forkId;
let firstSession;
try {
  await first.initialize("nightg-stage1-thread-lifecycle-a");
  const started = await first.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
  });
  originalId = threadIdOf(started);
  if (!originalId) throw new Error("thread/start returned no thread id");

  const read = await first.request("thread/read", {
    threadId: originalId,
    includeTurns: false,
  });
  const forked = await first.request("thread/fork", {
    threadId: originalId,
    cwd: fixtureCwd,
    ephemeral: false,
  });
  forkId = threadIdOf(forked);
  if (!forkId) throw new Error("thread/fork returned no thread id");

  firstSession = {
    startReturnedId: Boolean(originalId),
    readMatchedOriginal: threadIdOf(read) === originalId,
    forkReturnedDistinctId: forkId !== originalId,
    startInstructionSources: instructionBasenames(started),
    forkInstructionSources: instructionBasenames(forked),
  };
} finally {
  first.close();
}

const second = new AppServerClient({ cwd: fixtureCwd });
try {
  await second.initialize("nightg-stage1-thread-lifecycle-b");
  const resumedOriginal = await second.request("thread/resume", {
    threadId: originalId,
  });
  const resumedFork = await second.request("thread/resume", {
    threadId: forkId,
  });
  const listed = await second.request("thread/list", {
    cwd: fixtureCwd,
    limit: 20,
    useStateDbOnly: true,
  });
  const listedThreads = Array.isArray(listed?.data) ? listed.data : [];
  const listedIds = new Set(listedThreads.map((thread) => thread?.id ?? thread?.threadId));

  const report = {
    probe: "stage1-thread-lifecycle",
    fixtureCwd,
    firstSession,
    secondSession: {
      resumedOriginal: threadIdOf(resumedOriginal) === originalId,
      resumedFork: threadIdOf(resumedFork) === forkId,
      bothPresentInFixtureList: listedIds.has(originalId) && listedIds.has(forkId),
      fixtureThreadCount: listedThreads.length,
      originalInstructionSources: instructionBasenames(resumedOriginal),
      forkInstructionSources: instructionBasenames(resumedFork),
    },
    cleanupDeferred: "Synthetic threads retained temporarily for P10 visibility probe.",
  };

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  second.close();
}
