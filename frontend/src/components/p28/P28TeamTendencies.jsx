import tendencies from "../../data/footballIntelligence/nfl/draftTendencies/draft-tendencies.json" with { type: "json" };
import { teamAbbreviation } from "../../data/footballIntelligence/nfl/teamAbbreviations.js";

const GROUP_LABEL = {
  QB: "Quarterback", RB: "Running back", WR: "Wide receiver", TE: "Tight end", OT: "Offensive tackle", IOL: "Interior offensive line",
  DL: "Defensive tackle", EDGE: "Edge rusher", LB: "Linebacker", CB: "Cornerback", S: "Safety", ST: "Specialist",
};

const positionsText = (list) => (list || []).length
  ? list.map((item) => `${GROUP_LABEL[item.group] || item.group} (${item.picks})`).join(", ")
  : "None";

function compare(value, leagueValue, { higher, lower, same = "Close to league average" }) {
  if (!Number.isFinite(value) || !Number.isFinite(leagueValue) || !leagueValue) return same;
  const ratio = value / leagueValue;
  if (ratio >= 1.25) return higher;
  if (ratio <= 0.75) return lower;
  return same;
}

// Plain-language observations computed from the team's own draft results.
function observations(team, league) {
  const notes = [];
  const leagueAcquiredPerDraft = league.acquiredPicks / 32 / league.drafts;
  const acquiredPerDraft = team.acquiredPicks / team.drafts;
  notes.push(compare(acquiredPerDraft, leagueAcquiredPerDraft, {
    higher: "Trades for extra picks more than most teams.",
    lower: "Rarely uses picks acquired from other teams.",
    same: "Acquires picks from other teams at about the league rate.",
  }));
  if (team.draftsWithoutFirstRoundPick >= 3) notes.push(`Went without a first-round pick in ${team.draftsWithoutFirstRoundPick} of ${team.drafts} drafts.`);
  if (team.acquiredFirstRoundPicks >= 3) notes.push(`Made ${team.acquiredFirstRoundPicks} first-round picks with selections acquired from other teams.`);
  if (team.firstRoundQuarterbacks >= 2) notes.push(`Took ${team.firstRoundQuarterbacks} quarterbacks in the first round.`);
  const top = team.topPositions?.rounds1to3?.[0];
  if (top && top.share >= 20) notes.push(`${GROUP_LABEL[top.group] || top.group} is the most common early pick (${top.share}% of rounds 1–3).`);
  notes.push(compare(team.offenseShareRounds1to3, league.offenseShareRounds1to3, {
    higher: "Leans toward offense with early picks.",
    lower: "Leans toward defense with early picks.",
    same: "Splits early picks fairly evenly between offense and defense.",
  }));
  return notes;
}

function Window({ title, data, league }) {
  if (!data?.picks) return null;
  const rows = [
    ["Picks", `${data.picks} in ${data.drafts} drafts (${data.picksPerDraft} per draft)`],
    ["First-round picks", `${data.firstRoundPicks}${data.draftsWithoutFirstRoundPick ? ` · no first-rounder in ${data.draftsWithoutFirstRoundPick} drafts` : ""}`],
    ["Picks acquired from other teams", String(data.acquiredPicks)],
    ["Round 1 positions", positionsText(data.topPositions?.round1)],
    ["Rounds 1–3 positions", positionsText(data.topPositions?.rounds1to3)],
    ["Rounds 4–7 positions", positionsText(data.topPositions?.rounds4to7)],
  ];
  return <section className="p28-organization">
    <div><span>DRAFT HISTORY</span><h3>{title}</h3></div>
    <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <ul className="p28-tendency-notes">{observations(data, league).map((note) => <li key={note}>{note}</li>)}</ul>
  </section>;
}

export default function P28TeamTendencies({ team }) {
  const code = teamAbbreviation(team);
  const record = code ? tendencies.teams?.[code] : null;
  if (!record) {
    return <section className="p28-organization"><div><span>DRAFT HISTORY</span><h3>Draft Tendencies</h3></div><p>Draft history is not available for this team yet.</p></section>;
  }
  const { first, last, recent } = tendencies.years;
  return <>
    <Window title={`Last ${recent.length} drafts (${recent[0]}–${recent.at(-1)})`} data={record.recent} league={tendencies.league.all} />
    <Window title={`${first}–${last} drafts`} data={record.all} league={tendencies.league.all} />
    <small className="p28-tendency-source">Computed by LBHT from public draft results ({tendencies.source.name}, {tendencies.source.license}). Positions are grouped; edge and linebacker labels follow each draft listing.</small>
  </>;
}
