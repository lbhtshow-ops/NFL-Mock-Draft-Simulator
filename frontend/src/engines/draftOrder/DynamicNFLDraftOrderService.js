const CONTRACT = "FIE_DYNAMIC_NFL_DRAFT_ORDER";
const VERSION = "1.0.0";
const PLAYOFF_BUCKET = Object.freeze({ NONE: 0, WILD_CARD: 1, DIVISIONAL: 2, CONFERENCE: 3, SUPER_BOWL_LOSER: 4, SUPER_BOWL_WINNER: 5 });

const pct = ({ wins = 0, losses = 0, ties = 0 } = {}) => {
  const games = wins + losses + ties;
  return games ? (wins + ties * 0.5) / games : 0;
};

export function calculateStrengthOfSchedule(teams = [], games = []) {
  const records = new Map(teams.map((team) => [team.code, team]));
  const opponents = new Map(teams.map((team) => [team.code, []]));
  games.filter((game) => game.gameType === "REG" && game.completed).forEach((game) => {
    opponents.get(game.homeTeam)?.push(game.awayTeam);
    opponents.get(game.awayTeam)?.push(game.homeTeam);
  });
  return new Map(teams.map((team) => {
    const totals = (opponents.get(team.code) || []).reduce((sum, code) => {
      const record = records.get(code);
      return record ? { wins: sum.wins + record.wins, losses: sum.losses + record.losses, ties: sum.ties + record.ties } : sum;
    }, { wins: 0, losses: 0, ties: 0 });
    return [team.code, (opponents.get(team.code) || []).length ? pct(totals) : null];
  }));
}

function comparison(a, b) {
  const record = pct(a) - pct(b);
  if (record) return record;
  if (a.strengthOfSchedule !== b.strengthOfSchedule && a.strengthOfSchedule !== null && b.strengthOfSchedule !== null) return a.strengthOfSchedule - b.strengthOfSchedule;
  for (const field of ["headToHeadDraftPriority", "commonGamesDraftPriority", "strengthOfVictory", "combinedPointsRank", "netPoints", "netTouchdowns"]) {
    if (Number.isFinite(a[field]) && Number.isFinite(b[field]) && a[field] !== b[field]) return a[field] - b[field];
  }
  return 0;
}

function rotateTies(firstRound, round) {
  const rows = [];
  for (let index = 0; index < firstRound.length;) {
    const current = firstRound[index];
    const group = [current];
    let cursor = index + 1;
    while (cursor < firstRound.length && comparison(current, firstRound[cursor]) === 0 && current.playoffBucket === firstRound[cursor].playoffBucket) group.push(firstRound[cursor++]);
    const shift = (round - 1) % group.length;
    rows.push(...group.slice(shift), ...group.slice(0, shift));
    index = cursor;
  }
  return rows;
}

export function projectNFLDraftOrder({ season, draftYear = season + 1, teams = [], games = [], ownership = [], supplementalPicks = [], previousSnapshot = null, generatedAt = new Date().toISOString() } = {}) {
  if (teams.length !== 32 || new Set(teams.map((team) => team.code)).size !== 32) return Object.freeze({ contract: CONTRACT, version: VERSION, status: "UNAVAILABLE", reason: "EXACTLY_32_UNIQUE_TEAMS_REQUIRED", retainedSnapshot: previousSnapshot || null });
  const sos = calculateStrengthOfSchedule(teams, games);
  const normalized = teams.map((team) => ({ ...team, strengthOfSchedule: Number.isFinite(team.strengthOfSchedule) ? team.strengthOfSchedule : sos.get(team.code), playoffBucket: PLAYOFF_BUCKET[team.postseasonResult || (team.playoffQualified ? "WILD_CARD" : "NONE")] ?? 0 }));
  normalized.sort((a, b) => a.playoffBucket - b.playoffBucket || comparison(a, b) || String(a.code).localeCompare(String(b.code)));
  const unresolved = [];
  normalized.forEach((team, index) => {
    if (index && comparison(team, normalized[index - 1]) === 0 && team.playoffBucket === normalized[index - 1].playoffBucket) unresolved.push([normalized[index - 1].code, team.code]);
  });
  const ownerByKey = new Map(ownership.map((asset) => [`${asset.round}:${asset.originalTeam}`, asset]));
  const picks = [];
  let pickNumber = 0;
  for (let round = 1; round <= 7; round += 1) {
    rotateTies(normalized, round).forEach((team, roundIndex) => {
      const asset = ownerByKey.get(`${round}:${team.code}`) || {};
      if (asset.forfeited) return;
      picks.push({ pickNumber: ++pickNumber, round, roundPick: roundIndex + 1, originalTeam: team.code, currentTeam: asset.currentTeam || team.code, ownershipStatus: asset.status || "ORIGINAL", condition: asset.condition || null, sourceIds: asset.sourceIds || [] });
    });
    supplementalPicks.filter((pick) => pick.round === round && pick.status === "CONFIRMED").sort((a, b) => a.sequence - b.sequence).forEach((pick) => picks.push({ ...pick, pickNumber: ++pickNumber, roundPick: null, supplemental: true }));
  }
  const prior = new Map((previousSnapshot?.firstRound || []).map((row) => [row.originalTeam, row.slot]));
  const firstRound = picks.filter((pick) => pick.round === 1).map((pick, index) => ({ slot: index + 1, ...pick, change: prior.has(pick.originalTeam) ? prior.get(pick.originalTeam) - (index + 1) : null, record: normalized.find((team) => team.code === pick.originalTeam) }));
  const completeResults = games.some((game) => game.gameType === "POST" && game.postseasonResult === "SUPER_BOWL_WINNER");
  const status = completeResults ? "FINAL" : unresolved.length ? "PROVISIONAL" : "PROJECTED";
  return Object.freeze({ contract: CONTRACT, version: VERSION, season, draftYear, status, generatedAt, freshness: { asOf: generatedAt, weeklyReconciliationRequired: true }, unresolvedTies: unresolved, firstRound, picks, previousSnapshotId: previousSnapshot?.snapshotId || null, snapshotId: `${draftYear}-${generatedAt}`, immutable: true });
}

export function retainLastVerifiedDraftOrder(candidate, lastVerified) {
  return candidate?.status === "UNAVAILABLE" ? { ...lastVerified, refreshStatus: "FAILED_RETAINED_LAST_VERIFIED", refreshFailure: candidate.reason } : candidate;
}

export { CONTRACT as DYNAMIC_DRAFT_ORDER_CONTRACT, VERSION as DYNAMIC_DRAFT_ORDER_VERSION };
