import assert from "node:assert/strict";
import {
  NFL_TEAM_ORGANIZATIONAL_AUTHORITY as A,
  NFL_TEAM_ORGANIZATIONAL_CLASSIFICATION as C,
  NFL_TEAM_ORGANIZATIONAL_DOMAINS as D,
  NFL_TEAM_ORGANIZATIONAL_ROLES as R,
  createNFLTeamOrganizationalEvidence,
  evaluateNFLTeamOrganizationalKnowledge,
} from "../teamIntelligence/context/organization/index.js";

const tests = [];
const test = (name, fn) => {
  try {
    fn();
    tests.push([name, true]);
  } catch (error) {
    tests.push([name, false, error.message]);
  }
};

const fixture = {
  team: "BAL",
  season: 2026,
  asOf: "2026-09-05T00:00:00Z",
  observations: [
    {
      domain: D.OWNERSHIP,
      role: R.PRINCIPAL_OWNER,
      displayName: "Owner A",
      title: "Principal Owner",
      classification: C.FACT,
      authorityScopes: [A.OWNERSHIP, A.FOOTBALL_OPERATIONS],
      sourceId: "club-official-owner",
      sourceType: "OFFICIAL_CLUB",
      sourceLabel: "Official club leadership page",
      sourceUri: "https://example.invalid/owner",
      observedAt: "2026-09-01T00:00:00Z",
      verifiedAt: "2026-09-05T00:00:00Z",
      effectiveFrom: "2020-01-01T00:00:00Z",
      confidence: 1,
    },
    {
      domain: D.FOOTBALL_OPERATIONS,
      role: R.GENERAL_MANAGER,
      displayName: "GM Old",
      classification: C.FACT,
      authorityScopes: [A.PERSONNEL, A.DRAFT, A.ROSTER],
      sourceId: "club-official-gm-old",
      sourceType: "OFFICIAL_CLUB",
      observedAt: "2025-01-01T00:00:00Z",
      verifiedAt: "2025-01-01T00:00:00Z",
      effectiveFrom: "2023-01-01T00:00:00Z",
      effectiveTo: "2026-02-01T00:00:00Z",
      confidence: 1,
    },
    {
      domain: D.FOOTBALL_OPERATIONS,
      role: R.GENERAL_MANAGER,
      displayName: "GM Current",
      classification: C.FACT,
      authorityScopes: [A.PERSONNEL, A.DRAFT, A.ROSTER],
      sourceId: "club-official-gm-current",
      sourceType: "OFFICIAL_CLUB",
      observedAt: "2026-02-01T00:00:00Z",
      verifiedAt: "2026-09-05T00:00:00Z",
      effectiveFrom: "2026-02-01T00:00:00Z",
      confidence: 1,
    },
    {
      domain: D.COACHING,
      role: R.HEAD_COACH,
      displayName: "Coach A",
      classification: C.FACT,
      authorityScopes: [A.COACHING],
      reportsToRole: R.GENERAL_MANAGER,
      sourceId: "club-official-hc",
      sourceType: "OFFICIAL_CLUB",
      observedAt: "2026-02-02T00:00:00Z",
      verifiedAt: "2026-09-04T00:00:00Z",
      effectiveFrom: "2026-02-02T00:00:00Z",
      confidence: 1,
    },
    {
      domain: D.COACHING,
      role: R.OFFENSIVE_COORDINATOR,
      displayName: "Rumored OC",
      classification: C.ANALYST_INTERPRETATION,
      sourceId: "secondary-report",
      sourceType: "MEDIA",
      observedAt: "2026-09-03T00:00:00Z",
      verifiedAt: "2026-09-03T00:00:00Z",
      confidence: 0.6,
    },
  ],
};

const evidence = createNFLTeamOrganizationalEvidence(fixture);
const result = evaluateNFLTeamOrganizationalKnowledge(fixture);

