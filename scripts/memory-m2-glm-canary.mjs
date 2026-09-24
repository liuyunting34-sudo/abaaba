import { readFile } from "node:fs/promises";
import { makeEnvelope } from "../src/memory/contracts.mjs";
import { archiveSource, createCandidateRevision, createGlmReview, createSeamArtifact, packArchiveMessages, validateMechanicalBlocks } from "../src/memory/m2-archive.mjs";
import { createZaiGlmAdapter, M2_GEMINI_MODEL, M2_GLM_MODEL } from "../src/memory/m2-adapters.mjs";

const apiKey = process.env.M2_BIGMODEL_API_KEY;
if (!apiKey) throw new Error("M2_BIGMODEL_API_KEY is required in this process only");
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
const candidate = createCandidateRevision(blocks[0], { segments: [
  { start_id: "synthetic-m01", end_id: "synthetic-m02", reason: "纸花" },
  { start_id: "synthetic-m03", end_id: "synthetic-m04", reason: "玩具木桥" },
] }, { schema_version: "m2-v1", prompt_version: "m2-canary-fixed-gemini-v1", model_version: M2_GEMINI_MODEL });
const rightCandidate = createCandidateRevision(blocks[1], { segments: [
  { start_id: "synthetic-m05", end_id: "synthetic-m06", reason: "玩具木桥" },
  { start_id: "synthetic-m07", end_id: "synthetic-m08", reason: "虚构天气" },
] }, { schema_version: "m2-v1", prompt_version: "m2-canary-fixed-gemini-v1", model_version: M2_GEMINI_MODEL });
const glm = createZaiGlmAdapter({ apiKey });
const rawReview = await glm.review({ source, block: blocks[0], candidate });
const review = createGlmReview(candidate, rawReview, { schema_version: "m2-v1", prompt_version: "m2-glm-review-v1", model_version: M2_GLM_MODEL });
const geminiCandidate = { candidate: "MERGE_CANDIDATE", reason: "玩具木桥跨机械块继续" };
const rawSeam = await glm.seamReview({ source, left: blocks[0], right: blocks[1], leftCandidate: candidate, rightCandidate, geminiCandidate });
const seam = createSeamArtifact(blocks[0], blocks[1], candidate, rightCandidate, geminiCandidate, rawSeam, {
  schema_version: "m2-v1", gemini_prompt_version: "m2-canary-fixed-gemini-v1", gemini_model_version: M2_GEMINI_MODEL,
  glm_prompt_version: "m2-glm-seam-v1", glm_model_version: M2_GLM_MODEL,
});
process.stdout.write(`${JSON.stringify({
  fixture: "tests/fixtures/memory-m2-canary.json",
  model_id: glm.model_id, reasoning_effort: glm.reasoning_effort, route: glm.route,
  review: { boundary_review: review.boundary_review, labels: review.labels },
  seam: { decision: seam.decision, review_basis: seam.review_basis },
  raw_review: rawReview, raw_seam: rawSeam,
}, null, 2)}\n`);
