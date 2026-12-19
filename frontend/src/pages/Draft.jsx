import P29WorkspaceErrorBoundary from "../components/p28/P29WorkspaceErrorBoundary.jsx";
import { MDS_TRADE_VALUE_CHART } from "../engines/tradeIntelligence/MDSTradeValueChart.js";
import { AUTO_CPU_DELAY_MS, EXPRESS_CPU_DELAY_MS, STANDARD_SPEED_DELAYS, normalizeStandardDelay } from "../utils/draftSpeed.js";
/* eslint-disable no-unused-vars */
/* 
    * Draft page component. Handles draft process, including player selection, trades, and team management.
*/


// Import necessary libraries and components
import React from "react";
import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { useLocation, useParams, useNavigate, Link } from "react-router-dom";
import { resolveDraftSettings, resolveTradeOfferPreference, writeDraftSettings } from "../utils/draftSessionSettings.js";
import { autonomousTradeWindowOpen, filterSuppressedOffers, incomingOfferExpiryPick, incomingOfferFamily, incomingOfferNegotiationScore, incomingOfferPackageScore, offerAnnouncementMinGap, selectOfferAnnouncement } from "../engines/tradeIntelligence/MDSTradeMarketPacing.js";
import Select from "react-select";
import axios from "axios";
import { lbhtApi } from "../auth/lbhtApi.js";
import { normalizeControlledTeamIds, isControlledTeam, resolveClockTick, withDeadline, createDraftRuntimeDiagnostics, MANUAL_SELECTION_TIMEOUT_MS, ACCESS_TOKEN_TIMEOUT_MS } from "../engines/draftRuntime/DraftSelectionLockPolicy.js";
import { buildDraftableProspectPool } from "../data/footballIntelligence/prospectCatalog/DraftableProspectPool.js";
import {
  filterP27B2PendingIdentities,
  validateP27B2RuntimeSelection,
} from "../data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js";
import P28DraftOperationsCenter from "../components/p28/P28DraftOperationsCenter.jsx";
import P28TradeOfferNotice from "../components/p28/P28TradeOfferNotice.jsx";
import P28AutoDraftProgress from "../components/p28/P28AutoDraftProgress.jsx";
import "../styles/p28-active.css";
import TradeOperationsCenter from "../components/draftOperations/TradeOperationsCenter";
import { buildDraftCapitalIndex, compareDraftCapital } from "../utils/draftCapitalOrdering.js";
import { evaluateMDSTrade as evaluateBaseMDSTrade, getMDSTradePickValue, resolveMDSLeadershipPackageAdjustment } from "../engines/tradeIntelligence/MDSTradeIntelligenceEngine.js";
import { sortSessionPicks } from "../utils/draftRestart.js";
import { registerMarketInventory } from "../data/footballIntelligence/market/MarketOrdering.js";
import { broadcastClockRate, broadcastSpeedFromDelay, getDraftClockSeconds, hasDraftCountdown, rescaleClockDeadline, resolveBroadcastClockTransition, resolveBroadcastCpuDeliberation, resolveBroadcastCpuPickAt, resolveBroadcastOwnerChangeClock } from "../engines/draftRuntime/BroadcastDraftRuntimePolicy.js";
import { createDraftAudioEventLedger, draftAudioEventId } from "../engines/draftRuntime/DraftAudioEventLedger.js";
import { createDraftAudioOutput } from "../engines/draftRuntime/DraftAudioOutput.js";
import { buildPositionFilterOptions, prospectMatchesPositionFilter } from "../engines/draftRuntime/ProspectPositionGroups.js";

// BETA-08: the backend refuses to overwrite a pick that was already made (for example
// by the same draft open in another tab). This copy of the draft is then stale and is
// reloaded from the saved draft instead of retrying.
const isStaleDraftConflict = (err) => err?.response?.status === 409 && /pick already made/i.test(String(err?.response?.data?.detail || ""));
const STALE_DRAFT_NOTICE = { kind: "rejected", title: "Draft updated elsewhere", message: "This draft was updated in another tab or window. Reload the saved draft to continue." };
// V25.6 RC2: a member selection whose outcome is unknown (no response, a lost response, a server error or a timeout).
// The saved draft is authoritative, so the draft is locked through the existing recovery state until it is reloaded;
// the selection is never resubmitted automatically. The notice stays until dismissed.
const SELECTION_UNCERTAIN_NOTICE = { kind: "warning", title: "Selection not confirmed", message: "We couldn't confirm whether your selection was saved. Reload your draft to check your picks before continuing.", persistent: true };
const RECOVERY_REQUIRED_NOTICE = { kind: "warning", title: "Refresh required", message: "Reload your draft to check your picks before continuing.", persistent: true };
// Confirmed rejection only for refusals the MDS API raises before its single commit on PUT /mock_draft_picks:
// 401/403 (member authorization), 404 (pick not found), 409 (pick or prospect already taken) and 422 (validation),
// each answered with the API's own error body. Any other status, or a 4xx without that body (for example from an
// intermediary), is treated as an uncertain outcome. A 409 "pick already made" is handled first as a stale draft.
const CONFIRMED_REJECTION_STATUSES = new Set([401, 403, 404, 409, 422]);
const isConfirmedSelectionRejection = (err) => {
  const status = Number(err?.response?.status);
  const detail = err?.response?.data?.detail;
  return CONFIRMED_REJECTION_STATUSES.has(status) && (typeof detail === "string" || Array.isArray(detail));
};
const pauseStorageKey = (draftId) => `lbht-draft-paused:${draftId}`;
function readPersistedPause(draftId) {
  try { return window.sessionStorage.getItem(pauseStorageKey(draftId)) === "true"; } catch { return false; }
}

// Function to handle the draft process
function Draft({ apiURL, resolveGovernedRecommendation = null }) {
    
    // Extract draft ID from URL parameters
    const { draftId } = useParams();

    // Initialize location state to retrieve created draft from previous page
    const location = useLocation();
    const [draft, setDraft] = useState(location.state?.createdDraft || null);
    // BETA-13: persisted simulation variation epoch (0 for new and legacy sessions; +1 per committed Restart).
    const variationEpoch = Number(draft?.variation_epoch) > 0 ? Number(draft.variation_epoch) : 0;
    const withVariation = (pick) => (variationEpoch && pick ? { ...pick, variationEpoch } : pick);
    const variationSessionKey = variationEpoch ? `${draftId}:e${variationEpoch}` : draftId;
    const [draftLoadError, setDraftLoadError] = useState(null);
    const [draftLoadAttempt, setDraftLoadAttempt] = useState(0);

    // Initialize navigate function from react-router
    const navigate = useNavigate();

    // Initialize state variable for responsive design
    const [isStacked, setIsStacked] = useState(window.innerWidth <= 1300);

    // Initialize state variables for players
    const [players, setPlayers] = useState([]);

    // Initialize state variables for draft picks
    const [picks, setPicks] = useState([]);

    // Initialize state variables for user-controlled teams
    const [userControlledTeams, setUserControlledTeams] = useState([]);
    const [teamDirectory, setTeamDirectory] = useState([]);
    const [referenceDraftPicks, setReferenceDraftPicks] = useState([]);
    const [sessionDraftCapital, setSessionDraftCapital] = useState([]);
    const [durableTradeHistory, setDurableTradeHistory] = useState([]);
    
    // Initialize state variables for draft management
    const [isSelecting, setIsSelecting] = useState(false);
    const currentPickIndex = picks.findIndex(pick => !pick.player);
    const currentPick = currentPickIndex !== -1 ? picks[currentPickIndex] : null;
    const currentTeam = currentPick ? currentPick.team : null;

    const teamLookup = {};

    teamDirectory.forEach((team) => {
      if (team?.id) teamLookup[team.id] = team;
    });

    picks.forEach(pick => {
      if (pick.team) {
        teamLookup[pick.team.id] = pick.team;
      }

      if (pick.original_team) {
        teamLookup[pick.original_team.id] = pick.original_team;
      }
    });

  const [activeTradeTeam, setActiveTradeTeam] = useState(null);
  // BETA-12: a club the user picks in the Trade Center stays chosen for the session. Without a
  // choice, offers follow the controlled club that picks soonest (previously always the first
  // controlled club, so a user running several clubs never heard from partners of the others).
  const explicitTradeTeamRef = useRef(false);
  const nextUserTradeTeamId = (() => {
    if (userControlledTeams.length < 2) return userControlledTeams[0] ?? null;
    let soonest = null;
    for (const pick of picks) {
      const number = Number(pick?.draft_pick?.pick_number);
      if (pick?.player || !userControlledTeams.includes(pick?.team?.id) || !Number.isInteger(number)) continue;
      if (!soonest || number < soonest.number) soonest = { number, teamId: pick.team.id };
    }
    return soonest?.teamId ?? userControlledTeams[0];
  })();
  
  const tradeTeam =
  activeTradeTeam ||
  (nextUserTradeTeamId !== null
    ? teamLookup[nextUserTradeTeamId] || teamLookup[userControlledTeams[0]]
    : null);

    const isUserTurn = Boolean(currentPick && isControlledTeam(userControlledTeams, currentPick.team?.id));
    // BETA-08: the mode and speed are resolved synchronously before the first render
    // (navigation state for a new draft, otherwise this browser's saved record), so no
    // timer or CPU pick is ever scheduled under the wrong mode while the draft loads.
    const [initialDraftSettings] = useState(() => resolveDraftSettings(draftId, location.state));
    const [draftMode] = useState(initialDraftSettings.draftMode);
    // BETA-08 draft modes:
    // - Broadcast: unchanged (countdown, announcements, broadcast pacing).
    // - Standard: interactive, user-selected CPU speed.
    // - Express: interactive at the fastest supported pace (Very fast); no speed choice.
    // - Auto: fully automated. The same engine makes every pick (the user's teams
    //   included) behind a progress screen; the Draft Room is never rendered.
    const autoMode = draftMode === "auto";
    // BETA-13 amendment D: delays come from the shared speed module (Express 50 ms, Very Fast 100 ms).
    const EXPRESS_CPU_DELAY = EXPRESS_CPU_DELAY_MS;
    const [timeLeft, setTimeLeft] = useState(null);
    const [autoPickDelay, setAutoPickDelay] = useState(() => {
      const requested = Number(initialDraftSettings.autoPickDelay ?? location.state?.autoPickDelay);
      if (draftMode === "broadcast") return [8000, 4000, 2000].includes(requested) ? requested : 8000;
      if (draftMode === "express") return EXPRESS_CPU_DELAY;
      return Number.isFinite(requested) && requested > 0 ? normalizeStandardDelay(requested) : STANDARD_SPEED_DELAYS.normal;
    });
    // Remember the mode and speed for this draft. A draft whose mode is unknown (opened
    // without a record) is not recorded, so a guess never overwrites the real mode.
    // BETA-10: incoming trade-offer preference (Show notifications / Silent offers /
    // Disable incoming offers), saved with the mode and speed for this draft.
    const [tradeOfferPreference, setTradeOfferPreference] = useState(() => resolveTradeOfferPreference(draftMode, initialDraftSettings.tradeOffers ?? location.state?.tradeOffers));
    const tradeOfferPreferenceRef = useRef(tradeOfferPreference);
    tradeOfferPreferenceRef.current = tradeOfferPreference;
    useEffect(() => {
      if (initialDraftSettings.source === "unknown") return;
      writeDraftSettings(draftId, { draftMode, autoPickDelay, tradeOffers: tradeOfferPreference });
    }, [draftId, draftMode, autoPickDelay, tradeOfferPreference, initialDraftSettings.source]);

    // Initialize state variables for draft tools
    const [toolsCollapsed, setToolsCollapsed] = useState(window.innerWidth <= 1300);
    const [pickToUndo, setPickToUndo] = useState(null);
    const [showTradeModal, setShowTradeModal] = useState(false);
    const [tradePartner, setTradePartner] = useState(null);
    const [tradedPicks, setTradedPicks] = useState({
        currentTeam: [],
        tradePartner: []
    });
    const [virtualPickOwners, setVirtualPickOwners] = useState({});
    const [tradeEvaluation, setTradeEvaluation] = useState(null);
    const [activeIncomingOfferId, setActiveIncomingOfferId] = useState(null);
    const [dismissedIncomingOfferIds, setDismissedIncomingOfferIds] = useState(() => new Set());
    // BETA-10: club negotiations the user rejected, keyed by family, with the selection
    // number at rejection (the club waits before coming back with a reshuffled package).
    const [rejectedOfferFamilies, setRejectedOfferFamilies] = useState(() => new Map());
    // Pause survives a page refresh: it is read before the first CPU pick can be
    // scheduled. Stored per draft in sessionStorage (this browser tab only).
    const [paused, setPaused] = useState(() => readPersistedPause(draftId));
    // BETA-08: pause holds. The Draft Room tour ("tutorial") and Standard/Express
    // incoming-offer popups ("offer") hold the existing pause. While any hold exists
    // nothing resumes the draft automatically; the last hold to leave resumes it only
    // if the holds paused a running draft (pauseHoldSessionRef). pausedRef mirrors
    // `paused` synchronously so two owners acquiring in one tick agree.
    const pausedRef = useRef(paused);
    pausedRef.current = paused;
    const pauseHoldsRef = useRef(new Set());
    const pauseHoldSessionRef = useRef(null);
    // Whether closing the Trade Center may resume: true only when the draft was
    // running when the Trade Center opened (or an offer popup handed it a running draft).
    const tradeCenterResumeRef = useRef(true);
    const blockingUiRef = useRef(false);
    const pausedDraftIdRef = useRef(draftId);
    useEffect(() => {
      if (pausedDraftIdRef.current !== draftId) {
        // Navigated to a different draft without a remount: load that draft's state
        // instead of carrying this one's over.
        pausedDraftIdRef.current = draftId;
        setPaused(readPersistedPause(draftId));
        return;
      }
      try { window.sessionStorage.setItem(pauseStorageKey(draftId), String(paused)); } catch { /* storage unavailable: pause stays in memory only */ }
    }, [draftId, paused]);
    const [showConfirmUndoModal, setShowConfirmUndoModal] = useState(false);
    const [showConfirmRestartModal, setShowConfirmRestartModal] = useState(false);
    const [soundsMuted, setSoundsMuted] = useState(() => window.localStorage.getItem("lbht-draft-audio-muted") === "true");
    const [soundVolume, setSoundVolume] = useState(() => Number(window.localStorage.getItem("lbht-draft-audio-volume") || 0.7));
    const draftAudioOutputRef = useRef(null);
    if (!draftAudioOutputRef.current) draftAudioOutputRef.current = createDraftAudioOutput();
    const [lastCpuDecision, setLastCpuDecision] = useState(null);
    const [decisionTraces, setDecisionTraces] = useState(() => {
      try { return JSON.parse(window.sessionStorage.getItem(`p28-decision-traces:${draftId}`) || "[]"); }
      catch { return []; }
    });
    const [tradeNotice, setTradeNotice] = useState(null);
    const [broadcastAnnouncement, setBroadcastAnnouncement] = useState(null);
    // BETA-07D: incoming trade offer popup (all draft modes) and the Trade Center
    // focus request its "View offer" action sends.
    const [tradeOfferNotice, setTradeOfferNotice] = useState(null);
    // BETA-13 Gate 5 (G2): a user or incoming-offer trade is being saved.
    const [tradeProcessing, setTradeProcessing] = useState(false);
    const [tradeCenterFocus, setTradeCenterFocus] = useState(null);
    const [tradeActivity, setTradeActivity] = useState(() => {
      try { return JSON.parse(window.sessionStorage.getItem(`p28-trade-activity:${draftId}`) || "[]"); }
      catch { return []; }
    });
    const persistedTradeActivity = durableTradeHistory.map((transaction) => {
      const assets = Array.isArray(transaction.assets) ? transaction.assets : [];
      const teamName = (id) => teamLookup[id]?.name || `Team ${id}`;
      const assetNames = assets.map((asset) => {
        let metadata = {};
        try { metadata = JSON.parse(asset.asset_metadata_json || "{}"); } catch {}
        const label = asset.asset_type === "CAPITAL"
          ? `${metadata.year || "Future"} Round ${metadata.round || "?"}`
          // BETA-10: restart records carry no pick number; name the slot from the session's picks.
          : `Pick ${metadata.pickNumber || picks.find((pick) => String(pick.id) === String(asset.asset_ref))?.draft_pick?.pick_number || asset.asset_ref}`;
        return `${label}: ${teamName(asset.previous_team_id)} to ${teamName(asset.new_team_id)}`;
      });
      return {
        id: `transaction:${transaction.transaction_uid}`,
        occurredAt: transaction.created_at,
        title: transaction.transaction_type === "RESTART" ? "Draft restarted" : "Trade completed",
        message: assetNames.length ? assetNames.join("; ") : transaction.transaction_type === "RESTART"
          ? "Selections were cleared and initial session ownership was restored."
          : "Confirmed ownership transaction.",
      };
    });
    const displayedTradeActivity = [...persistedTradeActivity, ...tradeActivity.filter((entry) => !entry.transactionUid)].slice(0, 50);
    const tradeValueChart = MDS_TRADE_VALUE_CHART;

    // Initialize state variables for position filtering and player search


    const getPickClockSeconds = (round) => getDraftClockSeconds({ draftMode, round });

    useEffect(() => {
      window.sessionStorage.setItem(`p28-decision-traces:${draftId}`, JSON.stringify(decisionTraces.slice(0, 300)));
    }, [decisionTraces, draftId]);

    useEffect(() => {
      window.sessionStorage.setItem(`p28-trade-activity:${draftId}`, JSON.stringify(tradeActivity.slice(0, 20)));
    }, [tradeActivity, draftId]);

    useEffect(() => {
      window.localStorage.setItem("lbht-draft-audio-muted", String(soundsMuted));
      window.localStorage.setItem("lbht-draft-audio-volume", String(soundVolume));
      // BETA-09B3C: the output level (gain, or element volume where Web Audio is unavailable).
      draftAudioOutputRef.current.setLevel(soundsMuted, soundVolume);
    }, [soundsMuted, soundVolume]);

    useEffect(() => {
      if (!broadcastAnnouncement) return undefined;
      const timeout = window.setTimeout(() => setBroadcastAnnouncement(null), broadcastAnnouncement.type === "TRADE_COMPLETED" ? 5500 : 4800);
      return () => window.clearTimeout(timeout);
    }, [broadcastAnnouncement]);

    // BETA-08: Auto keeps the last problem visible on its progress screen (toasts expire).
    const [autoIssue, setAutoIssue] = useState(null);
    useEffect(() => {
      if (autoMode && tradeNotice && tradeNotice.kind !== "success") setAutoIssue(tradeNotice);
    }, [autoMode, tradeNotice]);

    useEffect(() => {
      if (!tradeOfferNotice) return undefined;
      // BETA-08: in Standard and Express the popup waits for the user (it holds the pause).
      if (draftMode === "standard" || draftMode === "express") return undefined;
      const timeout = window.setTimeout(() => setTradeOfferNotice(null), 12000);
      return () => window.clearTimeout(timeout);
    }, [tradeOfferNotice]);

    const stableRuntimeHash = (value) => {
      const text = String(value || "");
      let hash = 2166136261;
      for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
      }
      return hash >>> 0;
    };

    const getCpuDelayForMode = (pick = currentPick) => {
      if (draftMode === "broadcast") {
        return resolveBroadcastCpuDeliberation({ pick, availablePlayers: players, speed: broadcastSpeedFromDelay(autoPickDelay) }).delayMs;
      }
      if (draftMode === "express") return EXPRESS_CPU_DELAY;
      if (draftMode === "auto") return AUTO_CPU_DELAY_MS; // no presentation delay
      return autoPickDelay;
    };

    const [positionFilter, setPositionFilter] = useState({value: "ALL", label: "ALL"});
    // BETA-09B3C/E: position groups (OT, IOL = guards + centers, OG, C, EDGE, DE, DT, LB; secondary positions).
    const positionOptions = useMemo(() => {
      const options = buildPositionFilterOptions(players);
      return options.some((option) => option.value === positionFilter.value) ? options : [...options, positionFilter];
    }, [players, positionFilter]);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedPlayerPreview, setSelectedPlayerPreview] = useState(null);
    const [isSearchHovered, setIsSearchHovered] = useState(false);
    const [isSearchFocused, setIsSearchFocused] = useState(false);
    const filteredPlayers = [...players].filter(player => prospectMatchesPositionFilter(player, positionFilter.value) && player.name.toLowerCase().includes(searchQuery.toLowerCase())).sort((a, b) => a.rank - b.rank);
