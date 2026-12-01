const evidence = {"version":"P28-FRANCHISE-PRIOR-V1","authority":"PROVISIONAL_SIMULATION_PRIOR","currentRegimeVerified":false,"sourceTransactions":575,"usedTransactions":268,"profiles":{"ARI":{"sample":12,"up":5,"futureIn":4,"down":7,"futureOut":2},"ATL":{"sample":12,"up":9,"futureIn":0,"down":3,"futureOut":2},"BAL":{"sample":14,"up":2,"futureIn":2,"down":12,"futureOut":2},"BUF":{"sample":20,"up":10,"futureIn":3,"down":10,"futureOut":1},"CAR":{"sample":19,"up":11,"futureIn":2,"down":8,"futureOut":1},"CHI":{"sample":21,"up":10,"futureIn":4,"down":11,"futureOut":5},"CIN":{"sample":10,"up":5,"futureIn":0,"down":5,"futureOut":0},"CLE":{"sample":17,"up":7,"futureIn":7,"down":10,"futureOut":1},"DAL":{"sample":6,"up":1,"futureIn":0,"down":5,"futureOut":1},"DEN":{"sample":21,"up":9,"futureIn":3,"down":12,"futureOut":1},"DET":{"sample":17,"up":10,"futureIn":1,"down":7,"futureOut":2},"GB":{"sample":15,"up":8,"futureIn":1,"down":7,"futureOut":0},"HOU":{"sample":25,"up":20,"futureIn":1,"down":5,"futureOut":8},"IND":{"sample":18,"up":5,"futureIn":1,"down":13,"futureOut":1},"JAX":{"sample":11,"up":6,"futureIn":3,"down":5,"futureOut":1},"KC":{"sample":18,"up":16,"futureIn":0,"down":2,"futureOut":3},"LAC":{"sample":2,"up":2,"futureIn":0,"down":0,"futureOut":0},"LAR":{"sample":29,"up":10,"futureIn":1,"down":19,"futureOut":5},"LV":{"sample":25,"up":13,"futureIn":0,"down":12,"futureOut":0},"MIA":{"sample":13,"up":8,"futureIn":3,"down":5,"futureOut":3},"MIN":{"sample":30,"up":10,"futureIn":3,"down":20,"futureOut":3},"NE":{"sample":33,"up":13,"futureIn":6,"down":20,"futureOut":0},"NO":{"sample":12,"up":12,"futureIn":0,"down":0,"futureOut":5},"NYG":{"sample":8,"up":6,"futureIn":3,"down":2,"futureOut":1},"NYJ":{"sample":20,"up":5,"futureIn":1,"down":15,"futureOut":1},"PHI":{"sample":25,"up":10,"futureIn":5,"down":15,"futureOut":5},"PIT":{"sample":5,"up":3,"futureIn":0,"down":2,"futureOut":1},"SEA":{"sample":25,"up":8,"futureIn":1,"down":17,"futureOut":1},"SF":{"sample":15,"up":9,"futureIn":2,"down":6,"futureOut":0},"TB":{"sample":13,"up":9,"futureIn":0,"down":4,"futureOut":1},"TEN":{"sample":17,"up":12,"futureIn":2,"down":5,"futureOut":3},"WAS":{"sample":8,"up":4,"futureIn":2,"down":4,"futureOut":1}}};

const aliases = {
  OAK: "LV", SD: "LAC", STL: "LAR",
  LA: "LAR", JAC: "JAX", WSH: "WAS"
};

const names = {
  "Arizona Cardinals": "ARI",
  "Atlanta Falcons": "ATL",
  "Baltimore Ravens": "BAL",
  "Buffalo Bills": "BUF",
  "Carolina Panthers": "CAR",
  "Chicago Bears": "CHI",
  "Cincinnati Bengals": "CIN",
  "Cleveland Browns": "CLE",
  "Dallas Cowboys": "DAL",
  "Denver Broncos": "DEN",
  "Detroit Lions": "DET",
  "Green Bay Packers": "GB",
  "Houston Texans": "HOU",
  "Indianapolis Colts": "IND",
  "Jacksonville Jaguars": "JAX",
  "Kansas City Chiefs": "KC",
  "Los Angeles Chargers": "LAC",
  "Los Angeles Rams": "LAR",
  "Las Vegas Raiders": "LV",
  "Miami Dolphins": "MIA",
  "Minnesota Vikings": "MIN",
  "New England Patriots": "NE",
  "New Orleans Saints": "NO",
  "New York Giants": "NYG",
  "New York Jets": "NYJ",
  "Philadelphia Eagles": "PHI",
  "Pittsburgh Steelers": "PIT",
  "Seattle Seahawks": "SEA",
  "San Francisco 49ers": "SF",
  "Tampa Bay Buccaneers": "TB",
  "Tennessee Titans": "TEN",
  "Washington Commanders": "WAS"
};

export function resolveHistoricalTradePrior(team) {
  const raw = String(
    team?.abbreviation ||
    team?.abbr ||
    team?.code ||
    names[team?.name] ||
    ""
  ).toUpperCase();

  const code = aliases[raw] || raw;
  const p = evidence.profiles[code];

  if (!p || p.sample < 5) {
    return {
      code,
      sample: p?.sample || 0,
      direction: 0,
      futurePreference: 0,
      currentRegimeVerified: false
    };
  }

  // Shrink small samples toward a neutral prior.
  // Historical franchise evidence must not be
  // represented as verified current leadership behavior.

  const direction =
    (p.up - p.down) / (p.sample + 20);

  const futurePreference =
    (p.futureIn - p.futureOut) /
    (p.futureIn + p.futureOut + 20);

  return {
    code,
    sample: p.sample,
    direction,
    futurePreference,
    currentRegimeVerified: false
  };
}

export function historicalTradeAdjustment({
  prior,
  cpuMovesUp,
  userMovesUp,
  futureIn,
  futureOut
}) {
  if (!prior || prior.sample < 5) return 0;

  let adjustment = 0;

  if (cpuMovesUp) adjustment -= prior.direction * 2;
  if (userMovesUp) adjustment += prior.direction * 2;

  adjustment -= prior.futurePreference *
    Math.sign(futureIn - futureOut);

  return Math.max(-2, Math.min(2, adjustment));
}