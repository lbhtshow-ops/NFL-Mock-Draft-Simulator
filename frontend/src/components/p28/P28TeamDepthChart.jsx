import { useMemo } from "react";
import generatedRoster from "../../data/footballIntelligence/nfl/rosters/sources/generatedNFLVerseRosterSource.json" with { type: "json" };
import { teamAbbreviation } from "../../data/footballIntelligence/nfl/teamAbbreviations.js";
import depthCharts from "../../data/footballIntelligence/nfl/depthCharts/depth-charts.json" with { type: "json" };

// Depth Chart tab. A licensed depth-chart source (depth-charts.json) shows true depth order. Until one
// is connected the tab shows the roster laid out like a depth chart (offense, defense, special teams),
// players listed by NFL experience, plus the reserve / injured reserve list and the practice squad.
const UNITS = [
  ["Offense", [["QB", "Quarterback"], ["RB", "Running back"], ["WR", "Wide receiver"], ["TE", "Tight end"], ["OL", "Offensive line"]]],
  ["Defense", [["DL", "Defensive line"], ["LB", "Linebacker"], ["DB", "Defensive back"]]],
  ["Special Teams", [["K", "Kicker"], ["P", "Punter"], ["LS", "Long snapper"]]],
];
const GROUP_OF = { QB: "QB", RB: "RB", FB: "RB", WR: "WR", TE: "TE", OL: "OL", OT: "OL", T: "OL", G: "OL", C: "OL", DL: "DL", DT: "DL", DE: "DL", NT: "DL", LB: "LB", OLB: "LB", ILB: "LB", MLB: "LB", DB: "DB", CB: "DB", S: "DB", FS: "DB", SS: "DB", K: "K", PK: "K", P: "P", LS: "LS" };
const groupOf = (row) => GROUP_OF[row.position] || "DB";
const byExperience = (a, b) => (Number(b.years_exp) || 0) - (Number(a.years_exp) || 0) || a.player_name.localeCompare(b.player_name);
const ordinal = (n) => { const tens = n % 100; const suffix = tens >= 11 && tens <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" })[n % 10] || "th"; return `${n}${suffix}`; };
const experience = (years) => { const n = Number(years); if (years === null || years === undefined || !Number.isFinite(n)) return ""; return n === 0 ? "Rookie" : `${ordinal(n + 1)} season`; };
const shortDate = (iso) => { const d = new Date(`${iso}T12:00:00Z`); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); };

// League reserve designations (status_detail). Unlisted codes are shown as a generic reserve list.
const RESERVE_TYPE = { R01: "Injured reserve", R48: "IR · designated to return", R04: "PUP list" };
const reserveType = (row) => (row.status === "RES" ? RESERVE_TYPE[row.status_detail] || "Reserve list" : null);

function Player({ row, showPosition = false }) {
  const detail = [showPosition ? row.position : null, reserveType(row), experience(row.years_exp)].filter(Boolean).join(" · ");
  return <li className="p28-dc-player"><strong>{row.player_name}</strong>{detail ? <small>{detail}</small> : null}</li>;
}

export default function P28TeamDepthChart({ team }) {
  const code = teamAbbreviation(team);
  const licensed = code ? depthCharts.teams?.[code] : null;
  const roster = useMemo(() => (code ? generatedRoster.filter((row) => row.team === code) : []), [code]);
  const weekOf = useMemo(() => Math.max(0, ...roster.map((row) => Number(row.rosterWeek) || 0)) || null, [roster]);
  const asOf = useMemo(() => roster.reduce((latest, row) => (row.lastUpdated > latest ? row.lastUpdated : latest), ""), [roster]);

  if (licensed?.positions?.length) {
    return <section className="p28-organization p28-depth-chart">
      <div><span>DEPTH CHART</span><h3>{team?.name} Depth Chart</h3></div>
      <dl>{licensed.positions.map((position) => <div key={position.position}><dt>{position.position}</dt><dd>{position.players.map((player, index) => `${index + 1}. ${player}`).join("   ")}</dd></div>)}</dl>
      <small className="p28-tendency-source">Source: {depthCharts.source?.name} · as of {licensed.asOf}</small>
    </section>;
  }

  const active = roster.filter((row) => row.status === "ACT");
  if (!active.length) {
    return <section className="p28-organization"><div><span>DEPTH CHART</span><h3>Depth Chart</h3></div><p>Roster information is not available for this team yet.</p></section>;
  }
  const injured = (row) => ["R01", "R48"].includes(row.status_detail);
  const reserve = roster.filter((row) => row.status === "RES").sort((a, b) => Number(injured(b)) - Number(injured(a)) || a.player_name.localeCompare(b.player_name));
  const practice = roster.filter((row) => row.status === "DEV").sort((a, b) => a.player_name.localeCompare(b.player_name));

  return <>
    <section className="p28-organization p28-depth-chart">
      <div><span>DEPTH CHART</span><h3>{team?.name} Roster by Position</h3></div>
      <div className="p28-dc-counts">
        <span><b>{active.length}</b>Active</span>
        <span><b>{reserve.length}</b>Reserve / IR</span>
        <span><b>{practice.length}</b>Practice squad</span>
      </div>
      {UNITS.map(([unit, groups]) => <div key={unit} className="p28-dc-unit">
        <h4>{unit}</h4>
        {groups.map(([group, label]) => {
          const players = active.filter((row) => groupOf(row) === group).sort(byExperience);
          return players.length ? <div key={group} className="p28-dc-row">
            <div className="p28-dc-pos"><b>{group}</b><small>{label}</small></div>
            <ol>{players.map((row) => <Player key={row.player_id} row={row} />)}</ol>
          </div> : null;
        })}
      </div>)}
      <p className="p28-depth-note">Players are listed by years in the NFL, not by depth order. True depth order arrives when a licensed depth-chart source is connected.</p>
    </section>

    <section className="p28-organization p28-dc-reserve">
      <div><span>INJURED RESERVE</span><h3>Reserve / Injured Reserve ({reserve.length})</h3></div>
      {reserve.length
        ? <ol className="p28-dc-list">{reserve.map((row) => <Player key={row.player_id} row={row} showPosition />)}</ol>
        : <p>No players on reserve lists.</p>}
      <small className="p28-tendency-source">Injured reserve first, then the league's other reserve lists. Rosters as of week {weekOf || "?"} ({asOf ? shortDate(asOf) : "date unavailable"}).</small>
    </section>

    {practice.length ? <details className="p28-organization p28-dc-practice">
      <summary><span>PRACTICE SQUAD</span><b>Practice Squad ({practice.length})</b></summary>
      <ol className="p28-dc-list">{practice.map((row) => <Player key={row.player_id} row={row} showPosition />)}</ol>
    </details> : null}
  </>;
}
