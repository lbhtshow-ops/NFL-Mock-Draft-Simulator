import { useMemo } from "react";
import generatedRoster from "../../data/footballIntelligence/nfl/rosters/sources/generatedNFLVerseRosterSource.json";
import { teamAbbreviation } from "../../data/footballIntelligence/nfl/teamAbbreviations.js";
import depthCharts from "../../data/footballIntelligence/nfl/depthCharts/depth-charts.json";

// Depth Chart tab. Order within a position needs a licensed depth-chart source; until one is
// connected the tab lists each team's roster by position group and status (roster membership and
// status are facts), without implying any order.
const GROUPS = [
  ["QB", "Quarterbacks"], ["RB", "Running backs"], ["WR", "Wide receivers"], ["TE", "Tight ends"], ["OL", "Offensive line"],
  ["DL", "Defensive line"], ["LB", "Linebackers"], ["DB", "Defensive backs"], ["ST", "Specialists"],
];
const GROUP_OF = { QB: "QB", RB: "RB", FB: "RB", WR: "WR", TE: "TE", OL: "OL", OT: "OL", G: "OL", C: "OL", DL: "DL", DT: "DL", DE: "DL", NT: "DL", LB: "LB", OLB: "LB", ILB: "LB", DB: "DB", CB: "DB", S: "DB", FS: "DB", SS: "DB", K: "ST", P: "ST", LS: "ST" };
const STATUS = { ACT: "Active roster", RES: "Reserve / injured reserve", DEV: "Practice squad" };

export default function P28TeamDepthChart({ team }) {
  const code = teamAbbreviation(team);
  const licensed = code ? depthCharts.teams?.[code] : null;
  const roster = useMemo(() => (code ? generatedRoster.filter((row) => row.team === code && STATUS[row.status]) : []), [code]);
  const asOf = useMemo(() => roster.reduce((latest, row) => (row.lastUpdated > latest ? row.lastUpdated : latest), ""), [roster]);

  if (licensed?.positions?.length) {
    return <section className="p28-organization p28-depth-chart">
      <div><span>DEPTH CHART</span><h3>{team?.name} Depth Chart</h3></div>
      <dl>{licensed.positions.map((position) => <div key={position.position}><dt>{position.position}</dt><dd>{position.players.map((player, index) => `${index + 1}. ${player}`).join("   ")}</dd></div>)}</dl>
      <small className="p28-tendency-source">Source: {depthCharts.source?.name} · as of {licensed.asOf}</small>
    </section>;
  }

  if (!roster.length) {
    return <section className="p28-organization"><div><span>DEPTH CHART</span><h3>Depth Chart</h3></div><p>Roster information is not available for this team yet.</p></section>;
  }

  const active = roster.filter((row) => row.status === "ACT");
  const byGroup = GROUPS.map(([group, label]) => [label, active.filter((row) => (GROUP_OF[row.position] || "ST") === group).map((row) => row.player_name).sort((a, b) => a.localeCompare(b))]).filter(([, names]) => names.length);
  const counts = Object.entries(STATUS).map(([status, label]) => [label, roster.filter((row) => row.status === status).length]);

  return <>
    <section className="p28-organization p28-depth-chart">
      <div><span>DEPTH CHART</span><h3>Roster by Position</h3></div>
      <p className="p28-depth-note">Depth order is not shown yet: it arrives when a licensed depth-chart source is connected. Players are listed alphabetically within each group.</p>
      <dl>{byGroup.map(([label, names]) => <div key={label}><dt>{label} ({names.length})</dt><dd>{names.join(", ")}</dd></div>)}</dl>
    </section>
    <section className="p28-organization">
      <div><span>ROSTER STATUS</span><h3>Roster Summary</h3></div>
      <dl>{counts.map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}</dl>
      <small className="p28-tendency-source">Roster status as of {asOf || "unavailable"}.</small>
    </section>
  </>;
}
