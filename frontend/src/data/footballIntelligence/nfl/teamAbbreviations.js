// Team nickname (as stored in the draft database) -> current franchise abbreviation.
export const TEAM_ABBREVIATION_BY_NICKNAME = Object.freeze({
  Cardinals: "ARI", Falcons: "ATL", Ravens: "BAL", Bills: "BUF", Panthers: "CAR", Bears: "CHI", Bengals: "CIN",
  Browns: "CLE", Cowboys: "DAL", Broncos: "DEN", Lions: "DET", Packers: "GB", Texans: "HOU", Colts: "IND",
  Jaguars: "JAX", Chiefs: "KC", Raiders: "LV", Chargers: "LAC", Rams: "LAR", Dolphins: "MIA", Vikings: "MIN",
  Patriots: "NE", Saints: "NO", Giants: "NYG", Jets: "NYJ", Eagles: "PHI", Steelers: "PIT", "49ers": "SF",
  Seahawks: "SEA", Buccaneers: "TB", Titans: "TEN", Commanders: "WAS",
});

export function teamAbbreviation(team) {
  if (!team) return null;
  if (team.abbreviation) return String(team.abbreviation).toUpperCase();
  const name = String(team.name || "").trim();
  if (TEAM_ABBREVIATION_BY_NICKNAME[name]) return TEAM_ABBREVIATION_BY_NICKNAME[name];
  const nickname = Object.keys(TEAM_ABBREVIATION_BY_NICKNAME).find((key) => name.endsWith(` ${key}`));
  return nickname ? TEAM_ABBREVIATION_BY_NICKNAME[nickname] : null;
}
