import assert from "node:assert/strict";
import {
  NFL_TEAM_ORGANIZATIONAL_ROLES as R,
  resolveNFLTeamOrganizationalKnowledge,
} from "../teamIntelligence/context/organization/index.js";
import { evaluateNFLTeamContext } from "../teamIntelligence/context/index.js";
import {
  getNFLTeamOrganizationalEvidenceInput2026,
  getNFLTeamOrganizationalEvidenceRegistry2026Coverage,
  listNFLTeamOrganizationalEvidenceInputs2026,
} from "../../data/footballIntelligence/nfl/teamOrganization/2026/index.js";

const tests = [];
const test = (name, fn) => {
  try {
    fn();
    tests.push([name, true]);
  } catch (error) {
    tests.push([name, false, error.message]);
  }
};

const coverage = getNFLTeamOrganizationalEvidenceRegistry2026Coverage();
const records = listNFLTeamOrganizationalEvidenceInputs2026();
const resolved = Object.fromEntries(
  records.map((record) => [record.team, resolveNFLTeamOrganizationalKnowledge({ team: record.team, season: 2026, asOf: record.asOf })])
);

const namesForRole = (team, role) =>
  (resolved[team]?.organization?.roleGroups?.[role] || []).map((entry) => entry.displayName);

const countSourceType = (team, sourceType) =>
  (resolved[team]?.organization?.observations || []).filter((entry) => entry.sourceType === sourceType).length;

const allResolved = Object.values(resolved);

test("registry_version", () => assert.equal(coverage.registryVersion, "FIE-NFL-TEAM-ORGANIZATIONAL-EVIDENCE-REGISTRY-2026-1.0.0"));
test("all_32_registry_records", () => assert.equal(records.length, 32));
test("all_32_enriched", () => assert.equal(coverage.enrichedTeamCount, 32));
test("five_enrichment_waves", () => assert.deepEqual(coverage.waveIds, ["WAVE1", "WAVE2", "WAVE3", "WAVE4", "WAVE5"]));
test("all_resolved_available", () => assert.ok(allResolved.every((entry) => entry.evidenceStatus === "AVAILABLE")));
test("all_resolver_flags_true", () => assert.ok(allResolved.every((entry) => entry.resolver.resolved === true)));
test("all_have_primary_evidence", () => assert.ok(allResolved.every((entry) => countSourceType(entry.team, "OFFICIAL_CLUB") > 0)));
test("all_have_core_layer", () => assert.ok(allResolved.every((entry) => entry.resolver.sourceLayers?.coreSnapshotVersion)));
test("all_have_enrichment_layer", () => assert.ok(allResolved.every((entry) => entry.resolver.sourceLayers?.enrichmentWaveIds?.length >= 1)));

test("sf_official_pfo_priority", () => assert.equal(resolved.SF.organization.leadership.presidentFootballOperations?.displayName, "John Lynch"));
test("buf_beane_pfo", () => assert.equal(resolved.BUF.organization.leadership.presidentFootballOperations?.displayName, "Brandon Beane"));
test("atl_ryan_pfo", () => assert.equal(resolved.ATL.organization.leadership.presidentFootballOperations?.displayName, "Matt Ryan"));
test("atl_cunningham_gm", () => assert.equal(resolved.ATL.organization.leadership.generalManager?.displayName, "Ian Cunningham"));
test("gb_no_principal_owner", () => assert.equal(resolved.GB.organization.leadership.principalOwner, null));
test("gb_policy_chairman", () => assert.equal(resolved.GB.organization.leadership.chairman?.displayName, "Ed Policy"));
test("sea_khosla_owner", () => assert.equal(resolved.SEA.organization.leadership.principalOwner?.displayName, "Neeru Khosla"));
test("sea_khosla_group", () => assert.equal(resolved.SEA.organization.leadership.ownershipGroup?.displayName, "Khosla Family"));

test("cin_secondary_gm_suppressed", () => assert.equal(resolved.CIN.organization.leadership.generalManager, null));
test("cin_tobin_actual_role", () => assert.ok(namesForRole("CIN", R.PLAYER_PERSONNEL_EXECUTIVE).includes("Duke Tobin")));
test("cin_three_assistant_gms", () => assert.equal(namesForRole("CIN", R.ASSISTANT_GENERAL_MANAGER).length, 3));
test("ne_secondary_gm_suppressed", () => assert.equal(resolved.NE.organization.leadership.generalManager, null));
test("ne_wolf_actual_role", () => assert.ok(namesForRole("NE", R.PLAYER_PERSONNEL_EXECUTIVE).includes("Eliot Wolf")));
test("car_gm_preserved", () => assert.equal(resolved.CAR.organization.leadership.generalManager?.displayName, "Dan Morgan"));
test("car_pfo_preserved", () => assert.equal(resolved.CAR.organization.leadership.presidentFootballOperations?.displayName, "Dan Morgan"));
test("min_two_assistant_gms", () => assert.equal(namesForRole("MIN", R.ASSISTANT_GENERAL_MANAGER).length, 2));
test("phi_two_assistant_gms", () => assert.equal(namesForRole("PHI", R.ASSISTANT_GENERAL_MANAGER).length, 2));
test("sea_two_assistant_gms", () => assert.equal(namesForRole("SEA", R.ASSISTANT_GENERAL_MANAGER).length, 2));

