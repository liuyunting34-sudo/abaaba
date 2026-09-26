import { readFile } from "node:fs/promises";
import { makeEnvelope } from "../src/memory/contracts.mjs";
import { archiveSource, createCandidateRevision, packArchiveMessages, validateMechanicalBlocks } from "../src/memory/m2-archive.mjs";
import { geminiSeamPrompt, geminiSplitPrompt, M2_GEMINI_MODEL } from "../src/memory/m2-adapters.mjs";

const fixture = JSON.parse(await readFile(new URL("../tests/fixtures/memory-m2-canary.json", import.meta.url), "utf8"));
const envelope = makeEnvelope({
  objectId: fixture.object_id,
  sourcePointer: fixture.source_pointer,
  effectiveAt: "2026-09-24T00:00:00.000Z",
  payload: { content: fixture.messages, provenance: fixture.provenance, metadata: {}, content_integrity_status: "verbatim_confirmed" },
});
const source = archiveSource(envelope);
const blocks = packArchiveMessages(source, fixture.packing);
validateMechanicalBlocks(source, blocks, fixture.packing);
if (blocks.length !== 2) throw new Error("canary fixture must pack into exactly two blocks");
const candidateProcessing = { schema_version: "m2-v1", prompt_version: "m2-canary-fixed-gemini-v1", model_version: M2_GEMINI_MODEL };
const leftCandidate = createCandidateRevision(blocks[0], { segments: [
  { start_id: "synthetic-m01", end_id: "synthetic-m02", reason: "纸花" },
  { start_id: "synthetic-m03", end_id: "synthetic-m04", reason: "玩具木桥" },
] }, candidateProcessing);
const rightCandidate = createCandidateRevision(blocks[1], { segments: [
  { start_id: "synthetic-m05", end_id: "synthetic-m06", reason: "玩具木桥" },
  { start_id: "synthetic-m07", end_id: "synthetic-m08", reason: "虚构天气" },
] }, candidateProcessing);
process.stdout.write(JSON.stringify({
  fixture: "tests/fixtures/memory-m2-canary.json",
  blocks: blocks.map((block) => ({ block_id: block.block_id, core: block.core, left_halo: block.left_halo, right_halo: block.right_halo })),
  gemini_split_prompts: blocks.map((block) => geminiSplitPrompt(source, block)),
  gemini_seam_prompt: geminiSeamPrompt(source, blocks[0], blocks[1], leftCandidate, rightCandidate),
}));
