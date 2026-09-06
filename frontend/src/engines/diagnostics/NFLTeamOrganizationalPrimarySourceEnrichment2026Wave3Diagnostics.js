import {
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3,
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3_VERSION,
  getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave3,
} from "../../data/footballIntelligence/nfl/teamOrganization/2026/NFLTeamOrganizationalPrimarySourceEnrichment2026Wave3.js";

const data = NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3;
const team = (key) => getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave3(key);
const has = (key, role, name) => team(key).some((x) => x.role === role && x.displayName === name);
const checks = {
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3_VERSION === "FIE-NFL-TEAM-ORGANIZATIONAL-PRIMARY-SOURCE-ENRICHMENT-2026-W3-1.0.0",
  nonempty: data.length >= 35,
  six_teams: new Set(data.map((x) => x.team)).size === 6,
  expected_teams: ["DEN","HOU","IND","JAX","LV","TEN"].every((x) => team(x).length > 0),
  all_fact: data.every((x) => x.classification === "FACT"),
  all_official_club: data.every((x) => x.sourceType === "OFFICIAL_CLUB"),
  all_confidence_one: data.every((x) => x.confidence === 1),
  all_sources: data.every((x) => x.sourceId && x.sourceUri && x.sourceLabel),
  all_verified: data.every((x) => x.verifiedAt === "2026-09-05T00:00:00Z"),
  den_burckhardt_agm: has("DEN", "ASSISTANT_GENERAL_MANAGER", "Reed Burckhardt"),
  den_two_player_personnel: has("DEN", "PLAYER_PERSONNEL_EXECUTIVE", "A.J. Durso") && has("DEN", "PLAYER_PERSONNEL_EXECUTIVE", "Cam Williams"),
  den_college: has("DEN", "COLLEGE_SCOUTING_EXECUTIVE", "Bryan Chesin"),
  den_pro: has("DEN", "PRO_SCOUTING_EXECUTIVE", "Jordon Dizon"),
  hou_two_agms: has("HOU", "ASSISTANT_GENERAL_MANAGER", "Chris Blanco") && has("HOU", "ASSISTANT_GENERAL_MANAGER", "James Liipfert"),
  hou_personnel: has("HOU", "PLAYER_PERSONNEL_EXECUTIVE", "DJ Debick"),
  hou_college: has("HOU", "COLLEGE_SCOUTING_EXECUTIVE", "Mozique McCurtis"),
  hou_pro: has("HOU", "PRO_SCOUTING_EXECUTIVE", "Steve Cargile"),
  ind_dodds_agm: has("IND", "ASSISTANT_GENERAL_MANAGER", "Ed Dodds"),
  ind_personnel: has("IND", "PLAYER_PERSONNEL_EXECUTIVE", "Kevin Rogers"),
  ind_college: has("IND", "COLLEGE_SCOUTING_EXECUTIVE", "Matt Terpening"),
  ind_pro: has("IND", "PRO_SCOUTING_EXECUTIVE", "Jon Shaw"),
  jax_gladstone_gm: has("JAX", "GENERAL_MANAGER", "James Gladstone"),
  jax_no_fabricated_agm: team("JAX").every((x) => x.role !== "ASSISTANT_GENERAL_MANAGER"),
  jax_advisors: has("JAX", "OTHER_FOOTBALL_DECISION_MAKER", "JW Jordan") && has("JAX", "OTHER_FOOTBALL_DECISION_MAKER", "Brian Xanders"),
  jax_college: has("JAX", "COLLEGE_SCOUTING_EXECUTIVE", "Brian Hill"),
  jax_pro: has("JAX", "PRO_SCOUTING_EXECUTIVE", "DeJuan Polk"),
  lv_stark_agm: has("LV", "ASSISTANT_GENERAL_MANAGER", "Brian Stark"),
  lv_hunt_personnel: has("LV", "PLAYER_PERSONNEL_EXECUTIVE", "Brandon Hunt"),
  lv_college: has("LV", "COLLEGE_SCOUTING_EXECUTIVE", "Brandon Yeargan"),
  lv_pro: has("LV", "PRO_SCOUTING_EXECUTIVE", "Ben Chester"),
  ten_ziegler_agm: has("TEN", "ASSISTANT_GENERAL_MANAGER", "Dave Ziegler"),
  ten_saganey_personnel: has("TEN", "PLAYER_PERSONNEL_EXECUTIVE", "Dan Saganey"),
  ten_mckenzie_advisor: has("TEN", "OTHER_FOOTBALL_DECISION_MAKER", "Reggie McKenzie"),
  ten_college: has("TEN", "COLLEGE_SCOUTING_EXECUTIVE", "Mike Boni"),
  ten_pro: has("TEN", "PRO_SCOUTING_EXECUTIVE", "Shane Normandeau"),
  no_scoring: data.every((x) => !("score" in x) && !("strength" in x) && !("winProbability" in x) && !("draftAdjustment" in x)),
  frozen_array: Object.isFrozen(data),
  frozen_entries: data.every(Object.isFrozen),
};

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Organizational Primary Source Enrichment 2026 — Wave 3",
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE3_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
