import assert from "node:assert/strict";

import {
  createNFLTeamRosterState,
  getCanonicalPositionGroupIntelligence,
  getCanonicalTeamPositionGroupIntelligence,
  validateCanonicalPositionGroupIntelligenceResult,
} from "../teamIntelligence/roster/index.js";

const tests = [];
function check(name, fn) {
  try {
    fn();
    tests.push({ name, passed: true, error: null });
  } catch (error) {
    tests.push({ name, passed: false, error: error?.message || String(error) });
  }
}

const rosterState = createNFLTeamRosterState({
  teamAbbreviation: "BAL",
  roster: [
    { playerId: "qb1", identity: { playerName: "QB One", position: "QB" }, roster: { starter: true, depthChartRole: "QB1", depthChartRank: 1 } },
    { playerId: "qb2", identity: { playerName: "QB Two", position: "QB" }, roster: { starter: false, depthChartRole: "QB2", depthChartRank: 2 } },
    { playerId: "wr1", identity: { playerName: "WR One", position: "WR" }, roster: { starter: true, depthChartRole: "WR1", depthChartRank: 1 } },
  ],
  availabilityEvidence: {
    players: [
      { playerId: "qb1", availability: { status: "QUESTIONABLE" }, caliber: { caliberGrade: 92 }, impact: { modelState: "UNMODELED", overallImpact: null } },
      { playerId: "qb2", availability: { status: "AVAILABLE" }, caliber: { caliberGrade: 70 }, impact: { modelState: "MODELED", overallImpact: 0.12 } },
      { playerId: "wr1", availability: { status: "OUT" }, caliber: { caliberGrade: 85 }, impact: { modelState: "UNMODELED", overallImpact: null } },
    ],
  },
  source: { provider: "DIAGNOSTIC_ROSTER_SOURCE", snapshotId: "diag:int5a:1" },
});

const qb = getCanonicalPositionGroupIntelligence({
  teamAbbreviation: "BAL",
  position: "QB",
  rosterState,
});

const missingDl = getCanonicalPositionGroupIntelligence({
  teamAbbreviation: "BAL",
  position: "DT",
  rosterState,
});

const allGroups = getCanonicalTeamPositionGroupIntelligence({
  teamAbbreviation: "BAL",
  rosterState,
});

