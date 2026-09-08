import assert from "node:assert/strict";

import {
  projectCanonicalRosterPlanningEvidence,
} from "../teamIntelligence/planning/CanonicalRosterPlanningEvidenceService.js";

import {
  evaluateCanonicalCompetitiveWindowPriority,
} from "../teamIntelligence/planning/CanonicalCompetitiveWindowPriorityService.js";

import {
  validateCanonicalCompetitiveWindowPriorityResult,
} from "../teamIntelligence/planning/CanonicalCompetitiveWindowPriorityContract.js";

import {
  createCanonicalDynamicTeamNeedsResult,
} from "../teamIntelligence/needs/CanonicalDynamicTeamNeedsContract.js";

const cases = [];

function test(name, fn) {
  try {
    fn();
    cases.push({ name, passed: true, error: null });
  } catch (error) {
    cases.push({
      name,
      passed: false,
      error: error?.message || String(error),
    });
  }
}

const roster = [
  {
    playerId: "ot1",
    identity: {
      playerName: "Veteran OT",
      position: "OT",
      team: "BAL",
      age: 31,
      experience: 9,
    },
    roster: {
      starter: true,
      depthChartRole: "LT1",
      depthChartRank: 1,
    },
    contract: {
      contractStatus: "ACTIVE",
      yearsRemaining: 1,
      freeAgencyYear: 2027,
    },
    metadata: {
      source: "TEST_CANONICAL_ROSTER",
      confidence: 0.95,
      lastUpdated: "2026-09-07",
    },
  },
  {
    playerId: "ot2",
    identity: {
      playerName: "Young OT",
      position: "OT",
      team: "BAL",
      age: 24,
      experience: 2,
    },
    roster: {
      starter: false,
      depthChartRole: "OT2",
      depthChartRank: 2,
    },
    contract: {
      contractStatus: "ACTIVE",
      yearsRemaining: 3,
      freeAgencyYear: 2029,
    },
    metadata: {
      source: "TEST_CANONICAL_ROSTER",
      confidence: 0.95,
      lastUpdated: "2026-09-07",
    },
  },
];

const planning = projectCanonicalRosterPlanningEvidence({
  teamAbbreviation: "BAL",
  position: "OT",
  roster,
});

const needs = createCanonicalDynamicTeamNeedsResult({
  teamAbbreviation: "BAL",
  position: "OT",
  currentNeed: {
    state: "UNRESOLVED",
    candidate: false,
  },
  futureNeed: {
    state: "CANDIDATE",
    candidate: true,
    evidence: [{ code: "TEST_FUTURE_NEED" }],
  },
  readiness: "AVAILABLE",
});

const result = evaluateCanonicalCompetitiveWindowPriority({
  teamAbbreviation: "BAL",
  position: "OT",
  rosterPlanning: planning,
  dynamicNeeds: needs,
  asOfYear: 2026,
  competitiveWindowEvidence: {
    authorized: true,
    teamAbbreviation: "BAL",
    classification: "CONTENDING",
    source: "TEST_GOVERNED_WINDOW",
    rationale: "Test governed competitive-window evidence.",
  },
});

test("planning_contract_preserves_age", () => {
  assert.equal(planning.players[0].age, 31);
});

test("planning_contract_preserves_experience", () => {
  assert.equal(planning.players[0].experience, 9);
});

test("planning_contract_preserves_contract_status", () => {
  assert.equal(planning.players[0].contractStatus, "ACTIVE");
});

test("planning_contract_preserves_years_remaining", () => {
  assert.equal(planning.players[0].yearsRemaining, 1);
});

test("planning_contract_preserves_free_agency_year", () => {
  assert.equal(planning.players[0].freeAgencyYear, 2027);
});

test("planning_does_not_use_legacy_roster_value", () => {
  assert.equal(planning.governance.legacyRosterValueUsed, false);
});

test("planning_does_not_use_legacy_development_trajectory", () => {
  assert.equal(planning.governance.legacyDevelopmentTrajectoryUsed, false);
});

test("missing_contract_is_not_expiring_contract", () => {
  const sparse = projectCanonicalRosterPlanningEvidence({
    teamAbbreviation: "BAL",
    position: "OT",
    roster: [
      {
        playerId: "ot3",
        identity: { playerName: "Sparse OT", position: "OT" },
      },
    ],
  });

  assert.equal(sparse.governance.missingContractMeansExpiring, false);
  assert.ok(sparse.missingEvidence.includes("CONTRACT_CONTROL_EVIDENCE_UNAVAILABLE"));
});

test("missing_age_is_not_aging_roster", () => {
  const sparse = projectCanonicalRosterPlanningEvidence({
    teamAbbreviation: "BAL",
    position: "OT",
    roster: [
      {
        playerId: "ot3",
        identity: { playerName: "Sparse OT", position: "OT" },
      },
    ],
  });

  assert.equal(sparse.governance.missingAgeMeansOld, false);
  assert.ok(sparse.missingEvidence.includes("AGE_EVIDENCE_UNAVAILABLE"));
});

test("result_contract_validates", () => {
  assert.equal(validateCanonicalCompetitiveWindowPriorityResult(result).valid, true);
});

test("governed_window_evidence_can_classify_window", () => {
  assert.equal(result.competitiveWindow.state, "EVIDENCE_BACKED");
  assert.equal(result.competitiveWindow.classification, "CONTENDING");
});

