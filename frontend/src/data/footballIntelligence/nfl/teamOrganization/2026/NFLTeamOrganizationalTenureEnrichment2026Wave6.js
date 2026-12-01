// P28 Package B — exact leadership-tenure facts from official club sources.
// These observations establish role dates and authority only. They do not assert intent or tendencies.

const VERIFIED_AT = "2026-11-27T00:00:00Z";

const tenureFact = ({ team, role, displayName, title, effectiveFrom, effectiveTo = null, sourceId, sourceLabel, sourceUri, notes }) => Object.freeze({
  team,
  domain: "FOOTBALL_OPERATIONS",
  role,
  displayName,
  title,
  entityType: "PERSON",
  classification: "FACT",
  authorityScopes: Object.freeze(["FOOTBALL_OPERATIONS", "PERSONNEL", "DRAFT", "ROSTER"]),
  reportsToRole: null,
  sourceId,
  sourceType: "OFFICIAL_CLUB",
  sourceLabel,
  sourceUri,
  observedAt: VERIFIED_AT,
  verifiedAt: VERIFIED_AT,
  effectiveFrom,
  effectiveTo,
  confidence: 1,
  notes,
});

const entries = [
  tenureFact({ team:"BAL", role:"GENERAL_MANAGER", displayName:"Eric DeCosta", title:"Executive Vice President & General Manager", effectiveFrom:"2019-01-30T00:00:00Z", sourceId:"ravens-decosta-introduction-2019-01-30", sourceLabel:"Ravens Eric DeCosta introductory press conference", sourceUri:"https://www.baltimoreravens.com/news/transcript-eric-decosta-press-conference-transcript", notes:"Official introductory press conference establishes DeCosta taking over as GM and leading the franchise. The date is an authority boundary, not an inference of personal trade intent." }),
  tenureFact({ team:"BUF", role:"PRESIDENT_FOOTBALL_OPERATIONS", displayName:"Brandon Beane", title:"President of Football Operations & General Manager", effectiveFrom:"2017-05-09T00:00:00Z", sourceId:"bills-beane-gm-2017-05-09", sourceLabel:"Bills Brandon Beane official biography", sourceUri:"https://www.buffalobills.com/team/front-office-roster/brandon-beane", notes:"Official biography establishes Beane's GM appointment on 2017-05-09 and roster-building authority; President of Football Operations was added in 2026." }),
  tenureFact({ team:"GB", role:"GENERAL_MANAGER", displayName:"Brian Gutekunst", title:"General Manager", effectiveFrom:"2018-01-08T00:00:00Z", sourceId:"packers-gutekunst-gm-2018-01-08", sourceLabel:"Packers name Brian Gutekunst general manager", sourceUri:"https://www.packers.com/news/packers-name-brian-gutekunst-gm-promote-russ-ball-20217396", notes:"Official announcement grants complete control over roster decisions, including the draft and free agency, effective 2018-01-08." }),
  tenureFact({ team:"IND", role:"GENERAL_MANAGER", displayName:"Chris Ballard", title:"General Manager", effectiveFrom:"2017-01-29T00:00:00Z", effectiveTo:"2026-10-19T00:00:00Z", sourceId:"colts-ballard-tenure-2017-2026", sourceLabel:"Colts Ballard hire and relief announcements", sourceUri:"https://www.colts.com/news/colts-relieve-general-manager-chris-ballard-of-his-duties", notes:"Official club records bound Ballard's completed tenure. Because he was relieved on 2026-10-19, it must not influence the current Indianapolis regime." }),
  tenureFact({ team:"KC", role:"GENERAL_MANAGER", displayName:"Brett Veach", title:"General Manager", effectiveFrom:"2017-07-10T00:00:00Z", sourceId:"chiefs-veach-gm-2017-07-10", sourceLabel:"Chiefs Brett Veach official biography", sourceUri:"https://www.chiefs.com/team/front-office-roster/brett-veach-1", notes:"Official biography establishes the appointment and direct responsibility for player personnel matters." }),
  tenureFact({ team:"NO", role:"GENERAL_MANAGER", displayName:"Mickey Loomis", title:"Executive Vice President/General Manager", effectiveFrom:"2002-05-13T00:00:00Z", sourceId:"saints-loomis-gm-2002-05-13", sourceLabel:"Saints history: Mickey Loomis promoted to GM", sourceUri:"https://www.neworleanssaints.com/news/this-day-in-new-orleans-saints-history-may-13-17104868", notes:"Official team history establishes the promotion date; the club biography documents authority over football operations, personnel and scouting." }),
  tenureFact({ team:"SF", role:"PRESIDENT_FOOTBALL_OPERATIONS", displayName:"John Lynch", title:"President of Football Operations/General Manager", effectiveFrom:"2017-01-30T00:00:00Z", sourceId:"49ers-lynch-gm-2017-01-30", sourceLabel:"49ers name John Lynch general manager", sourceUri:"https://www.49ers.com/news/john-lynch-named-general-manager-of-the-san-francisco-49ers-18518522", notes:"Official announcement establishes Lynch's GM authority. His President of Football Operations title was added later without interrupting personnel authority." }),
  tenureFact({ team:"TB", role:"GENERAL_MANAGER", displayName:"Jason Licht", title:"General Manager", effectiveFrom:"2014-01-21T00:00:00Z", sourceId:"buccaneers-licht-gm-2014-01-21", sourceLabel:"Buccaneers Jason Licht official biography", sourceUri:"https://www.buccaneers.com/team/front-office-roster/jason-licht", notes:"Official biography establishes Licht's appointment and continuing role as franchise general manager." }),
  tenureFact({
    team: "PHI", role: "GENERAL_MANAGER", displayName: "Howie Roseman", title: "Executive Vice President/General Manager",
    effectiveFrom: "2019-06-13T00:00:00Z", sourceId: "eagles-roseman-gm-title-2019-06-13",
    sourceLabel: "Eagles announce scouting and football operations title changes",
    sourceUri: "https://www.philadelphiaeagles.com/news/eagles-announce-changes-to-scouting-and-football-operations-departments",
    notes: "Official club announcement establishes the current GM title on 2019-06-13. The club biography separately documents personnel/scouting and football-operations authority; this boundary does not attribute personal intent.",
  }),
  tenureFact({
    team: "SEA", role: "PRESIDENT_FOOTBALL_OPERATIONS", displayName: "John Schneider", title: "President of Football Operations/General Manager",
    effectiveFrom: "2010-01-19T00:00:00Z", sourceId: "seahawks-schneider-gm-2010-01-19",
    sourceLabel: "Seahawks John Schneider official biography",
    sourceUri: "https://www.seahawks.com/team/front-office-roster/john-schneider",
    notes: "Official club biography states Schneider joined as general manager on 2010-01-19 and manages the roster and draft process. President of Football Operations was added in January 2024; this observation uses the continuous GM personnel-authority boundary.",
  }),
  tenureFact({
    team: "LAR", role: "GENERAL_MANAGER", displayName: "Les Snead", title: "General Manager",
    effectiveFrom: "2012-02-14T00:00:00Z", sourceId: "rams-snead-gm-2012-02-14",
    sourceLabel: "Rams Les Snead official biography and franchise retrospective",
    sourceUri: "https://www.therams.com/team/front-office-roster/les-snead",
    notes: "Official club biography states Snead was hired in February 2012 and directs personnel decisions; the official franchise retrospective identifies the 2012-02-14 introduction. Activity during tenure is not proof of individual intent.",
  }),
];

export const NFL_TEAM_ORGANIZATIONAL_TENURE_ENRICHMENT_2026_WAVE6_VERSION = "FIE-NFL-TEAM-ORGANIZATIONAL-TENURE-ENRICHMENT-2026-W6-1.0.0";
export const NFL_TEAM_ORGANIZATIONAL_TENURE_ENRICHMENT_2026_WAVE6 = Object.freeze(entries);
export const listNFLTeamOrganizationalTenureEnrichment2026Wave6 = () => NFL_TEAM_ORGANIZATIONAL_TENURE_ENRICHMENT_2026_WAVE6;
export default NFL_TEAM_ORGANIZATIONAL_TENURE_ENRICHMENT_2026_WAVE6;