test("contract_name", () => assert.equal(evidence.contract, "NFLTeamOrganizationalEvidence"));
test("contract_version", () => assert.equal(evidence.contractVersion, "FIE-NFL-TEAM-ORGANIZATIONAL-EVIDENCE-1.0.0"));
test("team_normalized", () => assert.equal(result.team, "BAL"));
test("season_preserved", () => assert.equal(result.season, 2026));
test("as_of_preserved", () => assert.equal(result.asOf, fixture.asOf));
test("evidence_available", () => assert.equal(result.evidenceStatus, "AVAILABLE"));
test("principal_owner_fact", () => assert.equal(result.organization.leadership.principalOwner.displayName, "Owner A"));
test("current_gm_selected", () => assert.equal(result.organization.leadership.generalManager.displayName, "GM Current"));
test("expired_gm_excluded", () => assert.notEqual(result.organization.leadership.generalManager.displayName, "GM Old"));
test("head_coach_fact", () => assert.equal(result.organization.leadership.headCoach.displayName, "Coach A"));
test("non_fact_not_promoted", () => assert.equal(result.organization.leadership.offensiveCoordinator, null));
test("authority_scopes_preserved", () => assert.ok(result.organization.leadership.generalManager.authorityScopes.includes(A.DRAFT)));
test("reporting_relation_preserved", () => assert.equal(result.organization.leadership.headCoach.reportsToRole, R.GENERAL_MANAGER));
test("decision_makers_derived", () => assert.ok(result.organization.decisionMakers.length >= 3));
test("source_ids_retained", () => assert.ok(result.provenance.sourceIds.includes("club-official-gm-current")));
test("source_types_retained", () => assert.ok(result.provenance.sourceTypes.includes("OFFICIAL_CLUB")));
test("freshness_latest_verified", () => assert.equal(result.freshness.latestVerifiedAt, "2026-09-05T00:00:00Z"));
test("missing_confidence_null", () => assert.equal(createNFLTeamOrganizationalEvidence({team:"X", observations:[{domain:D.COACHING, role:R.HEAD_COACH, displayName:"X", sourceId:"s"}]}).observations[0].confidence, null));
test("bad_confidence_null", () => assert.equal(createNFLTeamOrganizationalEvidence({team:"X", observations:[{domain:D.COACHING, role:R.HEAD_COACH, displayName:"X", sourceId:"s", confidence:2}]}).observations[0].confidence, null));
test("source_required", () => assert.equal(createNFLTeamOrganizationalEvidence({team:"X", observations:[{domain:D.COACHING, role:R.HEAD_COACH, displayName:"X"}]}).observations.length, 0));
test("display_name_required", () => assert.equal(createNFLTeamOrganizationalEvidence({team:"X", observations:[{domain:D.COACHING, role:R.HEAD_COACH, sourceId:"s"}]}).observations.length, 0));
test("empty_unavailable", () => assert.equal(createNFLTeamOrganizationalEvidence({team:"X"}).status, "UNAVAILABLE"));
test("observations_frozen", () => assert.ok(Object.isFrozen(evidence.observations)));
test("leadership_frozen", () => assert.ok(Object.isFrozen(result.organization.leadership)));
test("no_org_strength_score", () => assert.equal(result.organization.scoring.organizationalStrength, null));
test("no_draft_adjustment", () => assert.equal(result.organization.scoring.draftAdjustment, null));
test("no_win_probability", () => assert.equal("winProbability" in result, false));
test("service_version", () => assert.equal(result.contextVersion, "FIE-NFL-TEAM-ORGANIZATIONAL-KNOWLEDGE-1.0.0"));

const failures = tests.filter((entry) => !entry[1]);
console.log(
  JSON.stringify(
    {
      suite: "NFL Team Organizational Knowledge Foundation",
      contractVersion: "FIE-NFL-TEAM-ORGANIZATIONAL-KNOWLEDGE-SPRINT-1.0.0",
      status: failures.length ? "FAIL" : "PASS",
      passed: tests.length - failures.length,
      failed: failures.length,
      checks: Object.fromEntries(tests.map((entry) => [entry[0], entry[1]])),
      failures: failures.map((entry) => `${entry[0]}: ${entry[2]}`),
    },
    null,
    2
  )
);
if (failures.length) process.exitCode = 1;