const getProspectDecisionDisplay = (player) => {
  const evaluation = player?.canonicalIntelligence?.evaluation || player?.evaluation || {};
  const grade = [evaluation?.grade, evaluation?.overallGrade, player?.overallGrade]
    .find((value) => typeof value === "number" && Number.isFinite(value)) ?? null;

  return {
    grade,
    tier: evaluation?.tier ?? player?.tier ?? null,
    projection:
      evaluation?.draftProjection ??
      evaluation?.projection ??
      player?.draftProjection ??
      null,
  };
};

const getProspectGrade = (player) =>
  getProspectDecisionDisplay(player)?.grade ?? null;

const getProspectTier = (player) =>
  getProspectDecisionDisplay(player)?.tier || "Pending";

const getProspectProjection = (player) =>
  getProspectDecisionDisplay(player)?.projection || "Pending";

    const teamPicks = currentTeam
  ? picks.filter(pick => pick.team.id === currentTeam.id)
  : [];

    // Shared inventory-aware evaluator for manual, incoming
    // and autonomous trade decisions.
    const evaluateMDSTrade = (
      userAssets,
      cpuAssets,
      chart,
      context = {}
    ) => {
      const inventoryAvailable =
        sessionDraftCapital.length > 0 &&
        context.cpuTeam &&
        draft;

      return evaluateBaseMDSTrade(
        userAssets,
        cpuAssets,
        chart,
        {
          ...context,
          cpuInventory: inventoryAvailable
            ? getTradeAssets(context.cpuTeam)
            : undefined,
          draftYear: Number(draft?.year),
        }
      );
    };

const getTradeAssets = (team) => {
  if (!team || !draft) return [];

  const existingPicks = picks.filter(pick => pick.team.id === team.id);

  if (sessionDraftCapital.length) {
    const durableCapital = sessionDraftCapital
      .filter((asset) => asset.current_team_id === team.id)
      .map((asset) => ({
        id: `capital:${asset.asset_uid}`,
        assetUid: asset.asset_uid,
        isDraftCapitalAsset: true,
        isFuturePick: asset.draft_year > Number(draft.year),
        team,
        originalTeamId: asset.original_team_id,
        originalTeamName: teamLookup[asset.original_team_id]?.name || null,
        currentTeamId: asset.current_team_id,
        ownershipStatus: asset.ownership_status,
        selectionStatus: asset.selection_status,
        conditionalRestriction: asset.conditional_restriction,
        unavailable: Boolean(asset.forfeited || asset.conditional_restriction || asset.selection_status !== "UNEXERCISED" || ["CONDITIONAL_OWNERSHIP_UNRESOLVED", "CONFLICTING_SOURCE_CLAIMS"].includes(asset.ownership_status)),
        sourceRefs: (() => { try { return JSON.parse(asset.source_refs_json || "[]"); } catch { return []; } })(),
        draft_pick: { round: asset.round, pick_number: asset.overall_pick, year: asset.draft_year },
        player: null,
      }));
    // BETA-13: shared chronological order (year, round, slot in round, overall, deterministic fallback).
    const capitalIndex = buildDraftCapitalIndex(picks, draft.year);
    return [...existingPicks, ...durableCapital].sort((a, b) => compareDraftCapital(a, b, capitalIndex));
  }

  const getCurrentPhysicalPickIdentity = (asset) => {
    // getTradeAssets() is scoped to one active draft. For a current-year
    // physical pick, the overall slot is therefore the canonical identity.
    // Do not include source-row year metadata here: runtime mock_draft_picks
    // and reference draft-order rows can disagree on that metadata while
    // still representing the same physical slot (for example Pick 19).
    const pickNumber = Number(asset?.draft_pick?.pick_number ?? asset?.pick_number);

    if (Number.isFinite(pickNumber)) {
      return `current-slot:${pickNumber}`;
    }

    const round = Number(asset?.draft_pick?.round ?? asset?.round);
    if (Number.isFinite(round)) {
      return `current-round:${round}`;
    }

    return null;
  };

  const activePhysicalPickIdentities = new Set(
    picks
      .map((pick) => getCurrentPhysicalPickIdentity(pick))
      .filter(Boolean)
  );

  // Build the current-year capital from the complete reference order, not
  // from mock_draft_picks. This keeps all seven rounds visible even when the
  // user is running a one-round mock.
  const referenceCurrentPicks = referenceDraftPicks
    .filter(
      (pick) =>
        pick.current_team_id === team.id &&
        !activePhysicalPickIdentities.has(getCurrentPhysicalPickIdentity(pick))
    )
    .map((pick) => {
      const pickId = `current-reference-${pick.id}`;
      const ownerTeam = virtualPickOwners[pickId] || team;
      return {
        id: pickId,
        referenceDraftPickId: pick.id,
        isReferenceCurrentPick: true,
        team: ownerTeam,
        draft_pick: {
          id: pick.id,
          round: pick.round,
          pick_number: pick.pick_number,
          year: pick.year,
        },
        player: null,
      };
    })
    .filter((pick) => pick.team?.id === team.id);

  // Fallback only if the complete reference order could not be loaded.
  const existingRounds = new Set(existingPicks.map(pick => pick.draft_pick.round));
  const generatedCurrentRounds = referenceDraftPicks.length
    ? []
    : [1, 2, 3, 4, 5, 6, 7].filter(round => round > draft.num_rounds);

  const missingCurrentPicks = generatedCurrentRounds
    .filter(round => !existingRounds.has(round))
    .map(round => {
      const pickId = `current-generated-${team.id}-${round}`;
      const ownerTeam = virtualPickOwners[pickId] || team;
      return {
        id: pickId,
        isGeneratedCurrentPick: true,
        team: ownerTeam,
        draft_pick: { round, pick_number: round * 32 },
        player: null,
      };
    })
    .filter(pick => pick.team?.id === team.id);

  const futurePicks = [1, 2, 3, 4, 5, 6, 7]
    .map(round => {
      const pickId = `future-${team.id}-${round}`;
      const ownerTeam = virtualPickOwners[pickId] || team;
      return {
        id: pickId,
        isFuturePick: true,
        team: ownerTeam,
        draft_pick: { round, pick_number: round * 32 },
        player: null,
      };
    })
    .filter(pick => pick.team?.id === team.id);

  const ownedVirtualPicks = Object.entries(virtualPickOwners)
    .filter(([, ownerTeam]) => ownerTeam?.id === team.id)
    .map(([pickId, ownerTeam]) => {
      const isFuturePick = pickId.startsWith("future-");
      const isReferenceCurrentPick = pickId.startsWith("current-reference-");
      const isGeneratedCurrentPick = pickId.startsWith("current-generated-");
      const referenceId = isReferenceCurrentPick ? Number(pickId.split("-").at(-1)) : null;
      const referencePick = isReferenceCurrentPick ? referenceDraftPicks.find((pick) => pick.id === referenceId) : null;
      const round = referencePick?.round ?? Number(pickId.split("-").at(-1));
      const pickNumber = referencePick?.pick_number ?? round * 32;
      return {
        id: pickId,
        isFuturePick,
        isReferenceCurrentPick,
        isGeneratedCurrentPick,
        team: ownerTeam,
        draft_pick: {
          id: referencePick?.id,
          round,
          pick_number: pickNumber,
          year: referencePick?.year,
        },
        player: null,
      };
    });

  const allAssets = [
    ...existingPicks,
    ...referenceCurrentPicks,
    ...missingCurrentPicks,
    ...futurePicks,
    ...ownedVirtualPicks,
  ];

  const getTradeAssetIdentity = (asset) => {
    if (asset?.isFuturePick) {
      return `future:${asset.id}`;
    }

    const physicalIdentity = getCurrentPhysicalPickIdentity(asset);
    if (physicalIdentity) return physicalIdentity;

    if (asset?.draft_pick?.id !== null && asset?.draft_pick?.id !== undefined) {
      return `current-id:${String(asset.draft_pick.id)}`;
    }

    return `asset:${asset.id}`;
  };

  const uniqueAssets = new Map();
  allAssets.forEach((asset) => {
    const identity = getTradeAssetIdentity(asset);
    if (!uniqueAssets.has(identity)) {
      uniqueAssets.set(identity, asset);
    }
  });

  return Array.from(uniqueAssets.values())
    .sort((a, b) => {
      if (Boolean(a.isFuturePick) !== Boolean(b.isFuturePick)) return a.isFuturePick ? 1 : -1;
      return (a.draft_pick?.pick_number || 9999) - (b.draft_pick?.pick_number || 9999);
    });
};

