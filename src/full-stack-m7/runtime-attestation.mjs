import path from "node:path";
import { AppServerTransport } from "../app-server-transport.mjs";
import { sha256 } from "./contracts.mjs";
import { saveReadinessExternalIdentities } from "./lifecycle.mjs";

export function attestEffectiveReadinessConfig({ profile, response }) {
  const config = response?.config;
  const facts = {
    model: config?.model ?? null,
    effort: config?.model_reasoning_effort ?? null,
    model_provider: config?.model_provider ?? null,
    official_memory_read: config?.memories?.use_memories ?? null,
    official_memory_generation: config?.memories?.generate_memories ?? null,
    windows_sandbox: config?.windows?.sandbox ?? null,
  };
  if (facts.model !== profile.model.name || facts.effort !== profile.model.effort || facts.model_provider !== profile.model.provider || facts.official_memory_read !== false || facts.official_memory_generation !== false) {
    throw new Error("readiness effective runtime config mismatch or unavailable");
  }
  return { ...facts, source: "app-server config/read", facts_hash: sha256(facts) };
}

export function attestReadinessThread({ profile, response, effectiveConfig }) {
  const facts = {
    model: response?.model ?? null,
    effort: response?.reasoningEffort ?? null,
    model_provider: response?.modelProvider ?? null,
    thread_model_provider: response?.thread?.modelProvider ?? null,
    cwd: response?.cwd ?? null,
    workspace_roots: response?.runtimeWorkspaceRoots ?? [],
    approval_policy: response?.approvalPolicy ?? null,
    sandbox: response?.sandbox ?? null,
  };
  const normalize = (roots) => [...new Set(roots.map((root) => path.resolve(root)))].sort();
  if (!response?.thread?.id || facts.model !== profile.model.name || facts.effort !== profile.model.effort || facts.model_provider !== profile.model.provider || facts.thread_model_provider !== profile.model.provider ||
      !facts.cwd || path.resolve(facts.cwd) !== profile.roots.workspace || facts.approval_policy !== "never" || facts.sandbox?.type !== "workspaceWrite" ||
      sha256(normalize(facts.workspace_roots)) !== sha256(normalize(profile.permissions.writable_roots)) ||
      // workspaceWrite grants cwd implicitly; writableRoots lists additional roots.
      sha256(normalize([facts.cwd, ...(facts.sandbox.writableRoots ?? [])])) !== sha256(normalize(profile.permissions.writable_roots)) || facts.sandbox.networkAccess !== false) {
    const error = new Error("readiness thread runtime attestation mismatch");
    error.runtimeFacts = facts;
    throw error;
  }
  return {
    schema_version: "full-stack-m7-runtime-attestation-v1",
    status: "PASS", runtime_verified: true, run: profile.run,
    transport_identity: profile.runtime.transport,
    ...facts,
    thread_id_hash: sha256(response.thread.id),
    official_memory_read: effectiveConfig.official_memory_read,
    official_memory_generation: effectiveConfig.official_memory_generation,
    effective_config: effectiveConfig,
    canonical_fallback: 0, canonical_write_back: 0,
    contains_private_body: false,
  };
}

export class FullStackReadinessTransport extends AppServerTransport {
  constructor({ composition, ...options }) {
    const { profile } = composition;
    super({ ...options, cwd: profile.roots.workspace, disableHooks: !profile.model_environment, configOverrides: {
      model: profile.model.name,
      model_provider: profile.model.provider,
      model_reasoning_effort: profile.model.effort,
      "memories.use_memories": false,
      "memories.generate_memories": false,
      // The smoke requires no external tools or private continuity servers.
      mcp_servers: {},
      "features.apps": false,
      ...(profile.model_environment ? { "features.hooks": true } : {}),
    } });
    this.composition = composition;
    this.effectiveConfig = null;
    this.runtimeAttestations = [];
  }

  async start() {
    try {
      await super.start();
      this.effectiveConfig = attestEffectiveReadinessConfig({
        profile: this.composition.profile,
        response: await super.request("config/read", { cwd: this.cwd, includeLayers: false }),
      });
      await saveReadinessExternalIdentities({ profile: this.composition.profile, identities: { app_server_session_id: this.sessionId } });
    } catch (error) { this.close(); throw error; }
  }

  async request(method, params) {
    if (method === "turn/start" && this.runtimeAttestations.length === 0) throw new Error("readiness turn requires runtime attestation");
    if (method === "turn/start") {
      const { profile } = this.composition;
      if (params.model !== profile.model.name || params.effort !== profile.model.effort || params.approvalPolicy !== "never" || path.resolve(params.cwd ?? "") !== profile.roots.workspace) throw new Error("readiness turn cannot override frozen runtime baseline");
    }
    const response = await super.request(method, params);
    if (method === "thread/start" || method === "thread/resume") {
      // Persist ownership before any subsequent attestation/injection/turn can fail.
      await saveReadinessExternalIdentities({ profile: this.composition.profile, identities: { web_thread_id: response.thread?.id } });
      const attestation = attestReadinessThread({ profile: this.composition.profile, response, effectiveConfig: this.effectiveConfig });
      this.runtimeAttestations.push(attestation);
      await this.composition.audit.record({
        correlation_id: `runtime.${response.thread.id}`, coverage_key: `runtime.${response.thread.id}`,
        subsystem: "integration", route: method, trigger: "runtime_attestation", terminal_status: "PASS",
      });
    }
    return response;
  }
}
