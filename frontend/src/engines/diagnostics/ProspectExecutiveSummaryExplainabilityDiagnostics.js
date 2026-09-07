import { buildCanonicalProspectExecutiveSummary } from "../playerEvaluation/presentation/CanonicalProspectExecutiveSummary.js";
import { explainCanonicalProspectEvaluation } from "../playerEvaluation/presentation/CanonicalProspectExplainability.js";
import { createCanonicalPlayerEvaluationDomainSet } from "../playerEvaluation/universal/CanonicalPlayerEvaluationDomainSet.js";

function assert(condition, message) { if (!condition) throw new Error(message); }
const checks = [];
function check(name, run) { checks.push({ name, run }); }

const caliber = Object.freeze({
  contract: "CanonicalPlayerCaliberResult",
  playerId: "prospect:test-qb",
  displayName: "Test Quarterback",
  position: "QB",
  available: true,
  caliberGrade: 92,
  caliberTier: "FIRST_ROUND_CALIBER",
  confidence: 0.71,
  readiness: "PARTIAL",
  evidenceRefs: ["evaluation:model:q1"],
  sources: ["ProspectPositionModelRegistry"],
  missingEvidence: ["athleticBenchmark"],
  provenance: { contributors: [{ source: "QBModel" }] },
  explanation: {
    strengths: ["High-level processing", "Accurate intermediate passing"],
    concerns: ["Athletic quality benchmark remains incomplete"],
    contextualFactors: ["Projected NFL starter role"],
    confidenceRationale: ["Model evidence coverage is partial"],
  },
});

const domainSet = createCanonicalPlayerEvaluationDomainSet({
  lifecycleTarget: "PROSPECT_PROJECTED_NFL_QUALITY",
  canonicalResults: {
    playerTraits: { available: true, score: 85, confidence: 0.75, evidenceRefs: ["e:trait"], sourceRefs: ["s:trait"], methodId: "CONTROLLED_TRAIT", liveConsumerAuthorized: false },
    athleticism: { available: true, score: null, evidenceRefs: ["e:ath"], sourceRefs: ["s:ath"], liveConsumerAuthorized: false },
    footballIQ: { available: true, score: 87, confidence: 0.72, evidenceRefs: ["e:fiq"], sourceRefs: ["s:fiq"], methodId: "CONTROLLED_FIQ", liveConsumerAuthorized: false },
    production: { available: true, score: null, evidenceRefs: ["e:prod"], sourceRefs: ["s:prod"], liveConsumerAuthorized: false },
  },
});
const lifecycleIntegration = { domainSet };
const context = { schemeFit: { score: 99 }, consensus: { rank: 1 } };

