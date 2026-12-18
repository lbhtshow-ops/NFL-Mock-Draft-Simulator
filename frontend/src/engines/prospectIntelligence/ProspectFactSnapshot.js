// LBHT Prospect Snapshot: a plain-language report built only from facts FIE holds for a prospect,
// for prospects without enough scouting evidence for an LBHT Evaluation.
//
// Inputs: consensus board standing, listed measurements (compared with players drafted at the
// position 2011-2025), college production and career record. Every number shown comes from those
// inputs; nothing is estimated. No grade, score or trait judgement is produced: production says
// what a player did, not how good he is.
import sizeProfiles from "../../data/footballIntelligence/nfl/draftedSizeProfiles.json" with { type: "json" };

export const PROSPECT_FACT_SNAPSHOT_VERSION = "FIE-PROSPECT-SNAPSHOT-1.0.0";

const GROUP = { QB: "QB", RB: "RB", HB: "RB", FB: "RB", WR: "WR", TE: "TE", OT: "OT", T: "OT", LT: "OT", RT: "OT", IOL: "IOL", OL: "IOL", OG: "IOL", G: "IOL", C: "IOL",
  EDGE: "EDGE", DE: "EDGE", OLB: "EDGE", DT: "DT", DL: "DT", IDL: "DT", NT: "DT", LB: "LB", ILB: "LB", MLB: "LB", CB: "CB", DB: "CB", S: "S", SAF: "S", FS: "S", SS: "S", K: "K", PK: "K", P: "P", LS: "LS" };
const LABEL = { QB: "quarterback", RB: "running back", WR: "receiver", TE: "tight end", OT: "offensive tackle", IOL: "interior offensive lineman", EDGE: "edge rusher", DT: "defensive tackle", LB: "linebacker", CB: "cornerback", S: "safety", K: "kicker", P: "punter", LS: "long snapper" };
const PLURAL = { QB: "quarterbacks", RB: "running backs", WR: "receivers", TE: "tight ends", OT: "offensive tackles", IOL: "interior linemen", EDGE: "edge rushers", DT: "defensive tackles", LB: "linebackers", CB: "cornerbacks", S: "safeties" };
const ORDINAL = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh"];

const n = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const fmt = (value) => Math.round(value).toLocaleString("en-US");
const plural = (count, one, many) => `${fmt(count)} ${count === 1 ? one : many}`;
const article = (text) => (/^[aeiou]/i.test(text) ? "an" : "a");
const feetInches = (inches) => `${Math.floor(inches / 12)}′${Math.round(inches % 12)}″`;
const listOf = (items) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const roundFor = (rank) => Math.min(7, Math.max(1, Math.ceil(rank / 32)));

export function positionGroupOf(position) {
  return GROUP[String(position || "").trim().toUpperCase()] || null;
}

// Share (0-100) of drafted players at the group at or below the value, from the 10th-percentile cut points.
function percentileOf(value, cuts) {
  if (!Number.isFinite(value) || !Array.isArray(cuts) || cuts.length !== 11) return null;
  if (value <= cuts[0]) return 0;
  if (value >= cuts[10]) return 100;
  for (let i = 0; i < 10; i += 1) {
    if (value <= cuts[i + 1]) {
      const span = cuts[i + 1] - cuts[i];
      return Math.round(i * 10 + (span > 0 ? ((value - cuts[i]) / span) * 10 : 5));
    }
  }
  return 100;
}

function sizeWords(pct, big, small) {
  if (pct == null) return null;
  if (pct >= 90) return `${big} than nearly all`;
  if (pct >= 70) return `${big} than most`;
  if (pct < 15) return `${small} than nearly all`;
  if (pct < 35) return `${small} than most`;
  return "";
}

