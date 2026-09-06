import {
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2,
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2_VERSION,
  getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave2,
} from "../../data/footballIntelligence/nfl/teamOrganization/2026/NFLTeamOrganizationalPrimarySourceEnrichment2026Wave2.js";

const data = NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2;
const team = (key) => getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave2(key);
const has = (key, role, name) => team(key).some((x) => x.role === role && x.displayName === name);
const checks = {
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2_VERSION === "FIE-NFL-TEAM-ORGANIZATIONAL-PRIMARY-SOURCE-ENRICHMENT-2026-W2-1.0.0",
  nonempty: data.length >= 30,
  seven_teams: new Set(data.map((x) => x.team)).size === 7,
  expected_teams: ["BAL","BUF","CIN","CLE","NE","NYJ","PIT"].every((x) => team(x).length > 0),
  all_fact: data.every((x) => x.classification === "FACT"),
  all_official_club: data.every((x) => x.sourceType === "OFFICIAL_CLUB"),
  all_confidence_one: data.every((x) => x.confidence === 1),
  all_sources: data.every((x) => x.sourceId && x.sourceUri && x.sourceLabel),
  all_verified: data.every((x) => x.verifiedAt === "2026-09-05T00:00:00Z"),
  bal_decosta: has("BAL", "GENERAL_MANAGER", "Eric DeCosta"),
  bal_college: has("BAL", "COLLEGE_SCOUTING_EXECUTIVE", "Joey Cleary"),
  bal_pro: has("BAL", "PRO_SCOUTING_EXECUTIVE", "Corey Frazier"),
  buf_beane_pfo: has("BUF", "PRESIDENT_FOOTBALL_OPERATIONS", "Brandon Beane"),
  buf_gaine_agm: has("BUF", "ASSISTANT_GENERAL_MANAGER", "Brian Gaine"),
  buf_gray_agm: has("BUF", "ASSISTANT_GENERAL_MANAGER", "Terrance Gray"),
  cin_tobin_preserved_title: has("CIN", "PLAYER_PERSONNEL_EXECUTIVE", "Duke Tobin"),
  cin_three_agms: team("CIN").filter((x) => x.role === "ASSISTANT_GENERAL_MANAGER").length === 3,
  cle_two_agms: has("CLE", "ASSISTANT_GENERAL_MANAGER", "Catherine Hickman") && has("CLE", "ASSISTANT_GENERAL_MANAGER", "Glenn Cook"),
  cle_college: has("CLE", "COLLEGE_SCOUTING_EXECUTIVE", "Max Paulus"),
  ne_wolf: has("NE", "PLAYER_PERSONNEL_EXECUTIVE", "Eliot Wolf"),
  ne_cowden: has("NE", "PLAYER_PERSONNEL_EXECUTIVE", "Ryan Cowden"),
  ne_groh: has("NE", "PLAYER_PERSONNEL_EXECUTIVE", "Matt Groh"),
  ne_college: has("NE", "COLLEGE_SCOUTING_EXECUTIVE", "Camren Williams"),
  nyj_player_personnel: has("NYJ", "PLAYER_PERSONNEL_EXECUTIVE", "Robbie Paton"),
  nyj_pro: has("NYJ", "PRO_SCOUTING_EXECUTIVE", "Evan Ardoin"),
  nyj_college: has("NYJ", "COLLEGE_SCOUTING_EXECUTIVE", "Jason Mandolesi"),
  pit_weidl: has("PIT", "ASSISTANT_GENERAL_MANAGER", "Andy Weidl"),
  pit_player_personnel: has("PIT", "PLAYER_PERSONNEL_EXECUTIVE", "Dan Rooney Jr."),
  pit_pro: has("PIT", "PRO_SCOUTING_EXECUTIVE", "Max Gruder"),
  pit_college: has("PIT", "COLLEGE_SCOUTING_EXECUTIVE", "Dan Colbert"),
  no_scoring: data.every((x) => !("score" in x) && !("strength" in x) && !("winProbability" in x) && !("draftAdjustment" in x)),
  frozen_array: Object.isFrozen(data),
  frozen_entries: data.every(Object.isFrozen),
};

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Organizational Primary Source Enrichment 2026 — Wave 2",
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE2_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
