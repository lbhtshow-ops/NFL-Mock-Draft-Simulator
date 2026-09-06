import assert from "node:assert/strict";
import { resolveNFLTeamIdentityKnowledge2026 } from "../teamIntelligence/context/identity/index.js";
import {
  getNFLTeamIdentityEvidenceInput2026,
  getNFLTeamIdentityEvidenceRegistry2026Coverage,
  listNFLTeamIdentityEvidenceInputs2026,
} from "../../data/footballIntelligence/nfl/teamIdentity/2026/index.js";

const tests = [];
const test = (name, fn) => {
  try {
    fn();
    tests.push([name, true]);
  } catch (error) {
    tests.push([name, false, error.message]);
  }
};

const coverage = getNFLTeamIdentityEvidenceRegistry2026Coverage();
const records = listNFLTeamIdentityEvidenceInputs2026();
const resolved = Object.fromEntries(
  records.map((record) => [
    record.team,
    resolveNFLTeamIdentityKnowledge2026({ team: record.team, season: 2026, asOf: record.asOf }),
  ])
);
const allResolved = Object.values(resolved);

const sourceCount = (team, sourceType) =>
  (resolved[team]?.identity?.observations || []).filter((entry) => entry.sourceType === sourceType).length;

const playCaller = (team) => {
  const value = resolved[team]?.identity?.offense?.playCalling?.value || null;
  return value?.playCaller || value?.caller || null;
};

test("registry_version", () => assert.equal(coverage.registryVersion, "FIE-NFL-TEAM-IDENTITY-EVIDENCE-REGISTRY-2026-1.0.0"));
test("all_32_registry_records", () => assert.equal(records.length, 32));
test("all_32_enriched", () => assert.equal(coverage.enrichedTeamCount, 32));
test("five_enrichment_waves", () => assert.deepEqual(coverage.waveIds, ["WAVE1", "WAVE2", "WAVE3", "WAVE4", "WAVE5"]));
test("all_have_baseline_layer", () => assert.ok(records.every((record) => record.layers.baselineVersion === coverage.baselineVersion)));
test("all_have_one_enrichment_wave", () => assert.ok(records.every((record) => record.layers.enrichmentWaveIds.length === 1)));
test("all_resolved_available", () => assert.ok(allResolved.every((entry) => entry.evidenceStatus === "AVAILABLE")));
test("all_resolver_flags_true", () => assert.ok(allResolved.every((entry) => entry.resolver.resolved === true)));
test("all_have_official_club_evidence", () => assert.ok(allResolved.every((entry) => sourceCount(entry.team, "OFFICIAL_CLUB") > 0)));
test("all_preserve_raw_observations", () => assert.ok(allResolved.every((entry) => entry.identity.observations.length === entry.resolver.observationCount)));

test("ari_official_staff_priority", () => assert.equal(resolved.ARI.identity.continuity.staff.sourceType, "OFFICIAL_CLUB"));
test("atl_rees_playcaller", () => assert.equal(playCaller("ATL"), "Tommy Rees"));
test("bal_doyle_playcaller", () => assert.equal(playCaller("BAL"), "Declan Doyle"));
test("buf_brady_playcaller", () => assert.equal(playCaller("BUF"), "Joe Brady"));
test("car_idzik_playcaller", () => assert.equal(playCaller("CAR"), "Brad Idzik"));
test("chi_johnson_playcaller", () => assert.equal(playCaller("CHI"), "Ben Johnson"));
test("cin_taylor_playcaller", () => assert.equal(playCaller("CIN"), "Zac Taylor"));
test("dal_schottenheimer_playcaller", () => assert.equal(playCaller("DAL"), "Brian Schottenheimer"));
test("den_webb_playcaller", () => assert.equal(playCaller("DEN"), "Davis Webb"));
test("det_petzing_playcaller", () => assert.equal(playCaller("DET"), "Drew Petzing"));
test("gb_defense_evidence_resolves", () => assert.ok(resolved.GB.identity.defense.system || resolved.GB.identity.defense.front || resolved.GB.identity.defense.coverage || resolved.GB.identity.defense.pressure));
test("hou_continuity_resolves", () => assert.ok(resolved.HOU.identity.continuity.system));
test("kc_official_staff_priority", () => assert.equal(resolved.KC.identity.continuity.staff.sourceType, "OFFICIAL_CLUB"));
test("mia_official_staff_priority", () => assert.equal(resolved.MIA.identity.continuity.staff.sourceType, "OFFICIAL_CLUB"));
test("ne_mcdaniels_continuity", () => assert.ok(resolved.NE.identity.continuity.system));
test("nyg_offensive_system_resolves", () => assert.ok(resolved.NYG.identity.offense.system));
test("nyj_reich_playcaller", () => assert.equal(playCaller("NYJ"), "Frank Reich"));
test("phi_mannion_playcaller", () => assert.equal(playCaller("PHI"), "Sean Mannion"));
test("pit_mccarthy_playcaller", () => assert.equal(playCaller("PIT"), "Mike McCarthy"));
test("sea_system_continuity", () => assert.ok(resolved.SEA.identity.continuity.system));
test("tb_robinson_playcaller", () => assert.equal(playCaller("TB"), "Zac Robinson"));
test("ten_daboll_playcaller", () => assert.equal(playCaller("TEN"), "Brian Daboll"));
test("was_official_playcaller_priority", () => assert.equal(resolved.WAS.identity.offense.playCalling.sourceType, "OFFICIAL_CLUB"));

