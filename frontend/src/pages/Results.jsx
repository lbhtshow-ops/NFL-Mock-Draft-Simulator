import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { lbhtApi } from "../auth/lbhtApi.js";
import P28DraftRecap from "../components/p28/P28DraftRecap.jsx";
import { buildDraftableProspectPool } from "../data/footballIntelligence/prospectCatalog/DraftableProspectPool.js";
import { filterP27B2PendingIdentities } from "../data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js";
import { buildBoardRankMap } from "../utils/boardRanks.js";
import { registerMarketInventory } from "../data/footballIntelligence/market/MarketOrdering.js";
import { evaluateDraft } from "../engines/draftEvaluation/CanonicalDraftEvaluationEngine.js";
import { resolveTeamNeedEvidence } from "../engines/draftEvaluation/TeamNeedEvidence.js";
import { evaluationFingerprint, loadEvaluationSnapshot, saveEvaluationSnapshot, storedHistoricalBasis } from "../engines/draftEvaluation/DraftEvaluationSnapshotStore.js";
import { applicableDraftTransactions, tradeInputsFingerprint } from "../utils/draftTransactions.js";

const asArray = (data, key) => Array.isArray(data) ? data : data?.[key] || data?.data || [];
// Board ranks must match the Draft Room, which ranks the whole class (available +
// drafted) on the Composite Big Board. BETA-08: the shared recap uses the same public
// inventory, so the owner's Results and the shared recap grade identically.
// SHA-256 (hex) of the trade-input fingerprint, matching the server-side key for stored evaluation snapshots.
async function sha256Hex(text) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text ?? "")));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function loadBoardRanks(apiURL, year, nextPicks) {
  return axios.get(`${apiURL}/players/by_year/`, { params: { year } }).then((playerResponse) => {
    const playersData = asArray(playerResponse.data, "players");
    // Register the complete authoritative inventory before any draftability or
    // availability filtering. This keeps Results, the Big Board and CPU market
    // valuation on the same stable ordinal, including preserved nondraftable rows.
    registerMarketInventory(playersData);
    const pickedIds = new Set(nextPicks.filter((pick) => pick.player).map((pick) => pick.player.id));
    const available = filterP27B2PendingIdentities(buildDraftableProspectPool(playersData.filter((player) => !pickedIds.has(player.id)), { draftYear: year }));
    return { ranks: buildBoardRankMap(available, nextPicks), prospectPool: [...available, ...nextPicks.map((pick) => pick.player).filter(Boolean)] };
  });
}
const fileStem = (draft) => draft?.name?.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "") || "draft";

