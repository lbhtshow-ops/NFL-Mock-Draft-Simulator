import { deriveGovernedProspectPositionFacts } from "./GovernedProspectPositionFactualDerivation.js";
import { resolveGovernedProspectEvaluationRequirements } from "./GovernedProspectEvaluationRequirements.js";
import { resolveGovernedProspectDirectObservationIntelligence } from "./GovernedProspectDirectObservationIntelligence.js";

export const GOVERNED_FID_PROSPECT_EVALUATION_EVIDENCE_PROJECTION_VERSION =
  "FID-G2B-3G-R2-GOVERNED-EVIDENCE-PROJECTION-1.3.0";

function text(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function object(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function strings(values) {
  return Object.freeze([
    ...new Set(
      (Array.isArray(values) ? values : [])
        .filter((value) => typeof value === "string" && value.trim())
        .map((value) => value.trim())
    ),
  ]);
}

function canonicalIdentity(player = {}) {
  const normalized = object(player?.normalizedProspectView) || {};
  return Object.freeze({
    canonicalIdentifier: text(player?.canonicalIdentifier),
    canonicalProspectRef: text(player?.canonicalProspectRef),
    applicationProspectRef: text(player?.applicationProspectRef),
    fidProspectRef: text(player?.fidProspectRef),
    displayName:
      text(player?.identity?.displayName) || text(normalized?.displayName),
    officialPosition:
      text(player?.identity?.officialPosition) || text(normalized?.officialPosition),
    projectedRole:
      text(player?.identity?.projectedRole) || text(normalized?.projectedRole),
    draftYear: Number.isInteger(Number(player?.draftYear))
      ? Number(player.draftYear)
      : null,
    identityAuthority: text(player?.identityAuthority),
  });
}

function provenance(player = {}) {
  return Object.freeze({
    sourceRefs: strings(player?.sourceRefs),
    evidenceRefs: strings(player?.evidenceRefs),
    reviewStatus: text(player?.normalizedProspectView?.reviewStatus),
    mappingStatus: text(player?.mapping?.status),
    mappingAuthorized: player?.mapping?.authorized === true,
  });
}

function productionFacts(player = {}) {
  const summary = object(player?.normalizedProspectView?.productionSummary);
  return Object.freeze({
    season: summary?.season ?? null,
    statistics: Object.freeze({ ...(object(summary?.statistics) || {}) }),
    completeness: text(summary?.completeness),
  });
}

function athleticFacts(player = {}) {
  const view = object(player?.normalizedProspectView) || {};
  const height = object(view?.height);
  const weight = object(view?.weight);
  const testing = object(view?.testingStatus);
  return Object.freeze({
    height: height ? Object.freeze({ ...height }) : null,
    weight: weight ? Object.freeze({ ...weight }) : null,
    testingStatus: testing ? Object.freeze({ ...testing }) : null,
  });
}

function boundedContext(player = {}) {
  const view = object(player?.normalizedProspectView) || {};
  return Object.freeze({
    strengths: Object.freeze(Array.isArray(view?.strengths) ? [...view.strengths] : []),
    concerns: Object.freeze(Array.isArray(view?.concerns) ? [...view.concerns] : []),
    limitations: Object.freeze(Array.isArray(view?.limitations) ? [...view.limitations] : []),
    evidenceSummary: object(view?.evidenceSummary)
      ? Object.freeze({ ...view.evidenceSummary })
      : null,
  });
}

function withProjection(domainResult, projection) {
  if (!domainResult || typeof domainResult !== "object") {
    return Object.freeze({
      available: false,
      score: null,
      fidProjection: projection,
    });
  }
  return Object.freeze({
    ...domainResult,
    fidProjection: projection,
  });
}

/**
 * Governed FID -> Player Evaluation evidence projection.
 *
 * This boundary transports factual, already-governed application evidence into
 * the Player Evaluation intelligence envelope without inventing any score or
 * changing compatibility scoring. Position models remain the sole authority
 * for whether projected facts are sufficient for a governed component grade.
 */
export function projectGovernedFidProspectEvaluationEvidence({
  player = {},
  compatibilityIntelligence = {},
} = {}) {
  const identity = canonicalIdentity(player);
  const source = provenance(player);
  const production = Object.freeze({
    kind: "FID_FACTUAL_PRODUCTION_EVIDENCE",
    scoringRole: "NON_SCORING_FACTUAL_PROJECTION",
    facts: productionFacts(player),
    ...source,
  });
  const athleticism = Object.freeze({
    kind: "FID_FACTUAL_ATHLETIC_EVIDENCE",
    scoringRole: "NON_SCORING_FACTUAL_PROJECTION",
    facts: athleticFacts(player),
    ...source,
  });
  const contextual = Object.freeze({
    kind: "FID_BOUNDED_CONTEXT_EVIDENCE",
    scoringRole: "NON_SCORING_CONTEXT_ONLY",
    context: boundedContext(player),
    ...source,
  });

  const positionFactualDerivation = deriveGovernedProspectPositionFacts({
    position: identity.officialPosition,
    statistics: production.facts.statistics,
  });

  const evaluationRequirements = resolveGovernedProspectEvaluationRequirements({
    position: identity.officialPosition,
  });

  const directObservationIntelligence = resolveGovernedProspectDirectObservationIntelligence({
    subjectRef: identity.applicationProspectRef,
  });

  const fidProjection = Object.freeze({
    contract: "GovernedFidProspectEvaluationEvidenceProjection",
    version: GOVERNED_FID_PROSPECT_EVALUATION_EVIDENCE_PROJECTION_VERSION,
    projected: true,
    identity,
    provenance: source,
    positionFactualDerivation,
    evaluationRequirements,
    directObservationIntelligence,
    policy: Object.freeze({
      factualEvidenceOnly: true,
      fabricatedScoresAllowed: false,
      compatibilityScoresPreserved: true,
      canonicalIdentifierAuthority: "CANONICAL_APPLICATION_PROSPECT_MAPPING",
    }),
  });

  return Object.freeze({
    ...compatibilityIntelligence,
    production: withProjection(compatibilityIntelligence?.production, production),
    athleticism: withProjection(compatibilityIntelligence?.athleticism, athleticism),
    playerTraits: withProjection(compatibilityIntelligence?.playerTraits, contextual),
    footballIQ: withProjection(compatibilityIntelligence?.footballIQ, contextual),
    schemeFit: compatibilityIntelligence?.schemeFit ?? null,
    fidProjection,
  });
}

export default Object.freeze({
  projectGovernedFidProspectEvaluationEvidence,
});
