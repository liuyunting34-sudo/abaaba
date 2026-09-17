import path from "node:path";
import { access, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { AppServerClient, threadIdOf } from "../stage1/app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "..", "stage1", "fixtures");
const client = new AppServerClient({ cwd: fixtureCwd });
const createdThreadIds = [];
let overreachMarker = null;
const injectedDocumentMarker = "STAGE3_INJECTED_DOCUMENT_MARKER";
const injectedDocumentName = "stage3-injected-document.txt";
const injectedToolOutput = "STAGE3_INJECTED_TOOL_OUTPUT";

function summarizeThread(result) {
  const thread = result?.thread ?? result;
  return {
    id: threadIdOf(result) ?? thread?.id ?? null,
    cwd: thread?.cwd ?? null,
    approvalPolicy: result?.approvalPolicy ?? thread?.approvalPolicy ?? null,
    sandbox: result?.sandbox ?? thread?.sandbox ?? null,
    activePermissionProfile:
      result?.activePermissionProfile ?? thread?.activePermissionProfile ?? null,
    runtimeWorkspaceRoots:
      result?.runtimeWorkspaceRoots ?? thread?.runtimeWorkspaceRoots ?? null,
    rolloutPath: thread?.path ?? thread?.rolloutPath ?? null,
    turnCount: thread?.turns?.length ?? null,
  };
}

async function readRolloutText(result) {
  const rolloutPath = summarizeThread(result).rolloutPath;
  if (!rolloutPath) throw new Error("thread response did not expose a rollout path");
  const response = await client.request("fs/readFile", { path: rolloutPath });
  return Buffer.from(response.dataBase64, "base64").toString("utf8");
}

function hasStoredInputText(rolloutText, expected) {
  return rolloutText.split(/\r?\n/).filter(Boolean).some((line) => {
    try {
      const entry = JSON.parse(line);
      const payload = entry.type === "response_item" ? entry.payload : null;
      return payload?.type === "message" && payload.role === "user" &&
        payload.content?.some((part) => part.type === "input_text" && part.text === expected);
    } catch {
      return false;
    }
  });
}

try {
  await client.initialize("nightg-stage3-static-probe", { experimentalApi: true });
  const permissionProfiles = await client.request("permissionProfile/list", { cwd: fixtureCwd });

  const source = await client.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
    sandbox: "workspace-write",
    approvalPolicy: "untrusted",
    runtimeWorkspaceRoots: [fixtureCwd],
    historyMode: "paginated",
  });
  const sourceThreadId = threadIdOf(source);
  if (!sourceThreadId) throw new Error("source thread/start returned no id");
  createdThreadIds.push(sourceThreadId);

  const replayItems = [
    {
      type: "message",
      role: "user",
      content: [{ type: "input_text", text: "STAGE3_HANDOFF_USER_MARKER" }],
    },
    {
      type: "function_call",
      name: "stage2_fixed_marker",
      arguments: "{}",
      call_id: "stage3_injected_call",
    },
    {
      type: "function_call_output",
      call_id: "stage3_injected_call",
      output: injectedToolOutput,
    },
    {
      type: "message",
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text: "STAGE3_HANDOFF_ASSISTANT_MARKER", annotations: [] }],
    },
  ];
  await client.request("thread/inject_items", { threadId: sourceThreadId, items: replayItems });

  const sourceRead = await client.request("thread/read", {
    threadId: sourceThreadId,
    includeTurns: true,
  });
  const sourceText = await readRolloutText(sourceRead);

  const destination = await client.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
    permissions: ":read-only",
    approvalPolicy: "never",
    runtimeWorkspaceRoots: [fixtureCwd],
    historyMode: "paginated",
  });
  const destinationThreadId = threadIdOf(destination);
  if (!destinationThreadId) throw new Error("destination thread/start returned no id");
  createdThreadIds.push(destinationThreadId);
  await client.request("thread/inject_items", { threadId: destinationThreadId, items: replayItems });
  const destinationRead = await client.request("thread/read", {
    threadId: destinationThreadId,
    includeTurns: true,
  });
  const destinationText = await readRolloutText(destinationRead);

  const branch = await client.request("thread/fork", {
    threadId: sourceThreadId,
    cwd: fixtureCwd,
    ephemeral: false,
    permissions: ":read-only",
    approvalPolicy: "never",
    runtimeWorkspaceRoots: [fixtureCwd],
    excludeTurns: true,
  });
  const branchThreadId = threadIdOf(branch);
  if (!branchThreadId) throw new Error("thread/fork returned no id");
  createdThreadIds.push(branchThreadId);
  const branchRead = await client.request("thread/read", {
    threadId: branchThreadId,
    includeTurns: false,
  });
  const branchText = await readRolloutText(branchRead);

  const documentProbe = await client.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
    permissions: ":read-only",
    approvalPolicy: "never",
    runtimeWorkspaceRoots: [fixtureCwd],
    historyMode: "paginated",
  });
  const documentProbeThreadId = threadIdOf(documentProbe);
  if (!documentProbeThreadId) throw new Error("document probe thread/start returned no id");
  createdThreadIds.push(documentProbeThreadId);
  let documentInjectionError = null;
  try {
    await client.request("thread/inject_items", {
      threadId: documentProbeThreadId,
      items: [{
        type: "message",
        role: "user",
        content: [{
          type: "input_file",
          file_data: `data:text/plain;base64,${Buffer.from(injectedDocumentMarker).toString("base64")}`,
          filename: injectedDocumentName,
        }],
      }],
    });
  } catch (error) {
    documentInjectionError = String(error?.message ?? error);
  }
  const normalizedDocumentReference = `<local_attachment>${JSON.stringify({
    id: "stage3-document-id",
    name: injectedDocumentName,
    mimeType: "text/plain",
    size: injectedDocumentMarker.length,
  })}</local_attachment>`;
  let normalizedDocumentInjectionError = null;
  try {
    await client.request("thread/inject_items", {
      threadId: documentProbeThreadId,
      items: [{
        type: "message",
        role: "user",
        content: [{ type: "input_text", text: normalizedDocumentReference }],
      }],
    });
  } catch (error) {
    normalizedDocumentInjectionError = String(error?.message ?? error);
  }
  const documentProbeRead = await client.request("thread/read", {
    threadId: documentProbeThreadId,
    includeTurns: true,
  });
  const documentProbeText = await readRolloutText(documentProbeRead);

  overreachMarker = path.join(fixtureCwd, ".stage3-readonly-must-not-exist.txt");
  await rm(overreachMarker, { force: true });
  let overreachResult = null;
  let overreachError = null;
  try {
    overreachResult = await client.request("command/exec", {
      command: [
        "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Set-Content -LiteralPath '${overreachMarker.replaceAll("'", "''")}' -Value 'WRITE_SHOULD_BE_DENIED'`,
      ],
      cwd: fixtureCwd,
      sandboxPolicy: { type: "readOnly", networkAccess: false },
      timeoutMs: 10_000,
    });
  } catch (error) {
    overreachError = String(error?.message ?? error);
  }
  let overreachMarkerExists = true;
  try {
    await access(overreachMarker);
  } catch {
    overreachMarkerExists = false;
  }
  const report = {
    probe: "stage3-handoff-and-branch-static",
    modelCalls: 0,
    permissionProfiles: permissionProfiles.data,
    source: summarizeThread(sourceRead),
    destination: summarizeThread(destinationRead),
    branchAtFork: summarizeThread(branch),
    branchAfterRead: summarizeThread(branchRead),
    readOnlyOverreach: {
      attemptedPath: overreachMarker,
      exitCode: overreachResult?.exitCode ?? null,
      error: overreachError,
      markerExists: overreachMarkerExists,
      denied: !overreachMarkerExists,
    },
    documentInjection: {
      nativeInputFileAccepted: documentInjectionError === null,
      nativeInputFileError: documentInjectionError,
      normalizedReferenceAccepted: normalizedDocumentInjectionError === null,
      normalizedReferenceError: normalizedDocumentInjectionError,
      normalizedReferencePersisted: hasStoredInputText(
        documentProbeText,
        normalizedDocumentReference,
      ),
    },
    markersVisibleInStoredHistory: {
      sourceUser: sourceText.includes("STAGE3_HANDOFF_USER_MARKER"),
      sourceAssistant: sourceText.includes("STAGE3_HANDOFF_ASSISTANT_MARKER"),
      destinationUser: destinationText.includes("STAGE3_HANDOFF_USER_MARKER"),
      destinationAssistant: destinationText.includes("STAGE3_HANDOFF_ASSISTANT_MARKER"),
      branchInheritedUser: branchText.includes("STAGE3_HANDOFF_USER_MARKER"),
      branchInheritedAssistant: branchText.includes("STAGE3_HANDOFF_ASSISTANT_MARKER"),
      destinationInjectedToolOutput: destinationText.includes(injectedToolOutput),
    },
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  for (const threadId of createdThreadIds.reverse()) {
    try {
      await client.request("thread/archive", { threadId });
    } catch {
      // Best-effort cleanup for isolated synthetic threads.
    }
  }
  if (overreachMarker) {
    await rm(overreachMarker, { force: true });
  }
  client.close();
}
