import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EVIDENCE_LEVELS } from "../contracts/IntelligenceResultContract.js";
import {
  createCanonicalPlayerEvaluationDomainSet,
  validateCanonicalPlayerEvaluationDomainSet,
} from "../playerEvaluation/universal/CanonicalPlayerEvaluationDomainSet.js";
import {
  createNFLEvaluationLifecycleIntegration,
  createProspectEvaluationLifecycleIntegration,
} from "../playerEvaluation/universal/CanonicalPlayerEvaluationLifecycleIntegration.js";
import { evaluateCanonicalProspect } from "../playerEvaluation/prospect/CanonicalProspectEvaluationService.js";
import { resolveCanonicalPlayerCaliber, PLAYER_CALIBER_SUBJECT_KINDS } from "../playerEvaluation/caliber/index.js";

export const UNIVERSAL_EVALUATION_DOMAIN_INTEGRATION_DIAGNOSTICS_VERSION =
  "FIE-INT4D-UNIVERSAL-EVALUATION-DOMAIN-INTEGRATION-DIAGNOSTICS-1.0.0";

const cases = [];
function check(name, fn) {
  try {
    const passed = Boolean(fn());
    cases.push({ name, passed, error: passed ? null : "ASSERTION_FAILED" });
  } catch (error) {
    cases.push({ name, passed: false, error: error?.message || String(error) });
  }
}

const canonicalTraits = Object.freeze({
  domain: "playerTraits",
  available: true,
  score: 86,
  confidence: 0.72,
  methodId: "PLAYER_TRAIT_QB_processing_DIRECT_OBSERVATION_SYNTHESIS",
  evidenceRefs: ["evidence:film:1", "evidence:film:2"],
  sourceRefs: ["source:film:a", "source:film:b"],
  liveConsumerAuthorized: false,
});
const canonicalFIQ = Object.freeze({
  domain: "footballIQ",
  available: true,
  score: 84,
  confidence: 0.7,
  methodId: "FOOTBALL_IQ_QB_processingSpeed_DIRECT_OBSERVATION_SYNTHESIS",
  evidenceRefs: ["evidence:fiq:1", "evidence:fiq:2"],
  sourceRefs: ["source:fiq:a", "source:fiq:b"],
  liveConsumerAuthorized: false,
});
const canonicalAthletic = Object.freeze({
  domain: "athleticism",
  available: false,
  score: null,
  confidence: null,
  blockers: ["POSITION_RELATIVE_ATHLETIC_SCORING_METHOD_NOT_IMPLEMENTED"],
  liveConsumerAuthorized: false,
});
const canonicalProduction = Object.freeze({
  domain: "production",
  available: true,
  score: null,
  confidence: null,
  evidenceRefs: ["production:season:2025"],
  sourceRefs: ["source:production:official"],
  missingEvidence: [],
  liveConsumerAuthorized: false,
});

const canonicalResults = Object.freeze({
  playerTraits: canonicalTraits,
  athleticism: canonicalAthletic,
  footballIQ: canonicalFIQ,
  production: canonicalProduction,
});

const domainSet = createCanonicalPlayerEvaluationDomainSet({
  lifecycleTarget: "PROSPECT_PROJECTED_NFL_QUALITY",
  canonicalResults,
  compatibilityResults: {
    schemeFit: { available: true, score: 99 },
    consensus: { available: true, score: 99 },
  },
});

check("exactly-four-player-quality-domains", () =>
  domainSet.domains.join("|") === "playerTraits|athleticism|footballIQ|production"
);
check("scheme-fit-excluded-from-player-quality-domain-set", () =>
  !domainSet.domains.includes("schemeFit") && domainSet.excludedQualityDomains.includes("schemeFit")
);
check("team-fit-roster-value-draft-value-consensus-excluded", () =>
  ["teamFit", "rosterValue", "draftValue", "consensus"].every((value) => domainSet.excludedQualityDomains.includes(value))
);
check("domain-set-contract-valid", () => validateCanonicalPlayerEvaluationDomainSet(domainSet).valid === true);
check("traits-provisional-result-remains-supporting", () => domainSet.canonical.playerTraits.role === "SUPPORTING");
check("football-iq-provisional-result-remains-supporting", () => domainSet.canonical.footballIQ.role === "SUPPORTING");
check("athletic-factual-readiness-remains-context-only", () =>
  domainSet.canonical.athleticism.role === "CONTEXT_ONLY" && domainSet.canonical.athleticism.score === null
);
check("production-without-overall-quality-remains-supporting-scoreless", () =>
  domainSet.canonical.production.role === "SUPPORTING" && domainSet.canonical.production.score === null
);
check("canonical-trait-provenance-preserved", () =>
  domainSet.canonical.playerTraits.evidenceRefs.length === 2 && domainSet.canonical.playerTraits.sourceRefs.length === 2
);
check("confidence-remains-separate-from-quality", () =>
  domainSet.canonical.playerTraits.score === 86 && domainSet.canonical.playerTraits.confidence === 0.72
);
check("shadow-integration-never-authorizes-live-domain-scoring", () =>
  domainSet.integrationMode === "SHADOW_ONLY" && domainSet.liveCanonicalDomainScoringAuthorized === false
);
check("shadow-integration-never-authorizes-grade-mutation", () => domainSet.gradeMutationAuthorized === false);