export function describeSize({ group, heightInches, weightPounds }) {
  const profile = sizeProfiles.groups?.[group];
  if (!profile || !(heightInches > 0) || !(weightPounds > 0)) return null;
  const h = sizeWords(percentileOf(heightInches, profile.heightInches), "taller", "shorter");
  const w = sizeWords(percentileOf(weightPounds, profile.weightPounds), "heavier", "lighter");
  const drafted = `${PLURAL[group] || `${LABEL[group]}s`} drafted since ${sizeProfiles.draftYears?.[0] || 2011}`;
  const frame = `At ${feetInches(heightInches)} and ${fmt(weightPounds)} lb`;
  if (!h && !w) return `${frame}, his size is typical of ${drafted}.`;
  if (!w) return `${frame}, he is ${h} ${drafted}, at a typical weight for the position.`;
  if (!h) return `${frame}, he is ${w} ${drafted}, at a typical height for the position.`;
  return `${frame}, he is ${h} ${drafted}, and ${w} of them.`;
}

// Position-relevant line for one season, built only from recorded totals.
function seasonLine(group, stats, games) {
  const g = games > 0 ? ` in ${plural(games, "game", "games")}` : "";
  if (group === "QB") {
    const att = n(stats.attempts); if (att < 50) return null;
    const pct = n(stats.completions) / att * 100;
    const rush = n(stats.rushingYards) >= 200 ? `, and added ${fmt(n(stats.rushingYards))} rushing yards` : "";
    return `completed ${pct.toFixed(1)}% of ${fmt(att)} passes for ${fmt(n(stats.passingYards))} yards, ${plural(n(stats.passingTouchdowns), "touchdown", "touchdowns")} and ${plural(n(stats.passingInterceptions), "interception", "interceptions")}${g}${rush}`;
  }
  if (group === "RB") {
    const car = n(stats.carries); if (car < 30) return null;
    const rec = n(stats.receptions) >= 15 ? `, plus ${plural(n(stats.receptions), "catch", "catches")} for ${fmt(n(stats.receivingYards))} yards` : "";
    return `ran for ${fmt(n(stats.rushingYards))} yards (${(n(stats.rushingYards) / car).toFixed(1)} per carry) and ${plural(n(stats.rushingTouchdowns), "touchdown", "touchdowns")}${g}${rec}`;
  }
  if (group === "WR" || group === "TE") {
    const rec = n(stats.receptions); if (rec < 10) return null;
    return `caught ${fmt(rec)} passes for ${fmt(n(stats.receivingYards))} yards (${(n(stats.receivingYards) / rec).toFixed(1)} per catch) and ${plural(n(stats.receivingTouchdowns), "touchdown", "touchdowns")}${g}`;
  }
  if (["EDGE", "DT", "LB", "CB", "S"].includes(group)) {
    const parts = [];
    if (n(stats.tackles)) parts.push(plural(n(stats.tackles), "tackle", "tackles"));
    if (["EDGE", "DT", "LB"].includes(group) && n(stats.tacklesForLoss)) parts.push(`${fmt(n(stats.tacklesForLoss))} for loss`);
    if (["EDGE", "DT", "LB"].includes(group) && n(stats.sacks)) parts.push(plural(n(stats.sacks), "sack", "sacks"));
    if (n(stats.defensiveInterceptions)) parts.push(plural(n(stats.defensiveInterceptions), "interception", "interceptions"));
    if (n(stats.passesDefended) >= 2) parts.push(`${fmt(n(stats.passesDefended))} passes defended`);
    if (parts.length < 2) return null;
    return `recorded ${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}${g}`;
  }
  if (group === "K") { const att = n(stats.fieldGoalsAttempted); return att ? `made ${fmt(n(stats.fieldGoalsMade))} of ${fmt(att)} field goals (long ${fmt(n(stats.longFieldGoal))})${g}` : null; }
  if (group === "P") { const punts = n(stats.punts); return punts ? `averaged ${(n(stats.puntYards) / punts).toFixed(1)} yards on ${fmt(punts)} punts${g}` : null; }
  return null;
}

const volume = (group, stats) => {
  if (group === "QB") return n(stats.attempts);
  if (group === "RB") return n(stats.carries) + n(stats.receptions);
  if (group === "WR" || group === "TE") return n(stats.receptions);
  if (group === "K") return n(stats.fieldGoalsAttempted);
  if (group === "P") return n(stats.punts);
  return n(stats.tackles) + n(stats.sacks) * 3 + n(stats.defensiveInterceptions) * 3 + n(stats.passesDefended);
};