test("role_groups_frozen", () => assert.ok(Object.isFrozen(resolved.PHI.organization.roleGroups)));
test("role_group_entries_frozen", () => assert.ok(Object.isFrozen(resolved.PHI.organization.roleGroups[R.ASSISTANT_GENERAL_MANAGER])));
test("decision_makers_deduped_by_role_identity", () => {
  const keys = resolved.SEA.organization.decisionMakers.map((entry) => `${entry.role}::${entry.displayName}`);
  assert.equal(keys.length, new Set(keys).size);
});
test("raw_observations_preserved", () => assert.ok(resolved.CIN.organization.observations.length > resolved.CIN.organization.decisionMakers.length));
test("official_source_retained_in_projection", () => assert.equal(resolved.BUF.organization.leadership.presidentFootballOperations?.sourceType, "OFFICIAL_CLUB"));
test("no_org_strength_score", () => assert.ok(allResolved.every((entry) => entry.organization.scoring.organizationalStrength === null)));
test("no_draft_adjustment", () => assert.ok(allResolved.every((entry) => entry.organization.scoring.draftAdjustment === null)));
test("no_decision_quality_score", () => assert.ok(allResolved.every((entry) => entry.organization.scoring.decisionQuality === null)));

test("context_service_additive_organization", () => {
  const context = evaluateNFLTeamContext({ team: "BAL", season: 2026, asOf: "2026-09-05T00:00:00Z", observations: [] });
  assert.equal(context.contextVersion, "FIE-NFL-TEAM-CONTEXT-1.0.0");
  assert.equal(context.organization.team, "BAL");
  assert.equal(context.organization.evidenceStatus, "AVAILABLE");
  assert.equal(context.organization.organization.leadership.headCoach?.displayName, "Jesse Minter");
});
test("context_existing_coaching_status_unchanged", () => {
  const context = evaluateNFLTeamContext({ team: "BAL", season: 2026, observations: [] });
  assert.equal(context.evidenceStatus, "UNAVAILABLE");
  assert.equal(context.coaching.status, "UNAVAILABLE");
});
test("unsupported_season_unavailable", () => {
  const result = resolveNFLTeamOrganizationalKnowledge({ team: "BAL", season: 2025 });
  assert.equal(result.evidenceStatus, "UNAVAILABLE");
  assert.equal(result.resolver.resolved, false);
});
test("unknown_team_unavailable", () => {
  const result = resolveNFLTeamOrganizationalKnowledge({ team: "XXX", season: 2026 });
  assert.equal(result.evidenceStatus, "UNAVAILABLE");
  assert.equal(result.resolver.resolved, false);
});
test("registry_record_frozen", () => assert.ok(Object.isFrozen(getNFLTeamOrganizationalEvidenceInput2026("BAL"))));
test("registry_observations_frozen", () => assert.ok(Object.isFrozen(getNFLTeamOrganizationalEvidenceInput2026("BAL").observations)));
test("resolver_output_frozen", () => assert.ok(Object.isFrozen(resolved.BAL)));
test("organization_output_frozen", () => assert.ok(Object.isFrozen(resolved.BAL.organization)));
test("resolver_version", () => assert.equal(resolved.BAL.resolver.resolverVersion, "FIE-NFL-TEAM-ORGANIZATIONAL-KNOWLEDGE-RESOLVER-1.0.0"));

const failures = tests.filter((entry) => !entry[1]);
console.log(JSON.stringify({
  suite: "NFL Team Organizational Resolver + Context Integration 2026",
  version: "FIE-NFL-TEAM-ORGANIZATIONAL-RESOLVER-INTEGRATION-2026-1.0.0",
  status: failures.length ? "FAIL" : "PASS",
  passed: tests.length - failures.length,
  failed: failures.length,
  checks: Object.fromEntries(tests.map((entry) => [entry[0], entry[1]])),
  failures: failures.map((entry) => `${entry[0]}: ${entry[2]}`),
}, null, 2));
if (failures.length) process.exitCode = 1;
