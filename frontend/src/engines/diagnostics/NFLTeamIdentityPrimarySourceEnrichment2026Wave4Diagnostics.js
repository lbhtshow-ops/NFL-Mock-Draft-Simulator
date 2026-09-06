import {
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4_TEAMS,
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4_VERSION,
  getNFLTeamIdentityPrimarySourceEnrichment2026Wave4,
} from "../../data/footballIntelligence/nfl/teamIdentity/2026/NFLTeamIdentityPrimarySourceEnrichment2026Wave4.js";
import { evaluateNFLTeamIdentityKnowledge } from "../teamIntelligence/context/identity/NFLTeamIdentityKnowledgeService.js";

const expectedTeams = ["MIN","NE","NO","NYG","NYJ","PHI"];
const checks = {
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4_VERSION === "FIE-NFL-TEAM-IDENTITY-PRIMARY-SOURCE-ENRICHMENT-2026-W4-1.0.0",
  six_teams: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4_TEAMS.length === 6,
  exact_team_set: expectedTeams.every((team) => NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4_TEAMS.includes(team)),
};
for (const team of expectedTeams) {
  const record = getNFLTeamIdentityPrimarySourceEnrichment2026Wave4(team);
  const result = evaluateNFLTeamIdentityKnowledge(record || {});
  checks[`${team.toLowerCase()}_record_available`] = Boolean(record?.observations?.length);
  checks[`${team.toLowerCase()}_official_sources`] = Boolean(record?.observations?.every((x) => x.sourceType === "OFFICIAL_CLUB"));
  checks[`${team.toLowerCase()}_staff_resolves`] = Boolean(result?.identity?.continuity?.staff?.value?.headCoach);
  checks[`${team.toLowerCase()}_no_scoring`] = result?.identity?.scoring?.teamStrengthAdjustment === null && result?.identity?.scoring?.winProbabilityAdjustment === null && result?.identity?.scoring?.draftAdjustment === null;
}
checks.min_offensive_structure = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave4("MIN")).identity.offense.formationPersonnel.value.structure === "DEDICATED_PASS_AND_RUN_GAME_COORDINATION";
checks.ne_mcdaniels_continuity = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave4("NE")).identity.continuity.system.value.offensiveCoordinator === "RETURNING_FROM_2025";
checks.no_qb_adaptive_context = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave4("NO")).identity.offense.system.value.designPrinciple === "ADAPT_TO_QUARTERBACK_STRENGTHS";
checks.nyg_blended_offense = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave4("NYG")).identity.offense.system.value.composition === "BLEND_OF_MULTIPLE_STAFF_SYSTEMS";
checks.nyj_reich_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave4("NYJ")).identity.offense.playCalling.value.playCaller === "Frank Reich";
checks.phi_mannion_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave4("PHI")).identity.offense.playCalling.value.playCaller === "Sean Mannion";
checks.no_scheme_fabrication = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave4("MIN")).identity.offense.system === null && evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave4("NE")).identity.defense.system === null;
checks.staff_structure_only_preserved = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave4("PHI")).identity.offense.formationPersonnel.value.structure === "DEDICATED_PASS_AND_RUN_GAME_COORDINATION";

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Identity Primary Source Enrichment 2026 - Wave 4",
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
