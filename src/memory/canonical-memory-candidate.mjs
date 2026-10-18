import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { integrityHash, foregroundInjectionDecision } from './contracts.mjs';
import { M1MemoryStore } from './m1-store.mjs';
import { M3Recall } from './m3-locator.mjs';
import { M4DiaryRecall } from './m4-diary.mjs';
import { M7ArchiveLiveRecall } from './m7-live-recall.mjs';
import { parseOfficialMemoryConfig } from './official-memory.mjs';
import { openCanonicalForeground } from './canonical-foreground.mjs';

// Inactive engineering entry, not an MCP registration or an activation switch.
// Reuses the accepted cross-era Archive pagination and the actual M3/M4 classes.
export async function openCanonicalMemoryCandidate(configFile) {
  return openConfiguredMemory(configFile, false);
}

// Runtime activation is explicit and separate from the retained static receipt.
export async function openCanonicalMemoryRuntime(configFile) {
  return openConfiguredMemory(configFile, true);
}

async function openConfiguredMemory(configFile, active) {
  const config = JSON.parse(await readFile(configFile, 'utf8'));
  const { integrity, ...body } = config;
  const schema = active ? 'canonical-memory-runtime-v1' : 'canonical-memory-candidate-v1';
  if (integrityHash(body) !== integrity || config.schema !== schema || config.active !== active || config.test_only !== false) throw Error('invalid canonical memory config or activation mode');
  if (config.m5 !== 'RETIRED' || config.fallback !== null || config.official_memory !== (active ? 'OFF' : 'OFF_REQUIRED_AT_ACTIVATION')) throw Error('canonical memory boundary mismatch');
  const project = await realpath(config.project_root), memory = await realpath(config.memory_root);
  if (path.dirname(memory) !== project || memory !== await realpath(path.dirname(configFile))) throw Error('candidate memory root is not its explicit canonical project child');
  if (active) {
    const official = parseOfficialMemoryConfig(await readFile(path.join(project, '.codex/config.toml'), 'utf8'));
    if (official.use_memories !== false || official.generate_memories !== false) throw Error('NightG official Memory must remain explicitly off');
  }
  const store = new M1MemoryStore({ allowedRoot: project, dataRoot: memory });
  const byEra = new Map(), byLocator = new Map(), identityByEra = new Map();
  for (const source of config.archive) {
    if (byEra.has(source.era)) throw Error('duplicate candidate Archive era');
    const recall = new M3Recall({ store, locatorArtifactId: source.locator_id, aliases: config.aliases });
    const loaded = await recall.load();
    if (loaded.canonical.payload.metadata.origin_class !== 'canonical_approved' || loaded.canonical.payload.metadata.test_only !== false || loaded.canonical.payload.content.at(-1).id !== source.store_head) throw Error('candidate Archive source/head mismatch');
    if (loaded.canonical.source_pointer.startsWith('synthetic://') || loaded.canonical.payload.content.length !== source.messages || integrityHash(loaded.canonical.payload.content) !== source.source_fingerprint) throw Error('canonical Archive source fingerprint or class mismatch');
    byEra.set(source.era, recall);
    identityByEra.set(source.era, { artifact_id: loaded.artifact.artifact_id, index_fingerprint: loaded.payload.index_fingerprint, alias_version: loaded.payload.alias_version, alias_config_integrity: loaded.payload.alias_config_integrity, sealed_handoff_id: loaded.payload.sealed_handoff_id, depends_on: loaded.payload.depends_on });
    for (const entry of loaded.payload.navigation) {
      if (entry.source_era !== source.era || byLocator.has(entry.locator_id)) throw Error('candidate locator source/identity mismatch');
      byLocator.set(entry.locator_id, recall);
    }
  }
  const archive = new M7ArchiveLiveRecall({ projectRoot: project, memoryRoot: memory, byEra, byLocator, identityByEra });
  const diary = new M4DiaryRecall({ store, aliases: config.aliases });
  // An explicit absent foreground is not a fabricated page or an enabled hook.
  const foreground = active && config.foreground.state === 'READY_EMPTY_ALLOWED' ? await openCanonicalForeground(configFile, { cwd: process.cwd() }) : null;
  if (!foreground && (config.foreground.state !== 'NOT_INSTANTIATED' || (await store.listCanonicalObjectIds('foreground_current')).length)) throw Error('candidate foreground differs from its declared source state');
  return {
    config, store, archive, diary, foreground,
    foregroundHook: reason => foreground ? foreground.hook(reason) : foregroundInjectionDecision(null, reason),
    describeBinding: () => ({ active, memory_root: memory, archive_sources: byEra.size, archive_locators: byLocator.size, diary_interface: 'M4DiaryRecall', governance_interface: 'M1MemoryStore', foreground: foreground ? 'READY_EMPTY_ALLOWED' : 'NOT_INSTANTIATED', m5: 'RETIRED', fallback: null, model_calls: 0, mcp_registered: false }),
  };
}
