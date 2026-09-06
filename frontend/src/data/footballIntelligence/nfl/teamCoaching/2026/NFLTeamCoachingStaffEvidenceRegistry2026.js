import { NFL_TEAM_COACHING_STAFF_ROLES as R } from "../../../../../engines/teamIntelligence/context/NFLTeamCoachingSchemeEvidenceContract.js";

export const NFL_TEAM_COACHING_STAFF_EVIDENCE_REGISTRY_2026_VERSION =
  "FIE-NFL-TEAM-COACHING-STAFF-EVIDENCE-REGISTRY-2026-1.0.0";

const VERIFIED_AT = "2026-09-06";
const EFFECTIVE_FROM = "2026-01-01";

const staff = (displayName, title, role) =>
  Object.freeze({ displayName, title, role });

const TEAM_DATA = Object.freeze({
  ARI: Object.freeze({
    sourceId: "ARI_OFFICIAL_COACHING_STAFF_2026",
    sourceLabel: "Arizona Cardinals Coaching Staff",
    sourceUri: "https://www.azcardinals.com/team/coaches-roster/",
    staff: Object.freeze([
    staff("Mike LaFleur", "Head Coach", R.HEAD_COACH),
    staff("Nathaniel Hackett", "Offensive Coordinator", R.OFFENSIVE_COORDINATOR),
    staff("Nick Rallis", "Defensive Coordinator", R.DEFENSIVE_COORDINATOR),
    staff("Michael Ghobrial", "Special Teams Coordinator", R.SPECIAL_TEAMS_COORDINATOR),
    staff("Chris Cook", "Assistant Offensive Line", R.OTHER_COACHING_STAFF),
    staff("Brett Ekkens", "Offensive Quality Control", R.QUALITY_CONTROL),
    staff("Justin Frye", "Offensive Line", R.OFFENSIVE_LINE_COACH),
    staff("Wendy Laurent", "Bill Bidwill Fellowship", R.OTHER_COACHING_STAFF),
    staff("Matt Merritt", "Running Backs", R.RUNNING_BACKS_COACH),
    staff("Jake Moreland", "Tight Ends", R.TIGHT_ENDS_COACH),
    staff("Matt Schaub", "Quarterbacks", R.QUARTERBACKS_COACH),
    staff("Connor Senger", "Pass Game Specialist", R.SPECIALIST),
    staff("Tony Sorrentino", "Wide Receivers", R.WIDE_RECEIVERS_COACH),
    staff("Teryl Austin", "Senior Defensive Assistant", R.SENIOR_ASSISTANT),
    staff("Zac Etheridge", "Cornerbacks", R.DEFENSIVE_BACKS_COACH),
    staff("Matt Feeney", "Outside Linebackers", R.OUTSIDE_LINEBACKERS_COACH),
    staff("Cristian Garcia", "Defensive Backs", R.DEFENSIVE_BACKS_COACH),
    staff("Brent Jackson", "Defensive Quality Control", R.QUALITY_CONTROL),
    staff("Pete Kwiatkowski", "Defensive Line", R.DEFENSIVE_LINE_COACH),
    staff("Alec Osborne", "Defensive Quality Control Coach", R.QUALITY_CONTROL),
    staff("Rod Wilson", "Inside Linebackers", R.INSIDE_LINEBACKERS_COACH),
    staff("Sam Sewell", "Assistant Special Teams", R.ASSISTANT_SPECIAL_TEAMS_COORDINATOR),
    staff("Kenny Bell", "Director, Football Strategy", R.OTHER_COACHING_STAFF),
    staff("Jay Razzano", "Assistant To The Head Coach", R.OTHER_COACHING_STAFF),
    ]),
  }),
  ATL: Object.freeze({
    sourceId: "ATL_OFFICIAL_COACHING_STAFF_2026",
    sourceLabel: "Atlanta Falcons 2026 Coaching Staff",
    sourceUri: "https://www.atlantafalcons.com/news/atlanta-falcons-2026-coaching-staff",
    staff: Object.freeze([
    staff("Kevin Stefanski", "Head Coach", R.HEAD_COACH),
    staff("Tommy Rees", "Offensive Coordinator", R.OFFENSIVE_COORDINATOR),
    staff("Jeff Ulbrich", "Defensive Coordinator", R.DEFENSIVE_COORDINATOR),
    staff("Craig Aukerman", "Special Teams Coordinator", R.SPECIAL_TEAMS_COORDINATOR),
    staff("Michael Bearden", "Ollie Wilson Coaching Fellow/Offensive Assistant", R.OFFENSIVE_ASSISTANT),
    staff("Chase Blackburn", "Assistant Special Teams", R.ASSISTANT_SPECIAL_TEAMS_COORDINATOR),
    staff("Bill Callahan", "Offensive Line", R.OFFENSIVE_LINE_COACH),
    staff("Tanner Engstrand", "Passing Game Coordinator", R.PASSING_GAME_COORDINATOR),
    staff("Justin Hood", "Secondary", R.SECONDARY_COACH),
    staff("Dave Huxtable", "Senior Defensive Assistant", R.SENIOR_ASSISTANT),
    staff("Matt Jones", "Assistant Offensive Line", R.OTHER_COACHING_STAFF),
    staff("Nick Jones", "Assistant Offensive Line", R.OTHER_COACHING_STAFF),
    staff("Kevin Koger", "Tight Ends", R.TIGHT_ENDS_COACH),
    staff("Troy Kruchten", "Defensive Quality Control", R.QUALITY_CONTROL),
    staff("Ricky Manning", "Assistant Defensive Backs/Nickels", R.DEFENSIVE_BACKS_COACH),
    staff("Nate Ollie", "Defensive Line", R.DEFENSIVE_LINE_COACH),
    staff("Michael Pitre", "Running Backs", R.RUNNING_BACKS_COACH),
    staff("Robert Prince", "Wide Receivers", R.WIDE_RECEIVERS_COACH),
    staff("Jordan Reid", "Assistant Quarterbacks", R.QUARTERBACKS_COACH),
    staff("Barrett Ruud", "Linebackers", R.LINEBACKERS_COACH),
    staff("John Timu", "Outside Linebackers", R.OUTSIDE_LINEBACKERS_COACH),
    staff("Patrick Toney", "Defensive Passing Game Coordinator", R.DEFENSIVE_PASSING_GAME_COORDINATOR),
    staff("Alex Van Pelt", "Quarterbacks", R.QUARTERBACKS_COACH),
    ]),
  }),
  BAL: Object.freeze({
    sourceId: "BAL_OFFICIAL_COACHING_STAFF_2026",
    sourceLabel: "Baltimore Ravens 2026 Coaching Staff",
    sourceUri: "https://www.baltimoreravens.com/team/coaches-roster/index-app",
    staff: Object.freeze([
    staff("Jesse Minter", "Head Coach", R.HEAD_COACH),
    staff("Declan Doyle", "Offensive Coordinator", R.OFFENSIVE_COORDINATOR),
    staff("Anthony Weaver", "Defensive Coordinator", R.DEFENSIVE_COORDINATOR),
    staff("Anthony Levine Sr.", "Special Teams Coordinator", R.SPECIAL_TEAMS_COORDINATOR),
    staff("Harland Bower", "Outside Linebackers Coach", R.OUTSIDE_LINEBACKERS_COACH),
    staff("Marcus Brady", "Pass Game Coordinator", R.PASSING_GAME_COORDINATOR),
    staff("Randy Brown", "Senior Special Teams Coach", R.SENIOR_ASSISTANT),
    staff("Kenan Clarke", "Baltimore Ravens Coaching Fellowship", R.OTHER_COACHING_STAFF),
    staff("Keary Colbert", "Wide Receivers Coach", R.WIDE_RECEIVERS_COACH),
    staff("Ben Davis", "Coaching Research Engineer", R.OTHER_COACHING_STAFF),
    staff("Christina DeRuyter", "Chief of Staff to the Head Coach", R.OTHER_COACHING_STAFF),
    staff("Eliana DeTata", "Baltimore Ravens Coaching Fellowship", R.OTHER_COACHING_STAFF),
    staff("Lou Esposito", "Defensive Line Coach", R.DEFENSIVE_LINE_COACH),
    staff("Eddie Faulkner", "Running Backs Coach", R.RUNNING_BACKS_COACH),
    staff("Shawn Flaherty", "Assistant Offensive Line Coach", R.OTHER_COACHING_STAFF),
    staff("Charlie Gelman", "Game Management Coordinator/Defensive Assistant", R.GAME_MANAGEMENT),
    staff("Prentice Gill", "Asst. Wide Receivers Coach", R.WIDE_RECEIVERS_COACH),
    staff("Zack Grossi", "Tight Ends Coach", R.TIGHT_ENDS_COACH),
    staff("Travis Hawkins", "Baltimore Ravens Coaching Fellow", R.OTHER_COACHING_STAFF),
    staff("Ben Kotwica", "Senior Asst. Special Teams Coach", R.SENIOR_ASSISTANT),
    staff("Patrick Kramer", "Offensive Quality Control Coach", R.QUALITY_CONTROL),
    staff("Dwayne Ledford", "Run Game Coordinator/Offensive Line Coach", R.RUN_GAME_COORDINATOR),
    staff("Joe Lombardi", "Senior Offensive Assistant Coach", R.SENIOR_ASSISTANT),
    staff("Mike Mickens", "Pass Game Coordinator/Secondary", R.DEFENSIVE_PASSING_GAME_COORDINATOR),
    staff("Rick Minter", "Football Analyst", R.OTHER_COACHING_STAFF),
    staff("Matt O'Donnell", "Defensive Assistant", R.DEFENSIVE_ASSISTANT),
    staff("Alex Officer", "Baltimore Ravens Coaching Fellow", R.OTHER_COACHING_STAFF),
    staff("Andrew Rogan", "Defensive Quality Control Coach", R.QUALITY_CONTROL),
    staff("Tyler Santucci", "Inside Linebackers Coach", R.INSIDE_LINEBACKERS_COACH),
    staff("Miles Taylor", "Assistant Defensive Backs Coach", R.DEFENSIVE_BACKS_COACH),
    staff("Opetaia Tuiava", "Baltimore Ravens Coaching Fellow", R.OTHER_COACHING_STAFF),
    staff("PJ Volker", "Safeties Coach", R.SECONDARY_COACH),
    staff("Israel Woolfork", "Quarterbacks Coach", R.QUARTERBACKS_COACH),
    ]),
  }),
  BUF: Object.freeze({
    sourceId: "BUF_OFFICIAL_COACHING_STAFF_2026",
    sourceLabel: "Buffalo Bills Coaching Staff",
    sourceUri: "https://www.buffalobills.com/team/coaches-roster/",
    staff: Object.freeze([
    staff("Joe Brady", "Head Coach", R.HEAD_COACH),
    staff("Pete Carmichael", "Offensive Coordinator", R.OFFENSIVE_COORDINATOR),
    staff("Jim Leonhard", "Defensive Coordinator", R.DEFENSIVE_COORDINATOR),
    staff("Jeff Rodgers", "Special Teams Coordinator", R.SPECIAL_TEAMS_COORDINATOR),
    staff("Bobby April III", "Outside Linebackers", R.OUTSIDE_LINEBACKERS_COACH),
    staff("Rob Boras", "Run Game Coordinator/Tight Ends", R.RUN_GAME_COORDINATOR),
    staff("Joe Danna", "Secondary", R.SECONDARY_COACH),
    staff("John Egorugwu", "Inside Linebackers", R.INSIDE_LINEBACKERS_COACH),
    staff("John Fox", "Senior Assistant", R.SENIOR_ASSISTANT),
    staff("Austin Gund", "Assistant Offensive Line", R.OTHER_COACHING_STAFF),
    staff("Bo Hardegree", "Quarterbacks", R.QUARTERBACKS_COACH),
    staff("Terrance Jamison", "Defensive Line", R.DEFENSIVE_LINE_COACH),
    staff("Marc Lubick", "Pass Game Specialist/Game Management", R.SPECIALIST),
    staff("DJ Mangas", "Pass Game Specialist", R.SPECIALIST),
    staff("Trace McSorley", "Offensive Assistant", R.OFFENSIVE_ASSISTANT),
    staff("Pat Meyer", "Offensive Line", R.OFFENSIVE_LINE_COACH),
    staff("Conor Raad", "Defensive Assistant", R.DEFENSIVE_ASSISTANT),
    staff("Jason Rebrovich", "Senior Defensive Assistant", R.SENIOR_ASSISTANT),
    staff("Craig Robertson", "Defensive Quality Control", R.QUALITY_CONTROL),
    staff("Kyle Shurmur", "Assistant Quarterbacks", R.QUARTERBACKS_COACH),
    staff("Kelly Skipper", "Running Backs", R.RUNNING_BACKS_COACH),
    staff("Drew Terrell", "Wide Receivers", R.WIDE_RECEIVERS_COACH),
    staff("Jay Valai", "Cornerbacks", R.DEFENSIVE_BACKS_COACH),
    staff("Alvin Vaughn", "Defensive Assistant", R.DEFENSIVE_ASSISTANT),
    staff("Turner West", "Assistant Special Teams", R.ASSISTANT_SPECIAL_TEAMS_COORDINATOR),
    staff("Milli Wilson", "Offensive Assistant/Offensive Fellowship Coach", R.OFFENSIVE_ASSISTANT),
    ]),
  }),
  CAR: Object.freeze({
    sourceId: "CAR_OFFICIAL_COACHING_STAFF_2026",
    sourceLabel: "Carolina Panthers Coaching Staff",
    sourceUri: "https://www.panthers.com/team/coaches-roster/",
    staff: Object.freeze([
    staff("Dave Canales", "Head Coach", R.HEAD_COACH),
    staff("Brad Idzik", "Offensive Coordinator", R.OFFENSIVE_COORDINATOR),
    staff("Ejiro Evero", "Defensive Coordinator", R.DEFENSIVE_COORDINATOR),
    staff("Tracy Smith", "Special Teams Coordinator", R.SPECIAL_TEAMS_COORDINATOR),
    staff("Harold Goodwin", "Assistant Head Coach/Run Game Coordinator", R.ASSISTANT_HEAD_COACH),
    staff("Darrell Bevell", "Associate Head Coach & Offensive Specialist", R.ASSISTANT_HEAD_COACH),
    staff("Joe Gilbert", "Offensive Line", R.OFFENSIVE_LINE_COACH),
    staff("Will Harriger", "Quarterbacks", R.QUARTERBACKS_COACH),
    staff("Mike Bercovici", "Offensive Passing Game Coordinator", R.OFFENSIVE_PASSING_GAME_COORDINATOR),
    staff("Pat McPherson", "Tight Ends", R.TIGHT_ENDS_COACH),
    staff("Rob Moore", "Wide Receivers", R.WIDE_RECEIVERS_COACH),
    staff("Bernie Parmalee", "Running Backs", R.RUNNING_BACKS_COACH),
    staff("Peter Hansen", "Assistant Defensive Coordinator/Linebackers", R.ASSISTANT_DEFENSIVE_COORDINATOR),
    staff("Jonathan Cooley", "Defensive Passing Game Coordinator", R.DEFENSIVE_PASSING_GAME_COORDINATOR),
    staff("AC Carter", "Outside Linebackers Coach & Run Game Specialist", R.OUTSIDE_LINEBACKERS_COACH),
    staff("Renaldo Hill", "Secondary", R.SECONDARY_COACH),
    staff("Todd Wash", "Defensive Line", R.DEFENSIVE_LINE_COACH),
    staff("Mayur Chaudhari", "Assistant linebackers", R.LINEBACKERS_COACH),
    staff("Daren Bates", "Assistant - Special Teams/Inside Linebackers", R.ASSISTANT_SPECIAL_TEAMS_COORDINATOR),
    staff("Jessica Beckenstein", "Head Coach Assistant & Coaching Operations Manager", R.OTHER_COACHING_STAFF),
    staff("Scott Cooper", "Director of Coaching Development and Culture", R.OTHER_COACHING_STAFF),
    staff("George Li", "Game Management Coordinator", R.GAME_MANAGEMENT),
    staff("Carl Smith", "Senior Offensive Consultant", R.SENIOR_ASSISTANT),
    staff("Keyshawn Colmon", "Offensive Assistant", R.OFFENSIVE_ASSISTANT),
    staff("Kevin Peterson", "Defensive Assistant", R.DEFENSIVE_ASSISTANT),
    staff("Ilir Emini", "Defensive assistant", R.DEFENSIVE_ASSISTANT),
    staff("Dean Petzing", "Offensive assistant", R.OFFENSIVE_ASSISTANT),
    staff("Dwayne Stukes", "Special Teams & Defensive Assistant", R.SPECIAL_TEAMS_ASSISTANT),
    ]),
  }),
  CHI: Object.freeze({
    sourceId: "CHI_OFFICIAL_COACHING_STAFF_2026",
    sourceLabel: "Chicago Bears Coaching Staff",
    sourceUri: "https://www.chicagobears.com/team/coaches/",
    staff: Object.freeze([
    staff("Ben Johnson", "Head Coach", R.HEAD_COACH),
    staff("Press Taylor", "Offensive Coordinator", R.OFFENSIVE_COORDINATOR),
    staff("Dennis Allen", "Defensive Coordinator", R.DEFENSIVE_COORDINATOR),
    staff("Richard Hightower", "Special Teams Coordinator", R.SPECIAL_TEAMS_COORDINATOR),
    staff("Antwaan Randle El", "Wide Receivers / Assistant Head Coach", R.ASSISTANT_HEAD_COACH),
    staff("Matt Aponte", "Offensive Quality Control", R.QUALITY_CONTROL),
    staff("J.T. Barrett", "Quarterbacks", R.QUARTERBACKS_COACH),
    staff("Anthony Blevins", "Assistant Special Teams", R.ASSISTANT_SPECIAL_TEAMS_COORDINATOR),
    staff("Zach Cable", "Defensive Quality Control", R.QUALITY_CONTROL),
    staff("Kyle DeVan", "Assistant Offensive Line", R.OTHER_COACHING_STAFF),
    staff("Jim Dray", "Tight Ends", R.TIGHT_ENDS_COACH),
    staff("Isaiah Ford", "Offensive Quality Control", R.QUALITY_CONTROL),
    staff("Jeremy Garrett", "Defensive Line", R.DEFENSIVE_LINE_COACH),
    staff("Matt Giordano", "Assistant Defensive Backs / Safeties", R.SECONDARY_COACH),
    staff("Al Harris", "Defensive Backs / Passing Game Coordinator", R.DEFENSIVE_PASSING_GAME_COORDINATOR),
    staff("Bill Johnson", "Senior Defensive Assistant", R.SENIOR_ASSISTANT),
    staff("Kevin Koch", "Assistant Linebackers", R.LINEBACKERS_COACH),
    staff("Will Lawing", "Offensive Analyst", R.OTHER_COACHING_STAFF),
    staff("Cannon Matthews", "Defensive Assistant / Nickels", R.DEFENSIVE_ASSISTANT),
    staff("Kenny Norton III", "Defensive Quality Control", R.QUALITY_CONTROL),
    staff("Robbie Picazo", "Offensive Assistant - quarterbacks and tight ends", R.OFFENSIVE_ASSISTANT),
    staff("Dan Roushar", "Offensive Line", R.OFFENSIVE_LINE_COACH),
    staff("Richard Smith", "Linebackers", R.LINEBACKERS_COACH),
    staff("Eric Studesville", "Running Backs", R.RUNNING_BACKS_COACH),
    ]),
  }),
  CIN: Object.freeze({
    sourceId: "CIN_OFFICIAL_COACHING_STAFF_2026",
    sourceLabel: "Cincinnati Bengals 2026 Coaching Staff",
    sourceUri: "https://www.bengals.com/team/coaches-roster/",
    staff: Object.freeze([
    staff("Zac Taylor", "Head Coach", R.HEAD_COACH),
    staff("Dan Pitcher", "Offensive Coordinator", R.OFFENSIVE_COORDINATOR),
    staff("Al Golden", "Defensive Coordinator", R.DEFENSIVE_COORDINATOR),
    staff("Darrin Simmons", "Assistant Head Coach/Special Teams Coordinator", R.SPECIAL_TEAMS_COORDINATOR),
    staff("James Casey", "Tight Ends/Run Game Coordinator", R.RUN_GAME_COORDINATOR),
    staff("Justin Hill", "Running Backs", R.RUNNING_BACKS_COACH),
    staff("Davis Koetter", "Assistant Wide Receivers", R.WIDE_RECEIVERS_COACH),
    staff("Brad Kragthorpe", "Quarterbacks", R.QUARTERBACKS_COACH),
    staff("Michael McCarthy", "Assistant Offensive Line", R.OTHER_COACHING_STAFF),
    staff("Scott Peters", "Offensive Line", R.OFFENSIVE_LINE_COACH),
    staff("Justin Rascati", "Pass Game Coordinator", R.PASSING_GAME_COORDINATOR),
    staff("Jordan Salkin", "Assistant Quarterbacks", R.QUARTERBACKS_COACH),
    staff("Troy Walters", "Wide Receivers", R.WIDE_RECEIVERS_COACH),
    staff("Sean Desai", "Senior Defensive Assistant", R.SENIOR_ASSISTANT),
    staff("Mike Hodges", "Linebackers", R.LINEBACKERS_COACH),
    staff("Jerry Montgomery", "Defensive Line/Run Game Coordinator", R.DEFENSIVE_RUN_GAME_COORDINATOR),
    staff("Mike Moon", "Assistant Defensive Line", R.DEFENSIVE_LINE_COACH),
    staff("Charles Burks", "Secondary/Cornerbacks", R.DEFENSIVE_BACKS_COACH),
    staff("Jordan Kovacs", "Secondary/Safeties", R.SECONDARY_COACH),
    staff("Ronnie Regula", "Assistant Linebackers", R.LINEBACKERS_COACH),
    staff("Ben Jacobs", "Assistant Special Teams", R.ASSISTANT_SPECIAL_TEAMS_COORDINATOR),
    staff("Doug Rosfeld", "Chief of Coaching Staff", R.OTHER_COACHING_STAFF),
    ]),
  }),
});

