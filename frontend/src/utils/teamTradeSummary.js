// BETA-08: plain-language "Your Trades" summary for Draft Results.
//
// Describes only what the saved transaction history proves: how many trades the team
// made, which picks moved and in which direction. Trade value is never claimed: the
// history does not keep draft-time valuation, and the canonical grading engine stays
// neutral on it. The engine and its technical summary are unchanged; this is
// presentation only. Counting mirrors the engine (TRADE transactions the team took
// part in), so the count always agrees with the Trade Value category.

const parseJson = (text, fallback) => {
  try { return JSON.parse(text); } catch { return fallback; }
};

function teamTrades(transactions, teamId) {
  return (Array.isArray(transactions) ? transactions : []).filter((tx) => tx?.transaction_type === "TRADE"
    && parseJson(tx.participating_team_ids_json || "[]", []).map(Number).includes(Number(teamId)));
}

function readAsset(asset) {
  const meta = parseJson(asset?.asset_metadata_json || "{}", {}) || {};
  const pickNumber = Number(meta.pickNumber ?? meta.overallPick);
  return {
    ref: String(asset?.asset_ref ?? ""),
    type: asset?.asset_type,
    from: Number(asset?.previous_team_id),
    to: Number(asset?.new_team_id),
    year: Number(meta.year),
    round: Number(meta.round),
    pickNumber: Number.isFinite(pickNumber) && pickNumber > 0 ? pickNumber : null,
  };
}

const earliest = (assets) => assets.map((asset) => asset.pickNumber).filter((value) => value !== null).sort((a, b) => a - b)[0] ?? null;

// picks: the draft's mock_draft_picks (used only to name the player selected with a
// pick the team moved up to). draftYear: the year of this draft.
export function summarizeTeamTrades({ transactions, teamId, draftYear, picks = [], historyAvailable = true }) {
  if (!historyAvailable) {
    // Shared (public) recaps carry no transaction history: describe only the pick
    // ownership changes visible in this draft's selections, without a trade count.
    const id = Number(teamId);
    const acquired = (picks || []).filter((pick) => Number(pick?.team?.id) === id && pick?.original_team?.id != null && Number(pick.original_team.id) !== id).length;
    const sent = (picks || []).filter((pick) => Number(pick?.original_team?.id) === id && pick?.team?.id != null && Number(pick.team.id) !== id).length;
    if (!acquired && !sent) return { count: null, tone: "none", headline: null, sentences: ["No pick trades are recorded for this team in this draft."] };
    return { count: null, tone: "neutral", headline: null, sentences: [`This team acquired ${acquired} pick${acquired === 1 ? "" : "s"} and traded away ${sent} pick${sent === 1 ? "" : "s"} in this draft.`] };
  }
  const trades = teamTrades(transactions, teamId);
  if (!trades.length) {
    return { count: 0, tone: "none", headline: "No trades", sentences: ["You completed your draft without making any trades."] };
  }
  const id = Number(teamId);
  const year = Number(draftYear);
  let movedUp = null;
  let movedDown = false;
  let addedCapital = false;
  let receivedFuture = 0;
  let gaveFuture = 0;
  let received = 0;
  let given = 0;
  for (const trade of trades) {
    const assets = (trade.assets || []).map(readAsset);
    const inbound = assets.filter((asset) => asset.to === id);
    const outbound = assets.filter((asset) => asset.from === id);
    received += inbound.length;
    given += outbound.length;
    const isCurrent = (asset) => Number.isFinite(year) ? asset.year === year || (!Number.isFinite(asset.year) && asset.type === "SELECTION") : asset.type === "SELECTION";
    const isFuture = (asset) => Number.isFinite(year) && Number.isFinite(asset.year) && asset.year > year;
    receivedFuture += inbound.filter(isFuture).length;
    gaveFuture += outbound.filter(isFuture).length;
    const bestIn = earliest(inbound.filter(isCurrent));
    const bestOut = earliest(outbound.filter(isCurrent));
    if (bestIn !== null && (bestOut === null || bestIn < bestOut)) {
      if (bestOut !== null || outbound.length > 0) {
        if (movedUp === null || bestIn < movedUp) movedUp = bestIn;
      }
    } else if (bestIn !== null && bestOut !== null && bestIn > bestOut) {
      movedDown = true;
      if (inbound.length > outbound.length) addedCapital = true;
    } else if (bestIn === null && bestOut !== null && inbound.length > 0) {
      // Traded a current pick for future capital only.
      movedDown = true;
      addedCapital = inbound.length >= outbound.length;
    }
  }
  const sentences = [];
  if (movedUp !== null) {
    const pick = (picks || []).find((item) => Number(item?.draft_pick?.pick_number) === movedUp && Number(item?.team?.id) === id && item?.player?.name);
    sentences.push(pick ? `You moved up the board to select ${pick.player.name} at No. ${movedUp}.` : "You moved up the board.");
  }
  if (movedDown) sentences.push(addedCapital ? "You moved down the board and acquired additional draft capital." : "You moved down the board.");
  if (receivedFuture > 0) sentences.push(receivedFuture === 1 && Number.isFinite(year) ? `You added a pick in the ${year + 1} draft or later.` : "You added draft capital for future drafts.");
  if (gaveFuture > 0) sentences.push(gaveFuture === 1 ? "You traded a future pick." : `You traded ${gaveFuture} future picks.`);
  if (!sentences.length) {
    sentences.push(received || given
      ? `You sent ${given} pick${given === 1 ? "" : "s"} and received ${received} pick${received === 1 ? "" : "s"}.`
      : "Your trades changed your draft capital.");
  }
  return {
    count: trades.length,
    tone: "neutral",
    headline: `${trades.length} completed trade${trades.length === 1 ? "" : "s"}`,
    sentences: sentences.slice(0, 2),
  };
}
