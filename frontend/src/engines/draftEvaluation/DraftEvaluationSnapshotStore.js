import { DRAFT_EVALUATION_VERSION } from "./CanonicalDraftEvaluationEngine.js";
// Every evaluation version that has produced a saved grade. A matching snapshot from any of them is shown as saved,
// never silently recalculated under a newer model.
export const PRESERVED_VERSIONS = new Set(["LBHT-DRAFT-EVALUATION-1.0.0", "LBHT-DRAFT-EVALUATION-2.0.0-CANDIDATE", "LBHT-DRAFT-EVALUATION-2.1.0-CANDIDATE", DRAFT_EVALUATION_VERSION]);

export function evaluationFingerprint(picks = []) {
  return picks.filter((pick) => pick?.player).map((pick) => [pick.id, pick.player.id, pick.team?.id, pick.draft_pick?.pick_number].join(":" )).sort().join("|");
}

function readRecord(draftId, storage) {
  try { return JSON.parse(storage.getItem(`lbht:draft-evaluation:${draftId}`)); } catch { return null; }
}

// BETA-08: a snapshot is reused only if it was built from the same trade inputs
// (tradeInputs, see utils/draftTransactions.js). Snapshots saved before BETA-08 carry
// no tradeInputs; they are reused only when the draft has no trades at all (rawTradeInputs
// "none"), because they may have counted trades from before a restart.
export function loadEvaluationSnapshot(draftId, picks, storage = globalThis.localStorage, { tradeInputs = null, rawTradeInputs = null } = {}) {
  if (!storage || !draftId) return null;
  const value = readRecord(draftId, storage);
  // Preserve an already-saved V1 result. Candidate activation never silently
  // recalculates a matching historical browser-local snapshot.
  if (!PRESERVED_VERSIONS.has(value?.version) || value?.fingerprint !== evaluationFingerprint(picks)) return null;
  if (tradeInputs === null) return value.evaluations;
  if (value.tradeInputs !== undefined) return value.tradeInputs === tradeInputs ? value.evaluations : null;
  return rawTradeInputs === "none" && tradeInputs === "none" ? value.evaluations : null;
}

// How a stored (possibly outdated) snapshot was first evaluated, so a recomputation keeps
// the same "completed in this visit" basis instead of adding the older-draft note.
export function storedHistoricalBasis(draftId, storage = globalThis.localStorage) {
  if (!storage || !draftId) return null;
  const evaluations = readRecord(draftId, storage)?.evaluations;
  return Array.isArray(evaluations) ? evaluations[0]?.historicalBasis || null : null;
}

export function saveEvaluationSnapshot(draftId, picks, evaluations, storage = globalThis.localStorage, { tradeInputs = null } = {}) {
  if (!storage || !draftId || !evaluations?.length) return false;
  try {
    storage.setItem(`lbht:draft-evaluation:${draftId}`, JSON.stringify({ version: DRAFT_EVALUATION_VERSION, fingerprint: evaluationFingerprint(picks), ...(tradeInputs === null ? {} : { tradeInputs }), evaluations }));
    return true;
  } catch { return false; }
}