test("window_score_remains_null", () => {
  assert.equal(result.competitiveWindow.score, null);
});

test("positional_priority_score_remains_null", () => {
  assert.equal(result.positionalPriority.score, null);
  assert.equal(result.positionalPriority.rank, null);
});

test("future_need_can_support_priority_candidate", () => {
  assert.equal(result.positionalPriority.candidate, true);
});

test("short_control_horizon_can_support_priority_candidate", () => {
  assert.ok(
    result.positionalPriority.evidence.some(
      (entry) => entry.code === "SHORT_CONTROL_HORIZON",
    ),
  );
});

test("static_window_is_not_canonical", () => {
  const transitional = evaluateCanonicalCompetitiveWindowPriority({
    teamAbbreviation: "BAL",
    position: "OT",
    rosterPlanning: planning,
    dynamicNeeds: needs,
    transitionalContext: {
      competitiveWindow: "Super Bowl Contender",
    },
  });

  assert.equal(transitional.competitiveWindow.classification, "UNKNOWN");
  assert.equal(
    transitional.governance.transitionalWindowPromotedToCanonical,
    false,
  );
});

test("static_priority_positions_are_not_canonical", () => {
  assert.equal(
    result.governance.staticPriorityPositionsPromotedToCanonical,
    false,
  );
});

test("legacy_draft_board_multiplier_is_not_used", () => {
  assert.equal(result.governance.legacyDraftBoardPriorityMultiplierUsed, false);
});

test("legacy_trade_priority_is_not_used", () => {
  assert.equal(result.governance.legacyTradePriorityUsed, false);
});

test("numeric_priority_is_unauthorized", () => {
  assert.equal(result.governance.numericPriorityAuthorized, false);
});

test("team_need_is_not_positional_priority", () => {
  assert.notEqual(result.dynamicNeeds, result.positionalPriority);
});

test("roster_age_is_not_competitive_window", () => {
  const noWindow = evaluateCanonicalCompetitiveWindowPriority({
    teamAbbreviation: "BAL",
    position: "OT",
    rosterPlanning: planning,
    dynamicNeeds: needs,
  });

  assert.equal(noWindow.competitiveWindow.classification, "UNKNOWN");
});

test("unauthorized_window_evidence_is_ignored", () => {
  const unauthorized = evaluateCanonicalCompetitiveWindowPriority({
    teamAbbreviation: "BAL",
    position: "OT",
    rosterPlanning: planning,
    dynamicNeeds: needs,
    competitiveWindowEvidence: {
      authorized: false,
      teamAbbreviation: "BAL",
      classification: "CONTENDING",
    },
  });

  assert.equal(unauthorized.competitiveWindow.classification, "UNKNOWN");
});

test("wrong_team_window_evidence_is_ignored", () => {
  const wrongTeam = evaluateCanonicalCompetitiveWindowPriority({
    teamAbbreviation: "BAL",
    position: "OT",
    rosterPlanning: planning,
    dynamicNeeds: needs,
    competitiveWindowEvidence: {
      authorized: true,
      teamAbbreviation: "PIT",
      classification: "CONTENDING",
    },
  });

  assert.equal(wrongTeam.competitiveWindow.classification, "UNKNOWN");
});

test("draft_board_multiplier_remains_out_of_scope", () => {
  assert.equal(
    result.methodology.policies.draftBoardMultiplierAuthorized,
    false,
  );
});

test("trade_priority_remains_out_of_scope", () => {
  assert.equal(result.methodology.policies.tradePriorityAuthorized, false);
});

test("team_fit_multiplier_remains_out_of_scope", () => {
  assert.equal(result.methodology.policies.teamFitMultiplierAuthorized, false);
});

const failed = cases.filter((item) => !item.passed);

console.log(
  JSON.stringify(
    {
      suite: "INT-5D Competitive Window & Positional Priorities Foundation",
      version: "FIE-INT5D-COMPETITIVE-WINDOW-PRIORITY-DIAGNOSTICS-1.0.0",
      status: failed.length === 0 ? "PASS" : "FAIL",
      total: cases.length,
      passed: cases.length - failed.length,
      failed: failed.length,
      cases,
      architecture: {
        rawRosterBoundary: "NFLPlayerRecord",
        rosterPlanningProjectionAdded: true,
        agePreservedAsEvidence: true,
        experiencePreservedAsEvidence: true,
        contractControlPreservedAsEvidence: true,
        staticWindowCanonical: false,
        staticPriorityPositionsCanonical: false,
        competitiveWindowRequiresGovernedEvidence: true,
        positionalPriorityConsumesDynamicNeeds: true,
        numericPriorityAuthorized: false,
        draftBoardMultiplierAuthorized: false,
        tradePriorityAuthorized: false,
        teamFitMultiplierAuthorized: false,
      },
      handoff: {
        int5d:
          failed.length === 0
            ? "INT5D_COMPETITIVE_WINDOW_POSITIONAL_PRIORITY_FOUNDATION_READY"
            : "INT5D_VALIDATION_FAILED",
        next: "INT5E_32_TEAM_INTEGRATION_CLOSURE",
      },
    },
    null,
    2,
  ),
);

if (failed.length > 0) {
  process.exitCode = 1;
}
