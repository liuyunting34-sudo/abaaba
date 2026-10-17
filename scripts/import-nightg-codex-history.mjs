import path from "node:path";
import { fileURLToPath } from "node:url";
import { syncCodexRolloutIngress, CODEX_ROLLOUT_INGRESS } from "../src/memory/codex-rollout-ingress.mjs";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceArgument = process.argv.find((argument) => argument.startsWith("--workspace-root="));
const workspaceRoot = path.resolve(workspaceArgument ? workspaceArgument.slice(17) : repo);
const sessionsRoot = process.env.CODEX_HOME ? path.join(process.env.CODEX_HOME, "sessions") : "C:\\Users\\86130\\.codex\\sessions";
const threadId = "019e58e5-58f1-7622-896c-8aebfa63f2d2";
const sourceObjectId = CODEX_ROLLOUT_INGRESS.source_object_id;
const stateRoot = path.join(workspaceRoot, ".local", "codex-ingress", sourceObjectId);
const queueRoot = path.join(workspaceRoot, ".local", "m2-provisional", "sources", sourceObjectId, "m2-provisional");

const ingress = await syncCodexRolloutIngress({ sessionsRoot, threadId, stateRoot, sourceFrame: "土匪熊低配运行-001", sourceObjectId });
const queue = await M2ProvisionalQueue.open(queueRoot, { maxInFlight: 4 });
await queue.scan(ingress.copy);
const state = await queue.syncIncremental();
process.stdout.write(`${JSON.stringify({
  source_object_id: sourceObjectId,
  rollout_file_count: ingress.state.containers.length,
  visible_message_count: ingress.state.message_count,
  new_visible_message_count: ingress.delta_message_count,
  canonical_head: ingress.state.canonical_head,
  extracted_head: ingress.state.extracted_head,
  processed_head: state.high_water?.processed ?? null,
  package_count: state.packages.length,
  in_flight: state.in_flight,
  pending_delta: state.pending_delta,
}, null, 2)}\n`);
