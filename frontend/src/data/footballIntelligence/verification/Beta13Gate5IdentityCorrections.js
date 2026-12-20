// BETA-13 Gate 5 governed identity corrections (owner-authorized 2026-12-05).
//
// Official-roster school and position corrections applied at the application verification boundary,
// exactly like P27PopulationExpansion: the application reference, the database row and the imported
// source values are preserved (the backend keeps authorizing the stored row; source-reported values stay
// available as provenance); only the effective identity shown and evaluated by the application changes.
// Nothing here grants draft eligibility, canonical FID identity or a ranking.
import { VERIFICATION_AUTHORITY_TYPE } from "./VerificationAuthority.js";

export const BETA13_GATE5_IDENTITY_CORRECTIONS_VERSION = "BETA13-GATE5-IDENTITY-CORRECTIONS-1.0.0";
export const BETA13_GATE5_IDENTITY_CORRECTIONS_VERIFIED_AT = "2026-12-05";

const R = (ref, name, position, program, { type = VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO, publisher, url, correction, schoolHistory = [], note, aliases = [], verifiedAt = BETA13_GATE5_IDENTITY_CORRECTIONS_VERIFIED_AT }) => Object.freeze({
  applicationProspectRef: ref,
  verifiedIdentity: Object.freeze({ displayName: name, position, program }),
  authority: Object.freeze({ type, publisher, url }),
  supportingEvidence: Object.freeze([Object.freeze({ type, publisher, url, note })]),
  correction: Object.freeze(correction),
  schoolHistory: Object.freeze(schoolHistory),
  nameVariants: Object.freeze(aliases),
  verifiedAt,
});

