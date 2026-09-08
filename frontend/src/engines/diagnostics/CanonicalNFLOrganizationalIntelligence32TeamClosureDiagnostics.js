import assert from "node:assert/strict";

import {
  evaluateCanonicalNFLOrganizationalIntelligenceIntegration,
} from "../teamIntelligence/organizational/CanonicalNFLOrganizationalIntelligenceIntegrationService.js";

import {
  validateCanonicalNFLOrganizationalIntelligenceIntegrationResult,
} from "../teamIntelligence/organizational/CanonicalNFLOrganizationalIntelligenceIntegrationContract.js";

const TEAM_CODES = Object.freeze([
  "ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE",
  "DAL","DEN","DET","GB","HOU","IND","JAX","KC",
  "LAC","LAR","LV","MIA","MIN","NE","NO","NYG",
  "NYJ","PHI","PIT","SEA","SF","TB","TEN","WAS",
]);

const AS_OF = "2026-09-07";
const cases = [];

function test(name, fn) {
  try {
    fn();
    cases.push({ name, passed: true, error: null });
  } catch (error) {
    cases.push({ name, passed: false, error: error?.message || String(error) });
  }
}

const results = Object.fromEntries(
  TEAM_CODES.map((team) => [
    team,
    evaluateCanonicalNFLOrganizationalIntelligenceIntegration({
      team,
      season: 2026,
      asOf: AS_OF,
    }),
  ]),
);

const readinessCounts = TEAM_CODES.reduce(
  (acc, team) => {
    const readiness = results[team]?.readiness || "UNAVAILABLE";
    acc[readiness] = (acc[readiness] || 0) + 1;
    return acc;
  },
  { AVAILABLE: 0, PARTIAL: 0, UNAVAILABLE: 0 },
);

const layerCounts = Object.freeze({
  teamContextReady: TEAM_CODES.filter(
    (team) => results[team]?.layers?.teamContextReady === true,
  ).length,
  canonicalPersonPopulationReady: TEAM_CODES.filter(
    (team) => results[team]?.layers?.canonicalPersonPopulationReady === true,
  ).length,
  regimeReady: TEAM_CODES.filter(
    (team) => results[team]?.layers?.regimeReady === true,
  ).length,
  executiveIntelligenceReady: TEAM_CODES.filter(
    (team) => results[team]?.layers?.executiveIntelligenceReady === true,
  ).length,
  coachIntelligenceReady: TEAM_CODES.filter(
    (team) => results[team]?.layers?.coachIntelligenceReady === true,
  ).length,
  canonicalRelationshipReady: TEAM_CODES.filter(
    (team) => results[team]?.layers?.canonicalRelationshipReady === true,
  ).length,
  organizationalMemoryReady: TEAM_CODES.filter(
    (team) => results[team]?.layers?.organizationalMemoryReady === true,
  ).length,
  knowledgeGraphReady: TEAM_CODES.filter(
    (team) => results[team]?.layers?.knowledgeGraphReady === true,
  ).length,
  behavioralInferenceReady: TEAM_CODES.filter(
    (team) => results[team]?.layers?.behavioralInferenceReady === true,
  ).length,
});

test("expected_team_count_is_32", () => {
  assert.equal(TEAM_CODES.length, 32);
  assert.equal(new Set(TEAM_CODES).size, 32);
});

test("all_32_results_created_and_validate_contract", () => {
  assert.equal(Object.keys(results).length, 32);
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        validateCanonicalNFLOrganizationalIntelligenceIntegrationResult(
          results[team],
        ).valid === true,
    ),
  );
});

test("all_32_team_contexts_are_architecturally_supported", () => {
  assert.ok(TEAM_CODES.every((team) => results[team]?.supported === true));
  assert.equal(layerCounts.teamContextReady, 32);
});

test("supported_is_distinct_from_canonical_person_population", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.teamSupportDistinctFromPersonPopulation ===
        true,
    ),
  );
});

test("current_population_gaps_remain_explicit_not_fabricated", () => {
  assert.ok(
    TEAM_CODES.every((team) => {
      const result = results[team];
      if (result.layers.canonicalPersonPopulationReady) return true;
      return result.missingEvidence.includes("CANONICAL_PERSON_REFS_REQUIRED");
    }),
  );
});

test("missing_person_ref_never_creates_synthetic_identity", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.missingPersonRefMayCreateSyntheticIdentity ===
        false,
    ),
  );
});

test("display_name_identity_resolution_remains_unauthorized", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.displayNameIdentityResolutionAuthorized ===
        false,
    ),
  );
});

test("team_context_never_substitutes_for_person_profiles", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.teamContextMaySubstituteForExecutiveProfile ===
          false &&
        results[team]?.governance?.teamContextMaySubstituteForCoachProfile ===
          false,
    ),
  );
});

test("partial_is_valid_when_architecture_exists_but_population_is_incomplete", () => {
  assert.ok(
    TEAM_CODES.every((team) => {
      const result = results[team];
      if (result.readiness !== "PARTIAL") return true;
      return result.supported === true && result.layers.teamContextReady === true;
    }),
  );
});

