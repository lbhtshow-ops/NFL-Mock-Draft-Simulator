import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { resolveMDSTeamContextPresentation } from "../../data/sportsIntelligence/adapters/MDSTeamContextPresentationAdapter.js";

export const MDS_WAR_ROOM_CANONICAL_TEAM_CONTEXT_CONSUMER_DIAGNOSTICS_VERSION =
  "MDS-WAR-ROOM-CANONICAL-TEAM-CONTEXT-CONSUMER-1.0.1";

const tests = [];
function test(name, fn) {
  try {
    fn();
    tests.push([name, true, null]);
  } catch (error) {
    tests.push([name, false, error?.message || String(error)]);
  }
}

const carAdapter = resolveMDSTeamContextPresentation("CAR");
const balAdapter = resolveMDSTeamContextPresentation("BAL");
const cinAdapter = resolveMDSTeamContextPresentation("CIN");

test("adapter_version", () => assert.equal(
  carAdapter.adapterVersion,
  "MDS-FIE-TEAM-CONTEXT-PRESENTATION-1.0.0"
));
test("car_adapter_available", () => assert.equal(carAdapter.available, true));
test("car_org_resolved", () => assert.equal(carAdapter.organization.resolver?.resolved, true));
test("car_identity_resolved", () => assert.equal(carAdapter.identity.resolver?.resolved, true));
test("car_gm_canonical", () => assert.equal(
  carAdapter.organization.fields.generalManager.value,
  "Dan Morgan"
));
test("bal_hc_canonical", () => assert.equal(
  balAdapter.organization.fields.headCoach.value,
  "Jesse Minter"
));
test("cin_no_fabricated_gm", () => assert.equal(
  cinAdapter.organization.fields.generalManager.value,
  null
));
test("car_playcaller_canonical", () => assert.equal(
  carAdapter.identity.fields.offensivePlayCaller.value,
  "Brad Idzik"
));
test("identity_provenance_preserved", () => assert.ok(
  carAdapter.identity.provenance?.sourceIds?.length > 0
));
test("organization_provenance_preserved", () => assert.ok(
  carAdapter.organization.provenance?.sourceIds?.length > 0
));
test("identity_freshness_preserved", () => assert.ok(
  carAdapter.identity.freshness && "latestVerifiedAt" in carAdapter.identity.freshness
));
test("organization_freshness_preserved", () => assert.ok(
  carAdapter.organization.freshness && "latestVerifiedAt" in carAdapter.organization.freshness
));
test("adapter_exposes_front_office_fields", () => assert.ok(
  carAdapter.organization.fields.generalManager.available === true &&
  carAdapter.organization.fields.headCoach.available === true
));
test("adapter_exposes_identity_detail", () => assert.equal(
  carAdapter.identity.fields.offensivePlayCaller.value,
  "Brad Idzik"
));
test("identity_playcaller_not_scored", () => assert.ok(
  !("score" in carAdapter.identity.fields.offensivePlayCaller)
));
test("unsupported_team_context_not_available", () => assert.equal(
  resolveMDSTeamContextPresentation("XXX").available,
  false
));

const sportsSource = fs.readFileSync(
  path.resolve("src/data/sportsIntelligence/SportsIntelligenceEngine.js"),
  "utf8"
);

test("sports_engine_imports_canonical_presentation_adapter", () => assert.ok(
  sportsSource.includes('MDSTeamContextPresentationAdapter.js')
));
test("sports_engine_resolves_canonical_presentation", () => assert.ok(
  sportsSource.includes("resolveMDSTeamContextPresentation(abbreviation, { season: 2026 })")
));
test("sports_consumer_contract_version", () => assert.ok(
  sportsSource.includes('contractVersion: "SIE-TEAM-CONTEXT-1.1.0"')
));
test("sports_consumer_exposes_canonical_context", () => assert.ok(
  sportsSource.includes("canonicalTeamContextAvailable: Boolean(canonicalWarRoom?.available)")
));
test("sports_consumer_exposes_front_office", () => assert.ok(
  sportsSource.includes("frontOffice: canonicalWarRoom?.organization || null")
));
test("sports_consumer_exposes_identity_detail", () => assert.ok(
  sportsSource.includes("footballIdentity: canonicalWarRoom?.identity || null")
));
test("sports_consumer_cin_gm_not_transitional", () => assert.ok(
  sportsSource.includes('generalManager: canonicalOrganization.generalManager?.value || "Not yet established"')
));
test("sports_engine_does_not_import_pickem", () => assert.ok(
  !/pick.?em/i.test(sportsSource)
));
test("sports_engine_no_probability_mutation", () => assert.ok(
  !/homeWinProbability\s*=|awayWinProbability\s*=|calibratedWinProbability\s*=|predictedWinner\s*=/i.test(sportsSource)
));
test("war_room_data_retained_for_transitional_runtime", () => assert.ok(
  sportsSource.includes("WarRoomData.js")
));
test("draft_strategy_remains_transitional", () => assert.ok(
  sportsSource.includes('draftStrategy: coverage(WAR_ROOM_COVERAGE.TRANSITIONAL')
));
test("draft_capital_and_queue_remain_mds_runtime", () => assert.ok(
  sportsSource.includes('draftCapital: coverage(WAR_ROOM_COVERAGE.MDS_RUNTIME') &&
  sportsSource.includes('draftQueue: coverage(WAR_ROOM_COVERAGE.MDS_RUNTIME')
));

const failures = tests.filter((entry) => !entry[1]);
console.log(JSON.stringify({
  suite: "MDS War Room Canonical Team Context Consumer",
  version: MDS_WAR_ROOM_CANONICAL_TEAM_CONTEXT_CONSUMER_DIAGNOSTICS_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: tests.length - failures.length,
  failed: failures.length,
  checks: Object.fromEntries(tests.map(([name, ok]) => [name, ok])),
  failures: failures.map(([name, , message]) => `${name}: ${message}`),
}, null, 2));

if (failures.length) process.exitCode = 1;