export default function Results({ apiURL, shared = false }) {
  const { draftId, shareToken } = useParams();
  const navigate = useNavigate();
  const justCompleted = useLocation().state?.justCompleted === true;
  const resultsRef = useRef(null);
  const [draft, setDraft] = useState(null);
  const [picks, setPicks] = useState([]);
  const [controlledTeams, setControlledTeams] = useState([]);
  const [status, setStatus] = useState("loading");
  const [boardRanks, setBoardRanks] = useState(null);
  const [prospectPool, setProspectPool] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [tradeHistoryAvailable, setTradeHistoryAvailable] = useState(true);
  const [evaluations, setEvaluations] = useState([]);
  const applicableTransactions = useMemo(() => applicableDraftTransactions(transactions), [transactions]);
  const boardRank = (player) => (player?.id != null && boardRanks?.get(String(player.id))) || "";

  useEffect(() => {
    let active = true;
    if (shared) {
      axios.get(`${apiURL}/shared-draft-results/${encodeURIComponent(shareToken)}`).then((response) => {
        if (!active) return;
        const bundle = response.data || {};
        const sharedPicks = asArray(bundle.picks, "picks").sort((a, b) => Number(a.draft_pick?.pick_number) - Number(b.draft_pick?.pick_number));
        // BETA-08: the bundle carries the minimal current-execution trade evidence.
        setPicks(sharedPicks); setControlledTeams(asArray(bundle.controlled_teams, "teams")); setDraft(bundle.draft); setTransactions(asArray(bundle.trades, "trades")); setTradeHistoryAvailable(Array.isArray(bundle.trades));
        setStatus("ready");
        const fallbackRanks = () => new Map(sharedPicks.filter((pick) => pick.player?.id != null && Number(pick.player?.rank) > 0).map((pick) => [String(pick.player.id), Number(pick.player.rank)]));
        loadBoardRanks(apiURL, bundle.draft?.year, sharedPicks).then((result) => { if (active) { setBoardRanks(result.ranks); setProspectPool(result.prospectPool); } }).catch((error) => { console.warn("Board ranks unavailable for shared results", error); if (active) setBoardRanks(fallbackRanks()); });
      }).catch((error) => { console.error("Shared draft results retrieval failed", error); if (active) setStatus("error"); });
      return () => { active = false; };
    }
    // V25.6: a client-side refusal (for example a malformed draft URL) becomes the page's handled error state instead of an exception.
    Promise.resolve().then(() => Promise.all([
      lbhtApi.get(`/mock_draft_picks/${draftId}`),
      lbhtApi.get(`/user_controlled_teams/${draftId}`),
      lbhtApi.get(`/mock_drafts/${draftId}`),
      lbhtApi.get(`/mock_drafts/${draftId}/transactions`),
    ])).then(([pickResponse, teamResponse, draftResponse, transactionResponse]) => {
      if (!active) return;
      const nextPicks = asArray(pickResponse.data, "picks").sort((a, b) => Number(a.draft_pick?.pick_number) - Number(b.draft_pick?.pick_number));
      const ids = asArray(teamResponse.data, "teams").map((entry) => entry.team_id);
      const teams = [...new Map(nextPicks.filter((pick) => ids.includes(pick.team?.id)).map((pick) => [pick.team.id, { team: pick.team }])).values()];
      setPicks(nextPicks);
      setControlledTeams(teams);
      setDraft(draftResponse.data);
      setTransactions(asArray(transactionResponse.data, "transactions"));
      setStatus("ready");
      loadBoardRanks(apiURL, draftResponse.data?.year, nextPicks).then((result) => { if (active) { setBoardRanks(result.ranks); setProspectPool(result.prospectPool); } }).catch((error) => console.warn("Board ranks unavailable for results", error));
    }).catch((error) => {
      console.error("Draft results retrieval failed", error);
      if (active) setStatus("error");
    });
    return () => { active = false; };
  }, [apiURL, draftId, shareToken, shared]);

  const download = (extension, payload, type) => {
    const url = URL.createObjectURL(payload instanceof Blob ? payload : new Blob([payload], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileStem(draft)}_results.${extension}`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const exportCSV = () => download("csv", [
    ["Round", "Pick", "Team", "Player", "Position", "College", "Board Rank"],
    ...picks.map((pick) => [pick.draft_pick?.round, pick.draft_pick?.pick_number, pick.team?.name, pick.player?.name, pick.player?.position, pick.player?.college, boardRank(pick.player)]),
  ].map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n"), "text/csv;charset=utf-8");
  const exportJSON = () => download("json", JSON.stringify(picks.map((pick) => ({
    round: pick.draft_pick?.round,
    pick: pick.draft_pick?.pick_number,
    team: pick.team?.name,
    player: pick.player?.name,
    position: pick.player?.position,
    college: pick.player?.college,
    boardRank: boardRank(pick.player) || null,
  })), null, 2), "application/json");
  useEffect(() => {
    if (!boardRanks || !controlledTeams.length || !picks.length) return;
    // BETA-08: shared recaps use a new snapshot key (they now use the full board and
    // trade evidence), and only the current draft execution's trades are graded.
    const snapshotKey = shared ? `shared-v2:${shareToken}` : draftId;
    const teamIds = controlledTeams.map((entry) => entry.team?.id).filter((id) => id != null);
    const tradeInputs = tradeInputsFingerprint(applicableTransactions, teamIds);
    const rawTradeInputs = tradeInputsFingerprint(transactions.filter((tx) => tx?.transaction_type === "TRADE"), teamIds);
    // V25.5: a completed draft's first evaluation is also kept on the server, so the same grade appears on every device
    // and a newer grading model never silently changes it. Shared recaps and any server failure use the local path.
    const durable = !shared && draftId;
    const fingerprint = evaluationFingerprint(picks);
    const remember = (evaluations) => {
      if (!durable) return;
      // V25.6: saving the durable copy is best-effort and must never break the recap. Deferring the call turns a client-side
      // refusal into the handled rejection below (a synchronous throw here blanked the page when a saved grade was reopened).
      Promise.resolve().then(() => lbhtApi.post(`/mock_drafts/${draftId}/evaluation-snapshot`, { evaluation_version: evaluations[0]?.version || "LBHT-DRAFT-EVALUATION-1.0.0", selection_fingerprint: fingerprint, trade_inputs: tradeInputs, evaluations }))
        .then((response) => { const stored = response?.data; if (stored?.replayed && Array.isArray(stored.evaluations) && stored.evaluations.length) { saveEvaluationSnapshot(snapshotKey, picks, stored.evaluations, undefined, { tradeInputs }); setEvaluations(stored.evaluations); } })
        .catch(() => {});
    };
    const saved = loadEvaluationSnapshot(snapshotKey, picks, undefined, { tradeInputs, rawTradeInputs });
    if (saved) { setEvaluations(saved); remember(saved); return; }
    let active = true;
    const serverSnapshot = durable
      ? Promise.all([Promise.resolve().then(() => lbhtApi.get(`/mock_drafts/${draftId}/evaluation-snapshot`)), sha256Hex(tradeInputs)]).then(([response, tradeHash]) => (response?.data?.snapshots || []).find((row) => row.trade_inputs_sha256 === tradeHash)?.evaluations || null).catch(() => null)
      : Promise.resolve(null);
    serverSnapshot.then((stored) => {
      if (!active) return;
      if (Array.isArray(stored) && stored.length) { saveEvaluationSnapshot(snapshotKey, picks, stored, undefined, { tradeInputs }); setEvaluations(stored); return; }
      computeAndRemember();
    });
    return () => { active = false; };
    function computeAndRemember() {
    const basis = shared ? "SHARED_RECAP" : storedHistoricalBasis(snapshotKey) || (justCompleted ? "COMPLETED_IN_SESSION" : "FIRST_VIEW_PRESERVED_SELECTIONS");
    const next = evaluateDraft({ picks, controlledTeams, getBoardRank: boardRank, transactions: applicableTransactions, draftYear: draft?.year, prospectPool, getTeamNeeds: resolveTeamNeedEvidence }).map((evaluation) => ({
      ...evaluation,
      historicalBasis: basis,
      limitations: basis === "FIRST_VIEW_PRESERVED_SELECTIONS" ? [...evaluation.limitations, "Older drafts are evaluated using the available prospect rankings and your original selections."] : evaluation.limitations,
    }));
    saveEvaluationSnapshot(snapshotKey, picks, next, undefined, { tradeInputs });
    setEvaluations(next);
    remember(next);
    }
  }, [boardRanks, controlledTeams, draftId, draft?.year, justCompleted, picks, prospectPool, shareToken, shared, transactions, applicableTransactions]);
  const exportPNG = async (format = "square") => {
    const target = resultsRef.current?.querySelector(`[data-share-format="${format}"]`);
    if (!target) return;
    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(target, { scale: 2, backgroundColor: "#08111e", useCORS: true });
    canvas.toBlob((blob) => { if (blob) download(`${format}.png`, blob, "image/png"); });
  };
  const share = async () => {
    let url = window.location.href;
    if (!shared) {
      const response = await lbhtApi.post(`/mock_drafts/${draftId}/result-share`, {});
      url = `${window.location.origin}/shared-results/${response.data.token}`;
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("Copy this draft result link", url);
    }
  };

  if (status === "loading") return <main className="p28-route-state" role="status"><span>Draft Operations Center</span><h1>Building your draft recap…</h1><p>Retrieving the authoritative selection sequence.</p></main>;
  if (status === "error") return <main className="p28-route-state"><span>Results unavailable</span><h1>The draft recap could not be loaded.</h1><p>Your saved draft was not modified.</p><button onClick={() => navigate("/")}>Return to simulator</button></main>;
  return <div ref={resultsRef}><P28DraftRecap draft={draft} picks={picks} controlledTeams={controlledTeams} evaluations={evaluations} onNewDraft={() => navigate("/")} onExportCSV={exportCSV} onExportJSON={exportJSON} onExportPNG={exportPNG} onShare={share} getBoardRank={boardRank} shared={shared} transactions={applicableTransactions} tradeHistoryAvailable={tradeHistoryAvailable} /></div>;
}
