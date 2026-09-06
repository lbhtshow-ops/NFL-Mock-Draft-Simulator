import {
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2_TEAMS,
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2_VERSION,
  getNFLTeamIdentityPrimarySourceEnrichment2026Wave2,
} from "../../data/footballIntelligence/nfl/teamIdentity/2026/NFLTeamIdentityPrimarySourceEnrichment2026Wave2.js";
import { evaluateNFLTeamIdentityKnowledge } from "../teamIntelligence/context/identity/NFLTeamIdentityKnowledgeService.js";

const expectedTeams = ["CLE","DAL","DEN","DET","GB","HOU","IND"];
const checks = {
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2_VERSION === "FIE-NFL-TEAM-IDENTITY-PRIMARY-SOURCE-ENRICHMENT-2026-W2-1.0.0",
  seven_teams: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2_TEAMS.length === 7,
  exact_team_set: expectedTeams.every((team) => NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2_TEAMS.includes(team)),
};

for (const team of expectedTeams) {
  const record = getNFLTeamIdentityPrimarySourceEnrichment2026Wave2(team);
  const result = evaluateNFLTeamIdentityKnowledge(record || {});
  checks[`${team.toLowerCase()}_record_available`] = Boolean(record?.observations?.length);
  checks[`${team.toLowerCase()}_official_sources`] = Boolean(record?.observations?.every((x) => x.sourceType === "OFFICIAL_CLUB"));
  checks[`${team.toLowerCase()}_staff_resolves`] = Boolean(result?.identity?.continuity?.staff?.value?.headCoach);
  checks[`${team.toLowerCase()}_no_scoring`] = result?.identity?.scoring?.teamStrengthAdjustment === null && result?.identity?.scoring?.winProbabilityAdjustment === null && result?.identity?.scoring?.draftAdjustment === null;
}

checks.cle_new_offense = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("CLE")).identity.continuity.system.value.offense === "NEW_2026_OFFENSIVE_SYSTEM";
checks.cle_development_philosophy = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("CLE")).identity.teamBuilding.development.value.emphasis === "PLAYER_DEVELOPMENT";
checks.dal_schottenheimer_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("DAL")).identity.offense.playCalling.value.caller === "Brian Schottenheimer";
checks.den_webb_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("DEN")).identity.offense.playCalling.value.caller === "Davis Webb";
checks.det_petzing_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("DET")).identity.offense.playCalling.value.caller === "Drew Petzing";
checks.det_matchup_identity = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("DET")).identity.offense.system.value.emphasis === "MATCHUP_DRIVEN";
checks.gb_new_defense = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("GB")).identity.defense.system.value.status === "NEW_2026_SYSTEM";
checks.gb_playstyle = Array.isArray(evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("GB")).identity.defense.pressure.value.desiredPlayStyle);
checks.hou_system_continuity = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("HOU")).identity.continuity.system.value.offense === "SECOND_SEASON_NICK_CALEY";
checks.no_full_scheme_fabrication = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave2("CLE")).identity.defense.system === null;

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Identity Primary Source Enrichment 2026 — Wave 2",
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
