// Good fits for a team's next pick: the best available prospects once team needs, positional value,
// scheme fit and front-office priorities are weighed against the consensus board. Reasons are plain
// sentences built from the same inputs the CPU uses; no grades are produced.
import { getTeamFitMultiplier } from "./TeamFitEngine.js";

const CANDIDATE_DEPTH = 120;
export const GOOD_FITS_SHOWN = 30;

export function nextOpenPick(teamPicks = []) {
  return [...teamPicks].filter((pick) => !pick?.player)
    .sort((a, b) => (Number(a?.draft_pick?.pick_number) || 999) - (Number(b?.draft_pick?.pick_number) || 999))[0] || null;
}

function reasonsFor(fit, rank, pickNumber) {
  const reasons = [];
  const need = Number(fit.derivedNeedScore);
  // The weekly team-needs data lists its strongest reason first (age, injury, contract, play quality, line play).
  // A moderate need still shows its specific reason, worded as a look ahead rather than a pressing need.
  const specific = fit.needSource === "publicTeamNeeds" && fit.needReasons?.[0] ? fit.needReasons[0] : null;
  if (need >= 6) reasons.push(specific ? `Fills a need: ${specific}` : "Fills one of the team's bigger needs");
  else if (need >= 4 && specific) reasons.push(`Looking ahead: ${specific}`);
  if (Number.isFinite(rank) && Number.isFinite(pickNumber) && rank + 5 < pickNumber) reasons.push(`Value: #${rank} on the consensus board, still available at pick ${pickNumber}`);
  if (fit.archetypeMultiplier > 1.01) reasons.push("Profile matches the team's scheme");
  if (fit.positionPreferenceMultiplier > 1.03) reasons.push("A position this front office tends to prioritize");
  if (!reasons.length) reasons.push(Number.isFinite(rank) ? `Ranked #${rank} on the consensus board` : "Solid fit for this team");
  return reasons.slice(0, 3);
}

// players: available prospects; rankOf(player) -> overall board rank; pick: the team's next pick.
export function rankGoodFits({ team, players = [], rankOf, pick = null, limit = GOOD_FITS_SHOWN }) {
  if (!team || !players.length) return [];
  const pickNumber = Number(pick?.draft_pick?.pick_number) || null;
  const pickInput = pick || { draft_pick: { round: 1 } };
  const slot = pickNumber || 1;
  return players
    .map((player) => { const rank = Number(rankOf?.(player)); return { player, rank: Number.isFinite(rank) ? rank : null }; })
    .filter((row) => row.rank != null)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, CANDIDATE_DEPTH)
    .map(({ player, rank }) => {
      let fit = null;
      try { fit = getTeamFitMultiplier({ evaluatedPlayer: player, team, pick: pickInput, positionsDrafted: [] }); } catch { fit = null; }
      if (!fit) return null;
      const need = Number.isFinite(fit.combinedNeedMultiplier) ? fit.combinedNeedMultiplier : (fit.needMultiplier || 1);
      // Board value relative to the pick: higher-ranked prospects score higher, and value drops
      // steadily for each spot of reach past the pick (half at 40 spots), so need cannot justify a big reach.
      const market = (1 - (Math.min(rank, slot) - 1) / 150) / (1 + Math.max(0, rank - slot) / 40);
      const score = market * need * (fit.positionValue || 1) * (fit.archetypeMultiplier || 1) * (fit.positionPreferenceMultiplier || 1);
      return { player, rank, score, reasons: reasonsFor(fit, rank, pickNumber) };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