test("canonical_relationship_population_gap_is_explicit", () => {
  assert.ok(
    TEAM_CODES.every((team) => {
      const result = results[team];
      if (result.layers.canonicalRelationshipReady) return true;
      return result.missingEvidence.includes(
        "CANONICAL_FOOTBALL_RELATIONSHIP_POPULATION_REQUIRED",
      );
    }),
  );
});

test("organizational_memory_does_not_become_ready_without_required_evidence", () => {
  assert.ok(
    TEAM_CODES.every((team) => {
      const result = results[team];
      if (result.layers.organizationalMemoryReady) return true;
      return result.missingEvidence.includes(
        "CANONICAL_ORGANIZATIONAL_MEMORY_EVIDENCE_REQUIRED",
      );
    }),
  );
});

test("legacy_organizational_behavior_remains_unauthorized", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.legacyRelationshipObjectsCanonical === false &&
        results[team]?.governance?.legacyInfluenceStrengthAuthorized === false &&
        results[team]?.governance?.legacyFranchiseTendenciesAuthorized === false,
    ),
  );
});

test("missing_history_is_not_neutral_behavior", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.missingHistoryIsNeutralBehavior === false,
    ),
  );
});

test("titles_never_infer_draft_trade_or_risk_behavior", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.titleImpliesDraftTendency === false &&
        results[team]?.governance?.titleImpliesTradeTendency === false &&
        results[team]?.governance?.titleImpliesRiskTolerance === false,
    ),
  );
});

test("numeric_organization_score_remains_unauthorized", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.numericOrganizationScoreAuthorized === false,
    ),
  );
});

test("behavioral_inference_remains_unready_at_int6_closure", () => {
  assert.equal(layerCounts.behavioralInferenceReady, 0);
});

test("downstream_decision_domains_remain_unauthorized", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) =>
        results[team]?.governance?.teamFitDerived === false &&
        results[team]?.governance?.draftDecisionDerived === false &&
        results[team]?.governance?.tradeDecisionDerived === false &&
        results[team]?.governance?.cpuBehaviorDerived === false,
    ),
  );
});

test("consumer_migration_not_included", () => {
  assert.ok(
    TEAM_CODES.every(
      (team) => results[team]?.governance?.consumerMigrationIncluded === false,
    ),
  );
});

test("unknown_team_fails_closed", () => {
  const unknown = evaluateCanonicalNFLOrganizationalIntelligenceIntegration({
    team: "XXX",
    season: 2026,
    asOf: AS_OF,
  });
  assert.equal(unknown.supported, false);
  assert.equal(unknown.readiness, "UNAVAILABLE");
  assert.ok(unknown.missingEvidence.includes("CANONICAL_NFL_TEAM_CONTEXT_REQUIRED"));
});

const failed = cases.filter((item) => !item.passed);

const report = {
  suite: "INT-6F 32-Team Organizational Intelligence Integration & Closure",
  version: "FIE-INT6F-32-TEAM-ORGANIZATIONAL-INTELLIGENCE-CLOSURE-DIAGNOSTICS-1.0.0",
  status: failed.length ? "FAIL" : "PASS",
  total: cases.length,
  passed: cases.length - failed.length,
  failed: failed.length,
  teams: TEAM_CODES,
  readinessCounts,
  layerCounts,
  cases,
  architecture: {
    canonicalTeamSupportBoundary: "NFLTeamContextIntelligence",
    regimeBoundary: "CanonicalNFLRegimeAttributionResult",
    executiveBoundary: "CanonicalNFLExecutiveIntelligenceResult",
    coachBoundary: "CanonicalNFLCoachIntelligenceResult",
    organizationalMemoryBoundary: "CanonicalNFLOrganizationalMemoryResult",
    knowledgeGraphBoundary: "CanonicalNFLKnowledgeGraphProjection",
    supportDistinctFromPopulation: true,
    populationDistinctFromEvidenceCompleteness: true,
    evidenceCompletenessDistinctFromBehavioralInference: true,
    displayNameIdentityResolutionAuthorized: false,
    syntheticIdentityAuthorized: false,
    legacyInfluenceStrengthAuthorized: false,
    behavioralInferenceAuthorized: false,
    numericOrganizationScoringAuthorized: false,
    teamFitDerived: false,
    draftDecisionDerived: false,
    tradeDecisionDerived: false,
    cpuBehaviorDerived: false,
  },
  handoff: {
    int6: failed.length ? "INT6_CLOSURE_NOT_READY" : "INT6_ARCHITECTURE_READY_TO_CLOSE",
    evidenceAcquisition: "FID_ORGANIZATIONAL_PERSON_RELATIONSHIP_POPULATION_CONTINUES",
    next: "INT7_TEAM_FIT_TEAM_SPECIFIC_PLAYER_VALUATION_TEAM_BOARDS",
  },
};

console.log(JSON.stringify(report, null, 2));

if (failed.length) process.exitCode = 1;