check("summary-uses-canonical-caliber-grade-without-regrading", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration, contextualIntelligence: context });
  assert(r.caliberGrade === 92 && r.intelligenceScore === null, "Presentation regraded caliber.");
});
check("summary-confidence-is-canonical-confidence", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.confidence === 0.71 && r.confidenceLabel === "71%", "Confidence was recalculated.");
});
check("summary-has-no-draft-recommendation", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.recommendation === null, "Presentation invented draft recommendation.");
});
check("scheme-fit-is-context-only", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration, contextualIntelligence: context });
  assert(r.contextualOnly.schemeFit.score === 99 && r.governance.schemeFitIsPlayerQuality === false, "Scheme Fit entered player quality.");
});
check("consensus-is-context-only", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration, contextualIntelligence: context });
  assert(r.contextualOnly.consensus.rank === 1 && r.governance.consensusIsPlayerQuality === false, "Consensus entered player quality.");
});
check("strengths-and-concerns-come-from-caliber-explanation", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.strengths[0] === "High-level processing" && r.concerns.length === 1, "Explanation factors were lost.");
});
check("missing-evidence-remains-visible", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.missingEvidence.includes("athleticBenchmark") && r.readiness === "PARTIAL", "Missing evidence hidden.");
});
check("missing-evidence-does-not-lower-grade", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.caliberGrade === 92, "Missing evidence directly reduced grade.");
});
check("evidence-and-provenance-preserved", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.evidenceRefs[0] === "evaluation:model:q1" && r.sources[0] === "ProspectPositionModelRegistry" && r.provenance.contributors.length === 1, "Provenance lost.");
});
check("domain-explanation-uses-four-domain-boundary", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.domainExplanation.map((d) => d.domain).join("|") === "playerTraits|athleticism|footballIQ|production", "Wrong domain boundary.");
});
check("athletic-domain-remains-scoreless-context", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  const d = r.domainExplanation.find((x) => x.domain === "athleticism");
  assert(d.score === null && d.role === "CONTEXT_ONLY", "Athletic facts became quality grade.");
});
check("production-domain-remains-scoreless-support", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  const d = r.domainExplanation.find((x) => x.domain === "production");
  assert(d.score === null, "Production invented overall score.");
});
check("live-domain-scoring-remains-disabled", () => {
  const r = explainCanonicalProspectEvaluation({ caliber, lifecycleIntegration });
  assert(r.governance.liveCanonicalDomainScoringAuthorized === false, "Live domain scoring activated.");
});
check("presentation-cannot-infer-confidence", () => {
  const r = explainCanonicalProspectEvaluation({ caliber: { ...caliber, confidence: 0 }, lifecycleIntegration });
  assert(r.confidence === 0 && r.governance.presentationMayInferConfidence === false, "Presentation inferred confidence.");
});
check("unavailable-summary-does-not-invent-grade", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber: { ...caliber, available: false, caliberGrade: null }, lifecycleIntegration });
  assert(r.available === false && r.caliberGrade === null, "Unavailable summary invented grade.");
});
check("presentation-does-not-own-team-fit", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.contextualOnly.teamFit === null && r.governance.teamFitIsPlayerQuality === false, "Team Fit entered presentation quality.");
});
check("presentation-does-not-own-draft-value", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.contextualOnly.draftValue === null && r.governance.draftValueIsPlayerQuality === false, "Draft Value entered presentation quality.");
});
check("summary-narrative-does-not-use-scheme-score", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration, contextualIntelligence: context });
  assert(!r.summary.includes("99"), "Scheme score contaminated player-quality narrative.");
});
check("summary-contract-is-presentation-only", () => {
  const r = buildCanonicalProspectExecutiveSummary({ caliber, lifecycleIntegration });
  assert(r.contract === "CanonicalProspectExecutiveSummary" && r.governance.presentationOnly === true && r.governance.regradingAuthorized === false, "Presentation governance wrong.");
});
check("explanation-contract-is-canonical-player-evaluation-only", () => {
  const r = explainCanonicalProspectEvaluation({ caliber, lifecycleIntegration, contextualIntelligence: context });
  assert(r.contract === "CanonicalProspectEvaluationExplanation" && r.governance.gradeSource === "CanonicalPlayerCaliberResult.caliberGrade", "Explainability grade authority wrong.");
});

export function runProspectExecutiveSummaryExplainabilityDiagnostics() {
  const results = checks.map(({ name, run }) => {
    try { run(); return { name, passed: true, error: null }; }
    catch (error) { return { name, passed: false, error: error.message }; }
  });
  const failed = results.filter((r) => !r.passed);
  return {
    suite: "INT-4E Prospect Executive Summary & Explainability Diagnostics",
    version: "FIE-INT4E-PROSPECT-EXECUTIVE-SUMMARY-EXPLAINABILITY-DIAGNOSTICS-1.0.0",
    status: failed.length ? "FAIL" : "PASS",
    total: results.length,
    passed: results.length - failed.length,
    failed: failed.length,
    cases: results,
    architecture: {
      gradeAuthority: "CanonicalPlayerCaliberResult",
      confidenceAuthority: "CanonicalPlayerCaliberResult",
      presentationRegrading: false,
      schemeFitRole: "CONTEXT_ONLY",
      teamFitRole: "OUT_OF_SCOPE",
      draftValueRole: "OUT_OF_SCOPE",
      consensusRole: "CONTEXT_ONLY",
      legacyDraftDecisionExplainabilityChanged: false,
    },
    handoff: {
      int4eDecision: failed.length ? "INT4E_REQUIRES_REVIEW" : "INT4E_EXECUTIVE_SUMMARY_EXPLAINABILITY_COMPLETE_HANDOFF_TO_INT4F",
      next: "INT4F_REAL_2027_COHORT_VALIDATION",
      liveDomainMigrationAuthorized: false,
    },
  };
}

export default { runProspectExecutiveSummaryExplainabilityDiagnostics };
