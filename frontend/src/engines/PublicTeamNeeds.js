// Team needs built weekly from public NFL facts (scripts/fie/refreshNFLTeamNeeds.mjs): current
// starters, injured starters, age, rookie-contract timing and 2026 production. 1-10, higher = bigger need.
import teamNeeds from "../data/footballIntelligence/nfl/teamNeeds/team-needs.json" with { type: "json" };

// The needs file uses nflverse team codes; the app uses LAR for the Rams.
const TEAM_CODE = { LAR: "LA" };
const GROUP = { DE: "EDGE", EDGE: "EDGE", OLB: "EDGE", DL: "DT", NT: "DT", ILB: "LB", MLB: "LB", OL: "IOL", OG: "IOL", G: "IOL", C: "IOL", T: "OT", FS: "S", SS: "S" };

export function getPublicTeamNeed(position, teamCode) {
  const team = teamNeeds?.teams?.[TEAM_CODE[teamCode] || teamCode];
  if (!team) return null;
  const key = String(position || "").trim().toUpperCase();
  const entry = team[GROUP[key] || key];
  return entry && Number.isFinite(entry.need) ? entry : null;
}

export const PUBLIC_TEAM_NEEDS_AS_OF = { throughWeek: teamNeeds?.throughWeek ?? null, retrievedOn: teamNeeds?.retrievedOn ?? null };
