import { useMemo, useState } from "react";
import { buildDraftCapitalIndex, draftCapitalOwnership, draftCapitalPositionLabel, pickCurrentTeamId, pickOriginalTeamId, sortDraftCapital } from "../../utils/draftCapitalOrdering.js";
import { resolveSportsTeamIntelligence } from "../../data/sportsIntelligence/SportsIntelligenceEngine.js";
import { describeTeamSystem } from "../../engines/prospectIntelligence/ProspectSchemeFitSynthesis.js";
import "../../styles/p28-war-room-workspace.css";
import P28TeamTendencies from "./P28TeamTendencies.jsx";
import P28TeamDepthChart from "./P28TeamDepthChart.jsx";
import P28TeamGoodFits from "./P28TeamGoodFits.jsx";

const TABS = [
  ["overview", "Overview"], ["needs", "Needs"], ["fits", "Good Fits"], ["drafted", "Drafted"],
  ["identity", "Identity"], ["frontoffice", "Front Office"], ["depth", "Depth Chart"], ["tendencies", "Tendencies"], ["capital", "Draft Capital"], ["queue", "Draft Queue"],
];

function normalizedPeople(frontOffice) {
  const candidates = [
    ...(Array.isArray(frontOffice?.leadership) ? frontOffice.leadership : []),
    ...(Array.isArray(frontOffice?.decisionMakers) ? frontOffice.decisionMakers : []),
    ...(Array.isArray(frontOffice?.coachingStaff) ? frontOffice.coachingStaff : []),
    ...Object.values(frontOffice?.roleGroups || {}).flatMap((value) => Array.isArray(value) ? value : []),
    ...Object.values(frontOffice?.coachingRoleGroups || {}).flatMap((value) => Array.isArray(value) ? value : []),
  ];
  const seen = new Set();
  return candidates.map((person) => ({
    name: person?.displayName || person?.name || person?.person?.displayName || person?.person?.name,
    role: person?.title || person?.roleTitle || person?.role || person?.position,
  })).map(({ name, role }) => ({
    name: displayWarRoomValue(name),
    role: displayWarRoomValue(role),
  })).filter(({ name, role }) => {
    const key = `${name || ""}|${role || ""}`.toLowerCase();
    if (!name || !role || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function displayWarRoomValue(value, depth = 0) {
  if (value == null || depth > 4) {
    return "";
  }

  if (typeof value === "string") {
    const text = value.trim();

    if (
      !text ||
      /^(unknown|unavailable|pending|not yet established|not established)$/i.test(text)
    ) {
      return "";
    }

    return text;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (Array.isArray(value)) {
    return [...new Set(
      value.map(item =>
        displayWarRoomValue(item, depth + 1)
      ).filter(Boolean)
    )].join(" / ");
  }

  if (typeof value !== "object") {
    return "";
  }

  const status = typeof value.status === "string"
    ? value.status.trim()
    : "";

  if (
    /UNAVAILABLE|UNSUPPORTED|NOT_ESTABLISHED|INSUFFICIENT|PENDING|UNKNOWN/i.test(status)
  ) {
    return "";
  }

  // Prefer explicitly supplied descriptive values.
  // Do not serialize raw evidence or metadata.

  for (const key of [
    "displayValue",
    "displayName",
    "label",
    "name",
    "value",
    "description",
    "summary"
  ]) {
    const text = displayWarRoomValue(
      value[key],
      depth + 1
    );

    if (text) return text;
  }

  // Handle the structured identity object observed
  // in the browser rendering exception.

  if (value.personnelAdaptive === true) {
    return "Personnel-adaptive";
  }

  // A false flag alone does not establish a scheme.
  // Unknown structures remain unavailable.

  return "";
}

function safeWarRoomRows(rows) {
  if (!Array.isArray(rows)) return [];

  return rows.map(([label, value]) => [
    displayWarRoomValue(label),
    displayWarRoomValue(value)
  ]).filter(([label, value]) => label && value);
}

function DataList({ rows, empty }) {
  const safeRows = safeWarRoomRows(rows);

  return safeRows.length ? (
    <dl>
      {safeRows.map(([label, value], index) => (
        <div key={`${label}:${index}`}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  ) : <p>{empty}</p>;
}

// BETA-13: one chronological order and label rule for all draft capital (see utils/draftCapitalOrdering.js).
function CapitalList({ picks, team, capitalIndex, teamName }) {
  return <div className="p28-capital-list">{sortDraftCapital(picks, capitalIndex).map((pick) => <article key={pick.id}>
    <strong>{draftCapitalPositionLabel(pick, capitalIndex, { withYear: true })}</strong>
    <span>{draftCapitalOwnership(pick, team?.id, teamName).label}</span>
    <small>{pick?.player ? `Selected ${pick.player.name}` : "Available"}</small>
  </article>)}</div>;
}

// BETA-07E: "My Team" returns the War Room to the user's franchise. One button for a
// single controlled team; one button per franchise when the user controls several.
function MyTeamControl({ team, myTeams = [], onMyTeam }) {
  if (!myTeams.length || typeof onMyTeam !== "function") return null;
  if (myTeams.length === 1) {
    const mine = myTeams[0];
    const active = String(mine.id) === String(team?.id);
    return <div className="p28-my-team" data-tour="my-team"><button type="button" className={active ? "is-active" : ""} aria-pressed={active} onClick={() => onMyTeam(mine.id)} title={`Return to the ${mine.name} front office`}>My Team</button></div>;
  }
  return <div className="p28-my-team" role="group" aria-label="My Teams" data-tour="my-team"><span>My Teams</span>{myTeams.map((mine) => { const active = String(mine.id) === String(team?.id); return <button type="button" key={mine.id} className={active ? "is-active" : ""} aria-pressed={active} onClick={() => onMyTeam(mine.id)}>{mine.name}</button>; })}</div>;
}

export default function P28TeamWarRoomWorkspace({ team, teams, onTeamChange, myTeams = [], onMyTeam, view: controlledView, onViewChange, teamPicks = [], allPicks = [], queuedPlayers = [], availablePlayers = [], rankOf = null, onSelectPlayer = null }) {
  // The selected subtab lives in the Draft Operations Center when provided, so it
  // survives team changes and workspace switches.
  const [localView, setLocalView] = useState("overview");
  const view = controlledView || localView;
  const setView = typeof onViewChange === "function" ? onViewChange : setLocalView;
  const intelligence = useMemo(() => resolveSportsTeamIntelligence(team), [team]);
  const needs = intelligence?.needs?.sorted || [];
  const fields = intelligence?.frontOffice?.fields || {};
  const directory = normalizedPeople(intelligence?.frontOffice);
  const personnel = [
    ["Ownership", fields.owner?.value || intelligence?.organization?.owner], ["President", fields.president?.value || intelligence?.organization?.president],
    ["Football operations", fields.presidentFootballOperations?.value], ["General manager", fields.generalManager?.value || intelligence?.organization?.generalManager],
    ["Head coach", fields.headCoach?.value || intelligence?.organization?.headCoach], ["Offensive coordinator", fields.offensiveCoordinator?.value || intelligence?.organization?.offensiveCoordinator],
    ["Defensive coordinator", fields.defensiveCoordinator?.value || intelligence?.organization?.defensiveCoordinator], ["Special teams coordinator", fields.specialTeamsCoordinator?.value],
  ].filter(([, value]) => value && value !== "Not yet established");
  const identity = [
    ["Draft philosophy", intelligence?.identity?.teamBuildingStyle], ["Risk tolerance", intelligence?.identity?.riskTolerance],
    ["Offensive system", describeTeamSystem(intelligence?.identity?.offensiveScheme) || intelligence?.identity?.offensiveScheme], ["Defensive system", describeTeamSystem(intelligence?.identity?.defensiveScheme) || intelligence?.identity?.defensiveScheme],
    ["Competitive window", intelligence?.organization?.competitiveWindow],
  ].filter(([, value]) => value && value !== "Not yet established");
  // Shared resolvers: session-level ownership wins over the shared base draft_pick row.
  const originalTeamId = pickOriginalTeamId;
  const currentTeamId = pickCurrentTeamId;
  const originalAssets = allPicks.filter((pick) => String(originalTeamId(pick)) === String(team?.id));
  const tradedAway = originalAssets.filter((pick) => String(currentTeamId(pick)) !== String(team?.id));
  const draftYear = allPicks.find((pick) => pick?.draft_pick?.year)?.draft_pick?.year ?? null;
  const capitalIndex = buildDraftCapitalIndex(allPicks, draftYear);
  const teamName = (id) => teams.find((item) => String(item.id) === String(id))?.name || null;
  const drafted = sortDraftCapital(teamPicks.filter((pick) => pick?.player), capitalIndex);
  const capitalSummary = [["Day 1", 1], ["Day 2", 2], ["Day 3", 3]].map(([label, day]) => [label, teamPicks.filter((pick) => day === 1 ? Number(pick?.draft_pick?.round) === 1 : day === 2 ? [2, 3].includes(Number(pick?.draft_pick?.round)) : Number(pick?.draft_pick?.round) >= 4).length]);

  return <div className="p28-war-room" data-tour="war-room">
    <header><div><span>{myTeams.some((mine) => String(mine.id) === String(team?.id)) ? "YOUR FRONT OFFICE" : "TEAM WAR ROOM"}</span><h2>{team?.name || "Select a team"}</h2></div><div className="p28-war-room__team-controls"><MyTeamControl team={team} myTeams={myTeams} onMyTeam={onMyTeam} /><select aria-label="War Room team" value={team?.id || ""} onChange={(event) => onTeamChange(event.target.value)}>{teams.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div></header>
    <nav className="p28-war-tabs" aria-label="Team War Room sections">{TABS.map(([key, label]) => <button type="button" key={key} className={view === key ? "is-active" : ""} onClick={() => setView(key)}>{label}{key === "queue" ? ` (${queuedPlayers.length})` : ""}</button>)}</nav>
    {/* BETA-13: the Top Need / Draft Capital summary belongs to Overview only; other tabs open on their own content. */}
    {view === "overview" ? <div className="p28-war-metrics"><div><span>TOP NEED</span><strong>{needs[0]?.position || "Not established"}</strong></div><div><span>DRAFT CAPITAL</span><strong>{teamPicks.length} picks</strong></div></div> : null}
    {view === "overview" ? <><section className="p28-organization"><div><span>TEAM STRATEGY</span><h3>Front Office Profile</h3></div><DataList rows={[["General manager", personnel.find(([role]) => role === "General manager")?.[1]], ["Head coach", personnel.find(([role]) => role === "Head coach")?.[1]], ...identity.slice(0, 2)].filter(([, value]) => value)} empty="Front office information is not available yet." /></section><h3>Top Team Needs</h3><NeedsList needs={needs.slice(0, 5)} /></> : null}
    {view === "needs" ? <><h3>Team Needs</h3><NeedsList needs={needs} /></> : null}
    {view === "drafted" ? <section className="p28-organization"><div><span>DRAFT RESULTS</span><h3>Drafted Players</h3></div>{drafted.length ? <div className="p28-capital-list">{drafted.map((pick) => <article key={pick.id}><strong>{pick.player?.name}</strong><span>{pick.player?.position} · {pick.player?.college || pick.player?.school || "School unavailable"}</span><small>{draftCapitalPositionLabel(pick, capitalIndex)}</small></article>)}</div> : <p>This team has not made a selection yet.</p>}</section> : null}
    {view === "identity" ? <section className="p28-organization"><div><span>FOOTBALL IDENTITY</span><h3>Team Identity</h3></div><DataList rows={identity} empty="Team identity information is not available yet." /></section> : null}
    {view === "frontoffice" ? <><section className="p28-organization"><div><span>LEADERSHIP</span><h3>Front Office Leadership</h3></div><DataList rows={personnel} empty="Front office information is not available yet." /><small>{intelligence?.frontOffice?.freshness?.asOf ? `Verified ${intelligence.frontOffice.freshness.asOf}` : "Last updated: unavailable"}</small></section><section className="p28-organization"><div><span>PERSONNEL DIRECTORY</span><h3>Football operations & coaching staff</h3></div><DataList rows={directory.map(({ role, name }) => [role, name])} empty="No additional staff information is available." /></section></> : null}
    {view === "fits" ? <P28TeamGoodFits team={team} teamPicks={teamPicks} players={availablePlayers} rankOf={rankOf} onSelectPlayer={onSelectPlayer} /> : null}
    {view === "depth" ? <P28TeamDepthChart team={team} /> : null}
    {view === "tendencies" ? <P28TeamTendencies team={team} /> : null}
    {view === "capital" ? <div className="p28-draft-capital"><section className="p28-capital-summary">{capitalSummary.map(([label, count]) => <div key={label}><span>{label}</span><strong>{count}</strong></div>)}</section><section className="p28-organization"><div><span>CURRENT OWNERSHIP</span><h3>Draft Picks</h3></div><CapitalList picks={teamPicks} team={team} capitalIndex={capitalIndex} teamName={teamName} /></section>{tradedAway.length ? <section className="p28-organization"><div><span>TRADED AWAY</span><h3>Traded Picks</h3></div><div className="p28-capital-list">{sortDraftCapital(tradedAway, capitalIndex).map((pick) => <article key={pick.id}><strong>{draftCapitalPositionLabel(pick, capitalIndex, { withYear: true })}</strong><span>Current owner: {pick?.team?.name || "Unknown"}</span><small>{pick?.player ? `Selected ${pick.player.name}` : "Available"}</small></article>)}</div></section> : null}</div> : null}
    {view === "queue" ? <section className="p28-organization"><div><span>YOUR PROSPECTS</span><h3>Draft Queue</h3></div>{queuedPlayers.length ? <div className="p28-capital-list">{queuedPlayers.map((player, index) => <article key={player.id}><strong>{index + 1}. {player.name}</strong><span>{player.position} · {player.school || player.college || "School unavailable"}</span><small>{player.drafted ? "Drafted" : "Available"}</small></article>)}</div> : <p>No prospects are queued for this team. Add and reorder players from the Draft Queue beside the Big Board.</p>}</section> : null}
  </div>;
}


function displayNeedReason(need) {
  const reason = typeof need?.reason === "string" ? need.reason.trim() : "";
  if (!reason) return "Team need";
  return reason
    .replace(/Highest-priority need entering the draft context\.?/gi, "Top priority")
    .replace(/Roster-derived need score; supporting player-level evaluation completeness is reported separately\.?/gi, "Roster need")
    .replace(/Roster-derived/gi, "Roster-based")
    .replace(/Maintained context/gi, "Team assessment");
}
function NeedsList({ needs }) {
  const supported = needs.filter((need) => need.source !== "UNAVAILABLE");
  return <div className="p28-need-list">{supported.map((need) => <div key={need.position}><span>{need.position}</span><i><b style={{ width: `${Math.max(0, Math.min(100, Number(need.score) || 0))}%` }} /></i><small>{displayNeedReason(need)}</small></div>)}{!supported.length ? <p>Team needs are not available yet.</p> : null}</div>;
}
