import {
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5,
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5_VERSION,
  getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave5,
} from "../../data/footballIntelligence/nfl/teamOrganization/2026/NFLTeamOrganizationalPrimarySourceEnrichment2026Wave5.js";

const data = NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5;
const team = (key) => getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave5(key);
const has = (key, role, name) => team(key).some((x) => x.role === role && x.displayName === name);
const checks = {
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5_VERSION === "FIE-NFL-TEAM-ORGANIZATIONAL-PRIMARY-SOURCE-ENRICHMENT-2026-W5-1.0.0",
  nonempty: data.length >= 40,
  six_teams: new Set(data.map((x) => x.team)).size === 6,
  expected_teams: ["PHI","NYG","WAS","ARI","LAR","SEA"].every((x) => team(x).length > 0),
  all_fact: data.every((x) => x.classification === "FACT"),
  all_official_club: data.every((x) => x.sourceType === "OFFICIAL_CLUB"),
  all_confidence_one: data.every((x) => x.confidence === 1),
  all_sources: data.every((x) => x.sourceId && x.sourceUri && x.sourceLabel),
  all_verified: data.every((x) => x.verifiedAt === "2026-09-05T00:00:00Z"),
  phi_two_agms: has("PHI", "ASSISTANT_GENERAL_MANAGER", "Jon Ferrari") && has("PHI", "ASSISTANT_GENERAL_MANAGER", "Adam Berry"),
  phi_douglas_personnel: has("PHI", "PLAYER_PERSONNEL_EXECUTIVE", "Joe Douglas"),
  phi_gray_personnel: has("PHI", "PLAYER_PERSONNEL_EXECUTIVE", "Jeremy Gray"),
  phi_college: has("PHI", "COLLEGE_SCOUTING_EXECUTIVE", "Ryan Myers"),
  phi_pro: has("PHI", "PRO_SCOUTING_EXECUTIVE", "Lee DiValerio") && has("PHI", "PRO_SCOUTING_EXECUTIVE", "Jarrod Kilburn"),
  nyg_brown_agm: has("NYG", "ASSISTANT_GENERAL_MANAGER", "Brandon Brown"),
  nyg_personnel: has("NYG", "PLAYER_PERSONNEL_EXECUTIVE", "Tim McDonnell"),
  nyg_college: has("NYG", "COLLEGE_SCOUTING_EXECUTIVE", "John Ritcher"),
  nyg_pro: has("NYG", "PRO_SCOUTING_EXECUTIVE", "Chris Rossetti"),
  nyg_aponte_ops: has("NYG", "OTHER_FOOTBALL_DECISION_MAKER", "Dawn Aponte"),
  was_newmark_agm: has("WAS", "ASSISTANT_GENERAL_MANAGER", "Lance Newmark"),
  was_personnel: has("WAS", "PLAYER_PERSONNEL_EXECUTIVE", "David Blackburn"),
  was_college: has("WAS", "COLLEGE_SCOUTING_EXECUTIVE", "Ryan Kessenich"),
  was_pro: has("WAS", "PRO_SCOUTING_EXECUTIVE", "Chris White"),
  was_advisor: has("WAS", "OTHER_FOOTBALL_DECISION_MAKER", "Doug Williams"),
  ari_sears_agm: has("ARI", "ASSISTANT_GENERAL_MANAGER", "Dave Sears"),
  ari_personnel: has("ARI", "PLAYER_PERSONNEL_EXECUTIVE", "Rob Kisiel"),
  ari_college: has("ARI", "COLLEGE_SCOUTING_EXECUTIVE", "Alfonza Knight"),
  ari_pro: has("ARI", "PRO_SCOUTING_EXECUTIVE", "Glen Fox"),
  lar_mckay_agm: has("LAR", "ASSISTANT_GENERAL_MANAGER", "John McKay"),
  lar_college: has("LAR", "COLLEGE_SCOUTING_EXECUTIVE", "Taylor Morton"),
  lar_pro: has("LAR", "PRO_SCOUTING_EXECUTIVE", "Matt Waugh"),
  lar_advisor: has("LAR", "OTHER_FOOTBALL_DECISION_MAKER", "Ray Farmer"),
  sea_schneider_pfo: has("SEA", "PRESIDENT_FOOTBALL_OPERATIONS", "John Schneider"),
  sea_two_agms: has("SEA", "ASSISTANT_GENERAL_MANAGER", "Matt Berry") && has("SEA", "ASSISTANT_GENERAL_MANAGER", "Willie Schneider"),
  sea_personnel: has("SEA", "PLAYER_PERSONNEL_EXECUTIVE", "Aaron Hineline"),
  sea_college: has("SEA", "COLLEGE_SCOUTING_EXECUTIVE", "Jason Barnes"),
  sea_pro: has("SEA", "PRO_SCOUTING_EXECUTIVE", "Armani Perez"),
  no_scoring: data.every((x) => !("score" in x) && !("strength" in x) && !("winProbability" in x) && !("draftAdjustment" in x)),
  frozen_array: Object.isFrozen(data),
  frozen_entries: data.every(Object.isFrozen),
};

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Organizational Primary Source Enrichment 2026 — Wave 5",
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE5_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
