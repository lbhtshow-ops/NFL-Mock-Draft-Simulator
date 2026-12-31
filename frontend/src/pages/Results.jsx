import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { GRADE_POLL_LIMIT_MS, GRADE_POLL_MS, GRADE_TEXT, currentModelText, planResultsGrade, planSharedGrade } from "../engines/draftEvaluation/ResultsGradePlan.js";
import { applicableDraftTransactions, tradeInputsFingerprint } from "../utils/draftTransactions.js";

const asArray = (data, key) => Array.isArray(data) ? data : data?.[key] || data?.data || [];
// Board ranks must match the Draft Room, which ranks the whole class (available +
// drafted) on the Composite Big Board. BETA-08: the shared recap uses the same public
// inventory, so the owner's Results and the shared recap grade identically.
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
  // V25.7: where the grade came from, or why there isn't one yet; sharedGrade is the shared bundle's verified grade.
  const [gradeNotice, setGradeNotice] = useState(null);
  const [gradeAttempt, setGradeAttempt] = useState(0);
  const [sharedGrade, setSharedGrade] = useState(null);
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
        setPicks(sharedPicks); setControlledTeams(asArray(bundle.controlled_teams, "teams")); setDraft(bundle.draft); setTransactions(asArray(bundle.trades, "trades")); setTradeHistoryAvailable(Array.isArray(bundle.trades)); setSharedGrade(bundle.grade || null);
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
    let active = true;
    let timer = null;
    let started = Date.now();
    const show = (next, notice) => { if (active) { setEvaluations(next); setGradeNotice(notice); } };
    // V25.7: shared links show only the grade made by LBHT's grader (decision D2); nothing is graded here.
    if (shared) {
      const plan = planSharedGrade(sharedGrade);
      if (plan.kind === "verified") show(plan.evaluations, { text: GRADE_TEXT.verified });
      else show([], { text: GRADE_TEXT.shared });
      return () => { active = false; };
    }
    const teamIds = controlledTeams.map((entry) => entry.team?.id).filter((id) => id != null);
    const tradeInputs = tradeInputsFingerprint(applicableTransactions, teamIds);
    const rawTradeInputs = tradeInputsFingerprint(transactions.filter((tx) => tx?.transaction_type === "TRADE"), teamIds);
    const fingerprint = evaluationFingerprint(picks);
    const savedNotice = { text: GRADE_TEXT.saved };
    // An earlier draft's browser grade is kept on the server once, so it appears on the owner's other devices with
    // the same label. Best-effort: it never breaks the page (deferred so a client-side refusal is handled below).
    const upload = (next) => Promise.resolve().then(() => lbhtApi.post(`/mock_drafts/${draftId}/evaluation-snapshot`, { evaluation_version: next[0]?.version || "LBHT-DRAFT-EVALUATION-1.0.0", selection_fingerprint: fingerprint, trade_inputs: tradeInputs, evaluations: next }))
      .then((response) => { const stored = response?.data; if (stored?.replayed && Array.isArray(stored.evaluations) && stored.evaluations.length) show(stored.evaluations, savedNotice); })
      .catch(() => {});
    const read = () => Promise.resolve().then(() => lbhtApi.get(`/mock_drafts/${draftId}/evaluation-snapshot`)).then((response) => response?.data?.grading || null, () => null);
    const retry = { label: GRADE_TEXT.retry, onClick: () => setGradeAttempt((count) => count + 1) };
    const wait = () => {
      if (Date.now() - started >= GRADE_POLL_LIMIT_MS) { show([], { text: GRADE_TEXT.delayed }); return; }
      show([], { text: GRADE_TEXT.preparing, busy: true });
      timer = setTimeout(() => read().then(apply), GRADE_POLL_MS);
    };
    const requestGrade = () => {
      started = Date.now();
      show([], { text: GRADE_TEXT.preparing, busy: true });
      Promise.resolve().then(() => lbhtApi.post(`/mock_drafts/${draftId}/evaluation-request`, {}))
        .then((response) => apply(response?.data?.grading || null), () => show([], { text: GRADE_TEXT.originalUnavailable, detail: GRADE_TEXT.requestFailed }));
    };
    function apply(grading) {
      if (!active) return;
      const localSaved = grading?.rules === "EARLIER_DRAFT" ? loadEvaluationSnapshot(draftId, picks, undefined, { tradeInputs, rawTradeInputs }) : null;
      const plan = planResultsGrade({ grading, localSaved, justCompleted });
      if (plan.kind === "verified") return show(plan.evaluations, { text: GRADE_TEXT.verified });
      if (plan.kind === "preparing" || plan.kind === "requested") return wait();
      if (plan.kind === "unavailable") return show([], { text: GRADE_TEXT.unavailable });
      if (plan.kind === "saved") { show(plan.evaluations, savedNotice); if (plan.upload) upload(plan.evaluations); return; }
      if (plan.kind === "current") return show(plan.evaluations, { text: currentModelText(plan.createdAt) });
      if (plan.kind === "originalUnavailable") return show([], { text: GRADE_TEXT.originalUnavailable, detail: plan.failed ? GRADE_TEXT.requestFailed : null, action: plan.canRequest ? { label: GRADE_TEXT.requestAction, onClick: requestGrade } : null });
      if (plan.kind === "compute") {
        // The only browser grading left: an earlier draft (completed before LBHT grading began) completed in this visit.
        const basis = storedHistoricalBasis(draftId) || "COMPLETED_IN_SESSION";
        const next = evaluateDraft({ picks, controlledTeams, getBoardRank: boardRank, transactions: applicableTransactions, draftYear: draft?.year, prospectPool, getTeamNeeds: resolveTeamNeedEvidence }).map((evaluation) => ({ ...evaluation, historicalBasis: basis }));
        saveEvaluationSnapshot(draftId, picks, next, undefined, { tradeInputs });
        show(next, savedNotice);
        if (plan.upload) upload(next);
        return;
      }
      show([], { text: GRADE_TEXT.error, action: retry });  // couldn't read the grade: nothing is computed
    }
    setGradeNotice(null);
    read().then(apply);
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [boardRanks, controlledTeams, draftId, draft?.year, justCompleted, picks, prospectPool, shareToken, shared, sharedGrade, transactions, applicableTransactions, gradeAttempt]);
  const exportPNG = async (format = "square") => {
    const target = resultsRef.current?.querySelector(`[data-share-format="${format}"]`);
    if (!target) return;
    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(target, { scale: 2, backgroundColor: "#08111e", useCORS: true });
    canvas.toBlob((blob) => { if (blob) download(`${format}.png`, blob, "image/png"); });
  };
  // One read-only link per visit: reopening the share options reuses it.
  const shareLink = useRef(null);
  const createShareLink = useCallback(() => {
    if (shared) return Promise.resolve(`${window.location.origin}${window.location.pathname}`);
    if (shareLink.current?.draftId !== draftId) {
      const link = lbhtApi.post(`/mock_drafts/${draftId}/result-share`, {}).then((response) => `${window.location.origin}/shared-results/${response.data.token}`);
      shareLink.current = { draftId, link };
      link.catch(() => { if (shareLink.current?.link === link) shareLink.current = null; });
    }
    return shareLink.current.link;
  }, [draftId, shared]);
  // The picture social sites show for a shared link.
  const sitePictureURL = useCallback((link) => `${apiURL}/shared-draft-results/${encodeURIComponent(link.split("/").pop())}/picture.png`, [apiURL]);

  if (status === "loading") return <main className="p28-route-state" role="status"><span>Draft Operations Center</span><h1>Building your draft recap…</h1><p>Retrieving the authoritative selection sequence.</p></main>;
  if (status === "error") return <main className="p28-route-state"><span>Results unavailable</span><h1>The draft recap could not be loaded.</h1><p>Your saved draft was not modified.</p><button onClick={() => navigate("/")}>Return to simulator</button></main>;
  return <div ref={resultsRef}><P28DraftRecap draft={draft} picks={picks} controlledTeams={controlledTeams} evaluations={evaluations} onNewDraft={() => navigate("/")} onExportCSV={exportCSV} onExportJSON={exportJSON} onExportPNG={exportPNG} createShareLink={createShareLink} sitePictureURL={sitePictureURL} getBoardRank={boardRank} shared={shared} transactions={applicableTransactions} tradeHistoryAvailable={tradeHistoryAvailable} gradeNotice={gradeNotice} /></div>;
}
