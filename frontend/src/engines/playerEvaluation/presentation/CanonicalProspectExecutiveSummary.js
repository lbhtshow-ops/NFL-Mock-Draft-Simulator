import { explainCanonicalProspectEvaluation } from "./CanonicalProspectExplainability.js";

export const CANONICAL_PROSPECT_EXECUTIVE_SUMMARY_VERSION =
  "FIE-CANONICAL-PROSPECT-EXECUTIVE-SUMMARY-1.0.0";

const finite = (value) => typeof value === "number" && Number.isFinite(value);

function confidenceLabel(value) {
  if (!finite(value)) return "Pending";
  return `${Math.round(value * 100)}%`;
}

function gradeHeadline(caliber) {
  if (!caliber?.available || !finite(caliber?.caliberGrade)) {
    return "Prospect Evaluation Pending";
  }
  const tier = caliber?.caliberTier ? ` - ${caliber.caliberTier}` : "";
  return `${caliber.position || "Prospect"} Player Caliber ${Math.round(caliber.caliberGrade)}${tier}`;
}

function narrative(explanation) {
  if (!explanation?.available) {
    return "Canonical player evaluation is not yet available. Missing evidence remains explicit and does not imply poor player quality.";
  }

  const sentences = [];
  if (explanation.strengths.length) {
    sentences.push(`Primary strengths: ${explanation.strengths.slice(0, 3).join("; ")}.`);
  }
  if (explanation.concerns.length) {
    sentences.push(`Primary concerns: ${explanation.concerns.slice(0, 3).join("; ")}.`);
  }
  if (explanation.contextualFactors.length) {
    sentences.push(`Context: ${explanation.contextualFactors.slice(0, 3).join("; ")}.`);
  }
  if (explanation.missingEvidence.length) {
    sentences.push(`Evaluation remains ${explanation.readiness.toLowerCase()} because some evidence is still missing or unresolved.`);
  }

  return sentences.length
    ? sentences.join(" ")
    : "The canonical position model produced the player caliber grade, but no additional explanatory factors were supplied.";
}

export function buildCanonicalProspectExecutiveSummary({
  player = {},
  caliber = null,
  modelResult = null,
  lifecycleIntegration = null,
  contextualIntelligence = {},
} = {}) {
  const explanation = explainCanonicalProspectEvaluation({
    caliber,
    modelResult,
    lifecycleIntegration,
    contextualIntelligence,
  });

  return Object.freeze({
    contract: "CanonicalProspectExecutiveSummary",
    contractVersion: CANONICAL_PROSPECT_EXECUTIVE_SUMMARY_VERSION,
    playerId: caliber?.playerId || player?.canonicalPlayerId || player?.id || null,
    displayName: caliber?.displayName || player?.displayName || player?.name || null,
    position: caliber?.position || player?.position || null,
    available: explanation.available,
    headline: gradeHeadline(caliber),
    caliberGrade: explanation.grade,
    caliberTier: caliber?.caliberTier || null,
    confidence: explanation.confidence,
    confidenceLabel: confidenceLabel(explanation.confidence),
    readiness: explanation.readiness,
    summary: narrative(explanation),
    strengths: explanation.strengths,
    concerns: explanation.concerns,
    contextualFactors: explanation.contextualFactors,
    missingEvidence: explanation.missingEvidence,
    evidenceRefs: explanation.evidenceRefs,
    sources: explanation.sources,
    provenance: explanation.provenance,
    domainExplanation: explanation.domains,
    contextualOnly: explanation.contextualOnly,
    explanation,
    intelligenceScore: null,
    recommendation: null,
    governance: Object.freeze({
      presentationOnly: true,
      regradingAuthorized: false,
      independentConfidenceCalculationAuthorized: false,
      teamFitIsPlayerQuality: false,
      schemeFitIsPlayerQuality: false,
      draftValueIsPlayerQuality: false,
      consensusIsPlayerQuality: false,
    }),
  });
}

export default { buildCanonicalProspectExecutiveSummary };
