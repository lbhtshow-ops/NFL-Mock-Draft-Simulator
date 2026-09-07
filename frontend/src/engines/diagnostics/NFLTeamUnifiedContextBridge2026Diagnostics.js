import assert from "node:assert/strict";
import { evaluateNFLTeamContext } from "../teamIntelligence/context/NFLTeamContextIntelligenceService.js";
import { resolveNFLTeamIdentityKnowledge2026 } from "../teamIntelligence/context/identity/NFLTeamIdentityKnowledgeResolver2026.js";
import { resolveNFLTeamOrganizationalKnowledge } from "../teamIntelligence/context/organization/NFLTeamOrganizationalKnowledgeService.js";

export const NFL_TEAM_UNIFIED_CONTEXT_BRIDGE_2026_VERSION =
  "FIE-NFL-TEAM-UNIFIED-CONTEXT-BRIDGE-2026-1.0.0";

const TEAM_CODES = Object.freeze([
  "ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE",
  "DAL","DEN","DET","GB","HOU","IND","JAX","KC",
  "LAC","LAR","LV","MIA","MIN","NE","NO","NYG",
  "NYJ","PHI","PIT","SEA","SF","TB","TEN","WAS",
]);

const tests = [];
function test(name, fn) {
  try {
    fn();
    tests.push([name, true, null]);
  } catch (error) {
    tests.push([name, false, error?.message || String(error)]);
  }
}

const asOf = "2026-09-06T00:00:00Z";
const contexts = Object.fromEntries(
  TEAM_CODES.map((team) => [
    team,
    evaluateNFLTeamContext({ team, season: 2026, asOf, observations: [] }),
  ])
);