const normalizeTeam = (team) =>
  typeof team === "string" && team.trim() ? team.trim().toUpperCase() : null;

function toObservation(team, source, member) {
  return Object.freeze({
    domain: "COACHING",
    subject: member.role,
    role: member.role,
    value: member.displayName,
    displayName: member.displayName,
    title: member.title,
    classification: "FACT",
    sourceId: source.sourceId,
    sourceType: "OFFICIAL_CLUB",
    sourceLabel: source.sourceLabel,
    sourceUri: source.sourceUri,
    observedAt: VERIFIED_AT,
    verifiedAt: VERIFIED_AT,
    effectiveFrom: EFFECTIVE_FROM,
    confidence: 1,
    notes: `Official 2026 ${team} coaching-staff listing; exact club title preserved.`,
  });
}

export function getNFLTeamCoachingStaffEvidenceInput2026(input = {}) {
  const normalizedInput =
    typeof input === "string" ? { team: input, season: 2026 } : input || {};
  const team = normalizeTeam(normalizedInput.team);
  const season = Number.isInteger(normalizedInput.season) ? normalizedInput.season : 2026;
  const asOf =
    typeof normalizedInput.asOf === "string" && normalizedInput.asOf.trim()
      ? normalizedInput.asOf.trim()
      : VERIFIED_AT;

  const source = season === 2026 && team ? TEAM_DATA[team] : null;
  const observations = source
    ? Object.freeze(source.staff.map((member) => toObservation(team, source, member)))
    : Object.freeze([]);

  return Object.freeze({
    registryVersion: NFL_TEAM_COACHING_STAFF_EVIDENCE_REGISTRY_2026_VERSION,
    team,
    season,
    asOf,
    status: observations.length ? "AVAILABLE" : "UNAVAILABLE",
    observations,
  });
}

export function mergeNFLTeamCoachingStaffEvidence2026(input = {}) {
  const registry = getNFLTeamCoachingStaffEvidenceInput2026(input);
  const supplied = Array.isArray(input?.observations) ? input.observations : [];

  if (registry.season !== 2026 || registry.observations.length === 0) {
    return input;
  }

  return Object.freeze({
    ...input,
    team: registry.team,
    season: registry.season,
    asOf: input?.asOf || registry.asOf,
    observations: Object.freeze([...registry.observations, ...supplied]),
  });
}

export function listNFLTeamCoachingStaffEvidenceTeams2026() {
  return Object.freeze(Object.keys(TEAM_DATA));
}

export default {
  NFL_TEAM_COACHING_STAFF_EVIDENCE_REGISTRY_2026_VERSION,
  getNFLTeamCoachingStaffEvidenceInput2026,
  mergeNFLTeamCoachingStaffEvidence2026,
  listNFLTeamCoachingStaffEvidenceTeams2026,
};