test("classification_priority_preserved", () => assert.equal(resolved.BUF.identity.continuity.staff.classification, "FACT"));
test("official_source_priority_preserved", () => assert.equal(resolved.PIT.identity.offense.playCalling.sourceType, "OFFICIAL_CLUB"));
test("provenance_contains_official_club", () => assert.ok(allResolved.every((entry) => entry.provenance.sourceTypes.includes("OFFICIAL_CLUB"))));
test("freshness_present", () => assert.ok(allResolved.every((entry) => entry.freshness.latestVerifiedAt)));
test("no_identity_strength_score", () => assert.ok(allResolved.every((entry) => entry.identity.scoring.identityStrength === null)));
test("no_team_strength_adjustment", () => assert.ok(allResolved.every((entry) => entry.identity.scoring.teamStrengthAdjustment === null)));
test("no_win_probability_adjustment", () => assert.ok(allResolved.every((entry) => entry.identity.scoring.winProbabilityAdjustment === null)));
test("no_draft_adjustment", () => assert.ok(allResolved.every((entry) => entry.identity.scoring.draftAdjustment === null)));

test("unsupported_season_unavailable", () => {
  const result = resolveNFLTeamIdentityKnowledge2026({ team: "BAL", season: 2025 });
  assert.equal(result.evidenceStatus, "UNAVAILABLE");
  assert.equal(result.resolver.resolved, false);
});
test("unknown_team_unavailable", () => {
  const result = resolveNFLTeamIdentityKnowledge2026({ team: "XXX", season: 2026 });
  assert.equal(result.evidenceStatus, "UNAVAILABLE");
  assert.equal(result.resolver.resolved, false);
});
test("string_lookup_defaults_2026", () => assert.equal(resolveNFLTeamIdentityKnowledge2026("BAL").team, "BAL"));
test("registry_record_frozen", () => assert.ok(Object.isFrozen(getNFLTeamIdentityEvidenceInput2026("BAL"))));
test("registry_observations_frozen", () => assert.ok(Object.isFrozen(getNFLTeamIdentityEvidenceInput2026("BAL").observations)));
test("resolver_output_frozen", () => assert.ok(Object.isFrozen(resolved.BAL)));
test("identity_output_frozen", () => assert.ok(Object.isFrozen(resolved.BAL.identity)));
test("resolver_version", () => assert.equal(resolved.BAL.resolver.resolverVersion, "FIE-NFL-TEAM-IDENTITY-KNOWLEDGE-RESOLVER-2026-1.0.0"));

const failures = tests.filter((entry) => !entry[1]);
console.log(JSON.stringify({
  suite: "NFL Team Identity Resolver 2026",
  version: "FIE-NFL-TEAM-IDENTITY-RESOLVER-2026-1.0.0",
  status: failures.length ? "FAIL" : "PASS",
  passed: tests.length - failures.length,
  failed: failures.length,
  checks: Object.fromEntries(tests.map((entry) => [entry[0], entry[1]])),
  failures: failures.map((entry) => `${entry[0]}: ${entry[2]}`),
}, null, 2));
if (failures.length) process.exitCode = 1;
