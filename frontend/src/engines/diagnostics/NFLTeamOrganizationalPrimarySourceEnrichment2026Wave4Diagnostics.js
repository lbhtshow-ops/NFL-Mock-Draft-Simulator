import {
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4,
  NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4_VERSION,
  getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave4,
} from "../../data/footballIntelligence/nfl/teamOrganization/2026/NFLTeamOrganizationalPrimarySourceEnrichment2026Wave4.js";

const data = NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4;
const team = (key) => getNFLTeamOrganizationalPrimarySourceEnrichment2026Wave4(key);
const has = (key, role, name) => team(key).some((x) => x.role === role && x.displayName === name);
const checks = {
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4_VERSION === "FIE-NFL-TEAM-ORGANIZATIONAL-PRIMARY-SOURCE-ENRICHMENT-2026-W4-1.0.0",
  nonempty: data.length >= 33,
  six_teams: new Set(data.map((x) => x.team)).size === 6,
  expected_teams: ["CHI","DET","GB","MIN","CAR","NO"].every((x) => team(x).length > 0),
  all_fact: data.every((x) => x.classification === "FACT"),
  all_official_club: data.every((x) => x.sourceType === "OFFICIAL_CLUB"),
  all_confidence_one: data.every((x) => x.confidence === 1),
  all_sources: data.every((x) => x.sourceId && x.sourceUri && x.sourceLabel),
  all_verified: data.every((x) => x.verifiedAt === "2026-09-05T00:00:00Z"),
  chi_king_agm: has("CHI", "ASSISTANT_GENERAL_MANAGER", "Jeff King"),
  chi_college: has("CHI", "COLLEGE_SCOUTING_EXECUTIVE", "Francis Saint Paul"),
  chi_pro: has("CHI", "PRO_SCOUTING_EXECUTIVE", "D.J. Hord"),
  chi_personnel: has("CHI", "PLAYER_PERSONNEL_EXECUTIVE", "Trey Koziol"),
  det_agnew_agm: has("DET", "ASSISTANT_GENERAL_MANAGER", "Ray Agnew"),
  det_joseph_personnel: has("DET", "PLAYER_PERSONNEL_EXECUTIVE", "Dwayne Joseph"),
  det_college: has("DET", "COLLEGE_SCOUTING_EXECUTIVE", "Brian Hudspeth"),
  det_pro: has("DET", "PRO_SCOUTING_EXECUTIVE", "Joe Kelleher"),
  det_advisors: has("DET", "OTHER_FOOTBALL_DECISION_MAKER", "John Dorsey") && has("DET", "OTHER_FOOTBALL_DECISION_MAKER", "Chris Grier"),
  gb_no_fabricated_agm: team("GB").every((x) => x.role !== "ASSISTANT_GENERAL_MANAGER"),
  gb_hendrickson_personnel: has("GB", "PLAYER_PERSONNEL_EXECUTIVE", "Milt Hendrickson"),
  gb_college: has("GB", "COLLEGE_SCOUTING_EXECUTIVE", "Patrick Moore"),
  gb_pro: has("GB", "PRO_SCOUTING_EXECUTIVE", "Lee Gissendaner"),
  min_two_agms: has("MIN", "ASSISTANT_GENERAL_MANAGER", "Andrew Healy") && has("MIN", "ASSISTANT_GENERAL_MANAGER", "Trent Kirchner"),
  min_personnel: has("MIN", "PLAYER_PERSONNEL_EXECUTIVE", "Ryan Monnens"),
  min_college: has("MIN", "COLLEGE_SCOUTING_EXECUTIVE", "Mike Sholiton"),
  min_pro: has("MIN", "PRO_SCOUTING_EXECUTIVE", "Sam DeLuca"),
  min_brzezinski_evpfb: has("MIN", "EXECUTIVE_VP_FOOTBALL_OPERATIONS", "Rob Brzezinski"),
  car_morgan_pfo: has("CAR", "PRESIDENT_FOOTBALL_OPERATIONS", "Dan Morgan"),
  car_tilis_evpfb: has("CAR", "EXECUTIVE_VP_FOOTBALL_OPERATIONS", "Brandt Tilis"),
  car_no_fabricated_agm: team("CAR").every((x) => x.role !== "ASSISTANT_GENERAL_MANAGER"),
  car_personnel: has("CAR", "PLAYER_PERSONNEL_EXECUTIVE", "Jared Kirksey"),
  car_pro: has("CAR", "PRO_SCOUTING_EXECUTIVE", "Lee McNeill"),
  car_college: has("CAR", "COLLEGE_SCOUTING_EXECUTIVE", "David Whittington"),
  no_two_agms: has("NO", "ASSISTANT_GENERAL_MANAGER", "Khai Harley") && has("NO", "ASSISTANT_GENERAL_MANAGER", "Jeff Ireland"),
  no_college: has("NO", "COLLEGE_SCOUTING_EXECUTIVE", "Jeff Ireland"),
  no_pro: has("NO", "PRO_SCOUTING_EXECUTIVE", "Michael Parenton"),
  no_advisors: has("NO", "OTHER_FOOTBALL_DECISION_MAKER", "Randy Mueller") && has("NO", "OTHER_FOOTBALL_DECISION_MAKER", "Thomas Dimitroff"),
  no_scoring: data.every((x) => !("score" in x) && !("strength" in x) && !("winProbability" in x) && !("draftAdjustment" in x)),
  frozen_array: Object.isFrozen(data),
  frozen_entries: data.every(Object.isFrozen),
};

const failures = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
const result = {
  suite: "NFL Team Organizational Primary Source Enrichment 2026 — Wave 4",
  version: NFL_TEAM_ORGANIZATIONAL_PRIMARY_SOURCE_ENRICHMENT_2026_WAVE4_VERSION,
  status: failures.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  checks,
  failures,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
export default result;
