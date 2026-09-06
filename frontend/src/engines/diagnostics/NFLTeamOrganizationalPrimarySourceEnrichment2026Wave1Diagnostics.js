import {
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1,
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1_VERSION,
  getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave1,
} from "../../data/footballIntelligence/nfl/teamOrganization/2026/NFLTeamOrganizationalPrimarySourceEnrichment2026Wave1.js";

const data = NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1;
const team = (key) => getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave1(key);
const has = (key, role, name) => team(key).some((x) => x.role === role && x.displayName === name);
const checks = {
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1_VERSION === "FIE-NFL-TEAM-ORGANIZATIONAL-PRIMARY-SOURCE-ENRICHMENT-2026-W1-1.0.0",
  nonempty: data.length >= 20,
  seven_teams: new Set(data.map((x) => x.team)).size === 7,
  all_fact: data.every((x) => x.classification === "FACT"),
  all_official_club: data.every((x) => x.sourceType === "OFFICIAL_CLUB"),
  all_confidence_one: data.every((x) => x.confidence === 1),
  all_sources: data.every((x) => x.sourceId && x.sourceUri && x.sourceLabel),
  all_verified: data.every((x) => x.verifiedAt === "2026-09-05T00:00:00Z"),
  sf_lynch_pfo: has("SF", "PRESIDENT_FOOTBALL_OPERATIONS", "John Lynch"),
  sf_gillen_agm: has("SF", "ASSISTANT_GENERAL_MANAGER", "RJ Gillen"),
  tb_greenberg_agm: has("TB", "ASSISTANT_GENERAL_MANAGER", "Mike Greenberg"),
  tb_mccartney_agm: has("TB", "ASSISTANT_GENERAL_MANAGER", "Rob McCartney"),
  tb_college_scouting: has("TB", "COLLEGE_SCOUTING_EXECUTIVE", "Tony Hardie"),
  kc_shea_agm: has("KC", "ASSISTANT_GENERAL_MANAGER", "Chris Shea"),
  kc_bradway_agm: has("KC", "ASSISTANT_GENERAL_MANAGER", "Mike Bradway"),
  dal_mcclay_personnel: has("DAL", "PLAYER_PERSONNEL_EXECUTIVE", "Will McClay"),
  dal_pro_scouting: has("DAL", "PRO_SCOUTING_EXECUTIVE", "Alex Loomis"),
  dal_college_scouting: has("DAL", "COLLEGE_SCOUTING_EXECUTIVE", "Mitch LaPoint"),
  lac_alexander_agm: has("LAC", "ASSISTANT_GENERAL_MANAGER", "Chad Alexander"),
  mia_shore_evpfb: has("MIA", "EXECUTIVE_VP_FOOTBALL_OPERATIONS", "Brandon Shore"),
  mia_smith_agm: has("MIA", "ASSISTANT_GENERAL_MANAGER", "Kyle Smith"),
  mia_pro_scouting: has("MIA", "PRO_SCOUTING_EXECUTIVE", "Venzell Boulware"),
  mia_college_scouting: has("MIA", "COLLEGE_SCOUTING_EXECUTIVE", "Grant Wallace"),
  atl_ryan_authority: has("ATL", "PRESIDENT_FOOTBALL_OPERATIONS", "Matt Ryan") && team("ATL").find((x) => x.displayName === "Matt Ryan").authorityScopes.includes("COACHING"),
  atl_cunningham_reports_to_pfo: has("ATL", "GENERAL_MANAGER", "Ian Cunningham") && team("ATL").find((x) => x.displayName === "Ian Cunningham").reportsToRole === "PRESIDENT_FOOTBALL_OPERATIONS",
  no_scoring: data.every((x) => !("score" in x) && !("strength" in x) && !("winProbability" in x)),
  frozen_array: Object.isFrozen(data),
  frozen_entries: data.every(Object.isFrozen),
};

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Organizational Primary Source Enrichment 2026 — Wave 1",
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE1_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