const tradeTeamPicks = getTradeAssets(tradeTeam);

    // Initialize state variables for team management
    const teamPositionalNeeds = currentTeam ? Object.entries(currentTeam).filter(([key]) => key !== "name" && key !== "id" && key !== "year") : [];
    
    const getPositionUrgencyColor = (value) => {
        if (value >= 10) return '#9E1111';
        if (value === 9) return '#BA2626';
        if (value === 8) return '#C55555';
        if (value === 7) return '#E57373';
        if (value === 6) return '#F28B82';
        if (value === 5) return '#FAA199';
        if (value === 4) return '#A4CEAA';
        if (value === 3) return '#86C48F';
        if (value === 2) return '#58A263';
        if (value === 1) return '#3D8F40';
        return 'A5D6A7';
    };
    
    // Initialize refs for various elements and states
    const userInteractedRef = useRef(false);
    const initialPicksRef = useRef(null);
    const pickRefs = useRef({});
    const previousPickIdRef = useRef(null);
    const timerRef = useRef(null);
    const timeoutRef = useRef(null);
    const clockDeadlineRef = useRef(null);
    // V25.6.3 (Gate 7 B1, B2): the rate the Broadcast deadline was set at, and who is on the clock since when.
    const clockRateRef = useRef(1);
    const broadcastOwnerRef = useRef(null);
    const onTheClockRef = useRef(null);
    const onTheClockSoundRef = useRef(null);
    const draftPickSoundRef = useRef(null);
    const tradeSoundRef = useRef(null);
    const tradeOfferSoundRef = useRef(null);
    const p32InitialUserPickAnnouncedRef = useRef(false);
    const p32KnownIncomingOfferIdsRef = useRef(null);
    const lastOfferAnnouncementPickRef = useRef(null);
    const announcementWaitingRef = useRef(false);
    const p33AudioLedgerRef = useRef(createDraftAudioEventLedger());
    const p33AudioEpochRef = useRef(0);

    // P32A2: serialized draft audio playback.
    const p32AudioQueueRef = useRef(Promise.resolve());
    const p32AudioGenerationRef = useRef(0);
    const p32AudioCancelRef = useRef(null);
    const p32AudioSettingsRef = useRef({
      muted: soundsMuted,
      volume: soundVolume
    });

    p32AudioSettingsRef.current = {
      muted: soundsMuted,
      volume: soundVolume
    };

    const p32CancelAudio = () => {
      p32AudioGenerationRef.current += 1;
      p32AudioCancelRef.current?.();
      p32AudioCancelRef.current = null;
      p32AudioQueueRef.current = Promise.resolve();

      [
        draftPickSoundRef.current,
        onTheClockSoundRef.current,
        tradeSoundRef.current,
        tradeOfferSoundRef.current
      ].filter(Boolean).forEach(audio => {
        audio.pause();
        try { audio.currentTime = 0; } catch {}
      });
    };

    const p32QueueAudio = (audio, gapMs = 0, eventId = null) => {
      if (
        !audio ||
        draftMode === "auto" || // BETA-08: Auto has no Draft Room presentation
        p32AudioSettingsRef.current.muted ||
        !userInteractedRef.current
      ) return;
      if (eventId && !p33AudioLedgerRef.current.claim(eventId)) return;

      const generation = p32AudioGenerationRef.current;

      const isValid = () =>
        generation === p32AudioGenerationRef.current &&
        !p32AudioSettingsRef.current.muted &&
        !(audio === tradeOfferSoundRef.current && tradeOfferPreferenceRef.current !== "show");

      const play = async () => {
        if (!isValid()) return;

        if (gapMs > 0) {
          await new Promise(resolve => {
            const timer = window.setTimeout(finish, gapMs);

            function finish() {
              window.clearTimeout(timer);
              if (p32AudioCancelRef.current === finish) {
                p32AudioCancelRef.current = null;
              }
              resolve();
            }

            p32AudioCancelRef.current = finish;
          });
        }

        if (!isValid()) return;

        // BETA-09B3C: resume the output if the browser suspended it, then play.
        await draftAudioOutputRef.current.prepare();
        if (!isValid()) return;

        await new Promise(resolve => {
          let finished = false;
          let watchdog;

          const finish = () => {
            if (finished) return;
            finished = true;

            window.clearTimeout(watchdog);

            audio.removeEventListener("ended", finish);
            audio.removeEventListener("error", fail);

            if (p32AudioCancelRef.current === cancel) {
              p32AudioCancelRef.current = null;
            }

            resolve();
          };

          const cancel = () => {
            audio.pause();
            finish();
          };

          const fail = () => {
            console.warn(
              "[LBHT Audio] Playback unavailable:",
              audio.src
            );
            cancel();
          };

          p32AudioCancelRef.current = cancel;

          audio.addEventListener("ended", finish);
          audio.addEventListener("error", fail);

          watchdog = window.setTimeout(cancel, 30000);

          try {
            // Level at play time, from the current setting (gain where routed).
            draftAudioOutputRef.current.setLevel(false, p32AudioSettingsRef.current.volume);

            audio.currentTime = 0;

            Promise.resolve(audio.play()).catch(fail);
          } catch {
            fail();
          }
        });
      };

      p32AudioQueueRef.current =
        p32AudioQueueRef.current
          .then(play)
          .catch(error => {
            console.warn("[LBHT Audio]", error);
          });
    };

    useEffect(() => {
      p33AudioLedgerRef.current.reset();
      p33AudioEpochRef.current = 0;
      return () => p32CancelAudio();
    }, [draftId]);

    useEffect(() => {
      if (soundsMuted) p32CancelAudio();
    }, [soundsMuted]);

    const p32PreviousCompletedCountRef = useRef(null);

    useEffect(() => {
      const completed = picks.filter(p => Boolean(p.player)).length;
      const previous = p32PreviousCompletedCountRef.current;

      if (previous !== null && completed < previous) {
        p32CancelAudio();
        p33AudioEpochRef.current += 1;
      }

      p32PreviousCompletedCountRef.current = completed;
    }, [picks, draftId]);

    const autoPickInProgressRef = useRef( {id: null, active: false} );
    const tradeExecutionRef = useRef(false);
    // BETA-09B4: one user trade submission at a time; the latest submit closure is used
    // after waiting for an in-flight draft operation, so validation sees fresh state.
    const userTradeSubmitRef = useRef(false);
    const submitTradeNowRef = useRef(null);
    const draftRecoveryRef = useRef(false);
    const manualSelectionRef = useRef(false);
    // BETA-13 K: bounded runtime diagnostics (clock expiry, selection locks, load failures) for this draft.
    const runtimeDiagnostics = useMemo(() => createDraftRuntimeDiagnostics({ draftId }), [draftId]);
    const draftRecoveryRequiredRef = useRef(false);
    const cpuTradeAttemptsRef = useRef(new Set());
    const cpuTradedAssetsRef = useRef(new Set());
    const cpuTradeSessionRef = useRef(null);

    // Fetch draft data when component mounts
    useEffect(() => {
        const fetchDraft = async () => {
            try {
                if (!draft) {
                    setDraftLoadError(null);
                    const draft_result = await lbhtApi.get(`/mock_drafts/${draftId}`);
                    setDraft(draft_result.data);
                }
            } catch (err) {
                console.error("Failed to load draft:", err);
                // An expired or missing sign-in used to leave the page on "Loading draft..."
                // forever. Say what happened and offer the way forward instead.
                const status = err?.response?.status;
                const message = String(err?.message || "");
                const detail = String(err?.response?.data?.detail || "");
                if (status === 503) setDraftLoadError("unavailable");
                else if (status === 401 || /authentication required|session expiration|refresh token|jwt/i.test(message)) setDraftLoadError("auth");
                else if (status === 403 && /private beta/i.test(detail)) setDraftLoadError("beta");
                else if (status === 403) setDraftLoadError("forbidden");
                else if (status === 404) setDraftLoadError("missing");
                else setDraftLoadError("failed");
            }
        };
        fetchDraft();
    }, [draftId, draftLoadAttempt]);

    // Fetch draft picks, user-controlled teams, and players when draft data is available
    useEffect(() => {
        const fetchRest = async() => {
            try {
                // Check if draft is loaded
                if (!draft) return;

                // Fetch draft picks and sort by pick number
                const referenceYear = Math.max(2026, Number(draft.year || 2026) - 1);
                const [picks_result, user_controlled_teams_result, players_result, teams_result, draft_capital_result, session_capital_result, transactions_result] = await Promise.all([
                    lbhtApi.get(`/mock_draft_picks/${draftId}`),
                    lbhtApi.get(`/user_controlled_teams/${draftId}`),
                    axios.get(`${apiURL}/players/by_year/`, { params: { year: draft.year } }),
                    axios.get(`${apiURL}/teams/`, { params: { year: referenceYear, limit: 100 } }),
                    axios.get(`${apiURL}/draft_picks/`, { params: { year: referenceYear, limit: 300 } }),
                    lbhtApi.get(`/mock_drafts/${draftId}/draft-capital`),
                    lbhtApi.get(`/mock_drafts/${draftId}/transactions`)
                ]);

                // Process picks
const picksData = Array.isArray(picks_result.data)
  ? picks_result.data
  : picks_result.data.picks || picks_result.data.data || [];

const sortedPicks = sortSessionPicks(picksData);

if (!initialPicksRef.current) {
  initialPicksRef.current = sortedPicks.map(pick => ({ ...pick }));
}

setPicks(sortedPicks);

// Process user-controlled teams
const userTeamsData = Array.isArray(user_controlled_teams_result.data)
  ? user_controlled_teams_result.data
  : user_controlled_teams_result.data.teams || user_controlled_teams_result.data.data || [];

const controlledTeamIds = normalizeControlledTeamIds(userTeamsData);
if (!controlledTeamIds.length) {
  // BETA-13 K: a draft with no controlled club would silently run every pick as CPU
  // (including the user's club, with every Draft button disabled). Stop and offer a reload.
  runtimeDiagnostics.record("CONTROLLED_TEAMS_EMPTY", { rows: userTeamsData.length });
  setDraftLoadError("failed");
  setDraft(null);
  return;
}
setUserControlledTeams(controlledTeamIds);

// Keep an independent team directory so a user-controlled team remains
// selectable in Trade Center even when the current development prospect
// fixture materializes fewer draft picks than the requested draft length.
const teamsData = Array.isArray(teams_result.data)
  ? teams_result.data
  : teams_result.data.teams || teams_result.data.data || [];
setTeamDirectory(teamsData);

// Keep the complete seven-round reference draft capital independent from
// the number of rounds selected for this mock. The mock length controls
// which picks are simulated; it does not redefine a franchise's assets.
const draftCapitalData = Array.isArray(draft_capital_result.data)
  ? draft_capital_result.data
  : draft_capital_result.data.picks || draft_capital_result.data.data || [];
setReferenceDraftPicks(draftCapitalData);

const sessionCapitalData = Array.isArray(session_capital_result.data)
  ? session_capital_result.data
  : session_capital_result.data?.assets || session_capital_result.data?.data || [];
setSessionDraftCapital(sessionCapitalData);

setDurableTradeHistory(Array.isArray(transactions_result.data) ? transactions_result.data : []);

// Process players
const playersData = Array.isArray(players_result.data)
  ? players_result.data
  : players_result.data.players || players_result.data.data || [];

// Shared market ordering over the FULL governed inventory (Big Board + CPU).
registerMarketInventory(playersData);

const pickedPlayers = sortedPicks
  .filter(pick => pick.player)
  .map(pick => pick.player.id);

const availablePlayers = playersData.filter(player => !pickedPlayers.includes(player.id));
const draftablePlayers = filterP27B2PendingIdentities(buildDraftableProspectPool(availablePlayers, { draftYear: draft.year }));

setPlayers(draftablePlayers);
            } catch (err) {
                console.error("Failed to fetch additional data:", err);
                // BETA-13: a failed load used to leave the room empty with no way forward.
                runtimeDiagnostics.record("DRAFT_DATA_LOAD_FAILED", { status: err?.response?.status ?? null });
                setDraftLoadError(err?.response?.status === 401 ? "auth" : "failed");
                setDraft(null);
            }
        };
        fetchRest();
    }, [draft]);

    // Handle window resize for responsive design
    useEffect(() => {
  let lastStacked = window.innerWidth <= 1300;
  setToolsCollapsed(lastStacked);
  const handleResize = () => {
    const stacked = window.innerWidth <= 1300;
    if (stacked !== lastStacked) {
      setToolsCollapsed(stacked);
      lastStacked = stacked;
    }
    setIsStacked(stacked);
  };
  window.addEventListener("resize", handleResize);
  return () => window.removeEventListener("resize", handleResize);
}, []);

    // Scroll to the next pick on the clock when picks change
    useEffect(() => {
        // Check if there is a next pick without a player
        const nextPickIndex = picks.findIndex(p => !p.player);

        // If there is a next pick and the on-the-clock ref is set, scroll to it
        if (nextPickIndex !== -1 && onTheClockRef.current) {
            // Set the on-the-clock ref to the next pick element
            const pickElement = onTheClockRef.current;
            const container = document.querySelector(".draft_picks");

            // If the pick element and container exist, scroll to the pick element
            if (pickElement && container) {
                const containerRect = container.getBoundingClientRect();
                const pickRect = pickElement.getBoundingClientRect();
                const scrollOffset = pickRect.left - containerRect.left + 2;

                container.scrollBy({
                    left: scrollOffset,
                    behavior: "smooth"
                });
            }
        }
    }, [picks]);

    // Redirect to results page if all picks are made
    // BETA-07E: Results is told whether the draft was finished in this visit, so the
    // "older drafts" grading note appears only for drafts first graded later.
    const draftIncompleteOnOpenRef = useRef(null);
    useEffect(() => {
        // Check if all picks have a player assigned
        const allPicked = picks.length > 0 && picks.every(p => p.player);
        if (draftIncompleteOnOpenRef.current === null && picks.length > 0) draftIncompleteOnOpenRef.current = !allPicked;
        if (allPicked) {
            // V25.6.7: Results reads the saved draft, so background CPU saves finish first.
            const toResults = () => navigate(`/results/${draftId}`, { state: { justCompleted: draftIncompleteOnOpenRef.current === true } });
            if (!cpuSavesPending()) toResults();
            else settleCpuSaves().then((saved) => { if (saved) toResults(); });
        }
    }, [picks, draftId])

    // Initialize audio elements for draft sounds
    useEffect(() => {
        // Create audio elements for draft pick selection and on-the-clock sounds
        draftPickSoundRef.current = new Audio("/sounds/lbht-selection-confirmed.wav");
        draftPickSoundRef.current.preload = "auto";
        onTheClockSoundRef.current = new Audio("/sounds/lbht-on-the-clock.wav");
        onTheClockSoundRef.current.preload = "auto";
        tradeSoundRef.current = new Audio("/sounds/lbht-trade-complete.wav");
        tradeSoundRef.current.preload = "auto";
        tradeOfferSoundRef.current = new Audio("/sounds/lbht-trade-offer.wav");
        tradeOfferSoundRef.current.preload = "auto";
        [draftPickSoundRef.current, onTheClockSoundRef.current, tradeSoundRef.current, tradeOfferSoundRef.current].forEach(audio => draftAudioOutputRef.current.register(audio));
        draftAudioOutputRef.current.setLevel(soundsMuted, soundVolume);
        return () => {
          p32CancelAudio();

          [
            draftPickSoundRef.current,
            onTheClockSoundRef.current,
            tradeSoundRef.current,
            tradeOfferSoundRef.current
          ].filter(Boolean).forEach(audio => {
            draftAudioOutputRef.current.unregister(audio);
            audio.removeAttribute("src");
            audio.load();
          });
        };
    }, []);

    // Handle timer for current pick
    useEffect(() => {
        // Check if there is a current pick and if it has a team
        if (!currentPick || !currentPick.team) {
            return;
        }

        // Check if the current pick is assigned to a user-controlled team and if it is different from the previous pick
        const isUserPick = isControlledTeam(userControlledTeams, currentPick.team.id);
        const isBroadcastClock = hasDraftCountdown(draftMode);
        // V25.6.3 (Gate 7 B1): the Broadcast speed is the visible clock's rate while a CPU club is on the clock.
        const rate = isBroadcastClock ? broadcastClockRate({ speed: broadcastSpeedFromDelay(autoPickDelay), isUserPick: isUserPick && !autoMode }) : 1;
        if (currentPick.id !== previousPickIdRef.current) {
            const fullClock = getPickClockSeconds(currentPick?.draft_pick?.round || 1);
            let persistedClock = null;
            try {
              persistedClock = JSON.parse(window.sessionStorage.getItem(`p28-broadcast-clock:${draftId}`) || "null");
            } catch {}
            const nextClock = resolveBroadcastClockTransition({ previousPickId: previousPickIdRef.current, currentPickId: currentPick.id, persistedClock: hasDraftCountdown(draftMode) ? persistedClock : null, currentRemaining: timeLeft, fullClock });
            setTimeLeft(nextClock);
            clockDeadlineRef.current = Number.isFinite(nextClock) ? Date.now() + (nextClock * 1000) / rate : null;
            clockRateRef.current = rate;

            if (isUserPick && previousPickIdRef.current !== null) {
                p32QueueAudio(
                  onTheClockSoundRef.current,
                  1000,
                  draftAudioEventId({ draftId, epoch: p33AudioEpochRef.current, type: "USER_ON_CLOCK", pickId: currentPick.id })
                );
            }

            previousPickIdRef.current = currentPick.id;
        }

        // V25.6.3 (Gate 7 B1, B2): track who is on the clock since when, measured on the clock. A traded pick keeps
        // its running clock for the new owner (a user-controlled club gets at least the grace period).
        const clockRemainingNow = () => Number.isFinite(clockDeadlineRef.current)
          ? Math.max(0, ((clockDeadlineRef.current - Date.now()) * clockRateRef.current) / 1000)
          : (Number.isFinite(timeLeft) ? timeLeft : null);
        if (isBroadcastClock) {
            const owner = broadcastOwnerRef.current;
            if (!owner || owner.pickId !== currentPick.id) {
                broadcastOwnerRef.current = { pickId: currentPick.id, teamId: currentPick.team.id, startRemaining: clockRemainingNow(), deliberation: null };
            } else if (owner.teamId !== currentPick.team.id) {
                const remaining = clockRemainingNow();
                const granted = resolveBroadcastOwnerChangeClock({ remaining, isUserPick: isUserPick && !autoMode });
                broadcastOwnerRef.current = { pickId: currentPick.id, teamId: currentPick.team.id, startRemaining: granted, deliberation: null };
                if (Number.isFinite(granted) && Number.isFinite(remaining) && granted > remaining) {
                    setTimeLeft(Math.ceil(granted));
                    if (Number.isFinite(clockDeadlineRef.current)) clockDeadlineRef.current = Date.now() + (granted * 1000) / clockRateRef.current;
                }
            }
        }
        const cpuOnClock = (!isUserPick || autoMode) && !currentPick.player && players.length > 0;
        let cpuPickAt = null;
        if (isBroadcastClock && cpuOnClock) {
            const owner = broadcastOwnerRef.current;
            if (owner && !Number.isFinite(owner.deliberation)) owner.deliberation = resolveBroadcastCpuDeliberation({ pick: currentPick, availablePlayers: players, speed: "REAL_TIME" }).realTimeSeconds;
            cpuPickAt = resolveBroadcastCpuPickAt({ ownerStartRemaining: owner?.startRemaining, deliberationSeconds: owner?.deliberation });
        }

        // Clear any existing timer or timeout
        clearInterval(timerRef.current);
        clearTimeout(timeoutRef.current);

        // An in-flight selection owns its lock until completion.

        // If the draft is paused, do not start a new timer
        if (paused) {
            clockDeadlineRef.current = null;
            return;
        }

        const shouldRunVisibleClock = isBroadcastClock;
        if (shouldRunVisibleClock) {
            if (!clockDeadlineRef.current && Number.isFinite(timeLeft)) clockDeadlineRef.current = Date.now() + (timeLeft * 1000) / rate;
            else if (clockRateRef.current !== rate) clockDeadlineRef.current = rescaleClockDeadline({ deadline: clockDeadlineRef.current, now: Date.now(), fromRate: clockRateRef.current, toRate: rate });
            clockRateRef.current = rate;
            timerRef.current = setInterval(() => {
                setTimeLeft(prev => {
                    if (paused) {
                        clearInterval(timerRef.current);
                        return prev;
                    }

                    const lockState = {
                        isUserPick,
                        autoMode,
                        manualSelectionInFlight: manualSelectionRef.current,
                        tradeInFlight: tradeExecutionRef.current,
                        recoveryRequired: draftRecoveryRequiredRef.current,
                        recoveryInFlight: draftRecoveryRef.current,
                        autoPickInFlight: autoPickInProgressRef.current.active,
                    };
                    // BETA-13 K: time the user cannot use (own selection or a trade in flight, recovery)
                    // is never charged to a user-controlled club: the tick holds the deadline.
                    // The tick runs in clock time: one tick is one clock second at every rate.
                    const now = Date.now();
                    const tickRate = clockRateRef.current;
                    const clockDeadline = Number.isFinite(clockDeadlineRef.current) ? now + (clockDeadlineRef.current - now) * tickRate : clockDeadlineRef.current;
                    const tick = resolveClockTick({ deadline: clockDeadline, now, previousRemaining: prev, pickAlreadyMade: Boolean(currentPick.player), ...lockState });
                    clockDeadlineRef.current = Number.isFinite(tick.deadline) ? now + (tick.deadline - now) / tickRate : tick.deadline;
                    // A CPU club picks once its deliberation has elapsed on the clock. handleAutoSelectPlayer refuses
                    // while a selection, trade or recovery is in flight, so it is simply retried on the next tick.
                    if (!tick.expiry && Number.isFinite(cpuPickAt) && tick.remaining <= cpuPickAt) handleAutoSelectPlayer(currentPick);
                    if (!tick.expiry) return tick.remaining;
                    const expiry = tick.expiry;
                    if (isUserPick || expiry.action !== "AUTO_SELECT") runtimeDiagnostics.record("CLOCK_EXPIRED", { pickId: currentPick.id, teamId: currentPick.team?.id ?? null, isUserPick, action: expiry.action, reason: expiry.reason, controlledTeams: userControlledTeams.length });
                    if (expiry.action === "HOLD") return 0;
                    // V25.6.3 (Gate 7 B2): the clock no longer pauses for trades, so a CPU expiry blocked by an
                    // in-flight operation keeps ticking at 0:00 and selects as soon as the operation settles.
                    if (expiry.action === "NONE" && expiry.reason !== "PICK_ALREADY_MADE") return 0;
                    clearInterval(timerRef.current);
                    if (expiry.action === "AUTO_SELECT") handleAutoSelectPlayer(currentPick);
                    return 0;
                });
            }, 1000 / rate);
        }

        // Auto: the engine also makes the user's picks (no manual selection).
        // Broadcast CPU picks are made by the clock above (deliberation measured on the clock).
        if (!isBroadcastClock && cpuOnClock) {
            timeoutRef.current = setTimeout(() => {
                if (!autoPickInProgressRef.current.active) {
                    handleAutoSelectPlayer(currentPick);
                }
            }, getCpuDelayForMode(currentPick));
        }

        // Cleanup function to clear the timer when component unmounts or dependencies change
        return () => {
            clearInterval(timerRef.current);
            clearTimeout(timeoutRef.current);
        };
    }, [currentPick?.id, currentPick, players.length, userControlledTeams, paused, draftMode, autoPickDelay]);

    useEffect(() => {
      // BETA-08: clear the saved clock only for modes without a countdown. While the
      // draft is still loading (no current pick or time yet) keep it, so a reload can
      // restore the remaining time instead of deleting it before it is read.
      if (!hasDraftCountdown(draftMode)) {
        window.sessionStorage.removeItem(`p28-broadcast-clock:${draftId}`);
        return;
      }
      if (!currentPick?.id || !Number.isFinite(timeLeft)) return;
      window.sessionStorage.setItem(`p28-broadcast-clock:${draftId}`, JSON.stringify({ pickId: currentPick.id, remaining: timeLeft, paused, savedAt: new Date().toISOString() }));
    }, [draftId, draftMode, currentPick?.id, timeLeft, paused]);

    // Handle user interaction to enable sounds
    useEffect(() => {
        // If user has not interacted yet, add event listeners to enable sounds
        const handleUserInteraction = () => {
            userInteractedRef.current = true;
            // BETA-09B3C: the audio output can only start inside a user gesture.
            draftAudioOutputRef.current.unlock();
            if (
              !p32InitialUserPickAnnouncedRef.current &&
              currentPick?.id &&
              userControlledTeams.includes(currentPick.team?.id)
            ) {
              p32InitialUserPickAnnouncedRef.current = true;
              p32QueueAudio(
                onTheClockSoundRef.current,
                0,
                draftAudioEventId({ draftId, epoch: p33AudioEpochRef.current, type: "USER_ON_CLOCK", pickId: currentPick.id })
              );
            }
            window.removeEventListener("click", handleUserInteraction);
            window.removeEventListener("keydown", handleUserInteraction);
        };
        window.addEventListener("click", handleUserInteraction);
        window.addEventListener("keydown", handleUserInteraction);

        return () => {
            window.removeEventListener("click", handleUserInteraction);
            window.removeEventListener("keydown", handleUserInteraction);
        };
    }, [currentPick?.id, currentPick?.team?.id, userControlledTeams]);

    // Load draft data if not already loaded
    useEffect(() => {
      if (!tradeNotice || tradeNotice.persistent) return undefined;
      const timeout = window.setTimeout(() => setTradeNotice(null), 5000);
      return () => window.clearTimeout(timeout);
    }, [tradeNotice]);



    // Handle manual player selection
    const handleSelectPlayer = async (selectedPlayer) => {
        // Pause freezes the clock and automatic/CPU progression only.
        // A user-controlled team may still submit its selection while paused.
        if (isSelecting) {
            return;
        } else if (!currentPick) {
            alert("No pick is currently on the clock.");
            return;
        } else if (!isControlledTeam(userControlledTeams, currentPick.team?.id)) {
            alert("You do not control this team.");
            return;
        }
        
        const selectionCheck = validateP27B2RuntimeSelection(selectedPlayer, players);
        if (!selectionCheck.allowed) {
            console.warn("Manual selection rejected:", selectionCheck.reason);
            alert("This prospect is not currently available for selection.");
            return;
        }

        if (draftRecoveryRequiredRef.current) {
            // Repeated attempts while the saved draft is unreconciled are refused, with the reason shown.
            setTradeNotice(RECOVERY_REQUIRED_NOTICE);
            return;
        }
        if (
            draftRecoveryRef.current ||
            manualSelectionRef.current ||
            tradeExecutionRef.current ||
            autoPickInProgressRef.current.active ||
            isSelecting
        ) return;

        manualSelectionRef.current = true;
        setIsSelecting(true);
        const selectionStartedAt = Date.now();
        runtimeDiagnostics.record("USER_SELECTION_STARTED", { pickId: currentPick.id, teamId: currentPick.team?.id ?? null });

        // Select player for current pick
        try {
            // V25.6.7: earlier CPU picks still being saved in the background are saved first.
            if (cpuSavesPending() && !(await settleCpuSaves())) return;
            // BETA-13 K: the selection lock can never outlive a bounded request.
            await withDeadline(lbhtApi.put(`/mock_draft_picks/${currentPick.id}`, {
                player_id: selectedPlayer.id
            }), MANUAL_SELECTION_TIMEOUT_MS, "Draft selection");
            runtimeDiagnostics.record("USER_SELECTION_CONFIRMED", { pickId: currentPick.id, ms: Date.now() - selectionStartedAt });

            // Update current pick with selected player and remove player from big board
            const updatedPick = {...currentPick, player: selectedPlayer};
            setPicks(prevPicks => prevPicks.map(pick => pick.id === updatedPick.id ? updatedPick : pick));
            setPlayers(prevPlayers => prevPlayers.filter(player => player.id !== selectedPlayer.id));
            p32QueueAudio(
              draftPickSoundRef.current,
              0,
              draftAudioEventId({ draftId, epoch: p33AudioEpochRef.current, type: "SELECTION", pickId: currentPick.id, subjectId: selectedPlayer.id })
            );
            // Owner decision (2026-12-16): the user's own pick shows "The pick is in" in
            // every draft mode instead of the old "Selection confirmed" notice. Clearing
            // the notice keeps the old effect of replacing any earlier notice.
            setTradeNotice(null);
            setBroadcastAnnouncement({ type: "SELECTION", team: currentPick.team, player: selectedPlayer, round: currentPick?.draft_pick?.round, pickNumber: currentPick?.draft_pick?.pick_number, evaluation: getProspectDecisionDisplay(selectedPlayer) });
        } catch (err) {
            console.error("Failed to select player: ", err);
            runtimeDiagnostics.record("USER_SELECTION_FAILED", { pickId: currentPick.id, ms: Date.now() - selectionStartedAt, status: err?.response?.status ?? null, code: err?.code || null });
            const notAuthorized = err?.response?.status === 422
              && /not authorized/i.test(String(err?.response?.data?.detail || ""));
            if (isStaleDraftConflict(err)) {
                // BETA-08: another tab or window already made this pick.
                draftRecoveryRequiredRef.current = true;
                setPaused(true);
                setTradeNotice(STALE_DRAFT_NOTICE);
            } else if (notAuthorized) {
                // Backend is authoritative: remove the prospect from this session's board
                // so it cannot be chosen again. The pick was not recorded.
                setPlayers((prevPlayers) => prevPlayers.filter((player) => player.id !== selectedPlayer.id));
                setTradeNotice({ kind: "rejected", title: "Prospect not available", message: `${selectedPlayer.name} isn't available in this draft and was removed from the board. Choose another prospect.` });
            } else if (isConfirmedSelectionRejection(err)) {
                // Confirmed by the server: the selection was refused and nothing was saved.
                setTradeNotice({ kind: "rejected", title: "Selection not saved", message: "The selection was not recorded. Your clock was held while it was sent; choose again." });
            } else {
                // Timeout, lost response, network failure or server error: the request may have been saved.
                // Reuse the existing recovery lock; a reload reconciles with the saved draft.
                draftRecoveryRequiredRef.current = true;
                setPaused(true);
                runtimeDiagnostics.record("USER_SELECTION_OUTCOME_UNCERTAIN", { pickId: currentPick.id, status: err?.response?.status ?? null, code: err?.code || null });
                setTradeNotice(SELECTION_UNCERTAIN_NOTICE);
            }
        } finally {
            manualSelectionRef.current = false;
            setIsSelecting(false);
        }
    }

    // Handle player auto-selection through the Sports Intelligence Engine.
    // Draft.jsx owns runtime mechanics only; football judgment belongs to the engine layer.
    const findAutonomousCpuTrade = (onClockPick) => {
      if (
        !onClockPick ||
        onClockPick.player ||
        !onClockPick.team ||
        userControlledTeams.includes(onClockPick.team.id) ||
        showTradeModal ||
        draftRecoveryRequiredRef.current ||
        draftRecoveryRef.current ||
        manualSelectionRef.current ||
        tradeExecutionRef.current ||
        isSelecting
      ) return null;

      if (cpuTradeSessionRef.current !== draftId) {
        cpuTradeSessionRef.current = draftId;
        cpuTradeAttemptsRef.current.clear();
        cpuTradedAssetsRef.current.clear();
      }

      const attemptKey = `${draftId}:${onClockPick.id}`;

      if (
        cpuTradeAttemptsRef.current.has(attemptKey) ||
        cpuTradedAssetsRef.current.has(onClockPick.id)
      ) return null;

      cpuTradeAttemptsRef.current.add(attemptKey);

      // BETA-10: a CPU club on the clock looks for a trade only as often as NFL clubs
      // traded in that round (2016-2025). Both clubs must still accept the package.
      if (!autonomousTradeWindowOpen({ sessionKey: variationSessionKey, pickId: onClockPick.id, round: onClockPick.draft_pick?.round })) return null;

      const seller = onClockPick.team;
      const targetPosition = Number(
        onClockPick.draft_pick?.pick_number
      );

      if (
        !Number.isInteger(targetPosition) ||
        targetPosition < 1
      ) return null;

      const executable = asset => {
        if (
          !asset ||
          asset.player ||
          cpuTradedAssetsRef.current.has(asset.id)
        ) return false;

        if (asset.isDraftCapitalAsset) {
          return (
            typeof asset.assetUid === "string" &&
            asset.assetUid.length > 0 &&
            asset.id === `capital:${asset.assetUid}` &&
            sessionDraftCapital.some(entry =>
              entry.asset_uid === asset.assetUid &&
              entry.current_team_id === asset.team?.id &&
              entry.ownership_status !== "SESSION_TRADE"
            )
          );
        }

        const originalOwner = Number(
          asset.original_team?.id ??
          asset.original_team_id ??
          0
        );

        const currentOwner = Number(
          asset.team?.id ??
          asset.team_id ??
          0
        );

        const persistedOwnershipChanged =
          originalOwner > 0 &&
          currentOwner > 0 &&
          originalOwner !== currentOwner;

        return (
          Number.isInteger(asset.id) &&
          !asset.isFuturePick &&
          !persistedOwnershipChanged &&
          Number.isInteger(asset.draft_pick?.pick_number)
        );
      };

      if (!executable(onClockPick)) return null;

      const valueCache = new Map();

      const value = asset => {
        if (!valueCache.has(asset.id)) {
          valueCache.set(
            asset.id,
            Number(getMDSTradePickValue(asset, tradeValueChart))
          );
        }

        return valueCache.get(asset.id);
      };

      const targetValue = value(onClockPick);

      if (
        !Number.isFinite(targetValue) ||
        targetValue <= 0
      ) return null;

      const buyerTeams = new Map();

      for (const entry of picks) {
        const team = entry.team;
        const position = Number(entry.draft_pick?.pick_number);

        if (
          !executable(entry) ||
          !team ||
          team.id === seller.id ||
          userControlledTeams.includes(team.id) ||
          position <= targetPosition ||
          position > targetPosition + 16
        ) continue;

        const previous = buyerTeams.get(team.id);

        if (
          !previous ||
          position < previous.draft_pick.pick_number
        ) buyerTeams.set(team.id, entry);
      }

      const candidates = [];

      for (const anchor of [...buyerTeams.values()].slice(0, 8)) {
        const buyer = anchor.team;

        const extras = getTradeAssets(buyer)
          .filter(asset =>
            executable(asset) &&
            asset.id !== anchor.id &&
            (
              asset.isDraftCapitalAsset ||
              asset.draft_pick.pick_number >
                anchor.draft_pick.pick_number
            )
          )
          .map(asset => ({
            asset,
            amount: value(asset)
          }))
          .filter(entry =>
            Number.isFinite(entry.amount) &&
            entry.amount > 0
          )
          .sort((a, b) =>
            Math.abs(targetValue - value(anchor) - a.amount) -
            Math.abs(targetValue - value(anchor) - b.amount)
          )
          .slice(0, 12);

        // BETA-12: when no anchor + one-asset package fits, also try anchor + two assets (the
        // incoming-offer builder already does). Two-asset-only search missed qualifying
        // round-1 packages (18 of 31 round-1 picks had one; 22 with this shape). Both clubs
        // must still accept; the spread limit is unchanged.
        const shapes = extras.map(extra => [extra]);
        for (let i = 0; i < extras.length; i += 1) {
          for (let j = i + 1; j < extras.length; j += 1) {
            shapes.push([extras[i], extras[j]]);
          }
        }
        const candidatesBeforeAnchor = candidates.length;

        for (const shape of shapes) {
          if (shape.length > 1 && candidates.length > candidatesBeforeAnchor) break;
          const buyerPackage = [anchor, ...shape.map(entry => entry.asset)];
          const amount = value(anchor) + shape.reduce((sum, entry) => sum + entry.amount, 0);

          const spread =
            Math.abs(amount - targetValue) /
            Math.max(amount, targetValue) * 100;

          if (
            !Number.isFinite(spread) ||
            spread > 12
          ) continue;

          // The seller responds to the buyer's initiative.
          // It must independently accept the compensation.

          const sellerEvaluation = evaluateMDSTrade(
            buyerPackage,
            [onClockPick],
            tradeValueChart,
            {
              userTeam: buyer,
              cpuTeam: seller,
              availablePlayers: players,
              proposalInitiator: "CPU_RESPONSE"
            }
          );

          // The buyer initiates the move-up and must have
          // a material football reason for doing so.

          const buyerEvaluation = evaluateMDSTrade(
            [onClockPick],
            buyerPackage,
            tradeValueChart,
            {
              userTeam: seller,
              cpuTeam: buyer,
              availablePlayers: players,
              proposalInitiator: "CPU"
            }
          );

          const opportunity = Number(
            buyerEvaluation.prospectOpportunityAssessment
              ?.influencePercent || 0
          );

          if (
            !sellerEvaluation.acceptedByCpu ||
            !buyerEvaluation.acceptedByCpu ||
            !buyerEvaluation.cpuMovesUp ||
            !sellerEvaluation.userMovesUp ||
            opportunity <= 0
          ) continue;

          candidates.push({
            seller,
            buyer,
            sellerAssets: [onClockPick],
            buyerAssets: buyerPackage,
            score: spread - Math.min(opportunity, 5) * 0.3 + resolveMDSLeadershipPackageAdjustment({
              team: buyer,
              moveDirection: "UP",
              futureIn: 0,
              futureOut: buyerPackage.filter(asset => asset.isFuturePick).length,
            }).scoreAdjustment
          });
        }
      }

      candidates.sort((a, b) => a.score - b.score);

      return candidates[0] || null;
    };

    // V25.6.7 (owner-approved 2026-12-17): at Very Fast and in Express a CPU pick is shown at once and
    // saved in the background, so the next pick does not wait for the server. Up to
    // BACKGROUND_SAVE_CONCURRENCY saves run at once (the server locks each pick row, refuses a second
    // prospect for a made pick and a prospect already taken, so order of arrival does not matter), and
    // the draft is never more than BACKGROUND_SAVE_MAX_AHEAD picks ahead of the saved draft. Your own
    // picks, Undo, trades, Restart and Results wait until every earlier pick is saved. A failed save
    // stops the draft once the other saves settle: if every failure is a confirmed refusal, the picks
    // that were not saved are put back (the next pick is always the first empty one); any uncertain
    // outcome locks the draft until it is reloaded, as before. Every other speed and mode saves each
    // pick before moving on, exactly as before.
    const BACKGROUND_SAVE_MAX_AHEAD = 8;
    const BACKGROUND_SAVE_CONCURRENCY = 4;
    const createCpuSaveQueue = () => ({ entries: [], inFlight: 0, waiters: [], failed: false, settled: null });
    const cpuSaveQueueRef = useRef(null);
    if (!cpuSaveQueueRef.current) cpuSaveQueueRef.current = createCpuSaveQueue();
    const usesBackgroundCpuSave = () =>
      draftMode === "express" || (draftMode === "standard" && Number(autoPickDelay) === STANDARD_SPEED_DELAYS.veryFast);
    const unsavedCpuSaves = (queue) => queue.entries.filter((entry) => entry.status === "queued" || entry.status === "sending");
    const cpuSavesPending = () => cpuSaveQueueRef.current.failed || unsavedCpuSaves(cpuSaveQueueRef.current).length > 0;
    // Resolves true once every queued pick is saved, false if a save failed.
    const settleCpuSaves = async () => {
      const queue = cpuSaveQueueRef.current;
      for (let open = unsavedCpuSaves(queue); open.length; open = unsavedCpuSaves(queue)) {
        await Promise.all(open.map((entry) => entry.done));
      }
      if (queue.settled) await queue.settled;
      return !queue.failed && queue === cpuSaveQueueRef.current;
    };
    const handleCpuSaveFailure = (queue) => {
      setPaused(true);
      pausedRef.current = true;
      const failures = queue.entries.filter((entry) => entry.status === "failed");
      const isNotAuthorized = (err) => err?.response?.status === 422
        && /not authorized/i.test(String(err?.response?.data?.detail || ""));
      runtimeDiagnostics.record("CPU_BACKGROUND_SAVE_FAILED", { pickIds: failures.map((entry) => entry.pickId), statuses: failures.map((entry) => entry.err?.response?.status ?? null) });
      if (failures.some((entry) => isStaleDraftConflict(entry.err))) {
        draftRecoveryRequiredRef.current = true;
        setTradeNotice(STALE_DRAFT_NOTICE);
        return;
      }
      if (failures.some((entry) => !isConfirmedSelectionRejection(entry.err))) {
        // A save may have reached the server: the saved draft decides, as for any uncertain pick.
        draftRecoveryRequiredRef.current = true;
        setTradeNotice({
          kind: "rejected",
          title: "CPU selection not saved",
          message: "We couldn't confirm whether a pick was saved. The draft is paused. Reload the draft and check your saved picks before continuing.",
          persistent: true
        });
        return;
      }
      // Confirmed refusals only: the refused picks and those never sent were not saved. Put them back.
      const unsaved = queue.entries.filter((entry) => entry.status !== "saved");
      const unsavedIds = new Set(unsaved.map((entry) => entry.pickId));
      const refused = new Set(failures.filter((entry) => isNotAuthorized(entry.err)).map((entry) => entry.player?.id));
      const returned = unsaved.map((entry) => entry.player).filter((player) => player && !refused.has(player.id));
      setPicks((prevPicks) => prevPicks.map((item) => (unsavedIds.has(item.id) ? { ...item, player: null } : item)));
      setPlayers((prevPlayers) => [...prevPlayers.filter((player) => !returned.some((back) => back.id === player.id)), ...returned].sort((a, b) => a.rank - b.rank));
      cpuSaveQueueRef.current = createCpuSaveQueue();
      const removed = failures.find((entry) => isNotAuthorized(entry.err))?.player;
      setTradeNotice({
        kind: "rejected",
        title: "CPU selection not saved",
        message: removed
          ? `${removed.name || "A prospect"} isn't available in this draft and was removed from the board. The draft is paused. Press Resume to continue.`
          : "The server refused a CPU pick, so no player was selected for it. The draft is paused. Press Resume to try again."
      });
    };
    const enqueueCpuSave = (pick, player) => {
      const queue = cpuSaveQueueRef.current;
      const entry = { pickId: pick.id, player, status: "queued", err: null, done: null };
      queue.entries.push(entry);
      entry.done = (async () => {
        while (queue.inFlight >= BACKGROUND_SAVE_CONCURRENCY) await new Promise((resolve) => queue.waiters.push(resolve));
        if (queue.failed || queue !== cpuSaveQueueRef.current) {
          entry.status = "skipped";
          queue.waiters.shift()?.();
          return false;
        }
        queue.inFlight += 1;
        entry.status = "sending";
        try {
          await withDeadline(lbhtApi.put(`/mock_draft_picks/${pick.id}`, { player_id: player.id }), MANUAL_SELECTION_TIMEOUT_MS, "CPU selection");
          entry.status = "saved";
          return true;
        } catch (err) {
          console.error("Failed to save CPU selection: ", err);
          entry.status = "failed";
          entry.err = err;
          if (!queue.failed) {
            queue.failed = true;
            // Decide once every save already sent has settled, so saved and unsaved picks are known.
            queue.settled = (async () => {
              await Promise.resolve();
              for (let open = queue.entries.filter((item) => item.status === "sending"); open.length; open = queue.entries.filter((item) => item.status === "sending")) {
                await Promise.all(open.map((item) => item.done));
              }
              handleCpuSaveFailure(queue);
            })();
          }
          return false;
        } finally {
          queue.inFlight -= 1;
          queue.waiters.shift()?.();
        }
      })();
    };
    // Leaving with picks still being saved: the browser asks first (the saved draft stays consistent either way).
    useEffect(() => {
      const warn = (event) => {
        if (unsavedCpuSaves(cpuSaveQueueRef.current).length === 0) return;
        event.preventDefault();
        event.returnValue = "";
      };
      window.addEventListener("beforeunload", warn);
      return () => window.removeEventListener("beforeunload", warn);
    }, []);

    const handleAutoSelectPlayer = async (pick) => {
        if (
            !pick ||
            cpuSaveQueueRef.current.failed ||
            pick.player ||
            draftRecoveryRequiredRef.current ||
            draftRecoveryRef.current ||
            manualSelectionRef.current ||
            tradeExecutionRef.current ||
            autoPickInProgressRef.current.active ||
            isSelecting ||
            pick.id !== currentPick?.id
        ) return;

        autoPickInProgressRef.current = {id: pick.id, active: true};

        try {
          const autonomousProposal = findAutonomousCpuTrade(pick);

          if (autonomousProposal) {
            autoPickInProgressRef.current = {
              id: null,
              active: false
            };

            const outcome = await submitTrade(autonomousProposal);

            if (outcome === true || outcome === "UNCERTAIN") {
              return;
            }

            // No transaction was committed or attempted.
            // Resume the original CPU selection.
            autoPickInProgressRef.current = {
              id: pick.id,
              active: true
            };
          }
        } catch (error) {
          autoPickInProgressRef.current = {
            id: null,
            active: false
          };

          console.error("Autonomous trade decision failed:", error);
          setPaused(true);
          setTradeNotice({
            kind: "rejected",
            title: "CPU trade decision unavailable",
            message: "Draft paused without making an additional selection."
          });

          return;
        }

        const backgroundSave = usesBackgroundCpuSave();
        try {
        if (backgroundSave) {
            const queue = cpuSaveQueueRef.current;
            for (let open = unsavedCpuSaves(queue); open.length >= BACKGROUND_SAVE_MAX_AHEAD && !queue.failed; open = unsavedCpuSaves(queue)) {
                await open[0].done;
            }
            if (queue.failed || queue !== cpuSaveQueueRef.current) return;
        }

        const decisionTeamPicks = picks.filter((entry) => entry?.team?.id === pick?.team?.id);
        const { resolveSportsDraftDecision } = await import(
            "../data/sportsIntelligence/SportsIntelligenceEngine.js"
        );

        // Bounded recovery: if the backend rejects a prospect as not authorized, drop it
        // from this session's selectable pool and decide again. Nothing is recorded and
        // the draft does not advance unless the backend accepts the selection.
        const MAX_SELECTION_ATTEMPTS = 3;
        const rejectedIds = new Set();
        let candidatePlayers = players;

        for (let attempt = 1; attempt <= MAX_SELECTION_ATTEMPTS; attempt += 1) {
            const governedRecommendation = typeof resolveGovernedRecommendation === "function"
                ? resolveGovernedRecommendation({ operation: "CPU_SELECTION", team: pick.team, pick, availablePlayers: candidatePlayers })
                : null;
            const draftDecision = resolveSportsDraftDecision({
                players: filterP27B2PendingIdentities(candidatePlayers),
                team: pick.team,
                pick: withVariation(pick),
                teamPicks: decisionTeamPicks,
                governedRecommendation,
            });
            const selectedPlayer = draftDecision?.execution?.player || null;

            setLastCpuDecision(draftDecision ? { ...draftDecision, decisionTeamName: pick?.team?.name || null } : draftDecision);
            setDecisionTraces((current) => [{
              recordedAt: new Date().toISOString(),
              pickNumber: pick?.draft_pick?.pick_number ?? null,
              round: pick?.draft_pick?.round ?? null,
              team: pick?.team?.abbreviation || pick?.team?.name || null,
              playerId: draftDecision?.execution?.playerId ?? null,
              playerName: draftDecision?.execution?.player?.name ?? null,
              classification: draftDecision?.execution?.classification || "UNCLASSIFIED",
              reason: draftDecision?.execution?.reason || null,
              materialFactors: draftDecision?.execution?.decisionIntelligence?.materialFactors || [],
              evidenceReferences: draftDecision?.execution?.evidenceReferences || [],
              attempt,
            }, ...current].slice(0, 300));

            if (!selectedPlayer) {
                console.warn("Sports Intelligence Engine returned no CPU draft recommendation.", draftDecision);
                setPaused(true);
                setTradeNotice({
                  kind: "rejected",
                  title: "CPU selection unavailable",
                  message: "The CPU couldn't make this pick. No player was selected and the draft is paused. Press Resume to try again."
                });
                return;
            }

            const cpuSelectionCheck = validateP27B2RuntimeSelection(selectedPlayer, candidatePlayers);
            if (!cpuSelectionCheck.allowed) {
                console.warn("CPU selection rejected:", cpuSelectionCheck.reason);
                setPaused(true);
                setTradeNotice({
                  kind: "rejected",
                  title: "CPU selection blocked",
                  message: "The CPU chose a player who isn't eligible in this draft. No player was selected and the draft is paused. Press Resume to try again."
                });
                return;
            }

            if (backgroundSave) enqueueCpuSave(pick, selectedPlayer);
            else try {
                await lbhtApi.put(`/mock_draft_picks/${pick.id}`, {
                    player_id: selectedPlayer.id
                });
            } catch (err) {
                const notAuthorized = err?.response?.status === 422
                  && /not authorized/i.test(String(err?.response?.data?.detail || ""));
                if (notAuthorized && attempt < MAX_SELECTION_ATTEMPTS) {
                    // The backend is authoritative: remove this prospect for the session
                    // and choose again from the remaining pool.
                    console.warn(`CPU selection ${selectedPlayer.name} not authorized by the backend; choosing an alternative (attempt ${attempt}).`);
                    rejectedIds.add(selectedPlayer.id);
                    candidatePlayers = candidatePlayers.filter((player) => !rejectedIds.has(player.id));
                    setPlayers((prevPlayers) => prevPlayers.filter((player) => !rejectedIds.has(player.id)));
                    continue;
                }
                console.error("Failed to auto-select player: ", err);
                setPaused(true);
                if (isStaleDraftConflict(err)) {
                  // BETA-08: another tab or window already made this pick.
                  draftRecoveryRequiredRef.current = true;
                  setTradeNotice(STALE_DRAFT_NOTICE);
                  return;
                }
                setTradeNotice({
                  kind: "rejected",
                  title: "CPU selection not saved",
                  message: notAuthorized
                    ? "The CPU kept choosing players who aren't available in this draft. No player was selected and the draft is paused. Reload the draft to refresh the available players."
                    : "We couldn't confirm whether this pick was saved. The draft is paused. Reload the draft and check your saved picks before continuing."
                });
                return;
            }

            const updatedPick = {...pick, player: selectedPlayer};
            setPicks(prevPicks => prevPicks.map(entry => (entry.id === updatedPick.id ? updatedPick : entry)));
            setPlayers(prevPlayers => prevPlayers.filter(player => player.id !== selectedPlayer.id));
            if (draftMode === "broadcast") {
              p32QueueAudio(
                draftPickSoundRef.current,
                0,
                draftAudioEventId({ draftId, epoch: p33AudioEpochRef.current, type: "CPU_SELECTION", pickId: pick.id, subjectId: selectedPlayer.id })
              );
            }
            if (draftMode === "broadcast") setBroadcastAnnouncement({ type: "SELECTION", team: pick.team, player: selectedPlayer, round: pick?.draft_pick?.round, pickNumber: pick?.draft_pick?.pick_number, evaluation: getProspectDecisionDisplay(selectedPlayer), analysis: draftDecision?.execution?.reason || null });
            return;
        }
        } catch (error) {
            console.error("CPU decision failed:", error);
            setPaused(true);
            setTradeNotice({
                kind: "rejected",
                title: "CPU decision unavailable",
                message: "The draft was paused without an additional selection."
            });
        } finally {
            autoPickInProgressRef.current = {id: null, active: false};
        }
    };

    // Handle undo pick action
    // Undo always targets the most recent completed pick, whether it was made
    // by a user-controlled team or the CPU. Opening Undo pauses the draft first
    // so the CPU cannot move the target while the confirmation is open.
    const initiateUndoPick = () => {
        if (draftRecoveryRequiredRef.current) {
            setTradeNotice(RECOVERY_REQUIRED_NOTICE);
            return;
        }

        const latestCompleted = [...picks].reverse().find(pick => pick.player);
        if (!latestCompleted) {
            setTradeNotice({
                kind: "warning",
                title: "Nothing to undo",
                message: "No picks have been made yet."
            });
            return;
        }

        setPaused(true);
        clearInterval(timerRef.current);
        clearTimeout(timeoutRef.current);
        setPickToUndo(latestCompleted);
        setShowConfirmUndoModal(true);
    };

    // While the confirmation is open, keep it pointed at the latest completed
    // pick (an in-flight CPU pick may land just after the draft was paused).
    useEffect(() => {
        if (!showConfirmUndoModal) return;
        const latestCompleted = [...picks].reverse().find(pick => pick.player);
        if (!latestCompleted) {
            setShowConfirmUndoModal(false);
            setPickToUndo(null);
            return;
        }
        if (latestCompleted.id !== pickToUndo?.id || latestCompleted.player?.id !== pickToUndo?.player?.id) {
            setPickToUndo(latestCompleted);
        }
    }, [picks, showConfirmUndoModal, pickToUndo]);

    // Handle confirm undo pick action
    const confirmUndoPick = async () => {
        if (
            draftRecoveryRequiredRef.current ||
            draftRecoveryRef.current ||
            manualSelectionRef.current ||
            tradeExecutionRef.current ||
            autoPickInProgressRef.current.active ||
            isSelecting
        ) {
            setTradeNotice({
                kind: "warning",
                title: "Draft operation in progress",
                message: "Wait for the current operation before undoing a selection."
            });
            return;
        }

        const latestCompleted = [...picks]
            .reverse()
            .find(entry => entry.player);

        if (
            !pickToUndo?.id ||
            !latestCompleted ||
            latestCompleted.id !== pickToUndo.id ||
            latestCompleted.player?.id !== pickToUndo.player?.id
        ) {
            setShowConfirmUndoModal(false);
            setPickToUndo(null);
            setTradeNotice({
                kind: "warning",
                title: "Selection changed",
                message: "Open Undo again to select the latest completed pick."
            });
            return;
        }

        draftRecoveryRef.current = true;
        setPaused(true);

        clearInterval(timerRef.current);
        clearTimeout(timeoutRef.current);

        try {
            // V25.6.7: Undo acts on the saved draft, so background CPU saves finish first.
            if (cpuSavesPending() && !(await settleCpuSaves())) throw new Error("Earlier CPU picks were not saved.");
            await lbhtApi.put(
                `/mock_draft_picks/${latestCompleted.id}`,
                { player_id: null }
            );

            const response = await lbhtApi.get(
                `/mock_draft_picks/${draftId}`
            );

            const saved = Array.isArray(response.data)
                ? response.data.find(entry =>
                    Number(entry.id) === Number(latestCompleted.id)
                )
                : null;

            if (
                !saved ||
                saved.player_id != null ||
                saved.player != null ||
                Number(saved.team_id ?? saved.team?.id) !==
                    Number(latestCompleted.team_id ?? latestCompleted.team?.id)
            ) {
                throw new Error(
                    "Undo persistence or ownership could not be confirmed."
                );
            }

            setPlayers(previous =>
                filterP27B2PendingIdentities([
                    ...previous.filter(player =>
                        player.id !== latestCompleted.player.id
                    ),
                    latestCompleted.player
                ]).sort((a, b) => a.rank - b.rank)
            );

            setPicks(sortSessionPicks(response.data));

            previousPickIdRef.current = null;
            clockDeadlineRef.current = null;

            setBroadcastAnnouncement(null);
            setTradeOfferNotice(null);
            setTradeNotice({
                kind: "success",
                title: "Selection undone",
                message: "The pick was undone. Resume when you're ready."
            });
        } catch (error) {
            draftRecoveryRequiredRef.current = true;

            console.error("Undo verification failed:", error);

            setTradeNotice({
                kind: "rejected",
                title: "Undo requires recovery",
                message: "The saved result could not be confirmed. Refresh the draft before continuing."
            });
        } finally {
            draftRecoveryRef.current = false;
            setShowConfirmUndoModal(false);
            setPickToUndo(null);
        }
    };

    // Handle cancel undo pick action
    const cancelUndoPick = () => {
        setShowConfirmUndoModal(false);
        setPickToUndo(null);
    };

    // Display all possible trade partners
    // const getTradePartnerOptions = () => {
    //     return [...new Set(picks.map(pick => pick.team))].filter(team => team.id !== currentTeam.id).map(team => ({ value: team.id, label: team.name, team }));
    // };

    const getTradePartnerOptions = () =>
      Object.values(teamLookup)
        .filter(team => team?.id && team.id !== tradeTeam?.id)
        .map(team => ({
          value: team.id,
          label: team.name,
          team
        }));
    // Handle trade partner selection
    const handleSelectTradePartner = (selectedOption) => {
        const selectedTeam = selectedOption?.team || null;
        setTradePartner(selectedTeam);
        setTradedPicks(prev => ({ ...prev, tradePartner: [] }));
        setTradeEvaluation(null);
        setActiveIncomingOfferId(null);
    };

    const addTradeActivity = (entry) => {
      setTradeActivity((current) => [{
        id: `${Date.now()}-${current.length}`,
        occurredAt: new Date().toISOString(),
        ...entry,
      }, ...current].slice(0, 20));
    };
    const recordTradeDiagnostic = (phase, detail = {}) => {
      const key = `p28-trade-diagnostics:${draftId}`;
      let current = [];
      try { current = JSON.parse(window.sessionStorage.getItem(key) || "[]"); } catch { current = []; }
      const safeDetail = JSON.parse(JSON.stringify(detail, (name, value) => /password|authorization|token|cookie/i.test(name) ? "[REDACTED]" : value));
      window.sessionStorage.setItem(key, JSON.stringify([...current, { at: new Date().toISOString(), phase, ...safeDetail }].slice(-100)));
    };
    const exportTradeDiagnostics = () => {
      const key = `p28-trade-diagnostics:${draftId}`;
      const payload = window.sessionStorage.getItem(key) || "[]";
      const url = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `p28-trade-diagnostic-draft-${draftId}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    };

    // Handle pick selection for trades
    const togglePickSelection = (teamSide, pickId) => {
        setActiveIncomingOfferId(null);
        // Update traded picks for specified team
        setTradedPicks(prev => {
            const currentSelectedIds = prev[teamSide];
            const updated = {
                ...prev,
                [teamSide]: currentSelectedIds.includes(pickId) ? currentSelectedIds.filter(id => id !== pickId) : [...currentSelectedIds, pickId]
            };

            const allTradeAssets = [
  ...getTradeAssets(tradeTeam),
  ...(tradePartner ? getTradeAssets(tradePartner) : [])
];

const picksDataFromIds = (pickIds) =>
  allTradeAssets.filter(pick => pickIds.includes(pick.id));

            // Update trade state for both teams
            const team1Picks = picksDataFromIds(updated.currentTeam);
            const team2Picks = picksDataFromIds(updated.tradePartner);

            // Evaluate trade if there are picks selected for both teams
            if (team1Picks.length > 0 && team2Picks.length > 0) {
                const governedRecommendation = typeof resolveGovernedRecommendation === "function"
                    ? resolveGovernedRecommendation({ operation: "CPU_TRADE", team: tradePartner, availablePlayers: players, userPicks: team1Picks, cpuPicks: team2Picks })
                    : null;
                const evaluation = evaluateMDSTrade(
                    team1Picks,
                    team2Picks,
                    tradeValueChart,
                    {
                        userTeam: tradeTeam,
                        cpuTeam: tradePartner,
                        availablePlayers: players,
                        proposalInitiator: "USER",
                        governedRecommendation
                    }
                );
                setTradeEvaluation(evaluation);
            } else {
                setTradeEvaluation(null);
            }

            return updated;
        });
    };

    // Trade evaluation is owned by the MDS Trade Intelligence Engine.

    // BETA-07E: offers are generated at the Draft Room level for the user's front
    // office, whichever workspace is open (previously only while the Trade Center
    // modal was open). Same valuation, acceptance and eligibility rules.
    const buildIncomingTradeOffers = () => {
      if (!tradeTeam) return [];

      const executable = pick =>
        !pick.player &&
        (
          Number.isInteger(pick.id) ||
          (
            pick.isDraftCapitalAsset === true &&
            typeof pick.assetUid === "string" &&
            pick.assetUid.length > 0 &&
            pick.id === `capital:${pick.assetUid}`
          )
        );

      const position = pick =>
        !pick.isFuturePick &&
        Number.isInteger(pick?.draft_pick?.pick_number) &&
        pick.draft_pick.pick_number > 0
          ? pick.draft_pick.pick_number
          : Infinity;

      const yourAssets = getTradeAssets(tradeTeam).filter(executable);
      const yourAnchors = yourAssets
        .filter(pick => Number.isFinite(position(pick)))
        .sort((a, b) => position(a) - position(b))
        .slice(0, 2);

      if (!yourAnchors.length) return [];

      const offers = [];

      const assetValueCache = new Map();

      const value = pick => {
        if (!assetValueCache.has(pick.id)) {
          assetValueCache.set(
            pick.id,
            getMDSTradePickValue(pick, tradeValueChart)
          );
        }
        return assetValueCache.get(pick.id);
      };

      const total = assets =>
        assets.reduce((sum, pick) => sum + value(pick), 0);

      const buildPackages = (anchor, assets, target, targetValue) => {
        const extras = assets.filter(pick =>
          pick.id !== anchor.id &&
          position(pick) > position(target)
        );

        const candidates = [];

        const add = packageAssets => {
          const amount = total(packageAssets);
          const spread = Math.abs(amount - targetValue) /
            Math.max(amount, targetValue, 1) * 100;

          if (spread <= 12) {
            candidates.push({
              assets: packageAssets,
              spread,
              amount
            });
          }
        };

        for (let i = 0; i < extras.length; i++) {
          add([anchor, extras[i]]);

          for (let j = i + 1; j < extras.length; j++) {
            add([anchor, extras[i], extras[j]]);
          }
        }

        const ordered = candidates.sort((a, b) =>
          a.spread - b.spread ||
          a.assets.length - b.assets.length
        );

        const above = ordered
          .filter(candidate => candidate.amount >= targetValue)
          .slice(0, 4);

        const below = ordered
          .filter(candidate => candidate.amount < targetValue)
          .slice(0, 4);

        const selected = new Set([...above, ...below]);

        for (const candidate of ordered) {
          if (selected.size >= 8) break;
          selected.add(candidate);
        }

        return [...selected].map(candidate => candidate.assets);
      };

      for (const option of getTradePartnerOptions()) {
        const partner = option.team;

        if (userControlledTeams.includes(partner.id)) continue;

        const assets = getTradeAssets(partner).filter(executable);
        const partnerAnchors = assets
          .filter(pick => Number.isFinite(position(pick)))
          .sort((a, b) => position(a) - position(b));

        let best = null;

        const consider = (yourPackage, cpuPackage) => {
          const evaluation = evaluateMDSTrade(
            yourPackage,
            cpuPackage,
            tradeValueChart,
            {
              userTeam: tradeTeam,
              cpuTeam: partner,
              availablePlayers: players,
              proposalInitiator: "CPU"
            }
          );

          if (!evaluation.acceptedByCpu) return;

          const profile = evaluation.teamContextAssessment?.cpu;
          const prior = profile?.historicalPrior;
          const leadershipPackage = resolveMDSLeadershipPackageAdjustment({
            team: partner,
            moveDirection: evaluation.cpuMovesUp ? "UP" : evaluation.userMovesUp ? "DOWN" : "NEUTRAL",
            futureIn: yourPackage.filter(asset => asset.isFuturePick).length,
            futureOut: cpuPackage.filter(asset => asset.isFuturePick).length,
          });

          const yourIds = yourPackage.map(pick => pick.id);
          const partnerIds = cpuPackage.map(pick => pick.id);

          const anchorAsset = yourPackage
            .filter(pick => Number.isFinite(position(pick)))
            .sort((a, b) => position(a) - position(b))[0];

          // BETA-11: the club proposes the package nearest its own negotiating target,
          // not the most even one (MDSTradeMarketPacing.incomingOfferNegotiationScore).
          const scoreInput = {
            evaluation,
            partnerKey: partner.id,
            anchorKey: `${anchorAsset?.id ?? yourIds.slice().sort().join("|")}${variationEpoch ? `:e${variationEpoch}` : ""}`,
            assetCount: yourPackage.length + cpuPackage.length,
            priorDirection: prior?.direction,
            leadershipScoreAdjustment: leadershipPackage.scoreAdjustment,
          };
          const packageScore = incomingOfferPackageScore(scoreInput);
          const score = incomingOfferNegotiationScore(scoreInput);

          const offer = {
            id: `incoming-${partner.id}-${yourIds.slice().sort().join("|")}-${partnerIds.slice().sort().join("|")}`,
            fromTeam: partner,
            // BETA-10: one negotiation per club and pick of yours; available until the
            // first current-year pick in the package is used.
            anchorAssetId: anchorAsset?.id ?? null,
            expiresAtPick: incomingOfferExpiryPick([...yourPackage, ...cpuPackage]),
            yourAssetIds: yourIds,
            partnerAssetIds: partnerIds,
            evaluation,
            negotiationScore: score,
            packageScore,
            summary: `${cpuPackage.map(assetLabel).join(" + ")} for ${yourPackage.map(assetLabel).join(" + ")}`
          };

          if (!best || packageScore < best.packageScore) {
            best = offer;
          }
        };

        for (const yours of yourAnchors) {
          const nearby = partnerAnchors
            .filter(pick =>
              position(pick) !== position(yours) &&
              Math.abs(position(pick) - position(yours)) <= 32
            )
            .slice(0, 3);

          for (const theirs of nearby) {
            if (position(theirs) > position(yours)) {
              for (const packageAssets of buildPackages(
                theirs, assets, yours, value(yours)
              )) {
                consider([yours], packageAssets);
              }
            } else {
              for (const packageAssets of buildPackages(
                yours, yourAssets, theirs, value(theirs)
              )) {
                consider(packageAssets, [theirs]);
              }
            }
          }
        }

        if (best) offers.push(best);
      }

      return offers
        .sort((a, b) => a.negotiationScore - b.negotiationScore)
        .slice(0, 5);
    };
    const assetLabel = (pick) => pick?.isDraftCapitalAsset
      ? `${pick?.draft_pick?.year || "Future"} Round ${pick?.draft_pick?.round || "?"}`
      : pick?.isFuturePick
        ? `future Round ${pick?.draft_pick?.round || "?"}`
        : `Pick ${pick?.draft_pick?.pick_number || "?"}`;

    // BETA-04: Persist real draft-pick trades before updating the interface.
    // BETA-09B4: a user's Submit / Accept registers on the first tap. Repeat taps while
    // the offer is being processed are ignored. A tap that lands while a pick, restart
    // or another trade is in flight waits for it (bounded) and then submits with the
    // latest state, instead of being refused. Autonomous CPU-to-CPU trades are unchanged.
    const userTradeBlocked = () =>
      draftRecoveryRef.current ||
      manualSelectionRef.current ||
      tradeExecutionRef.current ||
      autoPickInProgressRef.current.active;

    const submitTrade = async (autonomousProposal = null) => {
      if (autonomousProposal?.seller && autonomousProposal?.buyer) {
        return submitTradeNow(autonomousProposal);
      }
      if (userTradeSubmitRef.current) return;
      userTradeSubmitRef.current = true;
      try {
        if (!draftRecoveryRequiredRef.current && userTradeBlocked()) {
          setTradeNotice({
            kind: "warning",
            title: "Submitting your offer",
            message: "Your offer will be sent as soon as the current draft operation finishes."
          });
          const deadline = Date.now() + 15000;
          while (userTradeBlocked() && Date.now() < deadline) {
            await new Promise(resolve => window.setTimeout(resolve, 100));
          }
          // Let React render the finished operation before re-validating the offer.
          await new Promise(resolve => window.requestAnimationFrame(() => window.setTimeout(resolve, 50)));
        }
        return await (submitTradeNowRef.current || submitTradeNow)(null);
      } finally {
        userTradeSubmitRef.current = false;
      }
    };

    const submitTradeNow = async (autonomousProposal = null) => {
      // V25.6.7: a trade moves saved picks, so background CPU saves finish first.
      if (cpuSavesPending() && !(await settleCpuSaves())) return false;
      const autonomous = Boolean(
        autonomousProposal?.seller &&
        autonomousProposal?.buyer
      );

      const executionTradeTeam = autonomous
        ? autonomousProposal.seller : tradeTeam;

      const executionTradePartner = autonomous
        ? autonomousProposal.buyer : tradePartner;

      const executionTradedPicks = autonomous
        ? {
            currentTeam: autonomousProposal.sellerAssets.map(
              asset => asset.id
            ),
            tradePartner: autonomousProposal.buyerAssets.map(
              asset => asset.id
            )
          }
        : tradedPicks;

      const executionIncomingOfferId = autonomous
        ? null : activeIncomingOfferId;

      if (
        autonomous &&
        (
          userControlledTeams.includes(executionTradeTeam.id) ||
          userControlledTeams.includes(executionTradePartner.id) ||
          showTradeModal
        )
      ) return false;
      if (
        draftRecoveryRequiredRef.current ||
        draftRecoveryRef.current ||
        manualSelectionRef.current ||
        tradeExecutionRef.current ||
        autoPickInProgressRef.current.active ||
        isSelecting
      ) {
        setTradeNotice({
          kind: "warning",
          title: "Draft operation in progress",
          message: "Wait for the current transaction to finish."
        });
        return;
      }
      recordTradeDiagnostic("BUTTON_EVENT", { origin: executionIncomingOfferId ? "CPU_OFFER_ACCEPT" : "MANUAL_PROPOSAL", executionIncomingOfferId, selectedYourAssets: executionTradedPicks.currentTeam, selectedPartnerAssets: executionTradedPicks.tradePartner });
      if (executionTradedPicks.currentTeam.length === 0 ||
          executionTradedPicks.tradePartner.length === 0) {
        setTradeNotice({
          kind: "warning",
          title: "Incomplete trade",
          message: "Select assets from both teams."
        });
        return;
      }

      const sameIds = (a, b) =>
        a.length === b.length &&
        a.every(id => b.includes(id));

      const acceptingValidatedIncomingOffer =
        Boolean(executionIncomingOfferId) &&
        incomingTradeOffers.some(offer =>
          offer.id === executionIncomingOfferId &&
          offer.fromTeam.id === executionTradePartner?.id &&
          sameIds(offer.yourAssetIds, executionTradedPicks.currentTeam) &&
          sameIds(offer.partnerAssetIds, executionTradedPicks.tradePartner)
        );

      if (executionIncomingOfferId && !acceptingValidatedIncomingOffer) {
        setTradeNotice({
          kind: "warning",
          title: "Offer changed",
          message: "Review the current offer or submit a counteroffer."
        });
        return;
      }
      if (!executionTradeTeam?.id || !executionTradePartner?.id ||
          executionTradeTeam.id === executionTradePartner.id) {
        setTradeNotice({
          kind: "warning",
          title: "Invalid trade",
          message: "Choose two different teams."
        });
        return;
      }

      const selectedIds = [
        ...executionTradedPicks.currentTeam,
        ...executionTradedPicks.tradePartner
      ];

      if (selectedIds.some(id =>
        !(Number.isInteger(id) || (typeof id === "string" && id.startsWith("capital:")))
      )) {
        recordTradeDiagnostic("VALIDATION_REJECTED", { reason: "UNPERSISTED_ASSET", selectedIds });
        setTradeNotice({
          kind: "warning",
          title: "Pick not available",
          message: "One or more of these picks isn't part of this draft. Choose different picks."
        });
        return;
      }

      if (new Set(selectedIds).size !== selectedIds.length) {
        setTradeNotice({
          kind: "warning",
          title: "Invalid trade",
          message: "The same pick cannot appear twice in a trade."
        });
        return;
      }

      const availableTradeAssets = [
        ...getTradeAssets(executionTradeTeam),
        ...getTradeAssets(executionTradePartner),
      ];
      const changes = selectedIds.map(id => {
        const pick = availableTradeAssets.find(item => item.id === id);
        const receivingTeamId =
          executionTradedPicks.currentTeam.includes(id)
            ? executionTradePartner.id
            : executionTradeTeam.id;

        return {
          pick,
          previousTeamId: pick?.team_id ?? pick?.team?.id,
          receivingTeamId
        };
      });

      if (changes.some(change =>
        !change.pick ||
        change.pick.player ||
        !Number.isInteger(change.previousTeamId) ||
        !Number.isInteger(change.receivingTeamId) ||
        ![executionTradeTeam.id, executionTradePartner.id].includes(change.previousTeamId) ||
        change.previousTeamId === change.receivingTeamId
      )) {
        setTradeNotice({
          kind: "warning",
          title: "Trade cannot be saved",
          message: "One or more picks are unavailable or no longer owned by the expected team."
        });
        return;
      }

      const freshUserAssets = changes
        .filter(change => change.previousTeamId === executionTradeTeam.id)
        .map(change => change.pick);

      const freshCpuAssets = changes
        .filter(change => change.previousTeamId === executionTradePartner.id)
        .map(change => change.pick);

      const freshEvaluation = evaluateMDSTrade(
        freshUserAssets,
        freshCpuAssets,
        tradeValueChart,
        {
          userTeam: executionTradeTeam,
          cpuTeam: executionTradePartner,
          availablePlayers: players,
          proposalInitiator: (autonomous || acceptingValidatedIncomingOffer) ? "CPU" : "USER",
        }
      );

      if (autonomous) {
        const reverseEvaluation = evaluateMDSTrade(
          freshCpuAssets,
          freshUserAssets,
          tradeValueChart,
          {
            userTeam: executionTradePartner,
            cpuTeam: executionTradeTeam,
            availablePlayers: players,
            proposalInitiator: "CPU_RESPONSE"
          }
        );

        if (
          !reverseEvaluation.acceptedByCpu ||
          !freshEvaluation.cpuMovesUp ||
          Number(
            freshEvaluation.prospectOpportunityAssessment
              ?.influencePercent || 0
          ) <= 0
        ) return false;
      } else {
        setTradeEvaluation(freshEvaluation);
      }

      if (!freshEvaluation.acceptedByCpu) {
        recordTradeDiagnostic("VALIDATION_REJECTED", {
          reason: "FRESH_NEGOTIATION_EVALUATION_REJECTED",
          evaluation: freshEvaluation
        });

        setTradeNotice({
          kind: "rejected",
          title: "Trade rejected",
          message: `The ${executionTradePartner.name} rejected your offer. Adjust the package and try again.`
        });

        return;
      }

      // V25.6.3 (Gate 7 B2): Broadcast keeps running while a trade is saved. The in-flight trade still blocks any
      // selection (handleAutoSelectPlayer refuses and the user's clock is held), so no pick can race the trade.
      const pausedForTradeSave = !hasDraftCountdown(draftMode);
      if (pausedForTradeSave) setPaused(true);
      // BETA-13 Gate 5 (G2): no routine "Saving trade" notice. The confirmation control shows
      // a processing state; a notice appears only if the save is prolonged.
      if (!autonomous) setTradeProcessing(true);
      const prolongedTradeTimer = window.setTimeout(() => setTradeNotice({
        kind: "warning",
        title: "Saving trade",
        message: "Saving the trade is taking longer than usual."
      }), ACCESS_TOKEN_TIMEOUT_MS);
      const transactionUid = window.crypto?.randomUUID?.() || `trade-${draftId}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const requestBody = {
        transaction_uid: transactionUid,
        initiator_type: autonomous ? "AUTONOMOUS_CPU_TO_CPU" : acceptingValidatedIncomingOffer ? "INCOMING_CPU" : "USER_INITIATED",
        changes: changes.map(change => change.pick.isDraftCapitalAsset
        ? { asset_type: "CAPITAL", asset_uid: change.pick.assetUid, expected_team_id: change.previousTeamId, receiving_team_id: change.receivingTeamId }
        : { asset_type: "SELECTION", mock_draft_pick_id: change.pick.id, expected_team_id: change.previousTeamId, receiving_team_id: change.receivingTeamId }
      ) };
      recordTradeDiagnostic("REQUEST_STARTED", { endpoint: `/mock_drafts/${draftId}/trades`, requestBody });

      tradeExecutionRef.current = true;

      try {
        const response = await lbhtApi.post(`/mock_drafts/${draftId}/trades`, requestBody);
        const confirmedCount = Number(response.data?.updated_pick_ids?.length || 0) + Number(response.data?.updated_asset_uids?.length || 0);
        if (response.data?.status !== "TRADE_COMMITTED" || confirmedCount !== changes.length) throw new Error("Backend did not confirm the complete atomic trade.");
        recordTradeDiagnostic("RESPONSE_CONFIRMED", { status: response.status, responseBody: response.data });

        const updatedPicks = picks.map(pick => {
          const change = changes.find(item => item.pick.id === pick.id);
          if (!change) return pick;

          const team = teamLookup[change.receivingTeamId];

          return {
            ...pick,
            team_id: change.receivingTeamId,
            team
          };
        });

        setPicks(updatedPicks);
        setSessionDraftCapital((current) => current.map((asset) => {
          const change = changes.find((item) => item.pick.isDraftCapitalAsset && item.pick.assetUid === asset.asset_uid);
          return change ? { ...asset, current_team_id: change.receivingTeamId, ownership_status: "SESSION_TRADE" } : asset;
        }));
        try {
          const historyResponse = await lbhtApi.get(`/mock_drafts/${draftId}/transactions`);
          setDurableTradeHistory(Array.isArray(historyResponse.data) ? historyResponse.data : []);
        } catch (historyError) {
          console.warn("Trade was committed, but transaction history refresh failed:", historyError);
        }
        recordTradeDiagnostic("CLIENT_STATE_APPLIED", { updatedPickIds: changes.map(change => change.pick.id), ownership: changes.map(change => ({ pickId: change.pick.id, teamId: change.receivingTeamId })) });
        addTradeActivity({
          transactionUid,
          title: "Trade completed",
          message: `${executionTradeTeam.name} sent ${changes.filter((change) => change.receivingTeamId === executionTradePartner.id).map((change) => assetLabel(change.pick)).join(" + ")} to ${executionTradePartner.name}; ownership was saved.`,
        });
        if (cpuTradeSessionRef.current !== draftId) {
          cpuTradeSessionRef.current = draftId;
          cpuTradeAttemptsRef.current.clear();
          cpuTradedAssetsRef.current.clear();
        }

        for (const change of changes) {
          cpuTradedAssetsRef.current.add(change.pick.id);
        }

        if (!autonomous) setShowTradeModal(false);
        if (!autonomous) setTradePartner(null);
        if (!autonomous) setTradedPicks({ currentTeam: [], tradePartner: [] });
        if (!autonomous) setTradeEvaluation(null);
        // V25.6.3 (Gate 7 B2): trading the pick on the clock no longer resets it to a full clock. As at the real
        // draft the clock keeps running for the new owner; the clock effect gives a user-controlled club that
        // receives it at least the grace period.
        // BETA-08: a completed trade never resumes a draft held by the tour or an offer
        // popup, behind an open dialog, or one the user had paused before opening the
        // Trade Center.
        if (pausedForTradeSave && (autonomous ? !blockingUiRef.current : tradeCenterResumeRef.current)) {
          // Owner-approved fix (2026-12-17): mark the draft running at once, as acquirePauseHold marks it
          // paused at once. Otherwise an offer popup raised in the same tick reads the stale paused flag,
          // records "already paused", and closing it never resumes the draft ("Simulation paused" stall).
          if (pauseHoldsRef.current.size === 0) { pausedRef.current = false; setPaused(false); }
          else pauseHoldSessionRef.current = { resume: true }; // the remaining hold resumes it
        }

        // BETA-09B3 (permanent requirement): CPU-to-CPU trades are announced only in
        // Broadcast. Standard, Express and Auto process them silently: no notice, no
        // sound, no overlay. Trade History and ownership are updated above in every mode.
        const announceTrade = draftMode === "broadcast" || !autonomous;
        // Owner decision (2026-12-19): no "Trade saved" pop-up. The announcement at the top of the page already
        // reports the trade, and on mobile the pop-up covered other notices. Failures and rejections still use one.
        if (announceTrade) p32QueueAudio(
          tradeSoundRef.current,
          0,
          draftAudioEventId({ draftId, epoch: p33AudioEpochRef.current, type: "TRADE_COMPLETE", pickId: currentPick?.id, subjectId: changes.map(change => change.pick.id).sort().join(".") })
        );
        if (announceTrade) setBroadcastAnnouncement({ type: "TRADE_COMPLETED", teams: [executionTradeTeam, executionTradePartner], assets: changes.map(change => ({ round: change.pick?.draft_pick?.round, pickNumber: change.pick?.draft_pick?.pick_number, fromTeamId: change.previousTeamId, toTeamId: change.receivingTeamId })) });
        return true;
      } catch (error) {
        console.error("Trade persistence failed:", error);
        recordTradeDiagnostic("REQUEST_FAILED", { status: error?.response?.status || null, detail: error?.response?.data?.detail || error?.message || "Unknown failure" });

        setTradeNotice({
          kind: "rejected",
          title: "Trade not completed",
          message: "We couldn't confirm whether this trade was saved. The draft is paused. Reload the draft and check which team owns each pick before continuing."
        });
        setPaused(true);
        draftRecoveryRequiredRef.current = true;
        return "UNCERTAIN";
      } finally {
        window.clearTimeout(prolongedTradeTimer);
        if (!autonomous) setTradeProcessing(false);
        tradeExecutionRef.current = false;
      }
    };
    submitTradeNowRef.current = submitTradeNow;

    // BETA-09B3E: the backend refuses an in-place restart (409, before any write) when durable
    // ownership baselines are off, or when the session was created without one. The starting
    // ownership of such a session cannot be rebuilt honestly (its projected order is not stored),
    // so Restart starts a fresh draft with the same teams and settings instead. The current
    // draft is kept unchanged in the saved drafts.
    const IN_PLACE_RESTART_UNAVAILABLE = [/durable ownership baselines are not active/i, /pre-simulation ownership baseline is unavailable/i];
    const isInPlaceRestartUnavailable = (error) =>
      error?.response?.status === 409 &&
      IN_PLACE_RESTART_UNAVAILABLE.some(pattern => pattern.test(String(error?.response?.data?.detail || "")));

    const startReplacementDraft = async () => {
      if (!draft?.year || !draft?.num_rounds || !Array.isArray(userControlledTeams) || userControlledTeams.length === 0) {
        throw new Error("The draft settings needed to start a fresh draft are not loaded yet.");
      }
      setTradeNotice({
        kind: "warning",
        title: "Starting a fresh draft",
        message: "This draft cannot be reset in place, so a new draft with the same teams and settings is being created. This draft stays in your saved drafts."
      });
      const created = await lbhtApi.post(`/mock_drafts/bootstrap`, {
        name: draft.name || "Mock Draft",
        num_rounds: draft.num_rounds,
        year: draft.year,
        user_team_ids: userControlledTeams,
        draft_mode: draftMode,
        runtime_contract_version: "2.1"
      });
      const replacementId = created?.data?.id;
      if (!replacementId) throw new Error("The fresh draft was not created.");
      writeDraftSettings(replacementId, { draftMode, autoPickDelay, tradeOffers: tradeOfferPreference });
      window.location.assign(`/draft/${replacementId}`);
    };

        // BETA-04: Restart only after backend updates are confirmed.
    const confirmRestartDraft = async () => {
      if (
        draftRecoveryRequiredRef.current ||
        draftRecoveryRef.current ||
        manualSelectionRef.current ||
        tradeExecutionRef.current ||
        autoPickInProgressRef.current.active ||
        isSelecting
      ) {
        setTradeNotice({
          kind: "warning",
          title: "Draft operation in progress",
          message: "Wait for the current transaction before restarting."
        });
        return;
      }
      draftRecoveryRef.current = true;
      setPaused(true);

      clearInterval(timerRef.current);
      clearTimeout(timeoutRef.current);

      try {
        // V25.6.7: background CPU saves settle before the restart; the restarted draft starts a fresh queue.
        await settleCpuSaves();
        cpuSaveQueueRef.current = createCpuSaveQueue();
        const transactionUid = window.crypto?.randomUUID?.() || `restart-${draftId}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        let restartResponse;
        try {
          restartResponse = await lbhtApi.post(`/mock_drafts/${draftId}/restart`, {
            transaction_uid: transactionUid,
            initiator_type: "USER_INITIATED",
          });
        } catch (restartError) {
          if (!isInPlaceRestartUnavailable(restartError)) throw restartError;
          await startReplacementDraft();
          return;
        }
        if (restartResponse.data?.status === "RESTART_COMMITTED" && Number.isInteger(restartResponse.data?.variation_epoch)) {
          setDraft((current) => (current ? { ...current, variation_epoch: restartResponse.data.variation_epoch } : current));
        }
        if (restartResponse.data?.status !== "RESTART_COMMITTED") {
          throw new Error("Backend did not confirm the atomic restart.");
        }

        const [savedResponse, playersResponse, capitalResponse, historyResponse] = await Promise.all([
          lbhtApi.get(`/mock_draft_picks/${draftId}`),
          axios.get(`${apiURL}/players/by_year/`, {
            params: { year: draft.year }
          }),
          lbhtApi.get(`/mock_drafts/${draftId}/draft-capital`),
          lbhtApi.get(`/mock_drafts/${draftId}/transactions`),
        ]);

        const persistedPicks = savedResponse.data;
        if (!Array.isArray(persistedPicks) || persistedPicks.some(pick => pick.player_id != null)) {
          throw new Error("Restart verification found a persisted selection.");
        }

        const playerRows = Array.isArray(playersResponse.data)
          ? playersResponse.data
          : playersResponse.data?.players ||
            playersResponse.data?.data || [];

        setPicks(sortSessionPicks(persistedPicks));
        setSessionDraftCapital(Array.isArray(capitalResponse.data) ? capitalResponse.data : []);
        setDurableTradeHistory(Array.isArray(historyResponse.data) ? historyResponse.data : []);
        setPlayers(
          filterP27B2PendingIdentities(
            buildDraftableProspectPool(playerRows, {
              draftYear: draft.year
            })
          ).sort((a, b) => a.rank - b.rank)
        );

        cpuTradeAttemptsRef.current.clear();
        cpuTradedAssetsRef.current.clear();
        cpuTradeSessionRef.current = draftId;

        previousPickIdRef.current = null;
        clockDeadlineRef.current = null;

        setTradeActivity([]);
        setDecisionTraces([]);
        setLastCpuDecision(null);
        setBroadcastAnnouncement(null);
        setTradeOfferNotice(null);
        try { window.sessionStorage.removeItem(`lbht:announced-trade-offers:${draftId}`); } catch { /* storage unavailable */ }

        try {
          window.sessionStorage.removeItem(
            `p28-broadcast-clock:${draftId}`
          );
          window.sessionStorage.removeItem(
            `p28-trade-activity:${draftId}`
          );
        } catch {}

        setVirtualPickOwners({});
        setTradePartner(null);
        explicitTradeTeamRef.current = false;
        setActiveTradeTeam(null);
        setTradedPicks({ currentTeam: [], tradePartner: [] });
        setTradeEvaluation(null);
        setShowTradeModal(false);
        setPickToUndo(null);
        setShowConfirmUndoModal(false);
        setShowConfirmRestartModal(false);
        setTimeLeft(getPickClockSeconds(1));
        // BETA-08: restart clears offers (and their holds) but never ends a running tour's pause.
        pauseHoldsRef.current.delete("offer");
        if (pauseHoldsRef.current.size === 0) { pauseHoldSessionRef.current = null; setPaused(false); }

        setTradeNotice({
          kind: "success",
          title: "Draft restarted",
          message: "All picks were cleared and every team has its original picks back."
        });
      } catch (error) {
        console.error("Draft restart failed:", error);

        alert(
          "The draft restart couldn't be confirmed. The page will reload to show your saved draft."
        );

        draftRecoveryRequiredRef.current = true;
        window.location.reload();
      } finally {
        draftRecoveryRef.current = false;
      }
    };

        // Styling for position filter dropdown
    const positionFilterStyles = {
        control: (base, state) => ({
            ...base,
            backgroundColor: state.isFocused || state.menuIsOpen ? '#264653' : '#68CABE',
            borderColor: 'black',
            borderWidth: '2px',
            borderRadius: '8px',
            boxShadow:'4px 4px 0 black',
            minHeight: '36px',
            fontSize: '0.9rem',
            cursor: 'pointer',
            '&:hover': {
                backgroundColor: '#264653',
            },
        }), 
        menu: (base) => ({
            ...base,
            backgroundColor: '#264653',
            border: '2px solid black',
            borderRadius: '8px',
            boxShadow: '4px 4px 0 black',
            marginTop: '8px',
            zIndex: 10
        }), 
        menuList: (base) => ({
            ...base,
            borderRadius: '8px',
            paddingTop: 0,
            paddingBottom: 0,
        }),
        option: (base, state) => ({
            ...base,
            fontWeight: state.isSelected ? 700 : state.isFocused ? 500 : 400,
            backgroundColor: state.isSelected ? '#264643' : state.isFocused ? '#92AFAC' : 'white',
            color: state.isSelected ? 'white' : '#222',
            padding: '8px 12px',
            cursor: 'pointer'
        }),
        singleValue: (base, state) => ({
            ...base,
            color: state.isFocused || state.menuIsOpen ? 'white' : 'black',
            fontWeight: 700,
        }),
        dropdownIndicator: (base, state) => ({
            ...base,
            color: state.isFocused || state.menuIsOpen ? 'white' : 'black',
        }),
    };
    const positionFilterTheme = (theme) => ({
        ...theme,
        borderRadius: 8,
        colors: {
            ...theme.colors,
            primary: '#264643',
            primary25: '#92AFAC', // hover background
            neutral0: '#264653', // control background
            neutral20: 'black', // control border
            neutral80: '#EDF2F4', // control text
        },
    });



    // Render draft operations center
    const incomingTradeOffers = useMemo(
      () => {
        // BETA-08: Auto has no interactive trade negotiation or offer popups.
        // BETA-10: "Disable incoming offers" stops CPU-initiated offers to the user's
        // teams; user proposals and CPU-to-CPU trades are unaffected.
        if (!draft || autoMode || tradeOfferPreference === "disabled") return [];
        const started = performance.now();
        const offers = filterSuppressedOffers(buildIncomingTradeOffers(), rejectedOfferFamilies, Number(currentPick?.draft_pick?.pick_number));
        if (import.meta.env.DEV) window.__lbhtIncomingOfferBuild = { ms: Math.round(performance.now() - started), count: offers.length };
        return offers;
      },
      [
        showTradeModal,
        tradeTeam?.id,
        draft,
        picks,
        players,
        sessionDraftCapital,
        referenceDraftPicks,
        virtualPickOwners,
        teamDirectory,
        userControlledTeams,
        tradeOfferPreference,
        rejectedOfferFamilies
      ]
    );

    // BETA-10: a preference change takes effect at once (declared before the announcement
    // effect so it runs first in the same commit). Leaving "Show" closes any open
    // offer popup (releasing its pause) and drops a queued offer sound; offers present at
    // the change count as known, so returning to "Show" never replays a backlog.
    const previousTradeOfferPreferenceRef = useRef(tradeOfferPreference);
    useEffect(() => {
      if (previousTradeOfferPreferenceRef.current === tradeOfferPreference) return;
      previousTradeOfferPreferenceRef.current = tradeOfferPreference;
      announcementWaitingRef.current = false;
      p32KnownIncomingOfferIdsRef.current = null;
      if (tradeOfferPreference !== "show") setTradeOfferNotice(null);
      if (tradeOfferPreference === "disabled") setActiveIncomingOfferId(null);
    }, [tradeOfferPreference]);

    useEffect(() => {
      if (!draft) return;
      const currentIds = new Set(incomingTradeOffers.map((offer) => offer.id));
      const knownIds = p32KnownIncomingOfferIdsRef.current;

      // Establish a silent baseline on load/restore so historical or restored
      // offers never replay as newly delivered notifications.
      if (knownIds === null) {
        p32KnownIncomingOfferIdsRef.current = currentIds;
        // BETA-10: these negotiations count as announced, so a later package change
        // from the same club does not raise a popup for an offer already on screen.
        try {
          const storageKey = `lbht:announced-trade-offers:${draftId}`;
          const announced = JSON.parse(window.sessionStorage.getItem(storageKey) || "[]");
          window.sessionStorage.setItem(storageKey, JSON.stringify([...announced, ...incomingTradeOffers.map(incomingOfferFamily)].slice(-400)));
        } catch { /* storage unavailable */ }
        return;
      }

      const hasNewOffer = [...currentIds].some((id) => !knownIds.has(id));
      p32KnownIncomingOfferIdsRef.current = new Set([...knownIds, ...currentIds]);
      // BETA-10: Silent offers are listed in the Trade Center only: no popup, sound or pause.
      if (tradeOfferPreferenceRef.current !== "show") return;
      if (hasNewOffer || announcementWaitingRef.current) {
        // One popup (and one sound) per club negotiation for this draft session, at least
        // three selections apart. Families already announced (even before a page refresh)
        // are not announced again when only the package changes.
        const storageKey = `lbht:announced-trade-offers:${draftId}`;
        let announced = new Set();
        try { announced = new Set(JSON.parse(window.sessionStorage.getItem(storageKey) || "[]")); } catch { announced = new Set(); }
        const currentPickNumber = Number(currentPick?.draft_pick?.pick_number);
        const choice = selectOfferAnnouncement({
          offers: incomingTradeOffers.filter((offer) => !announced.has(offer.id)),
          announcedFamilies: announced,
          dismissedIds: dismissedIncomingOfferIds,
          currentPickNumber,
          lastAnnouncementPick: lastOfferAnnouncementPickRef.current,
          minGapPicks: offerAnnouncementMinGap(draftMode),
        });
        announcementWaitingRef.current = choice.waiting > 0;
        // V25.6.7 (owner-approved 2026-12-17): no offer popup before the first selection is made, so a new
        // draft opens on the draft itself. A popup that would have been raised now waits (nothing is marked
        // announced) and is reconsidered, by the same rules, once the first pick is in.
        if (choice.offer && !picks.some((pick) => pick.player)) {
          announcementWaitingRef.current = true;
          return;
        }
        if (choice.offer) {
          const covered = incomingTradeOffers.filter((offer) => !announced.has(incomingOfferFamily(offer)) && !dismissedIncomingOfferIds.has(offer.id));
          try { window.sessionStorage.setItem(storageKey, JSON.stringify([...announced, ...covered.map((offer) => offer.id), ...covered.map(incomingOfferFamily)].slice(-400))); } catch { /* storage unavailable */ }
          lastOfferAnnouncementPickRef.current = currentPickNumber;
          // Sound and popup are raised together.
          p32QueueAudio(
            tradeOfferSoundRef.current,
            0,
            draftAudioEventId({ draftId, epoch: p33AudioEpochRef.current, type: "TRADE_OFFER", subjectId: covered.map((offer) => offer.id).sort().join(".") })
          );
          // BETA-08: Standard and Express pause while the popup awaits the user.
          if (draftMode === "standard" || draftMode === "express") acquirePauseHold("offer");
          setTradeOfferNotice({ offer: choice.offer, additional: choice.additional });
        }
      }
    }, [incomingTradeOffers, draft]);


    // BETA-12: opening the Trade Center pins the club it opened on; when it closes, an implicit
    // pin is released so offers keep following the controlled club that picks soonest.
    useEffect(() => {
      if (!showTradeModal && !explicitTradeTeamRef.current && activeTradeTeam) setActiveTradeTeam(null);
    }, [showTradeModal]);

    // A popup never outlives its offer (accepted, rejected, dismissed, restarted or gone).
    useEffect(() => {
      if (!tradeOfferNotice) return;
      const offerId = tradeOfferNotice.offer?.id;
      if (!incomingTradeOffers.some((offer) => offer.id === offerId) || dismissedIncomingOfferIds.has(offerId)) setTradeOfferNotice(null);
    }, [incomingTradeOffers, dismissedIncomingOfferIds, tradeOfferNotice]);

    // BETA-07E: guided-tour pause ownership. The tour uses the existing pause only.
    // acquire(): "already-paused" (the tour owns nothing), "owned" (the tour paused a
    // running draft) or "unavailable" (no safe pause: the tour waits).
    // release(): resumes only when the tour still owns the pause, the draft is still
    // paused, nothing changed except at most one selection already in flight when
    // the tour began, and no other draft operation is running.
    // ---------- BETA-08: pause holds (tour, offer popups, Trade Center) ----------
    // A trade being saved pauses the draft itself; that draft still counts as running.
    blockingUiRef.current = showTradeModal || showConfirmUndoModal || showConfirmRestartModal;
    const draftIsRunning = () => !pausedRef.current || tradeExecutionRef.current;
    const draftOperationInFlight = () => Boolean(draftRecoveryRequiredRef.current || draftRecoveryRef.current || tradeExecutionRef.current || manualSelectionRef.current || autoPickInProgressRef.current.active);
    // Acquire: stops new CPU picks, CPU trades and the clock at once; a selection or
    // trade already in flight finishes under its own lock and schedules nothing new.
    function acquirePauseHold(owner) {
      if (draftRecoveryRequiredRef.current || draftRecoveryRef.current) return "unavailable";
      const holds = pauseHoldsRef.current;
      if (!holds.has(owner)) {
        if (holds.size === 0) pauseHoldSessionRef.current = draftIsRunning() ? { resume: true } : null;
        holds.add(owner);
      }
      clearInterval(timerRef.current);
      clearTimeout(timeoutRef.current);
      pausedRef.current = true;
      setPaused(true);
      return pauseHoldSessionRef.current ? "owned" : "already-paused";
    }
    // Resume once in-flight work has settled (short bounded retry), never over a
    // dialog, a new hold, a user pause or a recovery state.
    function resumeHeldDraft(attempt = 0) {
      if (pauseHoldsRef.current.size > 0 || !pausedRef.current || blockingUiRef.current) return;
      if (draftOperationInFlight()) {
        if (draftRecoveryRequiredRef.current || draftRecoveryRef.current || attempt >= 20) return;
        window.setTimeout(() => resumeHeldDraft(attempt + 1), 250);
        return;
      }
      pausedRef.current = false; // see the completed-trade resume: a hold acquired in the same tick must see a running draft
      setPaused(false);
    }
    // Release: the last owner resumes only when the holds paused a running draft.
    function releasePauseHold(owner) {
      const holds = pauseHoldsRef.current;
      if (!holds.delete(owner) || holds.size > 0) return false;
      const session = pauseHoldSessionRef.current;
      pauseHoldSessionRef.current = null;
      if (!session?.resume) return false;
      resumeHeldDraft();
      return true;
    }
    // Hand the pause to another lifecycle (View offer -> Trade Center) without resuming.
    // Returns whether that lifecycle may resume a running draft when it closes.
    function transferPauseHold(owner) {
      const holds = pauseHoldsRef.current;
      if (!holds.delete(owner)) return draftIsRunning();
      if (holds.size > 0) return false;
      const session = pauseHoldSessionRef.current;
      pauseHoldSessionRef.current = null;
      return Boolean(session?.resume);
    }
    useEffect(() => {
      // A resume from outside the holds (for example an explicit user Resume) ends them.
      if (!paused && !pausedRef.current) { pauseHoldsRef.current.clear(); pauseHoldSessionRef.current = null; }
    }, [paused]);
    const offerNoticeShownRef = useRef(false);
    useEffect(() => {
      // The offer popup closed (Not now, close, offer withdrawn or invalid, draft
      // finished): its hold leaves. View offer transfers the hold before closing.
      // Only a popup that was actually shown can close: the render that raises the
      // popup still has no notice in state, and must not release the new hold.
      if (tradeOfferNotice) { offerNoticeShownRef.current = true; return; }
      if (!offerNoticeShownRef.current) return;
      offerNoticeShownRef.current = false;
      if (pauseHoldsRef.current.has("offer")) releasePauseHold("offer");
    });
    const tutorialPause = {
      acquire: () => ({ status: acquirePauseHold("tutorial") }),
      release: () => releasePauseHold("tutorial"),
    };

    if (!draft) {
        if (draftLoadError === "auth") {
            return (
                <div className="p28-route-state" role="alert">
                    <span>Sign in required</span>
                    <h1>Your LBHT session has ended</h1>
                    <p>Sign in to your LBHT account to open this draft. Your draft is saved and will be here when you return.</p>
                    <Link className="p28-route-state__primary" to="/#lbht-member-access">Go to sign in</Link>
                    <button type="button" className="p28-route-state__secondary" onClick={() => setDraftLoadAttempt((value) => value + 1)}>I've signed in — try again</button>
                </div>
            );
        }
        if (draftLoadError) {
            return (
                <div className="p28-route-state" role="alert">
                    <span>Draft unavailable</span>
                    <h1>{draftLoadError === "missing" ? "This draft could not be found" : draftLoadError === "forbidden" ? "This draft belongs to another account" : draftLoadError === "beta" ? "This account is not part of the private beta" : draftLoadError === "unavailable" ? "Sign-in checks are temporarily unavailable" : "This draft could not be loaded"}</h1>
                    <p>{draftLoadError === "missing" ? "It may have been removed, or the link may be incorrect." : draftLoadError === "forbidden" ? "You can only open drafts created with your LBHT account." : draftLoadError === "beta" ? "Your LBHT account is signed in, but it does not have private beta access yet." : draftLoadError === "unavailable" ? "The simulator could not verify accounts right now. Your sign-in was not changed. Try again in a moment." : "Check your connection and try again."}</p>
                    {draftLoadError === "failed" || draftLoadError === "unavailable" ? <button type="button" onClick={() => setDraftLoadAttempt((value) => value + 1)}>Try again</button> : null}
                    <Link className="p28-route-state__secondary" to="/">Back to the simulator</Link>
                </div>
            );
        }
        return <div className="p28-route-state" role="status">Loading draft...</div>;
    }

    if (autoMode) {
      return <P28AutoDraftProgress
        draft={draft}
        picks={picks}
        currentPick={currentPick}
        paused={paused}
        issue={autoIssue}
        recoveryRequired={Boolean(draftRecoveryRequiredRef.current)}
        controlledTeamIds={userControlledTeams}
        onContinue={() => {
          if (draftRecoveryRequiredRef.current || draftOperationInFlight()) return;
          setAutoIssue(null);
          setPaused(false);
        }}
      />;
    }

    return (
      <>
        <P28DraftOperationsCenter
          apiURL={apiURL}
          draft={draft}
          picks={picks}
          players={players}
          filteredPlayers={filteredPlayers}
          allPlayers={players}
          currentPick={currentPick}
          currentTeam={currentTeam}
          userControlledTeams={userControlledTeams}
          teamDirectory={teamDirectory}
          paused={paused}
          timeLeft={timeLeft}
          autoPickDelay={autoPickDelay}
          soundsMuted={soundsMuted}
          soundVolume={soundVolume}
          positionFilter={positionFilter}
          positionOptions={positionOptions}
          searchQuery={searchQuery}
          selectedPlayer={selectedPlayerPreview}
          isSelecting={isSelecting}
          onSelectPlayer={handleSelectPlayer}
          onPreviewPlayer={setSelectedPlayerPreview}
          onPositionFilterChange={setPositionFilter}
          onSearchChange={setSearchQuery}
          tutorialPause={tutorialPause}
          tutorialSuspended={showTradeModal || showConfirmUndoModal || showConfirmRestartModal}
          onPause={() => {
            if (draftRecoveryRequiredRef.current) {
              setTradeNotice(RECOVERY_REQUIRED_NOTICE);
              return;
            }

            // Pausing is always allowed: an in-flight selection finishes, and
            // no further CPU pick is scheduled while paused. Resuming waits
            // until any in-flight operation has settled.
            if (!paused) {
              setPaused(true);
              clearInterval(timerRef.current);
              clearTimeout(timeoutRef.current);
              return;
            }

            // BETA-08: the tour keeps the draft paused until it ends.
            if (pauseHoldsRef.current.has("tutorial")) {
              setTradeNotice({
                kind: "warning",
                title: "Tour in progress",
                message: "The draft resumes when you finish or close the tour."
              });
              return;
            }

            if (
              draftRecoveryRef.current ||
              tradeExecutionRef.current ||
              manualSelectionRef.current ||
              autoPickInProgressRef.current.active
            ) {
              setTradeNotice({
                kind: "warning",
                title: "One moment",
                message: "Finishing the current selection. Press Resume again in a second."
              });
              return;
            }

            // Resuming answers a waiting offer popup with "Not now" (the offer is kept).
            pauseHoldsRef.current.delete("offer");
            pauseHoldSessionRef.current = null;
            setTradeOfferNotice(null);
            setPaused(false);
          }}
          onUndo={initiateUndoPick}
          onTrade={() => {
            // V25.6.3 (Gate 7 B2): opening the Trade Center pauses Standard and Express, never Broadcast.
            const broadcastRunning = hasDraftCountdown(draftMode);
            tradeCenterResumeRef.current = !broadcastRunning && pauseHoldsRef.current.size === 0 && draftIsRunning();
            setActiveTradeTeam(tradeTeam);
            setShowTradeModal(true);
            if (!broadcastRunning) setPaused(true);
          }}
          onRestart={() => setShowConfirmRestartModal(true)}
          onAutoPickDelayChange={setAutoPickDelay}
          onToggleSound={() => setSoundsMuted((previous) => !previous)}
          onSoundVolumeChange={setSoundVolume}
          tradeOfferPreference={tradeOfferPreference}
          onTradeOfferPreferenceChange={setTradeOfferPreference}
          draftMode={draftMode}
          onSimCpuPick={() => {
            if (currentPick && !isUserTurn && !autoPickInProgressRef.current.active) {
              handleAutoSelectPlayer(currentPick);
            }
          }}
          getProspectGrade={getProspectGrade}
          getProspectTier={getProspectTier}
          getProspectProjection={getProspectProjection}
          cpuDecision={lastCpuDecision}
          broadcastAnnouncement={broadcastAnnouncement}
          onDismissBroadcastAnnouncement={() => setBroadcastAnnouncement(null)}
          decisionTraceCount={decisionTraces.length}
          getTeamDraftCapital={getTradeAssets}
        />

        {showConfirmUndoModal && pickToUndo?.player ? (
          <div className="p28-confirm" role="presentation">
            <section role="dialog" aria-modal="true" aria-labelledby="mds-undo-title">
              <span>UNDO LAST PICK</span>
              <h2 id="mds-undo-title">Undo {pickToUndo.player.name}?</h2>
              <p>
                {pickToUndo.team?.name || "Team"} · Pick {pickToUndo.draft_pick?.pick_number ?? pickToUndo.pick_number ?? "—"} · {pickToUndo.player.position}
                <br />
                The draft stays paused afterwards so you can review before resuming.
              </p>
              <div>
                <button type="button" onClick={cancelUndoPick}>Cancel</button>
                <button type="button" className="p28-button--gold" onClick={confirmUndoPick}>Undo pick</button>
              </div>
            </section>
          </div>
        ) : null}

        {showConfirmRestartModal ? (
          <div className="p28-confirm" role="presentation">
            <section role="dialog" aria-modal="true" aria-labelledby="mds-restart-title">
              <span>RESTART DRAFT</span>
              <h2 id="mds-restart-title">Restart this draft?</h2>
              <p>Every selection in this draft will be cleared. This cannot be undone. If this draft cannot be reset in place, a fresh draft with the same teams and settings starts instead, and this one stays in your saved drafts.</p>
              <div>
                <button type="button" onClick={() => setShowConfirmRestartModal(false)}>Cancel</button>
                <button type="button" className="p28-button--gold" onClick={() => { setShowConfirmRestartModal(false); confirmRestartDraft(); }}>Restart draft</button>
              </div>
            </section>
          </div>
        ) : null}

        {/* BETA-09B4: rendered on top of the Trade Center (which sits at z-index 2147483000)
            so trade results raised from inside it are visible. Styling is unchanged. */}
        {tradeNotice ? createPortal(
          <div className={`draft-trade-toast${tradeNotice.kind ? ` draft-trade-toast--${tradeNotice.kind}` : ""}`} role="status" aria-live="polite" style={{ zIndex: 2147483600 }}>
            <div className="draft-trade-toast-icon" aria-hidden="true">{tradeNotice.kind === "rejected" ? "!" : tradeNotice.kind === "warning" ? "i" : "✓"}</div>
            <div>
              <strong>{tradeNotice.title}</strong>
              <span>{tradeNotice.message}</span>
            </div>
            <button type="button" onClick={() => setTradeNotice(null)} aria-label="Dismiss trade notification">×</button>
          </div>,
          document.body
        ) : null}

        <P28TradeOfferNotice
          notice={tradeOfferNotice}
          onDismiss={() => setTradeOfferNotice(null)}
          onDisable={() => {
            // BETA-13 Gate 5 (G1): suppress later offer popups for this draft only. Offers,
            // expiry, trade confirmations, CPU announcements and failures are unaffected.
            setTradeOfferNotice(null);
            setTradeOfferPreference("silent");
          }}
          onView={(offer) => {
            // Opens the Trade Center (from any workspace) on this offer. Opening the
            // Trade Center pauses the simulation exactly as the Trade button does.
            // BETA-08: the popup's pause passes to the Trade Center without resuming.
            // V25.6.3 (Gate 7 B2): in Broadcast, viewing an offer opens the Trade Center without pausing.
            const broadcastRunning = hasDraftCountdown(draftMode);
            tradeCenterResumeRef.current = transferPauseHold("offer") && !broadcastRunning;
            if (!broadcastRunning) pausedRef.current = true;
            setActiveTradeTeam(tradeTeam);
            setShowTradeModal(true);
            if (!broadcastRunning) setPaused(true);
            setTradePartner(offer.fromTeam);
            setTradedPicks({ currentTeam: offer.yourAssetIds, tradePartner: offer.partnerAssetIds });
            setTradeEvaluation(offer.evaluation);
            setActiveIncomingOfferId(offer.id);
            setTradeCenterFocus({ offerId: offer.id, nonce: Date.now() });
            setTradeOfferNotice(null);
          }}
        />

        {showTradeModal && (
          <P29WorkspaceErrorBoundary workspace="Trade Center" onClose={() => setShowTradeModal(false)}>
<TradeOperationsCenter
            capitalIndex={buildDraftCapitalIndex(picks, draft?.year)}
            draft={draft}
            tradeTeam={tradeTeam}
            tradePartner={tradePartner}
            yourTeamOptions={userControlledTeams
              .map((teamId) => teamLookup[teamId])
              .filter(Boolean)
              .map((team) => ({ value: team.id, label: team.name, team }))
              .sort((a, b) => a.label.localeCompare(b.label))}
            partnerOptions={getTradePartnerOptions().sort((a, b) => a.label.localeCompare(b.label))}
            yourAssets={tradeTeamPicks.filter((pick) => !pick.player && (Number.isInteger(pick.id) || (pick.isDraftCapitalAsset === true && typeof pick.assetUid === "string" && pick.assetUid.length > 0 && pick.id === `capital:${pick.assetUid}`)))}
            partnerAssets={tradePartner ? getTradeAssets(tradePartner).filter((pick) => !pick.player && (Number.isInteger(pick.id) || (pick.isDraftCapitalAsset === true && typeof pick.assetUid === "string" && pick.assetUid.length > 0 && pick.id === `capital:${pick.assetUid}`))) : []}
            selectedYourAssets={tradedPicks.currentTeam}
            selectedPartnerAssets={tradedPicks.tradePartner}
            evaluation={tradeEvaluation}
            incomingOffers={incomingTradeOffers}
            tradeOfferPreference={tradeOfferPreference}
            tradeProcessing={tradeProcessing}
            currentPickNumber={Number(currentPick?.draft_pick?.pick_number) || null}
            dismissedOfferIds={[...dismissedIncomingOfferIds]}
            activeIncomingOfferId={activeIncomingOfferId}
            focusRequest={tradeCenterFocus}
            activity={displayedTradeActivity}
            onSelectYourTeam={(option) => {
              const selectedTeam = option?.team || null;
              explicitTradeTeamRef.current = Boolean(selectedTeam);
              setActiveTradeTeam(selectedTeam);
              setTradePartner(null);
              setTradedPicks({ currentTeam: [], tradePartner: [] });
              setTradeEvaluation(null);
              setActiveIncomingOfferId(null);
            }}
            onSelectPartner={handleSelectTradePartner}
            onToggleYourAsset={(pickId) => togglePickSelection("currentTeam", pickId)}
            onTogglePartnerAsset={(pickId) => togglePickSelection("tradePartner", pickId)}
            onReviewIncomingOffer={(offer) => {
              setTradePartner(offer.fromTeam);
              setTradedPicks({ currentTeam: offer.yourAssetIds, tradePartner: offer.partnerAssetIds });
              setTradeEvaluation(offer.evaluation);
              setActiveIncomingOfferId(offer.id);
              addTradeActivity({ title: "Incoming offer opened", message: `${offer.fromTeam.name}: ${offer.summary}` });
            }}
            onAcceptIncomingOffer={() => submitTrade()}
            onRejectIncomingOffer={(offer) => {
              setDismissedIncomingOfferIds((current) => new Set([...current, offer.id]));
              setRejectedOfferFamilies((current) => new Map(current).set(incomingOfferFamily(offer), Number(currentPick?.draft_pick?.pick_number)));
              setActiveIncomingOfferId(null);
              setTradePartner(null);
              setTradedPicks({ currentTeam: [], tradePartner: [] });
              setTradeEvaluation(null);
              addTradeActivity({ title: "Incoming offer rejected", message: `${offer.fromTeam.name}: ${offer.summary}` });
            }}
            onDismissIncomingOffer={(offer) => {
              setDismissedIncomingOfferIds((current) => new Set([...current, offer.id]));
              if (activeIncomingOfferId === offer.id) {
                setActiveIncomingOfferId(null);
                setTradePartner(null);
                setTradedPicks({ currentTeam: [], tradePartner: [] });
                setTradeEvaluation(null);
              }
            }}
            onReopenIncomingOffer={(offer) => {
              setDismissedIncomingOfferIds((current) => {
                const next = new Set(current);
                next.delete(offer.id);
                return next;
              });
            }}
            onCounterIncomingOffer={(offer) => {
              setActiveIncomingOfferId(null);
              addTradeActivity({ title: "Counteroffer started", message: `${offer.fromTeam.name}: adjust the loaded package before submitting.` });
            }}
            onClearPackage={() => {
              setActiveIncomingOfferId(null);
              setTradedPicks({ currentTeam: [], tradePartner: [] });
              setTradeEvaluation(null);
            }}
            onSubmit={submitTrade}
            onExportDiagnostics={exportTradeDiagnostics}
            onCancel={() => {
              setShowTradeModal(false);
              setTradePartner(null);
              setTradedPicks({ currentTeam: [], tradePartner: [] });
              setTradeEvaluation(null);
              setActiveIncomingOfferId(null);
              // BETA-08: resume only a draft that was running when the Trade Center
              // opened, and never while the tour or an offer popup holds the pause.
              blockingUiRef.current = false;
              if (tradeCenterResumeRef.current) {
                if (pauseHoldsRef.current.size === 0) { pausedRef.current = false; setPaused(false); } // same-tick hold sees a running draft
                else pauseHoldSessionRef.current = { resume: true }; // the remaining hold resumes it
              }
            }}
          />
</P29WorkspaceErrorBoundary>
        )}
      </>
    );
}

export default Draft;
