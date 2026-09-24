function extractMemoriesSection(tomlText) {
  const text = String(tomlText ?? "");
  const lines = text.split(/\r?\n/);
  let inSection = false;
  const result = {};
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const header = line.match(/^\[([^\]]+)\]$/);
    if (header) {
      inSection = header[1].trim() === "memories";
      continue;
    }
    if (!inSection) continue;
    const match = line.match(/^(use_memories|generate_memories)\s*=\s*(true|false)$/i);
    if (match) result[match[1]] = match[2].toLowerCase() === "true";
  }
  return result;
}

export function parseOfficialMemoryConfig(tomlText) {
  return extractMemoriesSection(tomlText);
}

export function validateOfficialMemoryBoundary({
  nightgConfigPath,
  nightgConfigText,
  qichiEvidence,
  hiddenFallbackEvidence,
  rollbackSteps,
}) {
  if (typeof nightgConfigPath !== "string" || !nightgConfigPath.trim()) throw new Error("NightG config path must be explicit");
  const config = parseOfficialMemoryConfig(nightgConfigText);
  if (config.use_memories !== false || config.generate_memories !== false) {
    throw new Error("NightG project must explicitly disable both official Memory read and generation paths");
  }
  if (!qichiEvidence || qichiEvidence.official_memory_available !== true || !qichiEvidence.scope_separate_from_nightg) {
    throw new Error("Qichi official Memory scope requires explicit isolated evidence");
  }
  if (!hiddenFallbackEvidence || hiddenFallbackEvidence.checked !== true || hiddenFallbackEvidence.fallback_found !== false) {
    throw new Error("official Memory hidden fallback check is incomplete or found a fallback");
  }
  if (!Array.isArray(rollbackSteps) || rollbackSteps.length < 1 || rollbackSteps.some((step) => typeof step !== "string" || !step.trim())) {
    throw new Error("official Memory rollback steps are required");
  }
  return {
    nightg_config_path: nightgConfigPath,
    nightg_official_memory_disabled: true,
    qichi_scope_separate: true,
    hidden_fallback_checked: true,
    rollback_steps: [...rollbackSteps],
  };
}
