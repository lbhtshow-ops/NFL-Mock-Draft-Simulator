import {
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1_TEAMS,
  NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1_VERSION,
  getNFLTeamIdentityPrimarySourceEnrichment2026Wave1,
} from "../../data/footballIntelligence/nfl/teamIdentity/2026/NFLTeamIdentityPrimarySourceEnrichment2026Wave1.js";
import { evaluateNFLTeamIdentityKnowledge } from "../teamIntelligence/context/identity/NFLTeamIdentityKnowledgeService.js";

const expectedTeams = ["ARI","ATL","BAL","BUF","CAR","CHI","CIN"];
const checks = {
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1_VERSION === "FIE-NFL-TEAM-IDENTITY-PRIMARY-SOURCE-ENRICHMENT-2026-W1-1.0.0",
  seven_teams: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1_TEAMS.length === 7,
  exact_team_set: expectedTeams.every((team) => NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1_TEAMS.includes(team)),
};

for (const team of expectedTeams) {
  const record = getNFLTeamIdentityPrimarySourceEnrichment2026Wave1(team);
  const result = evaluateNFLTeamIdentityKnowledge(record || {});
  checks[`${team.toLowerCase()}_record_available`] = Boolean(record?.observations?.length);
  checks[`${team.toLowerCase()}_official_sources`] = Boolean(record?.observations?.every((x) => x.sourceType === "OFFICIAL_CLUB"));
  checks[`${team.toLowerCase()}_staff_resolves`] = Boolean(result?.identity?.continuity?.staff?.value?.headCoach);
  checks[`${team.toLowerCase()}_no_scoring`] = result?.identity?.scoring?.teamStrengthAdjustment === null && result?.identity?.scoring?.winProbabilityAdjustment === null && result?.identity?.scoring?.draftAdjustment === null;
}

checks.atl_rees_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("ATL")).identity.offense.playCalling.value.caller === "Tommy Rees";
checks.bal_doyle_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("BAL")).identity.offense.playCalling.value.caller === "Declan Doyle";
checks.buf_brady_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("BUF")).identity.offense.playCalling.value.caller === "Joe Brady";
checks.buf_defense_34 = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("BUF")).identity.defense.system.value.baseAlignment === "3-4";
checks.buf_attacking_identity = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("BUF")).identity.defense.pressure.value.style === "ATTACKING";
checks.car_idzik_playcaller = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("CAR")).identity.offense.playCalling.value.caller === "Brad Idzik";
checks.car_run_pass_balance = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("CAR")).identity.offense.system.value.emphasis === "RUN_PASS_BALANCE";
checks.chi_pass_emphasis = Array.isArray(evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("CHI")).identity.offense.passGame.value.emphasis);
checks.cin_system_continuity = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("CIN")).identity.continuity.system.value.offense === "CONTINUING_TAYLOR_PITCHER_SYSTEM";
checks.no_full_scheme_fabrication = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentityPrimarySourceEnrichment2026Wave1("ARI")).identity.offense.system === null;

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Identity Primary Source Enrichment 2026 — Wave 1",
  version: NFL_TEAM_IDENTITY_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
