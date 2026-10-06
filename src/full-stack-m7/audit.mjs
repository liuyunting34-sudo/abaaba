import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { sha256 } from "./contracts.mjs";

const SUBSYSTEMS = new Set(["memory", "web", "integration"]);
const TERMINAL = new Set(["STARTED", "PASS", "FAILED", "ROLLED_BACK", "SKIPPED"]);

function required(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} is required`);
  return value.trim();
}

export function validateAuditEnvelope(input) {
  const event = structuredClone(input ?? {});
  for (const key of ["run_id", "thread_id_hash", "turn_id", "correlation_id", "route", "trigger", "payload_class", "provenance_class", "finding_id"]) required(event[key], key);
  if (!Number.isInteger(event.run_revision) || event.run_revision < 1) throw new Error("run_revision is invalid");
  if (!Number.isInteger(event.epoch) || event.epoch < 1) throw new Error("epoch is invalid");
  if (!SUBSYSTEMS.has(event.subsystem)) throw new Error("subsystem is invalid");
  if (!TERMINAL.has(event.terminal_status)) throw new Error("terminal_status is invalid");
  if (event.contains_private_body !== false) throw new Error("readiness audit must be body-free");
  if (event.payload !== undefined || event.body !== undefined) throw new Error("audit envelope cannot contain payload bodies");
  return Object.freeze(event);
}

export class FullStackAuditLog {
  constructor({ file, run, threadIdHash, now = () => new Date() }) {
    this.file = path.resolve(file);
    this.run = structuredClone(run);
    this.threadIdHash = required(threadIdHash, "threadIdHash");
    this.now = now;
    this.seenCoverage = new Set();
  }

  async init() {
    await mkdir(path.dirname(this.file), { recursive: true });
    for (const entry of await this.entries()) {
      const { integrity, ...envelope } = entry;
      validateAuditEnvelope(envelope);
      if (integrity !== sha256(envelope) || envelope.run_id !== this.run.run_id || envelope.run_revision !== this.run.run_revision || envelope.epoch !== this.run.epoch || envelope.thread_id_hash !== this.threadIdHash) {
        throw new Error("readiness audit identity or integrity mismatch");
      }
      this.seenCoverage.add(required(envelope.coverage_key, "coverage_key"));
    }
    return this;
  }

  async record(input) {
    const coverageKey = required(input.coverage_key, "coverage_key");
    const coverageDuplicate = this.seenCoverage.has(coverageKey);
    this.seenCoverage.add(coverageKey);
    const envelope = validateAuditEnvelope({
      run_id: this.run.run_id,
      run_revision: this.run.run_revision,
      epoch: this.run.epoch,
      thread_id_hash: this.threadIdHash,
      turn_id: input.turn_id ?? "turn.readiness.system",
      correlation_id: input.correlation_id,
      subsystem: input.subsystem,
      route: input.route,
      trigger: input.trigger,
      payload_class: input.payload_class ?? "BODY_FREE_METADATA",
      provenance_class: input.provenance_class ?? "TEST_ONLY",
      terminal_status: input.terminal_status,
      finding_id: input.finding_id ?? "NONE",
      contains_private_body: false,
      coverage_key: coverageKey,
      coverage_counted: !coverageDuplicate,
      observed_at: this.now().toISOString(),
    });
    const integrity = sha256(envelope);
    await appendFile(this.file, `${JSON.stringify({ ...envelope, integrity })}\n`, "utf8");
    return { ...envelope, integrity };
  }

  async entries() {
    const raw = await readFile(this.file, "utf8").catch((error) => error.code === "ENOENT" ? "" : Promise.reject(error));
    return raw.split(/\r?\n/u).filter(Boolean).map((line) => JSON.parse(line));
  }
}
