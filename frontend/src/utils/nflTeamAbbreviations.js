// Official NFL team abbreviations keyed by the team nickname stored in the
// simulator database (teams.name is the nickname, e.g. "Cardinals").
const NFL_TEAM_ABBREVIATIONS = Object.freeze({
  "49ers": "SF",
  Bears: "CHI",
  Bengals: "CIN",
  Bills: "BUF",
  Broncos: "DEN",
  Browns: "CLE",
  Buccaneers: "TB",
  Cardinals: "ARI",
  Chargers: "LAC",
  Chiefs: "KC",
  Colts: "IND",
  Commanders: "WAS",
  Cowboys: "DAL",
  Dolphins: "MIA",
  Eagles: "PHI",
  Falcons: "ATL",
  Giants: "NYG",
  Jaguars: "JAX",
  Jets: "NYJ",
  Lions: "DET",
  Packers: "GB",
  Panthers: "CAR",
  Patriots: "NE",
  Raiders: "LV",
  Rams: "LAR",
  Ravens: "BAL",
  Saints: "NO",
  Seahawks: "SEA",
  Steelers: "PIT",
  Texans: "HOU",
  Titans: "TEN",
  Vikings: "MIN",
});

export function nflTeamAbbreviation(team) {
  const name = typeof team === "string" ? team : team?.abbreviation || team?.name || "";
  if (/^[A-Z]{2,3}$/.test(name)) return name;
  const nickname = String(name).trim().split(/\s+/).pop();
  return NFL_TEAM_ABBREVIATIONS[nickname] || NFL_TEAM_ABBREVIATIONS[name] || String(name).slice(0, 3).toUpperCase();
}

const NFL_FRANCHISE_CODES = new Set(Object.values(NFL_TEAM_ABBREVIATIONS));
const FRANCHISE_CODE_ALIASES = Object.freeze({ LVR: "LV", OAK: "LV", LA: "LAR", STL: "LAR", SD: "LAC", JAC: "JAX", WSH: "WAS" });

// Strict NFL franchise resolution for decision engines. Returns null when the team
// cannot be identified: it never guesses and never treats a numeric database id
// (team.id) as a franchise code.
export function resolveNflFranchiseCode(team) {
  if (team === null || team === undefined) return null;
  const candidates = typeof team === "object"
    ? [team.abbreviation, team.abbr, team.code, team.name, team.team]
    : [team];
  for (const value of candidates) {
    if (typeof value !== "string") continue;
    const text = value.trim();
    if (!text || /^\d+$/.test(text)) continue;
    const upper = text.toUpperCase();
    if (NFL_FRANCHISE_CODES.has(upper)) return upper;
    if (FRANCHISE_CODE_ALIASES[upper]) return FRANCHISE_CODE_ALIASES[upper];
    const nickname = text.split(/\s+/).pop();
    const byName = NFL_TEAM_ABBREVIATIONS[nickname] || NFL_TEAM_ABBREVIATIONS[text];
    if (byName) return byName;
  }
  return null;
}
