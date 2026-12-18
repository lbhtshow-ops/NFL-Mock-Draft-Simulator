import { useMemo } from "react";
import { getTeamFitMultiplier } from "../../engines/TeamFitEngine.js";

// Good fits for a team's next pick: the best available prospects once team needs, positional value,
// scheme fit and front-office priorities are weighed against the consensus board. Reasons are
// plain sentences built from the same inputs the CPU uses; no grades are shown.
const CANDIDATE_DEPTH = 80;
const SHOWN = 8;

function nextOpenPick(teamPicks) {
  return [...teamPicks].filter((pick) => !pick?.player)
    .sort((a, b) => (Number(a?.draft_pick?.pick_number) || 999) - (Number(b?.draft_pick?.pick_number) || 999))[0] || null;
}

function reasonsFor(fit, rank, pickNumber) {
  const reasons = [];
  const need = Number(fit.derivedNeedScore);
  if (fit.needSource === "publicTeamNeeds" && need >= 6) {
    reasons.push(fit.needReasons?.[0] ? `Fills a need: ${fit.needReasons[0]}` : "Fills one of the team's bigger needs");
  } else if (need >= 6) reasons.push("Fills one of the team's bigger needs");
  if (Number.isFinite(rank) && Number.isFinite(pickNumber) && rank + 5 < pickNumber) reasons.push(`Value: #${rank} on the consensus board, still available at pick ${pickNumber}`);
  if (fit.archetypeMultiplier > 1.01) reasons.push("Profile matches the team's scheme");
  if (fit.positionPreferenceMultiplier > 1.03) reasons.push("A position this front office tends to prioritize");
  if (!reasons.length) reasons.push(Number.isFinite(rank) ? `Ranked #${rank} on the consensus board` : "Solid fit for this team");
  return reasons.slice(0, 3);
}

export default function P28TeamGoodFits({ team, teamPicks = [], players = [], rankOf, onSelectPlayer }) {
  const pick = nextOpenPick(teamPicks);
  const pickNumber = Number(pick?.draft_pick?.pick_number) || null;
  const fits = useMemo(() => {
    if (!team || !players.length) return [];
    const rankFor = (player) => { const value = Number(rankOf?.(player)); return Number.isFinite(value) ? value : null; };
    const pickInput = pick || { draft_pick: { round: 1 } };
    return players
      .map((player) => ({ player, rank: rankFor(player) }))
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
        const slot = pickNumber || 1;
        const market = (1 - (Math.min(rank, slot) - 1) / 150) / (1 + Math.max(0, rank - slot) / 40);
        const score = market * need * (fit.positionValue || 1) * (fit.archetypeMultiplier || 1) * (fit.positionPreferenceMultiplier || 1);
        return { player, rank, score, reasons: reasonsFor(fit, rank, pickNumber) };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, SHOWN);
  }, [team, players, rankOf, pick, pickNumber]);

  return <section className="p28-organization p28-good-fits">
    <div><span>GOOD FITS</span><h3>{pickNumber ? `Best fits for pick ${pickNumber}` : "Best fits on the board"}</h3></div>
    <p>Available prospects weighed against this team's needs, scheme and priorities, alongside the consensus board.</p>
    {fits.length ? <div className="p28-capital-list">{fits.map(({ player, rank, reasons }, index) => <article key={player.id}>
      <strong>{onSelectPlayer ? <button type="button" className="p28-good-fits__name" onClick={() => onSelectPlayer(player)}>{index + 1}. {player.name}</button> : `${index + 1}. ${player.name}`}</strong>
      <span>{player.position} · {player.school || player.college || "School unavailable"} · Board #{rank}</span>
      <ul>{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
    </article>)}</div> : <p>No available prospects to suggest yet.</p>}
  </section>;
}
