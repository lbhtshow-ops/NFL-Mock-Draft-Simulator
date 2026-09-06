import assert from "node:assert/strict";
import {
  NFL_TEAM_IDENTITY_CLASSIFICATION as C,
  NFL_TEAM_IDENTITY_DOMAINS as D,
  NFL_TEAM_IDENTITY_SUBJECTS as S,
  createNFLTeamIdentityEvidence,
  evaluateNFLTeamIdentityKnowledge,
} from "../teamIntelligence/context/identity/index.js";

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
  team: "car",
  season: 2026,
  asOf: "2026-09-05T00:00:00Z",
  observations: [
    {
      domain: D.OFFENSE,
      subject: S.OFFENSIVE_SYSTEM,
      value: "Spread / West Coast structure",
      classification: C.OBSERVATION,
      tags: ["SPREAD", "WEST_COAST"],
      sourceId: "club-offense-2026",
      sourceType: "OFFICIAL_CLUB",
      observedAt: "2026-08-15T00:00:00Z",
      verifiedAt: "2026-09-05T00:00:00Z",
      effectiveFrom: "2026-01-01T00:00:00Z",
      confidence: 0.9,
    },
    {
      domain: D.OFFENSE,
      subject: S.OFFENSIVE_SYSTEM,
      value: "Expired prior offense",
      classification: C.FACT,
      sourceId: "old-offense",
      sourceType: "OFFICIAL_CLUB",
      effectiveFrom: "2025-01-01T00:00:00Z",
      effectiveTo: "2026-01-01T00:00:00Z",
      verifiedAt: "2025-12-31T00:00:00Z",
      confidence: 1,
    },
    {
      domain: D.DEFENSE,
      subject: S.DEFENSIVE_FRONT,
      value: "Multiple odd-front structure",
      classification: C.ANALYST_INTERPRETATION,
      sourceId: "film-study-defense",
      sourceType: "PRIMARY_SOURCE",
      observedAt: "2026-08-20T00:00:00Z",
      verifiedAt: "2026-09-04T00:00:00Z",
      effectiveFrom: "2026-08-01T00:00:00Z",
      confidence: 0.8,
    },
    {
      domain: D.TEAM_BUILDING,
      subject: S.DRAFT_PHILOSOPHY,
      value: "Build through premium positions and developmental traits",
      classification: C.OBSERVATION,
      sourceId: "front-office-draft-comments",
      sourceType: "PRIMARY_SOURCE",
      verifiedAt: "2026-09-03T00:00:00Z",
      confidence: 0.75,
    },
    {
      domain: D.CONTINUITY,
      subject: S.SYSTEM_CONTINUITY,
      value: "Second year in current core systems",
      classification: C.FACT,
      sourceId: "staff-continuity-2026",
      sourceType: "OFFICIAL_CLUB",
      verifiedAt: "2026-09-05T00:00:00Z",
      confidence: 1,
    },
  ],
};

const evidence = createNFLTeamIdentityEvidence(fixture);
const result = evaluateNFLTeamIdentityKnowledge(fixture);

