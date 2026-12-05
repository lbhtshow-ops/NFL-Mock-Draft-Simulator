import { useEffect, useMemo, useRef, useState } from "react";

import DraftProspectIntelligenceWorkspace from "./DraftProspectIntelligenceWorkspace";
import DraftWire from "./DraftWire";
import CanonicalFIEEvidencePanel from "./CanonicalFIEEvidencePanel";
import { resolveSportsCanonicalNFLTeamIntelligence, resolveSportsDraftDecision, resolveSportsDraftWire, resolveSportsFIEApplicationContext, resolveSportsProspectIntelligence, resolveSportsTeamIntelligence } from "../../data/sportsIntelligence/SportsIntelligenceEngine";
import { getNFLRosterByTeam } from "../../data/footballIntelligence/nfl/rosters";
import { teamProfiles } from "../draftV3/WarRoom/WarRoomData";
import "../../styles/draft-operations-next.css";
import { STANDARD_SPEED_DELAYS } from "../../utils/draftSpeed.js";

const WAR_ROOM_TABS = [
  { id: "overview", label: "Overview" },
  { id: "needs", label: "Needs" },
  { id: "roster", label: "Roster" },
  { id: "drafted", label: "Drafted" },
  { id: "intel", label: "Intel" },
  { id: "identity", label: "Identity" },
  { id: "front-office", label: "Front Office" },
  { id: "capital", label: "Draft Capital" },
  { id: "queue", label: "Queue" },
];

const ROSTER_POSITION_ORDER = ["QB", "RB", "WR", "TE", "OT", "IOL", "C", "G", "EDGE", "DE", "DT", "DL", "LB", "CB", "S", "K", "P", "LS"];

function resolveTeamAbbreviation(team) {
  const direct = team?.abbreviation || team?.abbr || team?.short_name || team?.code;
  if (direct) return String(direct).toUpperCase();

  const teamName = String(team?.name || "").trim().toLowerCase();
  if (!teamName) return "";

  const match = Object.values(teamProfiles).find((profile) => {
    const profileName = String(profile?.name || "").toLowerCase();
    return profileName === teamName || profileName.endsWith(` ${teamName}`);
  });

  return match?.abbreviation || "";
}


function teamLogo(team) {
  if (!team?.name) return null;
  return `/logos/nfl/${team.name.toLowerCase()}.png`;
}

function normalizeNeedPosition(position) {
  if (position === "DE") return "EDGE";
  if (position === "DL") return "DT";
  if (position === "OL") return "IOL";
  return position;
}

function needClass(score) {
  if (score >= 90) return "critical";
  if (score >= 75) return "high";
  if (score >= 60) return "moderate";
  if (score >= 40) return "low";
  return "depth";
}

function formatPick(pick) {
  if (!pick?.draft_pick) return "--";
  return `${pick.draft_pick.round}.${String(pick.draft_pick.pick_number).padStart(2, "0")}`;
}

function playerGrade(player, getProspectGrade) {
  const raw = getProspectGrade?.(player);
  if (raw === null || raw === undefined || raw === "") return "--";
  const value = Number(raw);
  return Number.isFinite(value) ? value : "--";
}

const SPEED_OPTIONS = [
  { id: "slow", label: "Slow", delay: 2200 },
  { id: "normal", label: "Normal", delay: 1400 },
  { id: "fast", label: "Fast", delay: 800 },
  { id: "very-fast", label: "Very Fast", delay: STANDARD_SPEED_DELAYS.veryFast },
];

function formatClock(seconds) {
  if (!Number.isFinite(seconds)) return "--";
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return minutes > 0 ? `${minutes}:${String(remaining).padStart(2, "0")}` : `${remaining}s`;
}

function coverageLabel(classification) {
  return String(classification || "UNAVAILABLE").replaceAll("_", " ");
}

function labelizeRosterPhase(value) {
  return String(value || "").replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function CoverageBadge({ state, compact = false }) {
  const classification = state?.classification || state || "UNAVAILABLE";
  return <span className={`next-coverage-badge is-${String(classification).toLowerCase().replaceAll("_", "-")} ${compact ? "is-compact" : ""}`}>{coverageLabel(classification)}</span>;
}

// INT-2D.3 canonical War Room presentation
// INT-2D.3 RC3 render-safety repair
function formatCanonicalIntelligenceValue(value, fallback = "Not yet established") {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    const values = value.map((entry) => formatCanonicalIntelligenceValue(entry, "")).filter(Boolean);
    return values.length ? values.join(" / ") : fallback;
  }
  if (typeof value === "object") {
    const scalarEntries = Object.entries(value)
      .filter(([, entry]) => entry !== null && entry !== undefined && entry !== "" && typeof entry !== "object")
      .map(([key, entry]) => {
        const label = key
          .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
          .replaceAll("_", " ")
          .replace(/\bw/g, (letter) => letter.toUpperCase());
        return `${label}: ${entry}`;
      });
    return scalarEntries.length ? scalarEntries.join(" / ") : fallback;
  }
  return fallback;
}

function canonicalFieldText(field, fallback = "Not yet established") {
  return formatCanonicalIntelligenceValue(field?.value, fallback);
}

function canonicalEvidenceLabel(field) {
  const parts = [field?.classification, field?.sourceType].filter(Boolean);
  return parts.length ? parts.join(" / ").replaceAll("_", " ") : "Canonical FIE";
}

