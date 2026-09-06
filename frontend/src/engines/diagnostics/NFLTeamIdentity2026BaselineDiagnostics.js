import {
  NFL_TEAM_IDENTITY_2026_BASELINE_TEAMS,
  getNFLTeamIdentity2026Baseline,
} from "../../data/footballIntelligence/nfl/teamIdentity/NFLTeamIdentity2026Baseline.js";
import { evaluateNFLTeamIdentityKnowledge } from "../teamIntelligence/context/identity/NFLTeamIdentityKnowledgeService.js";

const expectedTeams = Object.freeze(["ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE","DAL","DEN","DET","GB","HOU","IND","JAX","KC","LAC","LAR","LV","MIA","MIN","NE","NO","NYG","NYJ","PHI","PIT","SEA","SF","TB","TEN","WAS"]);
const checks = {};
checks.team_count_32 = NFL_TEAM_IDENTITY_2026_BASELINE_TEAMS.length === 32;
checks.team_set_exact = expectedTeams.every((team) => NFL_TEAM_IDENTITY_2026_BASELINE_TEAMS.includes(team));
for (const team of expectedTeams) {
  const record = getNFLTeamIdentity2026Baseline(team);
  const result = evaluateNFLTeamIdentityKnowledge(record || {});
  checks[`${team.toLowerCase()}_record_available`] = Boolean(record && record.observations?.length === 2);
  checks[`${team.toLowerCase()}_staff_resolves`] = Boolean(result?.identity?.continuity?.staff?.value?.headCoach && result?.identity?.continuity?.staff?.value?.offensiveCoordinator && result?.identity?.continuity?.staff?.value?.defensiveCoordinator);
  checks[`${team.toLowerCase()}_playcaller_resolves`] = Boolean(result?.identity?.offense?.playCalling?.value?.caller);
}
const sample = evaluateNFLTeamIdentityKnowledge(getNFLTeamIdentity2026Baseline("CAR"));
checks.no_scheme_inference = sample.identity.offense.system === null && sample.identity.defense.system === null;
checks.no_team_strength_adjustment = sample.identity.scoring.teamStrengthAdjustment === null;
checks.no_win_probability_adjustment = sample.identity.scoring.winProbabilityAdjustment === null;
checks.no_draft_adjustment = sample.identity.scoring.draftAdjustment === null;
const failed = Object.entries(checks).filter(([, value]) => !value).map(([key]) => key);
const output = { suite: "NFL Team Identity 2026 Baseline", status: failed.length ? "FAIL" : "PASS", passed: Object.keys(checks).length - failed.length, failed: failed.length, checks, failures: failed };
console.log(JSON.stringify(output, null, 2));
if (failed.length) process.exitCode = 1;