test("contract_name", () => assert.equal(evidence.contract, "NFLTeamIdentityEvidence"));
test("contract_version", () => assert.equal(evidence.contractVersion, "FIE-NFL-TEAM-IDENTITY-EVIDENCE-1.0.0"));
test("team_normalized", () => assert.equal(result.team, "CAR"));
test("season_preserved", () => assert.equal(result.season, 2026));
test("as_of_preserved", () => assert.equal(result.asOf, fixture.asOf));
test("evidence_available", () => assert.equal(result.evidenceStatus, "AVAILABLE"));
test("offense_identity_resolved", () => assert.equal(result.identity.offense.system.value, "Spread / West Coast structure"));
test("expired_identity_excluded", () => assert.notEqual(result.identity.offense.system.value, "Expired prior offense"));
test("defensive_front_resolved", () => assert.equal(result.identity.defense.front.value, "Multiple odd-front structure"));
test("draft_philosophy_resolved", () => assert.equal(result.identity.teamBuilding.draftPhilosophy.value, "Build through premium positions and developmental traits"));
test("continuity_resolved", () => assert.equal(result.identity.continuity.system.value, "Second year in current core systems"));
test("classification_preserved", () => assert.equal(result.identity.defense.front.classification, C.ANALYST_INTERPRETATION));
test("tags_preserved", () => assert.ok(result.identity.offense.system.tags.includes("WEST_COAST")));
test("source_id_preserved", () => assert.equal(result.identity.offense.system.sourceId, "club-offense-2026"));
test("source_type_preserved", () => assert.equal(result.identity.offense.system.sourceType, "OFFICIAL_CLUB"));
test("confidence_preserved", () => assert.equal(result.identity.offense.system.confidence, 0.9));
test("provenance_source_ids", () => assert.ok(result.provenance.sourceIds.includes("film-study-defense")));
test("provenance_source_types", () => assert.ok(result.provenance.sourceTypes.includes("PRIMARY_SOURCE")));
test("freshness_latest_verified", () => assert.equal(result.freshness.latestVerifiedAt, "2026-09-05T00:00:00Z"));
test("bad_domain_rejected", () => assert.equal(createNFLTeamIdentityEvidence({team:"X",observations:[{domain:"UNKNOWN",subject:S.OFFENSIVE_SYSTEM,value:"x",sourceId:"s"}]}).observations.length, 0));
test("bad_subject_rejected", () => assert.equal(createNFLTeamIdentityEvidence({team:"X",observations:[{domain:D.OFFENSE,subject:"UNKNOWN",value:"x",sourceId:"s"}]}).observations.length, 0));
test("source_required", () => assert.equal(createNFLTeamIdentityEvidence({team:"X",observations:[{domain:D.OFFENSE,subject:S.OFFENSIVE_SYSTEM,value:"x"}]}).observations.length, 0));
test("value_required", () => assert.equal(createNFLTeamIdentityEvidence({team:"X",observations:[{domain:D.OFFENSE,subject:S.OFFENSIVE_SYSTEM,sourceId:"s"}]}).observations.length, 0));
test("bad_confidence_null", () => assert.equal(createNFLTeamIdentityEvidence({team:"X",observations:[{domain:D.OFFENSE,subject:S.OFFENSIVE_SYSTEM,value:"x",sourceId:"s",confidence:5}]}).observations[0].confidence, null));
test("empty_unavailable", () => assert.equal(createNFLTeamIdentityEvidence({team:"X"}).status, "UNAVAILABLE"));
test("observations_frozen", () => assert.ok(Object.isFrozen(evidence.observations)));
test("offense_projection_frozen", () => assert.ok(Object.isFrozen(result.identity.offense)));
test("no_identity_strength_score", () => assert.equal(result.identity.scoring.identityStrength, null));
test("no_team_strength_adjustment", () => assert.equal(result.identity.scoring.teamStrengthAdjustment, null));
test("no_win_probability_adjustment", () => assert.equal(result.identity.scoring.winProbabilityAdjustment, null));
test("no_draft_adjustment", () => assert.equal(result.identity.scoring.draftAdjustment, null));
test("no_win_probability", () => assert.equal("winProbability" in result, false));
test("service_version", () => assert.equal(result.contextVersion, "FIE-NFL-TEAM-IDENTITY-KNOWLEDGE-1.0.0"));

const failures = tests.filter((entry) => !entry[1]);
console.log(JSON.stringify({
  suite: "NFL Team Identity Foundation",
  contractVersion: "FIE-NFL-TEAM-IDENTITY-SPRINT-1.0.0",
  status: failures.length ? "FAIL" : "PASS",
  passed: tests.length - failures.length,
  failed: failures.length,
  checks: Object.fromEntries(tests.map((entry) => [entry[0], entry[1]])),
  failures: failures.map((entry) => `${entry[0]}: ${entry[2]}`),
}, null, 2));
if (failures.length) process.exitCode = 1;