// INT-2D.5 War Room presentation cleanup
// INT-2D.5 RC3 user-facing metadata cleanup
function canonicalFieldHasValue(field) {
  const value = field?.value;
  if (value === null || value === undefined || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

function canonicalFieldRow(label, field, fallback = null) {
  const hasCanonicalValue = canonicalFieldHasValue(field);
  if (!hasCanonicalValue && (fallback === null || fallback === undefined || fallback === "" || fallback === "Not yet established")) {
    return null;
  }
  return {
    label,
    value: hasCanonicalValue ? canonicalFieldText(field) : formatCanonicalIntelligenceValue(fallback),
    evidence: hasCanonicalValue ? canonicalEvidenceLabel(field) : "Context fallback",
  };
}

function canonicalRoleLabel(role) {
  return String(role || "Decision Maker")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\bw/g, (letter) => letter.toUpperCase());
}

function Metric({ label, value, tone = "default" }) {
  return (
    <div className={`next-metric ${tone !== "default" ? `is-${tone}` : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function NeedMeter({ need, compact = false }) {
  return (
    <div className={`next-need-row ${needClass(need.score)} ${compact ? "is-compact" : ""}`}>
      <strong className="next-need-position">{need.position}</strong>
      <div className="next-need-track"><span style={{ width: `${need.score}%` }} /></div>
      <b>{need.score}</b>
      <small>{need.label}</small>
      {!compact && need.reason ? <small>{need.reason} · {coverageLabel(need.source)}</small> : null}
    </div>
  );
}

export default function DraftOperationsCenter({
  draft,
  picks,
  filteredPlayers,
  allPlayers = [],
  currentPick,
  currentTeam,
  userControlledTeams,
  teamDirectory = [],
  paused,
  timeLeft,
  autoPickDelay,
  soundsMuted,
  positionFilter,
  positionOptions,
  searchQuery,
  selectedPlayer,
  isSelecting,
  onSelectPlayer,
  onPreviewPlayer,
  onPositionFilterChange,
  onSearchChange,
  onPause,
  onUndo,
  onTrade,
  onRestart,
  onAutoPickDelayChange,
  onToggleSound,
  draftMode = "standard",
  onSimCpuPick,
  getProspectGrade,
  getProspectTier,
  getProspectProjection,
  cpuDecision = null,
  getTeamDraftCapital,
}) {
  const [warRoomTab, setWarRoomTab] = useState("overview");
  const [queue, setQueue] = useState([]);
  const [myTeamsOpen, setMyTeamsOpen] = useState(false);
  const prospectWorkspaceRef = useRef(null);
  const timelineRef = useRef(null);
  const controlledTeams = useMemo(() => {
    const directoryById = new Map((teamDirectory || []).filter(Boolean).map((team) => [team.id, team]));
    picks.forEach((pick) => {
      if (pick?.team?.id && !directoryById.has(pick.team.id)) directoryById.set(pick.team.id, pick.team);
      if (pick?.original_team?.id && !directoryById.has(pick.original_team.id)) directoryById.set(pick.original_team.id, pick.original_team);
    });
    return (userControlledTeams || []).map((teamId) => directoryById.get(teamId)).filter(Boolean);
  }, [teamDirectory, picks, userControlledTeams]);
  const defaultWarRoomTeam = controlledTeams[0] || currentTeam || null;
  const [warRoomTeamId, setWarRoomTeamId] = useState(null);
  const warRoomTeam = useMemo(() => {
    if (warRoomTeamId) {
      const controlledMatch = controlledTeams.find((team) => team?.id === warRoomTeamId);
      if (controlledMatch) return controlledMatch;
      const inspectedTeam = picks.find((pick) => pick?.team?.id === warRoomTeamId)?.team;
      if (inspectedTeam) return inspectedTeam;
      const directoryMatch = teamDirectory.find((team) => team?.id === warRoomTeamId);
      if (directoryMatch) return directoryMatch;
    }
    return defaultWarRoomTeam;
  }, [picks, teamDirectory, controlledTeams, warRoomTeamId, defaultWarRoomTeam]);

  const selectableTeams = useMemo(() => {
    const byId = new Map();
    (teamDirectory || []).forEach((team) => { if (team?.id) byId.set(team.id, team); });
    controlledTeams.forEach((team) => { if (team?.id) byId.set(team.id, team); });
    picks.forEach((pick) => { if (pick?.team?.id) byId.set(pick.team.id, pick.team); });
    return [...byId.values()].sort((a, b) => String(a?.name || "").localeCompare(String(b?.name || "")));
  }, [teamDirectory, controlledTeams, picks]);

  const warRoomTeamAbbreviation = useMemo(() => resolveTeamAbbreviation(warRoomTeam), [warRoomTeam]);
  const warRoomTeamContext = useMemo(() => (
    warRoomTeam ? { ...warRoomTeam, abbreviation: warRoomTeamAbbreviation || warRoomTeam.abbreviation } : null
  ), [warRoomTeam, warRoomTeamAbbreviation]);
  const sportsTeamIntel = useMemo(() => resolveSportsTeamIntelligence(warRoomTeamContext), [warRoomTeamContext]);
  const canonicalTeamIntelligence = useMemo(
    () => resolveSportsCanonicalNFLTeamIntelligence(warRoomTeamContext),
    [warRoomTeamContext]
  );
  const fieApplicationContext = useMemo(
    () => resolveSportsFIEApplicationContext({
      teamIntelligence: canonicalTeamIntelligence,
      draftContext: {
        pickId: currentPick?.id ?? null,
        pickNumber: currentPick?.draft_pick?.pick_number ?? null,
        round: currentPick?.draft_pick?.round ?? null,
        selectingTeam: warRoomTeamAbbreviation || null,
      },
    }),
    [canonicalTeamIntelligence, currentPick, warRoomTeamAbbreviation]
  );
  const canonicalFIEView = fieApplicationContext?.application?.fie?.teamIntelligence || null;
  const canonicalLimitingFactors = Array.isArray(canonicalFIEView?.explanation?.limitingFactors)
    ? canonicalFIEView.explanation.limitingFactors
    : [];
  const canonicalEvidenceCoverage = Number.isFinite(canonicalFIEView?.evidenceCompleteness)
    ? `${Math.round(canonicalFIEView.evidenceCompleteness * 100)}%`
    : "Not established";

  const selectedSportsIntel = useMemo(() => resolveSportsProspectIntelligence(selectedPlayer), [selectedPlayer]);
  const needs = sportsTeamIntel?.needs || { rows: [], sorted: [], coverage: null, engineAvailable: false };
  const teamIntel = {
    connected: sportsTeamIntel?.sportsIntelligence?.footballIntelligenceAvailable || false,
    sourceClassification: sportsTeamIntel?.sourceClassification || "UNAVAILABLE",
    owner: sportsTeamIntel?.organization?.owner || "Not yet established",
    president: sportsTeamIntel?.organization?.president || "Not yet established",
    generalManager: sportsTeamIntel?.organization?.generalManager || "Not yet established",
    headCoach: sportsTeamIntel?.organization?.headCoach || "Not yet established",
    offensiveCoordinator: sportsTeamIntel?.organization?.offensiveCoordinator || "Not yet established",
    defensiveCoordinator: sportsTeamIntel?.organization?.defensiveCoordinator || "Not yet established",
    window: sportsTeamIntel?.organization?.competitiveWindow || "Not yet established",
    offensiveScheme: sportsTeamIntel?.identity?.offensiveScheme || "Not yet established",
    defensiveScheme: sportsTeamIntel?.identity?.defensiveScheme || "Not yet established",
    teamBuildingStyle: sportsTeamIntel?.identity?.teamBuildingStyle || "Not yet established",
    riskTolerance: sportsTeamIntel?.identity?.riskTolerance || "Not yet established",
    bpaPreference: sportsTeamIntel?.identity?.bpaPreference ?? null,
    needPreference: sportsTeamIntel?.identity?.needPreference ?? null,
    tradeUpWillingness: sportsTeamIntel?.identity?.tradeUpWillingness ?? null,
    tradeDownWillingness: sportsTeamIntel?.identity?.tradeDownWillingness ?? null,
    draftNotes: sportsTeamIntel?.identity?.draftNotes || [],
    decisionProfileSource: sportsTeamIntel?.identity?.sourceClassification || "UNAVAILABLE",
    gmDraftAndDevelop: sportsTeamIntel?.signals?.gmDraftAndDevelop ?? null,
    gmContinuity: sportsTeamIntel?.signals?.gmContinuity ?? null,
    coachAdaptability: sportsTeamIntel?.signals?.coachAdaptability ?? null,
    coachDevelopment: sportsTeamIntel?.signals?.coachDevelopment ?? null,
  };
  const canonicalFrontOffice = sportsTeamIntel?.frontOffice || null;
  const canonicalFootballIdentity = sportsTeamIntel?.footballIdentity || null;
  const canonicalFrontOfficeFields = canonicalFrontOffice?.fields || {};
  const canonicalIdentityFields = canonicalFootballIdentity?.fields || {};
  const canonicalDecisionMakers = canonicalFrontOffice?.decisionMakers || [];
  const canonicalCoachingStaff = canonicalFrontOffice?.coachingStaff || [];
  const canonicalOrgFreshness = canonicalFrontOffice?.freshness?.latestVerifiedAt || null;
  const canonicalIdentityFreshness = canonicalFootballIdentity?.freshness?.latestVerifiedAt || null;

  const executiveLeadershipRows = [
    canonicalFieldRow("Principal Owner", canonicalFrontOfficeFields.owner),
    canonicalFieldRow("Ownership Group", canonicalFrontOfficeFields.ownershipGroup),
    canonicalFieldRow("Chairman", canonicalFrontOfficeFields.chairman),
    canonicalFieldRow("President", canonicalFrontOfficeFields.president),
    canonicalFieldRow("Chief Executive Officer", canonicalFrontOfficeFields.chiefExecutiveOfficer),
  ].filter(Boolean);

  const footballOperationsRows = [
    canonicalFieldRow("President, Football Operations", canonicalFrontOfficeFields.presidentFootballOperations),
    canonicalFieldRow("General Manager", canonicalFrontOfficeFields.generalManager, teamIntel.generalManager),
  ].filter(Boolean);

  const coachingLeadershipRows = [
    canonicalFieldRow("Head Coach", canonicalFrontOfficeFields.headCoach, teamIntel.headCoach),
    canonicalFieldRow("Offensive Coordinator", canonicalFrontOfficeFields.offensiveCoordinator, teamIntel.offensiveCoordinator),
    canonicalFieldRow("Defensive Coordinator", canonicalFrontOfficeFields.defensiveCoordinator, teamIntel.defensiveCoordinator),
    canonicalFieldRow("Special Teams Coordinator", canonicalFrontOfficeFields.specialTeamsCoordinator),
  ].filter(Boolean);

  const primaryFootballOperationsRow =
    footballOperationsRows.find((row) => row.label === "President, Football Operations") ||
    footballOperationsRows.find((row) => row.label === "General Manager") ||
    null;

  const footballOperationsDetailRows = primaryFootballOperationsRow
    ? footballOperationsRows.filter((row) => row.label !== primaryFootballOperationsRow.label)
    : footballOperationsRows;

  const teamBuildingRows = [
    canonicalFieldRow("Personnel Preferences", canonicalIdentityFields.personnelPreferences),
    canonicalFieldRow("Team Building", canonicalIdentityFields.teamBuildingPhilosophy, teamIntel.teamBuildingStyle),
    canonicalFieldRow("Draft Philosophy", canonicalIdentityFields.draftPhilosophy),
    canonicalFieldRow("Roster Construction", canonicalIdentityFields.rosterConstructionPhilosophy),
    canonicalFieldRow("Development", canonicalIdentityFields.developmentPhilosophy),
  ].filter(Boolean);

  const continuityRows = [
    canonicalFieldRow("Staff Continuity", canonicalIdentityFields.staffContinuity),
    canonicalFieldRow("System Continuity", canonicalIdentityFields.systemContinuity),
  ].filter(Boolean);

  const warRoomCoverage = sportsTeamIntel?.coverageContract?.domains || {};
  const tabCoverage = {
    overview: { classification: "PARTIAL" },
    needs: warRoomCoverage.needs,
    roster: warRoomCoverage.roster,
    drafted: warRoomCoverage.drafted,
    intel: warRoomCoverage.draftStrategy,
    identity: warRoomCoverage.identity,
    "front-office": warRoomCoverage.organization,
    capital: warRoomCoverage.draftCapital,
    queue: warRoomCoverage.draftQueue,
  };
  const activeCoverage = tabCoverage[warRoomTab] || { classification: "UNAVAILABLE" };
  const needByPosition = useMemo(
    () => Object.fromEntries(needs.rows.map((need) => [need.position, need])),
    [needs.rows]
  );

  const completed = picks.filter((pick) => pick.player);
  const timelinePicks = picks;

  useEffect(() => {
    const timeline = timelineRef.current;
    if (!timeline || !currentPick?.id) return;

    const currentCard = Array.from(timeline.querySelectorAll("[data-timeline-pick-id]")).find(
      (card) => card.dataset.timelinePickId === String(currentPick.id)
    );

    if (!currentCard) return;

    const centeredLeft = currentCard.offsetLeft - ((timeline.clientWidth - currentCard.offsetWidth) / 2);
    const maxLeft = Math.max(0, timeline.scrollWidth - timeline.clientWidth);
    const targetLeft = Math.min(Math.max(0, centeredLeft), maxLeft);

    timeline.scrollTo({ left: targetLeft, behavior: "smooth" });
  }, [currentPick?.id]);

  const handleTimelineWheel = (event) => {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.currentTarget.scrollLeft += event.deltaY;
  };

  const userTurn = Boolean(currentPick && userControlledTeams.includes(currentPick.team.id));
  const draftProgress = picks.length ? Math.round((completed.length / picks.length) * 100) : 0;
  const currentRound = currentPick?.draft_pick?.round || "--";
  const roundPicks = picks.filter((pick) => pick?.draft_pick?.round === currentRound);
  const teamsRemainingThisRound = roundPicks.filter((pick) => !pick.player).length;
  const currentTeamPicks = picks.filter((pick) => pick?.team?.id === warRoomTeam?.id);
  const decisionPick = useMemo(() => {
    if (!warRoomTeam) return null;
    if (currentPick?.team?.id === warRoomTeam.id) return currentPick;
    return picks.find((pick) => pick?.team?.id === warRoomTeam.id && !pick?.player) || null;
  }, [currentPick, picks, warRoomTeam]);
  const selectedDraftDecision = useMemo(() => {
    if (!selectedPlayer || !warRoomTeamContext || !decisionPick) return null;
    return resolveSportsDraftDecision({
      players: [selectedPlayer],
      team: warRoomTeamContext,
      pick: decisionPick,
      teamPicks: currentTeamPicks,
    });
  }, [selectedPlayer, warRoomTeamContext, decisionPick, currentTeamPicks]);
  const selectedDecisionRecommendation = selectedDraftDecision?.recommendation || null;
  const teamDraftCapital = useMemo(() => {
    if (!warRoomTeam) return [];
    const resolved = getTeamDraftCapital?.(warRoomTeam);
    return Array.isArray(resolved) ? resolved : currentTeamPicks;
  }, [warRoomTeam, getTeamDraftCapital, currentTeamPicks]);
  const currentYearCapital = teamDraftCapital.filter((pick) => !pick.isFuturePick);
  const futureCapital = teamDraftCapital.filter((pick) => pick.isFuturePick);
  const draftedTeamPicks = currentTeamPicks.filter((pick) => pick.player);
  const recentTeamPicks = draftedTeamPicks.slice(-5).reverse();
  const currentRoster = useMemo(() => {
    if (!warRoomTeamAbbreviation) return [];
    const rosterAbbreviation = warRoomTeamAbbreviation === "LAR" ? "LA" : warRoomTeamAbbreviation;
    return getNFLRosterByTeam(rosterAbbreviation);
  }, [warRoomTeamAbbreviation]);
  const rosterSnapshot = useMemo(() => {
    const dates = currentRoster.map((player) => player?.metadata?.lastUpdated).filter(Boolean).sort();
    const phases = [...new Set(currentRoster.map((player) => player?.roster?.rosterPhase).filter(Boolean))];
    const sources = [...new Set(currentRoster.map((player) => player?.metadata?.source).filter(Boolean))];
    return { date: dates.at(-1) || null, phase: phases.length === 1 ? phases[0] : null, sources };
  }, [currentRoster]);
  const rosterGroups = useMemo(() => {
    const groups = currentRoster.reduce((result, player) => {
      const position = player?.identity?.position || "OTHER";
      if (!result[position]) result[position] = [];
      result[position].push(player);
      return result;
    }, {});

    return Object.entries(groups).sort(([positionA], [positionB]) => {
      const orderA = ROSTER_POSITION_ORDER.indexOf(positionA);
      const orderB = ROSTER_POSITION_ORDER.indexOf(positionB);
      const normalizedA = orderA === -1 ? 999 : orderA;
      const normalizedB = orderB === -1 ? 999 : orderB;
      return normalizedA - normalizedB || positionA.localeCompare(positionB);
    });
  }, [currentRoster]);
  const topNeeds = needs.sorted.filter((need) => need.score > 0).slice(0, 4);
  const availableIds = useMemo(() => new Set(allPlayers.map((player) => player.id)), [allPlayers]);
  const queuedPlayers = queue
    .map((id) => allPlayers.find((player) => player.id === id))
    .filter(Boolean);
  const draftWireFeed = useMemo(
    () => resolveSportsDraftWire({
      draft,
      currentTeam,
      currentPick,
      cpuDecision,
      fieApplicationContext,
      queueCount: queuedPlayers.length,
    }),
    [draft, currentTeam, currentPick, cpuDecision, fieApplicationContext, queuedPlayers.length]
  );

  useEffect(() => {
    setQueue((previous) => previous.filter((id) => availableIds.has(id)));
  }, [availableIds]);

  useEffect(() => {
    if (!warRoomTeamId) return;
    const exists = controlledTeams.some((team) => team?.id === warRoomTeamId)
      || teamDirectory.some((team) => team?.id === warRoomTeamId)
      || picks.some((pick) => pick?.team?.id === warRoomTeamId);
    if (!exists) setWarRoomTeamId(null);
  }, [picks, teamDirectory, controlledTeams, warRoomTeamId]);

  useEffect(() => {
    setMyTeamsOpen(false);
  }, [warRoomTeamId]);

  const selectMyTeam = (teamId) => {
    setWarRoomTeamId(teamId || null);
    setMyTeamsOpen(false);
  };

  const [mobileBoardView, setMobileBoardView] = useState("cards");

  const openDraftWorkspace = (target) => {
    if (target === "trades") { onTrade(); return; }
    if (target === "intel" && selectedPlayer) {
      prospectWorkspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (target === "war") {
      if (selectedPlayer) onPreviewPlayer(null);
      window.setTimeout(() => document.querySelector(".next-war-room")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
      return;
    }
    document.querySelector(".next-big-board")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const scrollToProspectIntelligence = () => {
    prospectWorkspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const toggleQueue = (player) => {
    setQueue((previous) =>
      previous.includes(player.id)
        ? previous.filter((id) => id !== player.id)
        : [...previous, player.id]
    );
  };


  return (
    <div className="doc-next">
      <DraftWire feed={draftWireFeed} />
      <nav className="lbht-new-workspace-nav" aria-label="Draft Room workspaces">
        <button type="button" onClick={() => openDraftWorkspace("board")}>Big Board</button>
        <button type="button" onClick={() => openDraftWorkspace("war")}>War Room</button>
        <button type="button" disabled={!selectedPlayer} onClick={() => openDraftWorkspace("intel")}>Prospect Intel</button>
        <button type="button" onClick={() => openDraftWorkspace("trades")}>Trade Center</button>
      </nav>
      {draft?.year === 2027 && draft?.preview_limited ? (
        <div className="next-runtime-coverage-note" role="status">
          <strong>Development coverage</strong>
          <span>{draft.prospect_count || allPlayers.length} researched prospects currently have enriched intelligence coverage.</span>
        </div>
      ) : null}
      <section className="next-workspace next-command-center">
        <div className="next-command-main">
          <div className="next-brand-block">
            <span className="next-kicker">LBHT Football Operations</span>
            <h1>Draft Operations Center</h1>
            <p>Live decision support powered by the Football Intelligence Platform.</p>
          </div>

          <div className="next-on-clock">
            {teamLogo(currentTeam) && <img src={teamLogo(currentTeam)} alt="" />}
            <div>
              <span>On The Clock</span>
              <strong>{currentTeam?.name || "Loading draft"}</strong>
              <small>{userTurn ? "User controlled" : "CPU controlled"} · Pick {formatPick(currentPick)} · {draftMode.replace("-", " ")}</small>
            </div>
          </div>

          <div className="next-command-actions" aria-label="Draft controls">
            <button type="button" className="primary" onClick={onPause}>{paused ? "Resume" : "Pause"}</button>
            <button type="button" onClick={onTrade}>Trade Center</button>
            <button type="button" onClick={onUndo} disabled={!completed.length}>Undo</button>
            <button type="button" className="danger" onClick={onRestart}>Restart</button>
            {!userTurn && currentPick && <button type="button" className="sim" onClick={onSimCpuPick}>Sim CPU Pick</button>}
            <button
              type="button"
              className={`next-sound-toggle ${soundsMuted ? "is-muted" : "is-on"}`}
              onClick={onToggleSound}
              aria-pressed={!soundsMuted}
              title={soundsMuted ? "Enable draft sounds" : "Mute draft sounds"}
            >
              <span aria-hidden="true">{soundsMuted ? "🔇" : "🔊"}</span>
              <strong>Sound</strong>
              <em>{soundsMuted ? "Off" : "On"}</em>
            </button>
          </div>
        </div>

        <div className="next-command-console">
          <div className="next-metrics-grid">
            <Metric label="Draft Class" value={draft?.year || "--"} />
            <Metric label="Round" value={currentRound} />
            <Metric label="Current Pick" value={formatPick(currentPick)} tone="gold" />
            <Metric label="Clock" value={paused ? "Paused" : formatClock(timeLeft)} tone={paused ? "warning" : "teal"} />
            <Metric label="Completed" value={`${completed.length}/${picks.length}`} />
            <Metric label="Teams Left" value={teamsRemainingThisRound} />
          </div>

          <div className="next-simulation-controls">
            <div className="next-speed-control">
              <span>Draft Speed</span>
              <div className="next-speed-segments" role="group" aria-label="Draft speed">
                {SPEED_OPTIONS.map((speed) => (
                  <button
                    key={speed.id}
                    type="button"
                    className={autoPickDelay === speed.delay ? "active" : ""}
                    onClick={() => onAutoPickDelayChange(speed.delay)}
                  >
                    {speed.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="next-mode-status next-mode-status-compact" aria-label={`Draft mode: ${draftMode}`}>
              <span>Mode</span>
              <strong><i aria-hidden="true" />{draftMode === "broadcast" ? "Broadcast" : draftMode.charAt(0).toUpperCase() + draftMode.slice(1)}</strong>
            </div>
          </div>
        </div>

        <div className="next-progress-line">
          <span style={{ width: `${draftProgress}%` }} />
        </div>

      </section>

      <section className="next-workspace next-timeline-workspace next-timeline-compact" aria-label="Draft timeline">
        <div className="next-timeline-heading">
          <div>
            <span className="next-kicker">Draft Timeline</span>
            <small>Recent picks · on the clock · upcoming teams</small>
          </div>
          <div className="next-timeline-actions">
            <span><strong>{draftProgress}%</strong> complete</span>
          </div>
        </div>
        <div
          className="next-timeline"
          ref={timelineRef}
          onWheel={handleTimelineWheel}
          tabIndex={0}
          aria-label="Scrollable draft history and upcoming picks"
        >
          {timelinePicks.map((pick) => {
            const isCurrent = pick.id === currentPick?.id;
            const isInspected = pick?.team?.id === warRoomTeam?.id;
            const isUserControlled = Boolean(pick?.team?.id && userControlledTeams.includes(pick.team.id));
            const playerSchool = pick.player?.school || pick.player?.college || "";
            return (
              <button
                key={pick.id}
                type="button"
                data-timeline-pick-id={pick.id}
                className={`next-timeline-pick ${pick.player ? "complete" : ""} ${isCurrent ? "current" : ""} ${isInspected ? "inspected" : ""}`}
                onClick={() => pick?.team?.id && setWarRoomTeamId(pick.team.id)}
                aria-pressed={isInspected}
                title={`Open ${pick.team?.name || "team"} War Room`}
              >
                <span>{formatPick(pick)}</span>
                <strong className={isUserControlled ? "next-timeline-user-team" : undefined}>{pick.team?.name || "Team"}</strong>
                {pick.player ? (
                  <>
                    <small className="next-timeline-player">{pick.player.name}</small>
                    <em>{[pick.player.position, playerSchool].filter(Boolean).join(" · ")}</em>
                  </>
                ) : (
                  <small>{isCurrent ? "ON THE CLOCK" : "Upcoming"}</small>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className={`next-decision-grid ${selectedPlayer ? "has-selected-prospect" : ""}`}>
        <div className="next-workspace next-big-board">
          <div className="next-workspace-header">
            <div>
              <span className="next-kicker">Decision Workspace</span>
              <h2>Big Board</h2>
            </div>
            <div className="next-header-meta">
              <strong>{filteredPlayers.length}</strong>
              <span>Available prospects</span>
            </div>
          </div>

          <div className="next-board-tools">
            <div className="next-search-field">
              <input
                aria-label="Search prospects"
                value={searchQuery}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Search player or school"
              />
              {searchQuery ? (
                <button
                  type="button"
                  className="next-search-clear"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear prospect search"
                  title="Clear search"
                >
                  ×
                </button>
              ) : null}
            </div>
            <select
              aria-label="Filter by position"
              value={positionFilter?.value || "ALL"}
              onChange={(event) => onPositionFilterChange(positionOptions.find((option) => option.value === event.target.value))}
            >
              {positionOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>

          {selectedPlayer ? (
            <button type="button" className="next-mobile-prospect-jump" onClick={scrollToProspectIntelligence}>
              View {selectedPlayer.name || "Prospect"} Intel ↓
            </button>
          ) : null}

          <div className="lbht-mobile-board-switch" role="group" aria-label="Mobile Big Board layout">
            <button type="button" aria-pressed={mobileBoardView === "cards"} onClick={() => setMobileBoardView("cards")}>Cards</button>
            <button type="button" aria-pressed={mobileBoardView === "compact"} onClick={() => setMobileBoardView("compact")}>Compact</button>
          </div>
          <div className={`next-board-scroll lbht-board-view-${mobileBoardView}`}>
            <table className="next-board-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Prospect</th>
                  <th>Intel Grade</th>
                  <th>Tier</th>
                  <th>Projection</th>
                  <th>Need</th>
                  <th>Queue</th>
                  <th aria-label="Draft action" />
                </tr>
              </thead>
              <tbody>
                {filteredPlayers.map((player) => {
                  const selected = selectedPlayer?.id === player.id;
                  const need = needByPosition[normalizeNeedPosition(player.position)] || { score: 0, label: "Depth" };

                  return (
                    <tr key={player.id} className={selected ? "selected" : ""} onClick={() => onPreviewPlayer(player)}>
                      <td className="rank-cell" data-label="Rank">#{player.rank}</td>
                      <td className="player-cell" data-label="Prospect">
                        <strong>{player.name}</strong>
                        <span>{player.position} · {player.school || player.college || "School pending"}</span>
                      </td>
                      <td className="grade-cell" data-label="Intel Grade">{playerGrade(player, getProspectGrade)}</td>
                      <td data-label="Tier">{getProspectTier(player)}</td>
                      <td data-label="Projection">{getProspectProjection(player)}</td>
                      <td data-label="Need">
                        <span className={`next-need-badge ${needClass(need.score)}`}>{need.score || "--"}</span>
                      </td>
                      <td data-label="Queue">
                        <button
                          type="button"
                          className={`next-queue-btn ${queue.includes(player.id) ? "active" : ""}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleQueue(player);
                          }}
                          aria-label={queue.includes(player.id) ? `Remove ${player.name} from queue` : `Add ${player.name} to queue`}
                        >
                          {queue.includes(player.id) ? "Queued" : "+ Queue"}
                        </button>
                      </td>
                      <td data-label="Draft" className="lbht-mobile-draft-actions">
                        <button type="button" className="lbht-mobile-intel-action" onClick={(event) => { event.stopPropagation(); onPreviewPlayer(player); }}>View Intel</button>
                        <button
                          type="button"
                          disabled={!userTurn || isSelecting}
                          onClick={(event) => {
                            event.stopPropagation();
                            onSelectPlayer(player);
                          }}
                        >
                          {isSelecting ? "Selecting" : "Draft"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <section className="next-workspace next-draft-intelligence-strip next-team-context-strip" aria-label="Sports Intelligence team context">
          <div className="next-team-context-intel">
            <span className="next-kicker">Sports Intelligence · CPU Front Office</span>
            <strong>{cpuDecision?.available && cpuDecision?.recommendation
              ? `${cpuDecision.team?.name || "CPU Team"}: ${cpuDecision.recommendation.name}`
              : `${currentTeam?.name || "Draft"} front-office context`}</strong>
            <p>{cpuDecision?.available && cpuDecision?.recommendation
              ? (cpuDecision.recommendation.reasons?.slice(0, 2).join(" · ") || "Sports Intelligence decision support selected the best available organizational fit.")
              : "Select any NFL team to inspect its War Room context."}</p>
          </div>

          <div className="next-team-context-intel next-canonical-fie-assessment" aria-label="Canonical FIE Team Assessment">
            <span className="next-kicker">Canonical FIE Team Assessment</span>
            <strong>{canonicalFIEView?.summary || "Canonical team summary is not established for this context."}</strong>
            <div className="next-draft-intelligence-metrics">
              <span><small>State</small><b>{canonicalFIEView?.state || "Not established"}</b></span>
              <span><small>Evidence Coverage</small><b>{canonicalEvidenceCoverage}</b></span>
              <span><small>Team Strength</small><b>{canonicalFIEView?.overallStrength ?? "Model pending"}</b></span>
              <span><small>Confidence</small><b>{canonicalFIEView?.confidence ?? "Not established"}</b></span>
            </div>
            {canonicalLimitingFactors.length ? (
              <p>Limiting factors: {canonicalLimitingFactors.join(" / ")}</p>
            ) : (
              <p>Limiting factors: none currently reported by the canonical FIE result.</p>
            )}
          </div>

          {cpuDecision?.available && cpuDecision?.recommendation ? (
            <div className="next-draft-intelligence-metrics">
              <span><small>Path</small><b>{coverageLabel(cpuDecision?.execution?.classification)}</b></span>
              <span><small>Decision</small><b>{cpuDecision.recommendation.decisionScore ?? "--"}</b></span>
              <span><small>Confidence</small><b>{cpuDecision.recommendation.confidence ?? "--"}{Number.isFinite(cpuDecision.recommendation.confidence) ? "%" : ""}</b></span>
              <span><small>Position</small><b>{cpuDecision.recommendation.position || "--"}</b></span>
            </div>
          ) : null}
          {cpuDecision?.execution?.decisionIntelligence?.materialFactors?.length ? (
            <p>{cpuDecision.execution.decisionIntelligence.materialFactors
              .slice(0, 2)
              .map((entry) => coverageLabel(entry.factor))
              .join(" · ")}</p>
          ) : null}

          <div className="next-team-context-controls">
            <label>
              <span>View NFL Team</span>
              <select
                value={warRoomTeam?.id || ""}
                onChange={(event) => setWarRoomTeamId(Number(event.target.value) || null)}
                aria-label="Select NFL team to display in War Room"
              >
                {selectableTeams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
              </select>
            </label>
            {controlledTeams.length ? (
              <div className="next-my-teams-control next-team-context-my-teams">
                <button
                  type="button"
                  className="next-my-teams-trigger"
                  onClick={() => controlledTeams.length > 1 ? setMyTeamsOpen((open) => !open) : selectMyTeam(controlledTeams[0]?.id)}
                  aria-haspopup={controlledTeams.length > 1 ? "menu" : undefined}
                  aria-expanded={controlledTeams.length > 1 ? myTeamsOpen : undefined}
                >
                  My {controlledTeams.length > 1 ? "Teams" : "Team"}{controlledTeams.length > 1 ? " ▾" : ""}
                </button>
                {controlledTeams.length > 1 && myTeamsOpen ? (
                  <div className="next-my-teams-menu" role="menu">
                    {controlledTeams.map((team) => (
                      <button key={team.id} type="button" role="menuitem" onClick={() => selectMyTeam(team.id)}>
                        <strong>{team.name}</strong>
                        {team.id === warRoomTeam?.id ? <span>Viewing</span> : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        {!selectedPlayer ? (
        <aside className="next-workspace next-war-room">
          <div className="next-workspace-header next-war-header">
            <div>
              <span className="next-kicker">Team Intelligence</span>
              <h2>War Room</h2>
            </div>
            <div className="next-war-coverage-status">
              <CoverageBadge state={activeCoverage} />
              <small>{sportsTeamIntel?.coverageContract?.version || "Coverage pending"}</small>
            </div>
          </div>

          <div className="next-war-team next-war-team-premium">
            {teamLogo(warRoomTeam) && <img src={teamLogo(warRoomTeam)} alt="" />}
            <div className="next-war-team-identity">
              <span className="next-war-team-label">{warRoomTeam?.id === defaultWarRoomTeam?.id ? "Your Front Office" : "Viewing Front Office"}</span>
              <strong>{warRoomTeam?.name || "Team"}</strong>
              <span>{teamIntel.window}</span>
            </div>
            <div className="next-war-team-summary">
              <span><small>Top Need</small><b>{topNeeds[0]?.position || "--"} {topNeeds[0]?.score || ""}</b></span>
              <span><small>Build Style</small><b>{String(teamIntel.teamBuildingStyle).replaceAll("-", " ")}</b></span>
            </div>
          </div>

          <div className="next-war-tabs" role="tablist" aria-label="War Room views">
            {WAR_ROOM_TABS.map((tab) => (
              <button
                type="button"
                role="tab"
                aria-selected={warRoomTab === tab.id}
                className={warRoomTab === tab.id ? "active" : ""}
                key={tab.id}
                onClick={() => setWarRoomTab(tab.id)}
              >
                <span>{tab.id === "queue" ? `Draft Queue (${queuedPlayers.length})` : tab.label}</span>
                <i className={`next-tab-coverage is-${String(tabCoverage[tab.id]?.classification || "UNAVAILABLE").toLowerCase().replaceAll("_", "-")}`} aria-hidden="true" />
              </button>
            ))}
          </div>

          <div className="next-war-coverage-legend" aria-label="War Room intelligence coverage">
            <span>Coverage</span>
            <CoverageBadge state="CANONICAL" compact />
            <CoverageBadge state="ROSTER_DERIVED" compact />
            <CoverageBadge state="MDS_RUNTIME" compact />
            <CoverageBadge state="TRANSITIONAL" compact />
            <CoverageBadge state="UNAVAILABLE" compact />
          </div>

          <div className="next-war-content">
            {warRoomTab === "overview" && (
              <div className="next-war-overview next-war-overview-premium">
                <section className="next-war-card next-war-leadership-card">
                  <div className="next-war-card-title"><h3>Front Office</h3><span>Organization</span></div>
                  <dl>
                    <div><dt>General Manager <CoverageBadge state={warRoomCoverage.organization?.fields?.generalManager} compact /></dt><dd>{formatCanonicalIntelligenceValue(teamIntel.generalManager)}</dd></div>
                    <div><dt>Head Coach <CoverageBadge state={warRoomCoverage.organization?.fields?.headCoach} compact /></dt><dd>{formatCanonicalIntelligenceValue(teamIntel.headCoach)}</dd></div>
                    <div><dt>Offense</dt><dd>{formatCanonicalIntelligenceValue(teamIntel.offensiveScheme)}</dd></div>
                    <div><dt>Defense</dt><dd>{formatCanonicalIntelligenceValue(teamIntel.defensiveScheme)}</dd></div>
                  </dl>
                </section>

                <section className="next-war-card next-war-needs-summary">
                  <div className="next-war-card-title"><h3>Priority Needs</h3><span>Team Intelligence · 0–100</span></div>
                  <div className="next-needs-stack">
                    {topNeeds.length ? topNeeds.map((need) => <NeedMeter key={need.position} need={need} compact />) : <p className="next-empty">Need evaluation pending.</p>}
                  </div>
                </section>

                <section className="next-war-card next-war-decision-card">
                  <div className="next-war-card-title"><h3>Draft Decision Profile</h3><span>{teamIntel.decisionProfileSource === "TRANSITIONAL_DECISION_PROFILE" ? "Team profile" : "Transitional baseline"}</span></div>
                  <div className="next-signal-grid next-signal-grid-profile">
                    <Metric label="BPA" value={teamIntel.bpaPreference ?? "--"} />
                    <Metric label="Need" value={teamIntel.needPreference ?? "--"} />
                    <Metric label="Trade Up" value={teamIntel.tradeUpWillingness ?? "--"} />
                    <Metric label="Trade Down" value={teamIntel.tradeDownWillingness ?? "--"} />
                  </div>
                </section>
              </div>
            )}

            {warRoomTab === "needs" && (
              <section className="next-war-card next-needs-card">
                <div className="next-war-card-title">
                  <div><h3>Position Need Evaluation</h3><p>Need is evaluated independently from player quality.</p></div>
                  <span>{needs.engineAvailable ? "Roster engine" : "Context fallback"}</span>
                </div>
                <div className="next-needs-stack full">
                  {needs.sorted.map((need) => <NeedMeter key={need.position} need={need} />)}
                </div>
              </section>
            )}

            {warRoomTab === "roster" && (
              <section className="next-war-card next-roster-card">
                <div className="next-war-card-title">
                  <div><h3>Roster & Depth</h3><p>{rosterSnapshot.phase ? `${labelizeRosterPhase(rosterSnapshot.phase)} roster snapshot` : "Roster snapshot"}{rosterSnapshot.date ? ` · updated ${rosterSnapshot.date}` : ""}. Starter labels appear only when the source verifies them.</p></div>
                  <span>{currentRoster.length ? `${currentRoster.length} players` : "Coverage pending"}</span>
                </div>
                {rosterGroups.length ? (
                  <div className="next-roster-groups">
                    {rosterGroups.map(([position, playersAtPosition]) => (
                      <div className="next-roster-position" key={position}>
                        <div className="next-roster-position-heading"><strong>{position}</strong><span>{playersAtPosition.length}</span></div>
                        <div className="next-roster-player-list">
                          {playersAtPosition.map((player) => (
                            <div className="next-roster-player" key={player.playerId}>
                              <span>
                                <strong>{player.identity?.playerName || "Player name pending"}</strong>
                                <small>{player.roster?.status || "Active"}{Number.isFinite(player.identity?.experience) ? ` · ${player.identity.experience} yrs` : ""}</small>
                              </span>
                              <em>{player.roster?.starter === true ? "Verified starter" : player.roster?.starter === false ? "Reserve / roster" : player.roster?.rosterRole || "Depth role unverified"}</em>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : <p className="next-empty">Current roster data is not connected for this franchise yet.</p>}
              </section>
            )}

            {warRoomTab === "drafted" && (
              <section className="next-war-card next-drafted-card">
                <div className="next-war-card-title">
                  <div><h3>Drafted Players</h3><p>Selections made by {warRoomTeam?.name || "this team"} in the current draft.</p></div>
                  <span>{draftedTeamPicks.length} selected</span>
                </div>
                <div className="next-drafted-list">
                  {draftedTeamPicks.length ? draftedTeamPicks.map((pick) => (
                    <button key={pick.id} type="button" onClick={() => pick.player && onPreviewPlayer(pick.player)}>
                      <b>{formatPick(pick)}</b>
                      <span><strong>{pick.player?.name || "Selection pending"}</strong><small>{pick.player?.position || "--"} · {pick.player?.school || pick.player?.college || "School pending"}</small></span>
                      <em>Round {pick.draft_pick?.round || "--"}</em>
                    </button>
                  )) : <p className="next-empty">This team has not made a selection yet.</p>}
                </div>
              </section>
            )}

            {warRoomTab === "intel" && (
              <div className="next-war-overview next-team-intel-tab">
                <CanonicalFIEEvidencePanel teamAbbreviation={warRoomTeamAbbreviation} />
                <section className="next-war-card">
                  <div className="next-war-card-title"><h3>Team Intelligence</h3><span>{sportsTeamIntel?.sourceClassification || "Coverage pending"}</span></div>
                  <div className="next-intel-summary-grid">
                    <div><span>Build Style</span><strong>{String(teamIntel.teamBuildingStyle).replaceAll("-", " ")}</strong></div>
                    <div><span>Risk Profile</span><strong>{teamIntel.riskTolerance}</strong></div>
                    <div><span>Competitive Window</span><strong>{teamIntel.window}</strong></div>
                    <div><span>Top Need</span><strong>{topNeeds[0]?.position || "Pending"}</strong></div>
                  </div>
                </section>
                <section className="next-war-card">
                  <div className="next-war-card-title"><h3>Draft Strategy Signals</h3><span>Decision context</span></div>
                  <div className="next-signal-grid next-signal-grid-profile">
                    <Metric label="BPA" value={teamIntel.bpaPreference ?? "--"} />
                    <Metric label="Need" value={teamIntel.needPreference ?? "--"} />
                    <Metric label="Trade Up" value={teamIntel.tradeUpWillingness ?? "--"} />
                    <Metric label="Trade Down" value={teamIntel.tradeDownWillingness ?? "--"} />
                  </div>
                  <p className="next-intel-note">Draft Intelligence and Trade Intelligence will enrich this view as those engines are connected. No independent football decision logic is implemented in the UI.</p>
                </section>
              </div>
            )}

            {warRoomTab === "capital" && (
              <div className="next-war-overview">
                <section className="next-war-card">
                  <div className="next-war-card-title">
                    <div><h3>{draft?.year || "Current"} Draft Capital</h3><p>Full seven-round ownership, independent of mock length.</p></div>
                    <span>{currentYearCapital.length} picks</span>
                  </div>
                  <div className="next-pick-grid next-full-capital-grid">
                    {currentYearCapital.length ? currentYearCapital.map((pick) => (
                      <div key={pick.id} className={pick.player ? "is-used" : ""}>
                        <strong>{formatPick(pick)}</strong>
                        <span>Round {pick.draft_pick?.round} · {pick.player ? "Used" : "Available"}</span>
                      </div>
                    )) : <p className="next-empty">Draft-capital data is unavailable for this team.</p>}
                  </div>
                </section>
                <section className="next-war-card">
                  <div className="next-war-card-title">
                    <div><h3>Future Draft Capital</h3><p>Future-round assets currently owned in this mock session.</p></div>
                    <span>{futureCapital.length} picks</span>
                  </div>
                  <div className="next-pick-grid next-full-capital-grid">
                    {futureCapital.length ? futureCapital.map((pick) => (
                      <div key={pick.id}><strong>Future R{pick.draft_pick?.round}</strong><span>Round {pick.draft_pick?.round}</span></div>
                    )) : <p className="next-empty">No future-pick assets are currently modeled.</p>}
                  </div>
                </section>
                <section className="next-war-card">
                  <h3>Recent Selections</h3>
                  <div className="next-recent-picks">
                    {recentTeamPicks.length ? recentTeamPicks.map((pick) => (
                      <div key={pick.id}><span>{formatPick(pick)}</span><strong>{pick.player?.name}</strong><small>{pick.player?.position}</small></div>
                    )) : <p className="next-empty">No selections yet.</p>}
                  </div>
                </section>
              </div>
            )}

            {warRoomTab === "identity" && (
              <div className="next-war-canonical-stack">
                <section className="next-war-card next-war-canonical-hero">
                  <div className="next-war-card-title">
                    <div>
                      <h3>Football Identity</h3>
                      <p>Canonical team operating identity from the Football Intelligence Engine.</p>
                    </div>
                    <span>FIE Team Context</span>
                  </div>
                  <div className="next-war-canonical-primary-grid">
                    <div className="next-war-canonical-primary">
                      <span>Offensive System</span>
                      <strong>{canonicalFieldText(canonicalIdentityFields.offensiveSystem, teamIntel.offensiveScheme)}</strong>
                      <small>{canonicalEvidenceLabel(canonicalIdentityFields.offensiveSystem)}</small>
                    </div>
                    <div className="next-war-canonical-primary">
                      <span>Defensive System</span>
                      <strong>{canonicalFieldText(canonicalIdentityFields.defensiveSystem, teamIntel.defensiveScheme)}</strong>
                      <small>{canonicalEvidenceLabel(canonicalIdentityFields.defensiveSystem)}</small>
                    </div>
                    <div className="next-war-canonical-primary">
                      <span>Offensive Play Caller</span>
                      <strong>{canonicalFieldText(canonicalIdentityFields.offensivePlayCaller)}</strong>

                    </div>
                    <div className="next-war-canonical-primary">
                      <span>Defensive Play Caller</span>
                      <strong>{canonicalFieldText(canonicalIdentityFields.defensivePlayCaller)}</strong>

                    </div>
                  </div>
                </section>

                <div className="next-war-canonical-grid">
                  <section className="next-war-card next-war-canonical-card">
                    <div className="next-war-card-title"><h3>Offensive Profile</h3><span>How they operate</span></div>
                    <dl className="next-war-canonical-list">
                      <div><dt>Pass Game</dt><dd>{canonicalFieldText(canonicalIdentityFields.passGameIdentity)}</dd></div>
                      <div><dt>Run Game</dt><dd>{canonicalFieldText(canonicalIdentityFields.runGameIdentity)}</dd></div>
                      <div><dt>Formation / Personnel</dt><dd>{canonicalFieldText(canonicalIdentityFields.formationPersonnelIdentity)}</dd></div>
                      <div><dt>Motion</dt><dd>{canonicalFieldText(canonicalIdentityFields.motionIdentity)}</dd></div>
                      <div><dt>Play Action / RPO</dt><dd>{canonicalFieldText(canonicalIdentityFields.playActionRpoIdentity)}</dd></div>
                    </dl>
                  </section>

                  <section className="next-war-card next-war-canonical-card">
                    <div className="next-war-card-title"><h3>Defensive Profile</h3><span>How they defend</span></div>
                    <dl className="next-war-canonical-list">
                      <div><dt>Front</dt><dd>{canonicalFieldText(canonicalIdentityFields.defensiveFront)}</dd></div>
                      <div><dt>Coverage</dt><dd>{canonicalFieldText(canonicalIdentityFields.coverageIdentity)}</dd></div>
                      <div><dt>Pressure</dt><dd>{canonicalFieldText(canonicalIdentityFields.pressureIdentity)}</dd></div>
                      <div><dt>Subpackages</dt><dd>{canonicalFieldText(canonicalIdentityFields.subpackageIdentity)}</dd></div>
                    </dl>
                  </section>
                </div>

                {teamBuildingRows.length ? (
                  <section className="next-war-card next-war-canonical-card">
                    <div className="next-war-card-title">
                      <div>
                        <h3>Team Building</h3>
                        <p>Evidence-backed roster and development philosophy.</p>
                      </div>
                      <span>{canonicalIdentityFreshness ? `Verified ${canonicalIdentityFreshness.slice(0, 10)}` : "Evidence tracked"}</span>
                    </div>
                    <div className="next-war-canonical-detail-grid">
                      {teamBuildingRows.map((row) => (
                        <div key={row.label}><span>{row.label}</span><strong>{row.value}</strong></div>
                      ))}
                    </div>
                  </section>
                ) : null}

                {continuityRows.length ? (
                  <section className="next-war-card next-war-canonical-card">
                    <div className="next-war-card-title"><h3>Continuity</h3><span>Current context</span></div>
                    <div className="next-war-canonical-detail-grid">
                      {continuityRows.map((row) => (
                        <div key={row.label}><span>{row.label}</span><strong>{row.value}</strong><small>{row.evidence}</small></div>
                      ))}
                    </div>
                  </section>
                ) : null}

                <section className="next-war-card next-war-canonical-card next-war-transitional-card">
                  <div className="next-war-card-title"><h3>Transitional Draft Context</h3><span>Not canonical team identity</span></div>
                  <div className="next-war-canonical-detail-grid">
                    <div className="is-transitional"><span>Draft Risk Profile</span><strong>{teamIntel.riskTolerance}</strong><small>Transitional until Draft Intelligence</small></div>
                  </div>
                </section>
              </div>
            )}

            {warRoomTab === "front-office" && (
              <div className="next-war-canonical-stack">
                <section className="next-war-card next-war-canonical-hero">
                  <div className="next-war-card-title">
                    <div>
                      <h3>Front Office</h3>
                      <p>Team leadership, football operations, coaching staff, and decision authority.</p>
                    </div>
                    <span>{canonicalOrgFreshness ? `Verified ${canonicalOrgFreshness.slice(0, 10)}` : "FIE Organization"}</span>
                  </div>
                  <div className="next-war-canonical-primary-grid">
                    {primaryFootballOperationsRow ? (
                      <div className="next-war-canonical-primary">
                        <span>{primaryFootballOperationsRow.label}</span>
                        <strong>{primaryFootballOperationsRow.value}</strong>
                      </div>
                    ) : null}
                    {canonicalFieldHasValue(canonicalFrontOfficeFields.headCoach) || teamIntel.headCoach !== "Not yet established" ? (
                      <div className="next-war-canonical-primary">
                        <span>Head Coach</span>
                        <strong>{canonicalFieldText(canonicalFrontOfficeFields.headCoach, teamIntel.headCoach)}</strong>
                      </div>
                    ) : null}
                    {canonicalFieldHasValue(canonicalIdentityFields.offensivePlayCaller) ? (
                      <div className="next-war-canonical-primary">
                        <span>Offensive Play Caller</span>
                        <strong>{canonicalFieldText(canonicalIdentityFields.offensivePlayCaller)}</strong>
                      </div>
                    ) : null}
                    {canonicalFieldHasValue(canonicalIdentityFields.defensivePlayCaller) ? (
                      <div className="next-war-canonical-primary">
                        <span>Defensive Play Caller</span>
                        <strong>{canonicalFieldText(canonicalIdentityFields.defensivePlayCaller)}</strong>
                      </div>
                    ) : null}
                  </div>
                </section>

                <div className="next-war-canonical-grid">
                  {executiveLeadershipRows.length ? (
                    <section className="next-war-card next-war-canonical-card">
                      <div className="next-war-card-title"><h3>Executive Leadership</h3></div>
                      <dl className="next-war-canonical-list">
                        {executiveLeadershipRows.map((row) => (
                          <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>
                        ))}
                      </dl>
                    </section>
                  ) : null}

                  {footballOperationsDetailRows.length ? (
                    <section className="next-war-card next-war-canonical-card">
                      <div className="next-war-card-title"><h3>Football Operations</h3></div>
                      <dl className="next-war-canonical-list">
                        {footballOperationsDetailRows.map((row) => (
                          <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>
                        ))}
                      </dl>
                    </section>
                  ) : null}
                </div>

                <section className="next-war-card next-war-canonical-card">
                  <div className="next-war-card-title">
                    <div><h3>Coaching Staff</h3><p>Current coaching staff and football responsibilities.</p></div>
                    <span>{canonicalCoachingStaff.length ? `${canonicalCoachingStaff.length} staff` : "Leadership only"}</span>
                  </div>
                  {coachingLeadershipRows.length ? (
                    <dl className="next-war-canonical-list next-war-coaching-leaders">
                      {coachingLeadershipRows.map((row) => (
                        <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>
                      ))}
                    </dl>
                  ) : null}
                  {canonicalCoachingStaff.length ? (
                    <details className="next-war-coaching-details">
                      <summary>Full Coaching Staff ({canonicalCoachingStaff.length})</summary>
                      <div className="next-war-coaching-staff-grid">
                        {canonicalCoachingStaff.map((person, index) => (
                          <div key={`${person.role || "staff"}-${person.displayName || index}`}>
                            <span>{person.title || canonicalRoleLabel(person.role)}</span>
                            <strong>{person.displayName || "Name unavailable"}</strong>
                          </div>
                        ))}
                      </div>
                    </details>
                  ) : null}
                </section>

                {canonicalDecisionMakers.length ? (
                  <section className="next-war-card next-war-canonical-card">
                    <div className="next-war-card-title">
                      <div><h3>Football Decision Makers</h3><p>Key people involved in football decisions.</p></div>
                      <span>{canonicalDecisionMakers.length} modeled</span>
                    </div>
                    <div className="next-war-decision-makers">
                      {canonicalDecisionMakers.slice(0, 10).map((person, index) => (
                        <div key={`${person.role || "role"}-${person.displayName || index}`}>
                          <span>{canonicalRoleLabel(person.role)}</span>
                          <strong>{person.displayName || "Name unavailable"}</strong>
                        </div>
                      ))}
                    </div>
                    {canonicalDecisionMakers.length > 10 && <p className="next-war-more-note">+{canonicalDecisionMakers.length - 10} additional modeled decision makers retained in canonical FIE.</p>}
                  </section>
                ) : null}

                <section className="next-war-card next-war-canonical-context-strip">
                  <div><span>Competitive Window</span><strong>{teamIntel.window}</strong><small>Current decision context</small></div>
                  <div><span>Offensive Identity</span><strong>{canonicalFieldText(canonicalIdentityFields.offensiveSystem, teamIntel.offensiveScheme)}</strong><small>Team identity</small></div>
                  <div><span>Defensive Identity</span><strong>{canonicalFieldText(canonicalIdentityFields.defensiveSystem, teamIntel.defensiveScheme)}</strong><small>Team identity</small></div>
                </section>
              </div>
            )}

            {warRoomTab === "queue" && (
              <section className="next-war-card next-draft-board-card">
                <div className="next-war-card-title">
                  <div>
                    <h3>Draft Queue</h3>
                    <p>Prioritize prospects for your next selection.</p>
                  </div>
                  <span>{queuedPlayers.length} queued</span>
                </div>
                <div className="next-draft-board-list">
                  {queuedPlayers.length ? queuedPlayers.map((player, index) => (
                    <button key={player.id} type="button" onClick={() => onPreviewPlayer(player)}>
                      <b>{index + 1}</b>
                      <span><strong>{player.name}</strong><small>{player.position} · {player.school || player.college || "School pending"}</small></span>
                      <em>{playerGrade(player, getProspectGrade)}</em>
                    </button>
                  )) : (
                    <p className="next-empty">Use the + Queue button on the Big Board to add prioritized prospects here.</p>
                  )}
                </div>
              </section>
            )}
          </div>
        </aside>
        ) : (
          <section ref={prospectWorkspaceRef} className="next-workspace next-prospect-workspace next-prospect-workspace--reset" aria-label="Prospect Intelligence workspace">
            <DraftProspectIntelligenceWorkspace
              key={selectedPlayer?.applicationProspectRef || selectedPlayer?.canonicalRef || selectedPlayer?.id || selectedPlayer?.name}
              player={selectedPlayer}
              intelligence={selectedSportsIntel}
              decisionContext={{
                recommendation: selectedDecisionRecommendation,
                teamName: warRoomTeam?.name || "Team",
                teamAbbreviation: warRoomTeamAbbreviation,
                pickNumber: decisionPick?.draft_pick?.pick_number ?? null,
                round: decisionPick?.draft_pick?.round ?? null,
                topNeed: needs.sorted?.[0]?.position || "Coverage pending",
                offense: teamIntel.offensiveScheme,
                defense: teamIntel.defensiveScheme,
                canonicalState: selectedDraftDecision?.canonicalFIE?.state || "UNAVAILABLE",
                provenance: selectedDraftDecision?.provenance || null,
              }}
              onClose={() => onPreviewPlayer(null)}
            />
          </section>
        )}




      </section>

    </div>
  );
}