check("contract_valid", () => assert.equal(validateCanonicalPositionGroupIntelligenceResult(qb).valid, true));
check("position_group_uses_existing_roster_state", () => assert.equal(qb.baseline.rosterPlayerCount, 2));
check("starter_observations_preserved", () => {
  assert.equal(qb.baseline.knownStarterCount, 1);
  assert.equal(qb.baseline.starterStateObservedCount, 2);
});
check("depth_chart_observations_preserved", () => {
  assert.equal(qb.baseline.depthChartObservedCount, 2);
  assert.equal(qb.baseline.depthChartCoverage, 1);
});
check("caliber_preserved_without_regrading", () => {
  assert.equal(qb.players[0].caliberGrade, 92);
  assert.equal(qb.players[1].caliberGrade, 70);
});
check("availability_does_not_regrade_caliber", () => {
  assert.equal(qb.players[0].availabilityStatus, "QUESTIONABLE");
  assert.equal(qb.players[0].caliberGrade, 92);
});
check("player_impact_is_observation_not_group_score", () => {
  assert.equal(qb.current.modeledImpactCount, 1);
  assert.equal(qb.players[1].overallImpact, 0.12);
  assert.equal(qb.strength.currentScore, null);
});
check("numeric_strength_is_unauthorized", () => {
  assert.equal(qb.strength.baselineScore, null);
  assert.equal(qb.strength.currentScore, null);
  assert.equal(qb.strength.depthScore, null);
  assert.equal(qb.strength.scoringAuthorized, false);
});
check("missing_group_is_not_zero_strength", () => {
  assert.equal(missingDl.position, "DL");
  assert.equal(missingDl.baseline.rosterPlayerCount, 0);
  assert.equal(missingDl.readiness, "UNAVAILABLE");
  assert.equal(missingDl.strength.baselineScore, null);
});
check("missing_group_reports_missing_evidence", () => {
  assert.ok(missingDl.missingEvidence.includes("ROSTER_PLAYERS_NOT_OBSERVED"));
});
check("missing_caliber_is_not_replacement_level", () => {
  const partial = createNFLTeamRosterState({
    teamAbbreviation: "BAL",
    roster: [{ playerId: "lb1", identity: { playerName: "LB One", position: "LB" }, roster: { starter: true } }],
    availabilityEvidence: {
      players: [{ playerId: "lb1", availability: { status: "AVAILABLE" }, caliber: { caliberGrade: null }, impact: { modelState: "UNMODELED", overallImpact: null } }],
    },
  });
  const lb = getCanonicalPositionGroupIntelligence({ teamAbbreviation: "BAL", position: "LB", rosterState: partial });
  assert.equal(lb.players[0].caliberGrade, null);
  assert.ok(lb.missingEvidence.includes("PLAYER_CALIBER_INCOMPLETE"));
  assert.equal(lb.governance.missingCaliberMeansReplacementLevel, false);
});
check("completeness_is_not_strength", () => {
  assert.equal(qb.completeness, 1);
  assert.equal(qb.governance.completenessEqualsFootballQuality, false);
});
check("roster_count_is_not_depth_quality", () => {
  assert.equal(qb.governance.rosterCountEqualsDepthQuality, false);
  assert.equal(qb.strength.depthScore, null);
});
check("player_caliber_is_not_roster_value", () => assert.equal(qb.governance.playerCaliberIsRosterValue, false));
check("all_fifteen_position_groups_projected", () => {
  assert.equal(Object.keys(allGroups).length, 15);
  assert.ok(allGroups.QB && allGroups.EDGE && allGroups.IOL && allGroups.LS);
});
check("position_alias_reuses_roster_taxonomy", () => assert.equal(missingDl.position, "DL"));
check("provenance_preserves_roster_contract", () => {
  assert.equal(qb.provenance.sourceContract, "NFLTeamRosterState");
  assert.equal(qb.provenance.sourceContractVersion, "FIE-NFL-TEAM-ROSTER-STATE-1.0.0");
});
check("team_needs_not_derived", () => {
  assert.equal(Object.prototype.hasOwnProperty.call(qb, "teamNeed"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(qb, "needUrgency"), false);
});
check("competitive_window_not_derived", () => {
  assert.equal(Object.prototype.hasOwnProperty.call(qb, "competitiveWindow"), false);
});
check("unsupported_position_fails_closed", () => {
  const unsupported = getCanonicalPositionGroupIntelligence({
    teamAbbreviation: "BAL",
    position: "UNKNOWN",
    rosterState,
  });
  assert.equal(unsupported.readiness, "UNAVAILABLE");
  assert.equal(unsupported.strength.baselineScore, null);
  assert.ok(unsupported.missingEvidence.includes("SUPPORTED_POSITION_GROUP_REQUIRED"));
});

const failed = tests.filter((test) => !test.passed);

console.log(JSON.stringify({
  suite: "INT-5A Canonical Position Group Intelligence Foundation",
  version: "FIE-INT5A-CANONICAL-POSITION-GROUP-INTELLIGENCE-DIAGNOSTICS-1.0.0",
  status: failed.length === 0 ? "PASS" : "FAIL",
  total: tests.length,
  passed: tests.length - failed.length,
  failed: failed.length,
  cases: tests,
  architecture: {
    sourceBoundary: "NFLTeamRosterState",
    outputBoundary: "CanonicalPositionGroupIntelligenceResult",
    playerCaliberRegraded: false,
    availabilityRegradesCaliber: false,
    numericPositionGroupStrengthAuthorized: false,
    teamNeedsDerived: false,
    competitiveWindowDerived: false,
  },
  handoff: {
    int5aDecision: failed.length === 0
      ? "INT5A_POSITION_GROUP_INTELLIGENCE_FOUNDATION_READY_FOR_INT5B"
      : "INT5A_VALIDATION_FAILED",
    next: "INT5B_POSITION_GROUP_STRENGTH_METHODOLOGY_CALIBRATION",
  },
}, null, 2));

if (failed.length > 0) process.exitCode = 1;
