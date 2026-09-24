import { readFile } from "node:fs/promises";
import { makeEnvelope } from "../src/memory/contracts.mjs";
import { archiveSource, createCandidateRevision, packArchiveMessages, parseGeminiSeamCandidate, validateMechanicalBlocks } from "../src/memory/m2-archive.mjs";
import { geminiSeamPrompt, M2_GEMINI_MODEL } from "../src/memory/m2-adapters.mjs";

const fixture = JSON.parse(await readFile(new URL("../tests/fixtures/memory-m2-canary.json", import.meta.url), "utf8"));
const modelReplies = JSON.parse(await readFile(new URL("../tests/fixtures/memory-m2-gemini-canary-splits.json", import.meta.url), "utf8"));
const canonical = makeEnvelope({
  objectId: fixture.object_id, sourcePointer: fixture.source_pointer,
  effectiveAt: "2026-09-24T00:00:00.000Z",
  payload: { content: fixture.messages, provenance: fixture.provenance, metadata: {}, content_integrity_status: "verbatim_confirmed" },
});
const source = archiveSource(canonical);
const blocks = packArchiveMessages(source, fixture.packing);
validateMechanicalBlocks(source, blocks, fixture.packing);
if (blocks.length !== 2 || modelReplies.split_raw_text.length !== 2) throw new Error("canary requires two blocks and two Gemini split replies");
const processing = { schema_version: "m2-v1", prompt_version: "m2-gemini-split-v1", model_version: M2_GEMINI_MODEL };
const candidates = blocks.map((block, index) => createCandidateRevision(block, modelReplies.split_raw_text[index], processing));
const seamCandidate = parseGeminiSeamCandidate(modelReplies.seam_raw_text);
process.stdout.write(`${JSON.stringify({
  route: modelReplies.route, visible_model: modelReplies.visible_model,
  candidate_revisions: candidates.map((candidate) => ({ revision_id: candidate.revision_id, segments: candidate.segments })),
  gemini_seam_candidate: seamCandidate,
  gemini_seam_prompt: geminiSeamPrompt(source, blocks[0], blocks[1], candidates[0], candidates[1]),
}, null, 2)}\n`);
