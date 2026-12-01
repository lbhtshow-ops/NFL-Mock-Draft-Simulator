// BETA-08: which recorded transactions apply to the draft as it stands now.
//
// A restart restores the initial pick ownership, so trades made before the latest
// restart no longer apply. Durable history keeps every transaction (nothing is
// deleted); the evaluation simply reads only the current execution. The API returns
// transactions newest first (created_at, then id), so the applicable entries are the
// ones listed before the first RESTART. The grading formula is unchanged: only its
// input is corrected.
export function applicableDraftTransactions(transactions) {
  const list = Array.isArray(transactions) ? transactions : [];
  const restartIndex = list.findIndex((tx) => tx?.transaction_type === "RESTART");
  return (restartIndex === -1 ? list : list.slice(0, restartIndex)).filter((tx) => tx?.transaction_type !== "RESTART");
}

// Stable description of the trade inputs an evaluation used (for its cached snapshot).
export function tradeInputsFingerprint(transactions, teamIds = []) {
  const ids = new Set(teamIds.map(Number));
  const rows = (Array.isArray(transactions) ? transactions : [])
    .filter((tx) => tx?.transaction_type === "TRADE")
    .filter((tx) => {
      try { return JSON.parse(tx.participating_team_ids_json || "[]").map(Number).some((id) => ids.has(id)); } catch { return false; }
    })
    .map((tx) => (tx.assets || []).map((asset) => `${asset.asset_type}:${asset.previous_team_id}>${asset.new_team_id}:${asset.asset_metadata_json || ""}`).sort().join(","))
    .sort();
  if (!rows.length) return "none";
  let hash = 2166136261;
  const text = rows.join("|");
  for (let index = 0; index < text.length; index += 1) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 16777619); }
  return `t${rows.length}-${(hash >>> 0).toString(16)}`;
}
