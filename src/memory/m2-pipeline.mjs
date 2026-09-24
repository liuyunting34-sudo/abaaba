import { integrityHash } from "./contracts.mjs";
import {
  archiveSource, assertSealable, candidateRevisionId, createCandidateRevision, createGlmReview,
  createSeamArtifact, packArchiveMessages, parseGeminiSeamCandidate, reviewArtifactId, sealedHandoffId,
  seamArtifactId, validateMechanicalBlocks,
} from "./m2-archive.mjs";

export class M2ArchivePipeline {
  constructor({ store, gemini, glm, packing = {}, versions = {} }) {
    if (!store || typeof store.readCanonical !== "function") throw new Error("M2 requires the M1 canonical store");
    if (!gemini || typeof gemini.split !== "function" || typeof gemini.seam !== "function") throw new Error("M2 requires Gemini split and seam adapters");
    if (!glm || typeof glm.review !== "function" || typeof glm.seamReview !== "function") throw new Error("M2 requires GLM review adapters");
    this.store = store;
    this.gemini = gemini;
    this.glm = glm;
    this.packing = structuredClone(packing);
    this.versions = {
      schema_version: versions.schema_version ?? "m2-v1",
      gemini_split_prompt: versions.gemini_split_prompt ?? "m2-gemini-split-v1",
      gemini_seam_prompt: versions.gemini_seam_prompt ?? "m2-gemini-seam-v2",
      glm_review_prompt: versions.glm_review_prompt ?? "m2-glm-review-v2",
      glm_seam_prompt: versions.glm_seam_prompt ?? "m2-glm-seam-v2",
      gemini_model_version: gemini.model_id,
      glm_model_version: glm.model_id,
    };
    if (!this.versions.gemini_model_version || !this.versions.glm_model_version) throw new Error("M2 model versions must be explicit");
  }

