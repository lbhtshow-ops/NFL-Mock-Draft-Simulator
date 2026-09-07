import {
  DATA_STATES,
  EVIDENCE_LEVELS,
  isIntelligenceResult,
} from "../../contracts/IntelligenceResultContract.js";
import {
  PLAYER_EVALUATION_CONTRIBUTOR_ROLES,
  PLAYER_EVALUATION_DOMAIN_KINDS,
  PLAYER_EVALUATION_INFORMATION_CLASSES,
} from "./UniversalPlayerEvaluationArchitecture.js";

export const PLAYER_EVALUATION_DOMAIN_CONTRIBUTION_CONTRACT_VERSION =
  "FIE-PLAYER-EVALUATION-DOMAIN-CONTRIBUTION-1.0.0";

const finite = (value) => typeof value === "number" && Number.isFinite(value);
const array = (value) => (Array.isArray(value) ? value : []);

function normalizeConfidence(value) {
  if (!finite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function normalizeScore(value) {
  if (!finite(value)) return null;
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100));
}

export function createPlayerEvaluationDomainContribution({
  domain = null,
  informationClass = null,
  role = PLAYER_EVALUATION_CONTRIBUTOR_ROLES.EXCLUDED,
  sourceResult = null,
  available = null,
  score = null,
  value = null,
  confidence = null,
  evidenceLevel = null,
  evidenceRefs = [],
  sourceRefs = [],
  missingEvidence = [],
  rationale = [],
  governance = {},
} = {}) {
  const sourceIsIntelligenceResult = isIntelligenceResult(sourceResult);
  const resolvedAvailable = available == null
    ? Boolean(sourceIsIntelligenceResult && sourceResult.available)
    : Boolean(available);
  const resolvedScore = score == null && sourceIsIntelligenceResult
    ? sourceResult.score
    : score;
  const resolvedConfidence = confidence == null && sourceIsIntelligenceResult
    ? sourceResult.confidence
    : confidence;
  const resolvedEvidenceLevel = evidenceLevel ||
    (sourceIsIntelligenceResult ? sourceResult.evidenceLevel : EVIDENCE_LEVELS.NONE);
  const resolvedMissing = missingEvidence.length
    ? missingEvidence
    : sourceIsIntelligenceResult
      ? array(sourceResult.missingEvidence)
      : [];
  const resolvedSources = sourceRefs.length
    ? sourceRefs
    : sourceIsIntelligenceResult
      ? array(sourceResult.sources)
      : [];

  return Object.freeze({
    contract: "PlayerEvaluationDomainContribution",
    contractVersion: PLAYER_EVALUATION_DOMAIN_CONTRIBUTION_CONTRACT_VERSION,
    domain: Object.values(PLAYER_EVALUATION_DOMAIN_KINDS).includes(domain) ? domain : null,
    informationClass: Object.values(PLAYER_EVALUATION_INFORMATION_CLASSES).includes(informationClass)
      ? informationClass
      : null,
    role: Object.values(PLAYER_EVALUATION_CONTRIBUTOR_ROLES).includes(role)
      ? role
      : PLAYER_EVALUATION_CONTRIBUTOR_ROLES.EXCLUDED,
    available: resolvedAvailable,
    dataState: sourceIsIntelligenceResult
      ? sourceResult.dataState
      : resolvedAvailable
        ? DATA_STATES.AVAILABLE
        : DATA_STATES.UNAVAILABLE,
    score: normalizeScore(resolvedScore),
    value: value == null && sourceIsIntelligenceResult ? sourceResult.value : value,
    confidence: normalizeConfidence(resolvedConfidence),
    evidenceLevel: resolvedEvidenceLevel,
    evidenceRefs: array(evidenceRefs),
    sourceRefs: resolvedSources,
    missingEvidence: resolvedMissing,
    rationale: array(rationale),
    governance: Object.freeze({
      canonicalDerivation: governance?.canonicalDerivation === true,
      provenanceComplete: governance?.provenanceComplete === true,
      evidenceReferencesComplete: governance?.evidenceReferencesComplete === true,
      calibrationOnly: governance?.calibrationOnly === true,
      lifecycleSpecific: governance?.lifecycleSpecific === true,
    }),
    sourceResult,
  });
}

export function canContributeDirectlyToPlayerEvaluation(value) {
  return Boolean(
    value?.contract === "PlayerEvaluationDomainContribution" &&
      value?.role === PLAYER_EVALUATION_CONTRIBUTOR_ROLES.DIRECT &&
      value?.informationClass === PLAYER_EVALUATION_INFORMATION_CLASSES.DERIVED_INTELLIGENCE &&
      value?.available === true &&
      value?.governance?.canonicalDerivation === true &&
      value?.governance?.provenanceComplete === true &&
      value?.governance?.evidenceReferencesComplete === true &&
      value?.governance?.calibrationOnly !== true
  );
}

export default {
  PLAYER_EVALUATION_DOMAIN_CONTRIBUTION_CONTRACT_VERSION,
  createPlayerEvaluationDomainContribution,
  canContributeDirectlyToPlayerEvaluation,
};