export function buildProspectFactSnapshot({ displayName = null, position = null, school = null, classYear = null, measurements = null, production = null, careerRecord = null, market = null } = {}) {
  const group = positionGroupOf(position);
  const name = displayName || "This prospect";
  const label = LABEL[group] || String(position || "prospect").toLowerCase();
  const facts = [];

  // Consensus standing.
  const rank = Number(market?.rank);
  const best = Number(market?.best); const worst = Number(market?.worst);
  let standing = null; let round = null;
  if (Number.isFinite(rank) && rank > 0) {
    round = roundFor(rank);
    const range = Number.isFinite(best) && Number.isFinite(worst) && worst > best ? ` Individual boards place him between #${best} and #${worst}.` : "";
    standing = `Ranked #${rank} on the LBHT consensus board, in line with ${article(ORDINAL[round])} ${ORDINAL[round]}-round pick.${range}`;
    facts.push(standing);
  }

  // Size against drafted players at the position.
  const current = measurements?.current || measurements || {};
  const size = group ? describeSize({ group, heightInches: Number(current.heightInches), weightPounds: Number(current.weightPounds) }) : null;
  if (size) facts.push(size);

  // College production: most productive recorded season, then career totals across seasons.
  const seasons = (production?.seasons || []).filter((season) => season?.statistics && Number.isFinite(Number(season.season)));
  let productionLine = null;
  if (group && seasons.length) {
    const top = [...seasons].sort((a, b) => volume(group, b.statistics) - volume(group, a.statistics) || Number(b.season) - Number(a.season))[0];
    const line = seasonLine(group, top.statistics, n(top.statistics.gamesWithStats));
    if (line) {
      productionLine = `His most productive season was ${top.season}${top.school ? ` at ${top.school}` : ""}, when he ${line}.`;
      facts.push(productionLine);
      if (seasons.length > 1) {
        const totals = {};
        for (const season of seasons) for (const [key, value] of Object.entries(season.statistics)) if (Number.isFinite(Number(value))) totals[key] = (totals[key] || 0) + Number(value);
        const career = seasonLine(group, totals, 0);
        if (career) facts.push(`Across ${plural(seasons.length, "season", "seasons")} on record he ${career}.`);
      }
    }
  }
  if ((group === "OT" || group === "IOL") && seasons.length) facts.push("Box-score statistics do not measure offensive line play, so his production is not summarized here.");

  // Experience from the official career record.
  const starts = (careerRecord?.seasons || []).reduce((sum, season) => sum + n(season.starts), 0);
  if (starts > 0) facts.push(`Official team records credit him with ${plural(starts, "career start", "career starts")}.`);
  const honors = (careerRecord?.honors || careerRecord?.earnedHonors || []).map((item) => (typeof item === "string" ? item : item?.label || item?.name)).filter(Boolean);
  if (honors.length) facts.push(`Honors: ${honors.slice(0, 3).join("; ")}.`);

  if (!facts.length || (!standing && !productionLine && !size)) {
    return { available: false, version: PROSPECT_FACT_SNAPSHOT_VERSION, reason: "INSUFFICIENT_FACTS" };
  }

  // Bottom line: who he is in one sentence.
  const from = school ? ` from ${school}` : "";
  const cls = classYear ? ` (${String(classYear).toLowerCase()})` : "";
  const bottomLine = round
    ? `${name} is a consensus ${ORDINAL[round]}-round ${label}${from}${cls}.`
    : `${name} is ${article(label)} ${label}${from}${cls}.`;

  return {
    available: true,
    version: PROSPECT_FACT_SNAPSHOT_VERSION,
    bottomLine,
    facts,
    disclosure: `Built from ${listOf([standing && "consensus rankings", size && "listed measurements", productionLine && "recorded college statistics", starts > 0 && "official team records"].filter(Boolean))}. Not a scouting evaluation: LBHT has not reviewed his film, and no published scouting report has been summarized for him yet.`,
    numericalEvaluationAuthorized: false,
  };
}

export default buildProspectFactSnapshot;