  async run(objectId, { resolutions = {} } = {}) {
    const canonical = await this.store.readCanonical(objectId);
    if (!canonical) throw new Error("M2 canonical archive is missing or deleted");
    const eligibility = await this.store.eligibility(objectId);
    if (!eligibility.r1_auto) throw new Error("suppressed canonical cannot enter M2 sealing");
    const source = archiveSource(canonical);
    const blocks = packArchiveMessages(source, this.packing);
    validateMechanicalBlocks(source, blocks, this.packing);
    const runIdentity = { object_id: source.object_id, revision: source.revision, canonical_integrity: canonical.integrity, packing: this.packing, versions: this.versions };
    const runHash = integrityHash(runIdentity);
    const begun = await this.store.beginOperation({ idempotencyKey: `m2:${runHash}`, fingerprint: runHash });
    const operationId = begun.operation_id;
    const checkpoint = async (phase, confirmedIds) => {
      const current = await this.store.operation(operationId);
      if (current.status !== "completed") await this.store.checkpointOperation(operationId, { phase, confirmed_ids: [...confirmedIds] });
    };
    const confirmed = [];
    const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const getOrCreate = async (kind, artifactId, dependency, sourceRange, processing, build) => {
      const existing = await this.store.readDerived(kind, artifactId);
      if (existing) {
        if (existing.status !== "candidate") throw new Error("M2 intermediate artifact is not a current candidate");
        if (existing.depends_on.object_id !== dependency.object_id || existing.depends_on.revision !== dependency.revision) throw new Error("M2 artifact dependency changed");
        if (!equal(existing.source_range, sourceRange) || !equal(existing.processing, processing)) throw new Error("M2 artifact source range or processing changed");
        return existing.payload;
      }
      const payload = await build();
      await this.store.writeDerived({ kind, artifactId, dependsOn: dependency, sourceRange, payload, processing, status: "candidate" });
      return payload;
    };

    for (const block of blocks) {
      const savedBlock = await getOrCreate("archive_block", block.block_id, block.depends_on, block.source_range, block.processing, async () => block);
      if (!equal(savedBlock, block)) throw new Error("saved mechanical block differs from current packing");
      confirmed.push(block.block_id);
      await checkpoint("mechanical", confirmed);
    }
    const candidates = [];
    const reviews = [];
    const geminiProcessing = { schema_version: this.versions.schema_version, prompt_version: this.versions.gemini_split_prompt, model_version: this.versions.gemini_model_version };
    const glmProcessing = { schema_version: this.versions.schema_version, prompt_version: this.versions.glm_review_prompt, model_version: this.versions.glm_model_version };
    for (const block of blocks) {
      const candidateId = candidateRevisionId(block, geminiProcessing);
      const candidate = await getOrCreate("candidate_revision", candidateId, block.depends_on, block.source_range, geminiProcessing,
        async () => createCandidateRevision(block, await this.gemini.split({ source, block }), geminiProcessing));
      candidates.push(candidate);
      confirmed.push(candidateId);
      await checkpoint("candidate", confirmed);
      const reviewId = reviewArtifactId(candidate, glmProcessing);
      const review = await getOrCreate("archive_boundary_review", reviewId, block.depends_on, block.source_range, glmProcessing,
        async () => createGlmReview(candidate, await this.glm.review({ source, block, candidate }), glmProcessing));
      reviews.push(review);
      confirmed.push(reviewId);
      await checkpoint("boundary-review", confirmed);
    }
    const seams = [];
    const seamProcessing = {
      schema_version: this.versions.schema_version,
      gemini_prompt_version: this.versions.gemini_seam_prompt,
      gemini_model_version: this.versions.gemini_model_version,
      glm_prompt_version: this.versions.glm_seam_prompt,
      glm_model_version: this.versions.glm_model_version,
    };
    for (let i = 0; i < blocks.length - 1; i++) {
      const left = blocks[i]; const right = blocks[i + 1];
      const leftCandidate = candidates[i]; const rightCandidate = candidates[i + 1];
      const seamId = seamArtifactId(left, right, leftCandidate, rightCandidate, seamProcessing);
      const seam = await getOrCreate("seam_artifact", seamId, left.depends_on,
        { left: left.core, right: right.core }, seamProcessing, async () => {
          const geminiRaw = await this.gemini.seam({ source, left, right, leftCandidate, rightCandidate });
          const geminiCandidate = parseGeminiSeamCandidate(geminiRaw);
          const glmRaw = await this.glm.seamReview({ source, left, right, leftCandidate, rightCandidate, geminiCandidate });
          return createSeamArtifact(left, right, leftCandidate, rightCandidate, geminiCandidate, glmRaw, seamProcessing);
        });
      seams.push(seam);
      confirmed.push(seamId);
      await checkpoint("seam", confirmed);
    }
    const currentOperation = await this.store.operation(operationId);
    if (currentOperation.status !== "completed") await this.store.completeOperation(operationId, objectId);
    if (reviews.some((review, i) => review.boundary_review === "FLAGGED" && !resolutions.boundaries?.[candidates[i].revision_id]) || seams.some((seam) => ["FLAGGED", "NEEDS_REVIEW"].includes(seam.decision) && !resolutions.seams?.[seam.seam_id])) {
      return { state: "NEEDS_REVIEW", operation_id: operationId, block_ids: blocks.map((b) => b.block_id), seam_ids: seams.map((s) => s.seam_id) };
    }
    const handoff = assertSealable({ source, blocks, candidates, reviews, seams, operation: await this.store.operation(operationId), packingOptions: this.packing, resolutions });
    for (const resolution of Object.values(resolutions.boundaries ?? {})) {
      await getOrCreate("archive_resolution", resolution.resolution_id, source, candidates.find((candidate) => candidate.revision_id === resolution.candidate_revision_id).source_range, { schema_version: this.versions.schema_version, kind: "boundary" }, async () => resolution);
    }
    for (const resolution of Object.values(resolutions.seams ?? {})) {
      await getOrCreate("archive_resolution", resolution.resolution_id, source, seams.find((seam) => seam.seam_id === resolution.seam_id).canonical_ranges, { schema_version: this.versions.schema_version, kind: "seam" }, async () => resolution);
    }
    const handoffId = sealedHandoffId(source, { packing: this.packing, versions: this.versions, resolution_ids: handoff.resolution_ids });
    const existing = await this.store.readDerived("sealed_archive_handoff", handoffId);
    if (existing) {
      if (existing.status !== "SEALED" || existing.depends_on.revision !== source.revision) throw new Error("sealed handoff is stale or invalidated");
      return { state: "SEALED", operation_id: operationId, handoff_id: handoffId, handoff: existing.payload, idempotent_replay: true };
    }
    await this.store.writeDerived({ kind: "sealed_archive_handoff", artifactId: handoffId, dependsOn: handoff.depends_on, sourceRange: handoff.source_range, payload: handoff, status: "SEALED", processing: { packing: this.packing, versions: this.versions }, operationId });
    return { state: "SEALED", operation_id: operationId, handoff_id: handoffId, handoff, idempotent_replay: false };
  }
}
