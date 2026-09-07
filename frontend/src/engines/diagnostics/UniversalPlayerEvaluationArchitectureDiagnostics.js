import {
  PLAYER_EVALUATION_CONTRIBUTOR_ROLES,
  PLAYER_EVALUATION_DOMAIN_KINDS,
  PLAYER_EVALUATION_INFORMATION_CLASSES,
  UNIVERSAL_PLAYER_EVALUATION_DOMAIN_POLICY,
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS,
  getUniversalPlayerEvaluationArchitecture,
} from "../playerEvaluation/universal/UniversalPlayerEvaluationArchitecture.js";
import {
  canContributeDirectlyToPlayerEvaluation,
  createPlayerEvaluationDomainContribution,
} from "../playerEvaluation/universal/PlayerEvaluationDomainContributionContract.js";
import { createIntelligenceResult } from "../contracts/IntelligenceResultContract.js";

const cases = [];
function check(name, passed) { cases.push({ name, passed: Boolean(passed) }); }

const architecture = getUniversalPlayerEvaluationArchitecture();
const evidenceResult = createIntelligenceResult({
  domain: "production",
  available: true,
  score: null,
  confidence: 0,
  sources: ["governed-source"],
});

const factualProduction = createPlayerEvaluationDomainContribution({
  domain: PLAYER_EVALUATION_DOMAIN_KINDS.PRODUCTION,
  informationClass: PLAYER_EVALUATION_INFORMATION_CLASSES.FACT,
  role: PLAYER_EVALUATION_CONTRIBUTOR_ROLES.DIRECT,
  sourceResult: evidenceResult,
  evidenceRefs: ["evidence:production"],
  governance: {
    canonicalDerivation: true,
    provenanceComplete: true,
    evidenceReferencesComplete: true,
  },
});

const governedDerived = createPlayerEvaluationDomainContribution({
  domain: PLAYER_EVALUATION_DOMAIN_KINDS.FOOTBALL_IQ,
  informationClass: PLAYER_EVALUATION_INFORMATION_CLASSES.DERIVED_INTELLIGENCE,
  role: PLAYER_EVALUATION_CONTRIBUTOR_ROLES.DIRECT,
  available: true,
  score: 84,
  confidence: 0.78,
  evidenceRefs: ["evidence:film-1", "evidence:research-2"],
  sourceRefs: ["film", "research"],
  governance: {
    canonicalDerivation: true,
    provenanceComplete: true,
    evidenceReferencesComplete: true,
  },
});

const calibrationOnly = createPlayerEvaluationDomainContribution({
  domain: PLAYER_EVALUATION_DOMAIN_KINDS.PLAYER_TRAITS,
  informationClass: PLAYER_EVALUATION_INFORMATION_CLASSES.CALIBRATION_CONTEXT,
  role: PLAYER_EVALUATION_CONTRIBUTOR_ROLES.CALIBRATION_ONLY,
  available: true,
  score: 95,
  confidence: 0.95,
  governance: {
    calibrationOnly: true,
    provenanceComplete: true,
  },
});

check("canonical-caliber-remains-shared-overall-boundary",
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS.canonicalOverallBoundary === "CanonicalPlayerCaliberResult");
check("intelligence-result-remains-domain-envelope",
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS.intelligenceEnvelope === "IntelligenceResultContract");
check("facts-cannot-directly-set-overall-grade",
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS.factsMayDirectlySetOverallGrade === false &&
  canContributeDirectlyToPlayerEvaluation(factualProduction) === false);
check("calibration-cannot-directly-set-overall-grade",
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS.calibrationMayDirectlySetOverallGrade === false &&
  canContributeDirectlyToPlayerEvaluation(calibrationOnly) === false);
check("governed-derived-intelligence-can-contribute-directly",
  canContributeDirectlyToPlayerEvaluation(governedDerived) === true);
check("missing-evidence-is-not-poor-performance",
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS.missingEvidenceImpliesPoorPerformance === false);
check("confidence-is-not-player-quality",
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS.confidenceIsPlayerQuality === false);
check("team-fit-is-not-player-quality",
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS.teamFitIsPlayerQuality === false);
check("roster-value-is-not-player-quality",
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS.rosterValueIsPlayerQuality === false);
check("draft-value-is-not-player-quality",
  UNIVERSAL_PLAYER_EVALUATION_GUARDRAILS.draftValueIsPlayerQuality === false);
check("athletic-domain-remains-factual-until-derivation",
  UNIVERSAL_PLAYER_EVALUATION_DOMAIN_POLICY.athleticism.directEvaluationUsePermittedWhenGoverned === false);
check("production-domain-remains-factual-until-contextual-derivation",
  UNIVERSAL_PLAYER_EVALUATION_DOMAIN_POLICY.production.directEvaluationUsePermittedWhenGoverned === false);
check("trait-domain-controlled-derivation-is-provisional",
  UNIVERSAL_PLAYER_EVALUATION_DOMAIN_POLICY.playerTraits.currentState === "CONTROLLED_CANONICAL_DERIVATION_AVAILABLE_PROVISIONAL_UNCALIBRATED");
check("football-iq-domain-controlled-derivation-is-provisional",
  UNIVERSAL_PLAYER_EVALUATION_DOMAIN_POLICY.footballIQ.currentState === "CONTROLLED_CANONICAL_DERIVATION_AVAILABLE_PROVISIONAL_UNCALIBRATED");
check("lifecycle-specific-evaluation-remains-explicit",
  architecture.pipeline.includes("LIFECYCLE_SPECIFIC_PLAYER_EVALUATION"));
check("presentation-remains-downstream-of-caliber",
  architecture.pipeline.indexOf("EXECUTIVE_SUMMARY_PRESENTATION") >
  architecture.pipeline.indexOf("CANONICAL_PLAYER_CALIBER"));

const failed = cases.filter((item) => !item.passed);
export const universalPlayerEvaluationArchitectureDiagnostics = Object.freeze({
  suite: "Universal Player Evaluation Architecture Diagnostics",
  version: "FIE-UNIVERSAL-PLAYER-EVALUATION-ARCHITECTURE-DIAGNOSTICS-1.1.0",
  status: failed.length ? "FAIL" : "PASS",
  total: cases.length,
  passed: cases.length - failed.length,
  failed: failed.length,
  cases,
  architecture,
  handoff: {
    next: "INT4D_UNIVERSAL_EVALUATION_INTEGRATION",
    productionContextualization: "INT4C_COMPLETE",
    overallBoundary: "CanonicalPlayerCaliberResult",
  },
});

export default universalPlayerEvaluationArchitectureDiagnostics;
