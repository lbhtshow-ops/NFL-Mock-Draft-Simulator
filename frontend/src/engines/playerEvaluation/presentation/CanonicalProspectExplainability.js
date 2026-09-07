export const CANONICAL_PROSPECT_EXPLAINABILITY_VERSION =
  "FIE-CANONICAL-PROSPECT-EXPLAINABILITY-1.0.0";

const array = (value) => (Array.isArray(value) ? value : []);
const finite = (value) => typeof value === "number" && Number.isFinite(value);

function domainState(domainSet, domain) {
  const canonical = domainSet?.canonical?.[domain] || null;
  if (!canonical) {
    return {
      domain,
      available: false,
      role: "SUPPORTING",
      score: null,
      confidence: null,
      evidenceRefs: [],
      sourceRefs: [],
      missingEvidence: ["canonicalDomainResult"],
    };
  }

  return {
    domain,
    available: canonical.available === true,
    role: canonical.role || null,
    score: finite(canonical.score) ? canonical.score : null,
    confidence: finite(canonical.confidence) ? canonical.confidence : null,
    evidenceRefs: array(canonical.evidenceRefs),
    sourceRefs: array(canonical.sourceRefs),
    missingEvidence: array(canonical.missingEvidence),
    rationale: array(canonical.rationale),
  };
}

export function explainCanonicalProspectEvaluation({
  caliber = null,
  modelResult = null,
  lifecycleIntegration = null,
  contextualIntelligence = {},
} = {}) {
  const domainSet = lifecycleIntegration?.domainSet || null;
  const domains = array(domainSet?.domains).map((domain) => domainState(domainSet, domain));
  const strengths = array(caliber?.explanation?.strengths?.length
    ? caliber.explanation.strengths
    : modelResult?.explanation?.strengths);
  const concerns = array(caliber?.explanation?.concerns?.length
    ? caliber.explanation.concerns
    : modelResult?.explanation?.concerns);
  const contextualFactors = array(caliber?.explanation?.contextualFactors?.length
    ? caliber.explanation.contextualFactors
    : modelResult?.explanation?.contextualFactors);
  const confidenceRationale = array(caliber?.explanation?.confidenceRationale);
  const missingEvidence = array(caliber?.missingEvidence?.length
    ? caliber.missingEvidence
    : modelResult?.missingEvidence);

  return Object.freeze({
    contract: "CanonicalProspectEvaluationExplanation",
    contractVersion: CANONICAL_PROSPECT_EXPLAINABILITY_VERSION,
    available: caliber?.available === true,
    grade: finite(caliber?.caliberGrade) ? caliber.caliberGrade : null,
    confidence: finite(caliber?.confidence) ? caliber.confidence : 0,
    readiness: caliber?.readiness || "UNAVAILABLE",
    strengths: Object.freeze(strengths),
    concerns: Object.freeze(concerns),
    contextualFactors: Object.freeze(contextualFactors),
    confidenceRationale: Object.freeze(confidenceRationale),
    missingEvidence: Object.freeze(missingEvidence),
    evidenceRefs: Object.freeze(array(caliber?.evidenceRefs)),
    sources: Object.freeze(array(caliber?.sources)),
    provenance: caliber?.provenance || {},
    domains: Object.freeze(domains),
    contextualOnly: Object.freeze({
      schemeFit: contextualIntelligence?.schemeFit || null,
      teamFit: null,
      rosterValue: null,
      draftValue: null,
      consensus: contextualIntelligence?.consensus || null,
    }),
    governance: Object.freeze({
      gradeSource: "CanonicalPlayerCaliberResult.caliberGrade",
      confidenceSource: "CanonicalPlayerCaliberResult.confidence",
      presentationMayRegrade: false,
      presentationMayInferConfidence: false,
      schemeFitMayChangePlayerQuality: false,
      consensusMayChangePlayerQuality: false,
      liveCanonicalDomainScoringAuthorized:
        lifecycleIntegration?.domainSet?.liveCanonicalDomainScoringAuthorized === true,
    }),
  });
}

export default { explainCanonicalProspectEvaluation };