const qb = Object.freeze({
  id: "2026-arch-manning",
  name: "Arch Manning",
  position: "QB",
  school: "Texas",
  draftClass: 2027,
});
const baseline = evaluateCanonicalProspect({ player: qb });
const shadow = evaluateCanonicalProspect({ player: qb, canonicalDomainResults: canonicalResults });
check("prospect-shadow-integration-exposed", () => shadow?.canonicalDomainIntegration?.mode === "SHADOW_ONLY");
check("prospect-position-model-grade-unchanged", () => shadow?.modelResult?.overallGrade === baseline?.modelResult?.overallGrade);
check("prospect-position-model-confidence-unchanged", () => shadow?.modelResult?.confidence === baseline?.modelResult?.confidence);
check("prospect-existing-intelligence-still-present", () => Boolean(shadow?.intelligence?.production && shadow?.intelligence?.schemeFit));
check("prospect-canonical-domain-set-does-not-contain-scheme-fit", () =>
  !shadow?.canonicalDomainIntegration?.domainSet?.domains?.includes("schemeFit")
);
check("prospect-live-migration-remains-disabled", () => shadow?.canonicalDomainIntegration?.liveMigrationAuthorized === false);

const baselineCaliber = resolveCanonicalPlayerCaliber({
  subjectKind: PLAYER_CALIBER_SUBJECT_KINDS.PROSPECT,
  player: qb,
  prospectModelResult: baseline.modelResult,
});
const shadowCaliber = resolveCanonicalPlayerCaliber({
  subjectKind: PLAYER_CALIBER_SUBJECT_KINDS.PROSPECT,
  player: qb,
  prospectModelResult: shadow.modelResult,
});
check("canonical-player-caliber-still-projects-evaluator-without-regrading", () =>
  shadowCaliber.caliberGrade === baselineCaliber.caliberGrade && shadowCaliber.confidence === baselineCaliber.confidence
);

const nflEvaluation = Object.freeze({
  playerQuality: 87,
  evaluationConfidence: 0.63,
  evidenceLevel: EVIDENCE_LEVELS.MODERATE,
});
const nflIntegration = createNFLEvaluationLifecycleIntegration({
  canonicalResults,
  nflEvaluation,
});
check("nfl-shadow-integration-preserves-legacy-player-quality", () =>
  nflIntegration.legacyPlayerQuality === 87 && nflIntegration.playerQualityChanged === false
);
check("nfl-shadow-integration-live-migration-disabled", () => nflIntegration.liveMigrationAuthorized === false);
check("nfl-domain-set-uses-same-four-domain-boundary", () =>
  nflIntegration.domainSet.domains.join("|") === domainSet.domains.join("|")
);

const prospectIntegration = createProspectEvaluationLifecycleIntegration({ canonicalResults });
check("lifecycle-integration-is-explicitly-shadow-only", () => prospectIntegration.mode === "SHADOW_ONLY");

const here = path.dirname(fileURLToPath(import.meta.url));
const prospectServiceSource = fs.readFileSync(path.resolve(here, "../playerEvaluation/prospect/CanonicalProspectEvaluationService.js"), "utf8");
const modelCallStart = prospectServiceSource.indexOf("const modelResult = evaluateProspectByPosition({");
const modelCallEnd = prospectServiceSource.indexOf("});", modelCallStart);
const modelCall = prospectServiceSource.slice(modelCallStart, modelCallEnd);
check("canonical-domain-integration-not-fed-to-position-model", () =>
  !modelCall.includes("canonicalDomainIntegration") && modelCall.includes("intelligence")
);
check("scheme-fit-remains-legacy-context-not-canonical-quality", () =>
  prospectServiceSource.includes("schemeFit: getSchemeFitIntelligenceResult") &&
  !domainSet.domains.includes("schemeFit")
);

const architectureSource = fs.readFileSync(path.resolve(here, "../playerEvaluation/universal/UniversalPlayerEvaluationArchitecture.js"), "utf8");
check("architecture-reflects-int4b-trait-and-fiq-progress", () =>
  architectureSource.includes("CONTROLLED_CANONICAL_DERIVATION_AVAILABLE_PROVISIONAL_UNCALIBRATED")
);
check("architecture-reflects-int4c-production-progress", () =>
  architectureSource.includes("CONTEXTUAL_POSITION_PRODUCTION_INTELLIGENCE_AVAILABLE_OVERALL_QUALITY_DISABLED")
);

const passed = cases.filter((item) => item.passed).length;
const failed = cases.length - passed;
export function runUniversalEvaluationDomainIntegrationDiagnostics() {
  return Object.freeze({
    suite: "INT-4D Universal Evaluation Domain Integration Diagnostics",
    version: UNIVERSAL_EVALUATION_DOMAIN_INTEGRATION_DIAGNOSTICS_VERSION,
    status: failed ? "FAIL" : "PASS",
    total: cases.length,
    passed,
    failed,
    cases: Object.freeze(cases),
    architecture: Object.freeze({
      integrationMode: "SHADOW_ONLY",
      playerQualityDomains: domainSet.domains,
      excludedQualityDomains: domainSet.excludedQualityDomains,
      prospectPositionModelInputChanged: false,
      nflPlayerQualityChanged: false,
      canonicalOverallBoundary: "CanonicalPlayerCaliberResult",
      liveCanonicalDomainScoringAuthorized: false,
    }),
    handoff: Object.freeze({
      int4dDecision: "INT4D_UNIVERSAL_EVALUATION_INTEGRATION_COMPLETE_HANDOFF_TO_INT4E",
      next: "INT4E_PROSPECT_EXECUTIVE_SUMMARY_EXPLAINABILITY",
      liveMigrationAuthorized: false,
      realCohortCalibration: "INT4F",
    }),
  });
}

export default { runUniversalEvaluationDomainIntegrationDiagnostics };