test("version", () => assert.equal(
  NFL_TEAM_UNIFIED_CONTEXT_BRIDGE_2026_VERSION,
  "FIE-NFL-TEAM-UNIFIED-CONTEXT-BRIDGE-2026-1.0.0"
));
test("all_32_contexts", () => assert.equal(Object.keys(contexts).length, 32));
test("context_version_preserved", () => assert.ok(
  Object.values(contexts).every((entry) => entry.contextVersion === "FIE-NFL-TEAM-CONTEXT-1.0.0")
));
test("all_team_ids_preserved", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team]?.team === team)
));
test("all_identity_resolvers_present", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team]?.identity?.resolver?.resolved === true)
));
test("all_identity_available", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team]?.identity?.evidenceStatus === "AVAILABLE")
));
test("all_organization_resolvers_present", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team]?.organization?.resolver?.resolved === true)
));
test("all_organization_available", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team]?.organization?.evidenceStatus === "AVAILABLE")
));
test("identity_matches_direct_resolver", () => {
  const direct = resolveNFLTeamIdentityKnowledge2026({ team: "CAR", season: 2026, asOf });
  assert.deepEqual(contexts.CAR.identity, direct);
});
test("organization_matches_direct_resolver", () => {
  const direct = resolveNFLTeamOrganizationalKnowledge({ team: "BAL", season: 2026, asOf });
  assert.deepEqual(contexts.BAL.organization, direct);
});
test("car_playcaller_preserved", () => assert.equal(
  contexts.CAR.identity?.identity?.offense?.playCalling?.value?.caller,
  "Brad Idzik"
));
test("car_previous_playcaller_preserved", () => assert.equal(
  contexts.CAR.identity?.identity?.offense?.playCalling?.value?.previousCaller,
  "Dave Canales"
));
test("pit_playcaller_preserved", () => assert.equal(
  contexts.PIT.identity?.identity?.offense?.playCalling?.value?.playCaller,
  "Mike McCarthy"
));
test("pit_oc_preserved", () => assert.equal(
  contexts.PIT.identity?.identity?.offense?.playCalling?.value?.offensiveCoordinator,
  "Brian Angelichio"
));
test("bal_head_coach_preserved", () => assert.equal(
  contexts.BAL.organization?.organization?.leadership?.headCoach?.displayName,
  "Jesse Minter"
));
test("coaching_surface_preserved", () => assert.ok(
  Object.values(contexts).every((entry) => entry.coaching && typeof entry.coaching === "object")
));
test("scheme_surface_preserved", () => assert.ok(
  Object.values(contexts).every((entry) => entry.scheme && typeof entry.scheme === "object")
));
test("registry_backed_coaching_evidence_available", () => assert.equal(
  contexts.BAL.evidenceStatus,
  "AVAILABLE"
));
test("all_32_registry_backed_coaching_evidence_available", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team]?.evidenceStatus === "AVAILABLE")
));
test("top_level_provenance_preserved", () => assert.ok(
  contexts.BAL.provenance && Array.isArray(contexts.BAL.provenance.sourceIds)
));
test("identity_provenance_preserved", () => assert.ok(
  contexts.BAL.identity?.provenance?.sourceIds?.length > 0
));
test("organization_provenance_preserved", () => assert.ok(
  contexts.BAL.organization?.provenance?.sourceIds?.length > 0
));
test("identity_freshness_preserved", () => assert.ok(
  contexts.BAL.identity?.freshness && "latestVerifiedAt" in contexts.BAL.identity.freshness
));
test("organization_freshness_preserved", () => assert.ok(
  contexts.BAL.organization?.freshness && "latestVerifiedAt" in contexts.BAL.organization.freshness
));
test("identity_no_team_strength_adjustment", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team].identity?.identity?.scoring?.teamStrengthAdjustment === null)
));
test("identity_no_win_probability_adjustment", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team].identity?.identity?.scoring?.winProbabilityAdjustment === null)
));
test("identity_no_draft_adjustment", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team].identity?.identity?.scoring?.draftAdjustment === null)
));
test("organization_no_draft_adjustment", () => assert.ok(
  TEAM_CODES.every((team) => contexts[team].organization?.organization?.scoring?.draftAdjustment === null)
));
test("context_has_no_win_probability_surface", () => assert.ok(
  TEAM_CODES.every((team) => !("winProbability" in contexts[team]))
));
test("context_outputs_frozen", () => assert.ok(
  Object.values(contexts).every(Object.isFrozen)
));
test("identity_outputs_frozen", () => assert.ok(
  Object.values(contexts).every((entry) => Object.isFrozen(entry.identity))
));
test("organization_outputs_frozen", () => assert.ok(
  Object.values(contexts).every((entry) => Object.isFrozen(entry.organization))
));

const unsupported = evaluateNFLTeamContext({
  team: "BAL",
  season: 2025,
  asOf,
  observations: [],
});
test("unsupported_identity_unavailable", () => {
  assert.equal(unsupported.identity?.resolver?.resolved, false);
  assert.equal(unsupported.identity?.evidenceStatus, "UNAVAILABLE");
});
test("unsupported_organization_unavailable", () => {
  assert.equal(unsupported.organization?.resolver?.resolved, false);
  assert.equal(unsupported.organization?.evidenceStatus, "UNAVAILABLE");
});

const unknown = evaluateNFLTeamContext({
  team: "XXX",
  season: 2026,
  asOf,
  observations: [],
});
test("unknown_identity_unavailable", () => {
  assert.equal(unknown.identity?.resolver?.resolved, false);
  assert.equal(unknown.identity?.evidenceStatus, "UNAVAILABLE");
});
test("unknown_organization_unavailable", () => {
  assert.equal(unknown.organization?.resolver?.resolved, false);
  assert.equal(unknown.organization?.evidenceStatus, "UNAVAILABLE");
});

const failures = tests.filter((entry) => !entry[1]);
console.log(JSON.stringify({
  suite: "NFL Team Unified Context Bridge 2026",
  version: NFL_TEAM_UNIFIED_CONTEXT_BRIDGE_2026_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: tests.length - failures.length,
  failed: failures.length,
  checks: Object.fromEntries(tests.map(([name, ok]) => [name, ok])),
  failures: failures.map(([name, , message]) => `${name}: ${message}`),
}, null, 2));

if (failures.length) process.exitCode = 1;
