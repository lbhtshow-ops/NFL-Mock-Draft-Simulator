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

// Each club's official depth chart page (same path on every club site).
const TEAM_SITE = { ARI: "azcardinals.com", ATL: "atlantafalcons.com", BAL: "baltimoreravens.com", BUF: "buffalobills.com", CAR: "panthers.com", CHI: "chicagobears.com", CIN: "bengals.com", CLE: "clevelandbrowns.com", DAL: "dallascowboys.com", DEN: "denverbroncos.com", DET: "detroitlions.com", GB: "packers.com", HOU: "houstontexans.com", IND: "colts.com", JAX: "jaguars.com", KC: "chiefs.com", LV: "raiders.com", LAC: "chargers.com", LA: "therams.com", MIA: "miamidolphins.com", MIN: "vikings.com", NE: "patriots.com", NO: "neworleanssaints.com", NYG: "giants.com", NYJ: "newyorkjets.com", PHI: "philadelphiaeagles.com", PIT: "steelers.com", SF: "49ers.com", SEA: "seahawks.com", TB: "buccaneers.com", TEN: "tennesseetitans.com", WAS: "commanders.com" };
const DATA_CODE = { LAR: "LA" }; // nflverse files use LA for the Rams
const slotTitle = (name) => String(name || "").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

function DepthSlot({ slot, rosterById }) {
  const players = slot.players.filter((player) => { const row = player.id ? rosterById.get(player.id) : null; return !row || row.status === "ACT"; });
  if (!players.length) return null;
  return <div className="p28-dc-row">
    <div className="p28-dc-pos"><b>{slot.abbreviation}</b><small>{slotTitle(slot.name)}</small></div>
    <ol className="p28-dc-order">{players.map((player, index) => {
      const row = player.id ? rosterById.get(player.id) : null;
      return <li key={`${player.id || player.name}-${index}`} className={`p28-dc-player${index === 0 ? " is-starter" : ""}`}>
        <span className="p28-dc-rank">{index + 1}</span>
        <strong>{player.name}</strong>
        {row ? <small>{experience(row.years_exp)}</small> : null}
      </li>;
    })}</ol>
  </div>;
}

function Player({ row, showPosition = false }) {
  const detail = [showPosition ? row.position : null, reserveType(row), experience(row.years_exp)].filter(Boolean).join(" · ");
  return <li className="p28-dc-player"><strong>{row.player_name}</strong>{detail ? <small>{detail}</small> : null}</li>;
}

export default function P28TeamDepthChart({ team }) {
  const appCode = teamAbbreviation(team);
  const code = appCode ? DATA_CODE[appCode] || appCode : null;
  const depth = code ? depthCharts.teams?.[code] : null;
  const rosterById = useMemo(() => new Map(generatedRoster.filter((row) => row.team === code).map((row) => [row.player_id, row])), [code]);
  const roster = useMemo(() => (code ? generatedRoster.filter((row) => row.team === code) : []), [code]);
  const weekOf = useMemo(() => Math.max(0, ...roster.map((row) => Number(row.rosterWeek) || 0)) || null, [roster]);
  const asOf = useMemo(() => roster.reduce((latest, row) => (row.lastUpdated > latest ? row.lastUpdated : latest), ""), [roster]);

  const active = roster.filter((row) => row.status === "ACT");
  if (!active.length && !depth?.units?.length) {
    return <section className="p28-organization"><div><span>DEPTH CHART</span><h3>Depth Chart</h3></div><p>Roster information is not available for this team yet.</p></section>;
  }
  const injured = (row) => ["R01", "R48"].includes(row.status_detail);
  const reserve = roster.filter((row) => row.status === "RES").sort((a, b) => Number(injured(b)) - Number(injured(a)) || a.player_name.localeCompare(b.player_name));
  const practice = roster.filter((row) => row.status === "DEV").sort((a, b) => a.player_name.localeCompare(b.player_name));

  return <>
    <section className="p28-organization p28-depth-chart">
      <div><span>DEPTH CHART</span><h3>{team?.name} {depth?.units?.length ? "Depth Chart" : "Roster by Position"}</h3></div>
      <div className="p28-dc-counts">
        <span><b>{active.length}</b>Active</span>
        <span><b>{reserve.length}</b>Reserve / IR</span>
        <span><b>{practice.length}</b>Practice squad</span>
      </div>
      {depth?.units?.length ? <>
        {depth.units.map((unit) => <div key={unit.unit} className="p28-dc-unit">
          <h4>{unit.unit}{unit.formation && unit.formation !== unit.unit ? <small> · {unit.formation}</small> : null}</h4>
          {unit.slots.map((slot, index) => <DepthSlot key={`${slot.abbreviation}-${index}`} slot={slot} rosterById={rosterById} />)}
        </div>)}
        <p className="p28-depth-note">Depth order: nflverse, updated {shortDate(String(depth.asOf).slice(0, 10))}. Players on reserve lists are left out of the order.{TEAM_SITE[code] ? <> <a href={`https://www.${TEAM_SITE[code]}/team/depth-chart`} target="_blank" rel="noopener noreferrer">Official {team?.name} depth chart ↗</a></> : null}</p>
      </> : <>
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
        <p className="p28-depth-note">Depth order is not available for this team yet, so players are listed by years in the NFL.</p>
      </>}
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
