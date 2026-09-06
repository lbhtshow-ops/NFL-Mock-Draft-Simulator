import {
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5_TEAMS,
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5_VERSION,
  getNFLTeamIdentityPrimarySourceEnrichment2026Wave5,
} from "../../data/footballIntelligence/nfl/teamIdentity/2026/NFLTeamIdentityPrimarySourceEnrichment2026Wave5.js";
import { evaluateNFLTeamIdentityKnowledge } from "../teamIntelligence/context/identity/NFLTeamIdentityKnowledgeService.js";

const expectedTeams = ["PIT","SEA","SF","TB","TEN","WAS"];
const checks = {
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5_VERSION === "FIE-NFL-TEAM-IDENTITY-PRIMARY-SOURCE-ENRICHMENT-2026-W5-1.0.0",
  six_teams: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5_TEAMS.length === 6,
  exact_team_set: expectedTeams.every((team) => NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5_TEAMS.includes(team)),
};
for (const team of expectedTeams) {
  const record = getNFLTeamIdentityPrimarySourceEnrichment2026Wave5(team);
  const result = evaluateNFLTeamIdentityKnowledge(record || {});
  checks[`${team.toLowerCase()}_record_available`] = Boolean(record?.observations?.length);
  checks[`${team.toLowerCase()}_official_sources`] = Boolean(record?.observations?.every((x) => x.sourceType === "OFFICIAL_CLUB"));
  checks[`${team.toLowerCase()}_staff_resolves`] = Boolean(result?.identity?.continuity?.staff?.value?.headCoach);
  checks[`${team.toLowerCase()}_no_scoring`] = result?.identity?.scoring?.teamStrengthAdjustment === null && result?.identity?.scoring?.winProbabilityAdjustment === null && result?.identity?.scoring?.draftAdjustment === null;
}
checks.pit_mccarthy_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave5("PIT")).identity.offense.playCalling.value.playCaller === "Mike McCarthy";
checks.pit_qb_friendly_design = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave5("PIT")).identity.offense.system.value.designPrinciple === "QUARTERBACK_FRIENDLY";
checks.sea_system_continuity = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave5("SEA")).identity.continuity.system.value.continuityIntent === "MAINTAIN_2025_OFFENSIVE_FOUNDATION";
checks.sf_offensive_structure = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave5("SF")).identity.offense.formationPersonnel.value.structure === "DEDICATED_PASS_AND_RUN_GAME_COORDINATION";
checks.tb_robinson_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave5("TB")).identity.offense.playCalling.value.playCaller === "Zac Robinson";
checks.ten_daboll_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave5("TEN")).identity.offense.playCalling.value.playCaller === "Brian Daboll";
checks.was_blended_offense = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave5("WAS")).identity.offense.system.value.composition === "BLEND_OF_MULTIPLE_PRIOR_SYSTEMS";
checks.no_scheme_fabrication = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave5("SF")).identity.offense.system === null && evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave5("TEN")).identity.defense.system === null;

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Identity Primary Source Enrichment 2026 - Wave 5",
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
