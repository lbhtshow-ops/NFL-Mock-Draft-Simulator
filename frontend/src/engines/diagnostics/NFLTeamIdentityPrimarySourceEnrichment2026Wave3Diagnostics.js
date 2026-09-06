import {
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3_TEAMS,
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3_VERSION,
  getNFLTeamIdentityPrimarySourceEnrichment2026Wave3,
} from "../../data/footballIntelligence/nfl/teamIdentity/2026/NFLTeamIdentityPrimarySourceEnrichment2026Wave3.js";
import { evaluateNFLTeamIdentityKnowledge } from "../teamIntelligence/context/identity/NFLTeamIdentityKnowledgeService.js";

const expectedTeams = ["JAX","KC","LAC","LAR","LV","MIA"];
const checks = {
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3_VERSION === "FIE-NFL-TEAM-IDENTITY-PRIMARY-SOURCE-ENRICHMENT-2026-W3-1.0.0",
  six_teams: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3_TEAMS.length === 6,
  exact_team_set: expectedTeams.every((team) => NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3_TEAMS.includes(team)),
};
for (const team of expectedTeams) {
  const record = getNFLTeamIdentityPrimarySourceEnrichment2026Wave3(team);
  const result = evaluateNFLTeamIdentityKnowledge(record || {});
  checks[`${team.toLowerCase()}_record_available`] = Boolean(record?.observations?.length);
  checks[`${team.toLowerCase()}_official_sources`] = Boolean(record?.observations?.every((x) => x.sourceType === "OFFICIAL_CLUB"));
  checks[`${team.toLowerCase()}_staff_resolves`] = Boolean(result?.identity?.continuity?.staff?.value?.headCoach);
  checks[`${team.toLowerCase()}_no_scoring`] = result?.identity?.scoring?.teamStrengthAdjustment === null && result?.identity?.scoring?.winProbabilityAdjustment === null && result?.identity?.scoring?.draftAdjustment === null;
}
checks.jax_run_game_structure = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave3("JAX")).identity.offense.runGame.value.coordinator === "Brian Picucci";
checks.kc_pass_game_structure = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave3("KC")).identity.offense.passGame.value.coordinator === "Joe Bleymaier";
checks.lac_pass_game_structure = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave3("LAC")).identity.offense.passGame.value.coordinator === "Shane Day";
checks.lac_defensive_run_structure = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave3("LAC")).identity.defense.front.value.runGameCoordinatorDefensiveLine === "Mike Elston";
checks.lar_staff_mix = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave3("LAR")).identity.continuity.system.value.returnees === 16;
checks.lv_offensive_structure = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave3("LV")).identity.offense.formationPersonnel.value.structure === "DEDICATED_PASS_AND_RUN_GAME_COORDINATION";
checks.mia_slowik_continuity = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave3("MIA")).identity.continuity.system.value.offensiveCoordinator === "PROMOTED_FROM_2025_SENIOR_PASS_GAME_COORDINATOR";
checks.no_scheme_fabrication = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave3("JAX")).identity.offense.system === null && evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave3("MIA")).identity.defense.system === null;

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Identity Primary Source Enrichment 2026 — Wave 3",
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
