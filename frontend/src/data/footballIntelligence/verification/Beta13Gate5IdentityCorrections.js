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

const R = (ref, name, position, program, { type = VERIFICATION_AUTHORITY_TYPE.OFFICIAL_TEAM_BIO, publisher, url, correction, schoolHistory = [], note, aliases = [] }) => Object.freeze({
  applicationProspectRef: ref,
  verifiedIdentity: Object.freeze({ displayName: name, position, program }),
  authority: Object.freeze({ type, publisher, url }),
  supportingEvidence: Object.freeze([Object.freeze({ type, publisher, url, note })]),
  correction: Object.freeze(correction),
  schoolHistory: Object.freeze(schoolHistory),
  nameVariants: Object.freeze(aliases),
  verifiedAt: BETA13_GATE5_IDENTITY_CORRECTIONS_VERIFIED_AT,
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
});

export default BETA13_GATE5_IDENTITY_CORRECTIONS;