export const BETA13_GATE5_IDENTITY_CORRECTIONS = Object.freeze({
  "app-prospect:2027:montravius-lloyd": R("app-prospect:2027:montravius-lloyd", "Montravius Lloyd", "LB", "Bethune-Cookman", {
    publisher: "Bethune-Cookman Athletics", url: "https://bcuathletics.com/sports/football/roster/montravius-lloyd/11683",
    correction: { field: "position", sourceReportedValue: "RB", verifiedValue: "LB" }, schoolHistory: ["Pittsburgh", "Bethune-Cookman"],
    note: "Official roster lists him as a linebacker (transfer from Pittsburgh); CFBD and ESPN agree.",
  }),
  "app-prospect:2027:tj-metcalf": R("app-prospect:2027:tj-metcalf", "TJ Metcalf", "S", "Tennessee", {
    publisher: "Tennessee Athletics", url: "https://utsports.com/sports/football/roster/tj-metcalf/22771",
    correction: { field: "program", sourceReportedValue: "Michigan", verifiedValue: "Tennessee" }, schoolHistory: ["Arkansas", "Michigan", "Tennessee"],
    note: "Official Tennessee roster; enrolled January 2026.",
  }),
  "app-prospect:2027:jake-garcia": R("app-prospect:2027:jake-garcia", "Jake Garcia", "QB", "Furman", {
    publisher: "Furman Athletics", url: "https://furmanpaladins.com/news/2026/4/28/furman-football-adds-three-graduate-transfers.aspx",
    correction: { field: "program", sourceReportedValue: "Michigan", verifiedValue: "Furman" }, schoolHistory: ["Michigan", "Furman"],
    note: "Official Furman athletics announcement of graduate transfers (2026-04-28). FCS program; no college logo asset exists, so the existing no-logo fallback is used.",
  }),
  "app-prospect:2027:sammy-omosigho": R("app-prospect:2027:sammy-omosigho", "Sammy Omosigho", "LB", "UCLA", {
    publisher: "UCLA Athletics", url: "https://uclabruins.com/sports/football/roster/player/sammy-omosigho",
    correction: { field: "program", sourceReportedValue: "Oklahoma", verifiedValue: "UCLA" }, schoolHistory: ["Oklahoma", "UCLA"],
    note: "Official 2026 UCLA roster: Linebacker, Sr., 'Crandall HS / Oklahoma'; three-year letterwinner at Oklahoma (2023-25).", aliases: ["Samuel Omosigho", "Sammy O"],
  }),
  "app-prospect:2027:semaj-morgan": R("app-prospect:2027:semaj-morgan", "Semaj Morgan", "WR", "UCLA", {
    publisher: "UCLA Athletics", url: "https://uclabruins.com/sports/football/roster/player/semaj-morgan",
    correction: { field: "program", sourceReportedValue: "Michigan", verifiedValue: "UCLA" }, schoolHistory: ["Michigan", "UCLA"],
    note: "Official 2026 UCLA roster: Wide Receiver, Sr., 'West Bloomfield HS / Michigan'; three-year letterwinner at Michigan (2023-25).",
  }),
  "app-prospect:2027:bradyn-joiner": R("app-prospect:2027:bradyn-joiner", "Bradyn Joiner", "C", "Florida State", {
    publisher: "Florida State Athletics", url: "https://seminoles.com/sports/football/roster/bradyn-joiner/8430",
    correction: { field: "program", sourceReportedValue: "Purdue", verifiedValue: "Florida State" }, schoolHistory: ["Auburn", "Purdue", "Florida State"],
    note: "Official 2026 FSU roster prints 'Bradyn Welch-Joiner' (OL, Senior, No. 55; page slug bradyn-joiner); started all 12 games at center for Purdue in 2025. Same person: the existing application reference and display name are kept so no duplicate identity is created; C is kept (generic school OL).",
    aliases: ["Bradyn Welch-Joiner"],
  }),
  "app-prospect:2027:ezra-christensen": R("app-prospect:2027:ezra-christensen", "Ezra Christensen", "DL", "Colorado", {
    publisher: "Colorado Athletics", url: "https://cubuffs.com/sports/football/roster/ezra-christensen/18268",
    correction: { field: "none", sourceReportedValue: null, verifiedValue: null }, schoolHistory: ["Fresno State", "New Mexico State", "Colorado"],
    note: "Kept at Colorado. Reported ineligible to play in 2026 after an NCAA waiver denial (no 2026 college statistics); NFL Draft eligibility is not affected.",
  }),
  // P27-B2 subject (identity resolution report): official evidence binds the issued identity to Oregon.
  "app-prospect:2027:koi-perich": R("app-prospect:2027:koi-perich", "Koi Perich", "DB", "Oregon", {
    publisher: "Oregon Athletics", url: "https://goducks.com/sports/football/roster/koi-perich/18350",
    correction: { field: "program", sourceReportedValue: "Minnesota", verifiedValue: "Oregon" }, schoolHistory: ["Minnesota", "Oregon"],
    note: "Official Oregon roster (P27-B2 RC5 identity evidence: DB, Junior); transferred from Minnesota in January 2026 (ESPN, Star Tribune).",
  }),
  // Weekly prospect refresh, 2026-12-19 (owner-authorized): transfers flagged by the CFBD school check, each confirmed on the new school's official roster.
  "app-prospect:2027:cam-calhoun": R("app-prospect:2027:cam-calhoun", "Cam Calhoun", "CB", "Ohio State", {
    publisher: "Ohio State Athletics", url: "https://ohiostatebuckeyes.com/sports/football/roster/cam-calhoun/13360",
    correction: { field: "program", sourceReportedValue: "Alabama", verifiedValue: "Ohio State" }, schoolHistory: ["Michigan",  "Utah",  "Alabama",  "Ohio State"],
    note: "Official 2026 Ohio State roster: CB, Senior, No. 18, Cincinnati; path Winton Woods / Michigan / Utah / Alabama. CFBD rosters agree (same player id through all four schools).",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:cayden-lee": R("app-prospect:2027:cayden-lee", "Cayden Lee", "WR", "Missouri", {
    publisher: "Missouri Athletics", url: "https://mutigers.com/sports/football/roster/player/cayden-lee",
    correction: { field: "program", sourceReportedValue: "Ole Miss", verifiedValue: "Missouri" }, schoolHistory: ["Ole Miss",  "Missouri"],
    note: "Official 2026 Missouri roster: WR, Senior, No. 19, Kennesaw, Ga.; previous school Ole Miss. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:dante-lovett": R("app-prospect:2027:dante-lovett", "Dante Lovett", "CB", "UCLA", {
    publisher: "UCLA Athletics", url: "https://uclabruins.com/sports/football/roster/player/dante-lovett",
    correction: { field: "program", sourceReportedValue: "Virginia Tech", verifiedValue: "UCLA" }, schoolHistory: ["Virginia Tech",  "UCLA"],
    note: "Official 2026 UCLA roster: DB, Senior, No. 21, Crofton, Md.; DeMatha Catholic / Virginia Tech. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:derrick-davis-jr": R("app-prospect:2027:derrick-davis-jr", "Derrick Davis Jr.", "RB", "Western Carolina", {
    publisher: "Western Carolina Athletics", url: "https://catamountsports.com/sports/football/roster/derrick-davis-jr-/14608",
    correction: { field: "program", sourceReportedValue: "Pittsburgh", verifiedValue: "Western Carolina" }, schoolHistory: ["LSU",  "Pittsburgh",  "Western Carolina"],
    note: "Official 2026 Western Carolina roster, No. 22, fifth year, Pittsburgh, Pa. The bio page still says linebacker, but 2026 camp reports and box scores use him at running back, so RB is kept. CFBD rosters and 2026 statistics agree. FCS program; no college logo asset exists, so the existing no-logo fallback is used.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:emmanuel-karnley": R("app-prospect:2027:emmanuel-karnley", "Emmanuel Karnley", "CB", "Washington", {
    publisher: "Washington Athletics", url: "https://gohuskies.com/sports/football/roster/emmanuel-karnley/17899",
    correction: { field: "program", sourceReportedValue: "Virginia", verifiedValue: "Washington" }, schoolHistory: ["Arizona",  "Virginia",  "Washington"],
    note: "Official 2026 Washington roster: CB, No. 3, Antioch, Calif.; previously Arizona and Virginia. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:jalen-thompson": R("app-prospect:2027:jalen-thompson", "Jalen Thompson", "EDGE", "Arizona State", {
    publisher: "Arizona State Athletics", url: "https://thesundevils.com/sports/football/roster",
    correction: { field: "program", sourceReportedValue: "Michigan State", verifiedValue: "Arizona State" }, schoolHistory: ["Michigan State",  "Arizona State"],
    note: "Official 2026 Arizona State roster: DL, Senior, No. 9, Detroit, Mich.; transfer from Michigan State; 2026 All-Big 12. EDGE is kept. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:jambres-dubar": R("app-prospect:2027:jambres-dubar", "Jambres Dubar", "RB", "Missouri State", {
    publisher: "Missouri State Athletics", url: "https://missouristatebears.com/sports/football/roster/jambres-dubar/9640",
    correction: { field: "program", sourceReportedValue: "Boise State", verifiedValue: "Missouri State" }, schoolHistory: ["Boise State",  "Missouri State"],
    note: "Official 2026 Missouri State roster prints 'Breezy Dubar' (RB, Senior, No. 1; page slug jambres-dubar); previous school Boise State. CFBD 2026 statistics agree. No college logo asset exists, so the existing no-logo fallback is used.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:jayden-limar": R("app-prospect:2027:jayden-limar", "Jayden Limar", "RB", "Washington", {
    publisher: "Washington Athletics", url: "https://gohuskies.com/sports/football/roster/jayden-limar/17901",
    correction: { field: "program", sourceReportedValue: "Oregon", verifiedValue: "Washington" }, schoolHistory: ["Oregon",  "Washington"],
    note: "Official 2026 Washington roster: RB, No. 17, Lake Stevens, Wash.; three seasons at Oregon (2023-25). CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:keon-wylie": R("app-prospect:2027:keon-wylie", "Keon Wylie", "LB", "Virginia Tech", {
    publisher: "Virginia Tech Athletics", url: "https://hokiesports.com/sports/football/roster/player/keon-wylie",
    correction: { field: "program", sourceReportedValue: "Penn State", verifiedValue: "Virginia Tech" }, schoolHistory: ["Penn State",  "Virginia Tech"],
    note: "Official 2026 Virginia Tech roster: LB, fifth year, Philadelphia; transfer from Penn State; 2026 All-ACC honorable mention. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:la-khi-roland": R("app-prospect:2027:la-khi-roland", "La'khi Roland", "CB", "Arkansas", {
    publisher: "Arkansas Athletics", url: "https://arkansasrazorbacks.com/roster/lakhi-roland/",
    correction: { field: "program", sourceReportedValue: "Maryland", verifiedValue: "Arkansas" }, schoolHistory: ["Maryland",  "Arkansas"],
    note: "Official Arkansas roster: DB, Junior, No. 4, Conley, Ga.; Arkansas announced the transfer from Maryland on 2026-01-08. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:marquis-johnson": R("app-prospect:2027:marquis-johnson", "Marquis Johnson", "WR", "Mississippi State", {
    publisher: "Mississippi State Athletics", url: "https://hailstate.com/sports/football/roster/marquis-johnson/12982",
    correction: { field: "program", sourceReportedValue: "Missouri", verifiedValue: "Mississippi State" }, schoolHistory: ["Missouri",  "Mississippi State"],
    note: "Official 2026 Mississippi State roster: WR, Senior, No. 2; transfer from Missouri. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:micah-mays-jr": R("app-prospect:2027:micah-mays-jr", "Micah Mays Jr.", "WR", "Florida", {
    publisher: "Florida Athletics", url: "https://floridagators.com/sports/football/roster/micah-mays-jr/18338",
    correction: { field: "program", sourceReportedValue: "Wake Forest", verifiedValue: "Florida" }, schoolHistory: ["Wake Forest",  "Florida"],
    note: "Official 2026 Florida roster: WR, No. 5, West Palm Beach, Fla.; previous school Wake Forest. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:quay-sheed-scott": R("app-prospect:2027:quay-sheed-scott", "Quay'sheed Scott", "CB", "South Carolina", {
    publisher: "South Carolina Athletics", url: "https://gamecocksonline.com/sports/football/roster/player/quaysheed-scott/",
    correction: { field: "program", sourceReportedValue: "Kentucky", verifiedValue: "South Carolina" }, schoolHistory: ["Kentucky",  "South Carolina"],
    note: "Official 2026 South Carolina roster: DB, Junior, No. 12, Marion, S.C.; two seasons at Kentucky. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:thomas-collins": R("app-prospect:2027:thomas-collins", "Thomas Collins", "DL", "UCF", {
    publisher: "UCF Athletics", url: "https://ucfknights.com/sports/football/roster/player/thomas-collins",
    correction: { field: "program", sourceReportedValue: "Oregon State", verifiedValue: "UCF" }, schoolHistory: ["Oregon State",  "UCF"],
    note: "Official 2026 UCF roster: DT, Redshirt Junior, No. 99, Gothenburg, Sweden; previous school Oregon State. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
  "app-prospect:2027:walker-lyons": R("app-prospect:2027:walker-lyons", "Walker Lyons", "TE", "BYU", {
    publisher: "BYU Athletics", url: "https://byucougars.com/sports/football/roster/player/walker-lyons",
    correction: { field: "program", sourceReportedValue: "USC", verifiedValue: "BYU" }, schoolHistory: ["USC",  "BYU"],
    note: "Official 2026 BYU roster: TE, Junior, No. 7, Folsom, Calif.; transfer from USC; 2026 second-team All-Big 12. CFBD rosters and 2026 statistics agree.",
    verifiedAt: "2026-12-19",
  }),
});

export default BETA13_GATE5_IDENTITY_CORRECTIONS;
