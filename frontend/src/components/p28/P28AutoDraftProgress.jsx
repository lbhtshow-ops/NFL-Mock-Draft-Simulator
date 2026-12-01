import { Link } from "react-router-dom";
import "../../styles/p28-auto-draft.css";

// BETA-08: Auto mode progress screen. Draft.jsx keeps running the existing draft
// engine (canonical CPU selection, autonomous trade safeguards, backend-confirmed
// picks and trades) but renders this screen instead of the interactive Draft Room:
// no manual selections, trade negotiation, offer popups, tutorial or countdown.
// When every pick is made, Draft.jsx's existing completion redirect opens Results.
const pickNumber = (pick) => pick?.draft_pick?.pick_number ?? null;
const pickRound = (pick) => pick?.draft_pick?.round ?? null;

export default function P28AutoDraftProgress({ draft, picks = [], currentPick, paused, issue, recoveryRequired, controlledTeamIds = [], onContinue }) {
  const total = picks.length;
  const completed = picks.filter((pick) => pick.player).length;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  const latest = [...picks].filter((pick) => pick.player).sort((a, b) => Number(pickNumber(b)) - Number(pickNumber(a)))[0] || null;
  const yourPicks = picks.filter((pick) => pick.player && controlledTeamIds.includes(pick.team?.id)).length;
  const finished = total > 0 && completed === total;
  return <main className="p28-auto-draft" aria-labelledby="p28-auto-draft-title">
    <section className="p28-auto-draft__card">
      <span className="p28-auto-draft__eyebrow">AUTO DRAFT</span>
      <h1 id="p28-auto-draft-title">{finished ? "Draft complete" : paused ? "Simulation stopped" : "Simulating your mock draft"}</h1>
      <p className="p28-auto-draft__lead">{draft?.name || `${draft?.year || 2027} Mock Draft`}{finished ? " · Opening your results…" : " · The simulator is making every selection, including your team's."}</p>
      <div className="p28-auto-draft__meter" role="progressbar" aria-label="Draft progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed}><b style={{ width: `${percent}%` }} /></div>
      <dl className="p28-auto-draft__stats">
        <div><dt>Selections</dt><dd>{completed} / {total}</dd></div>
        <div><dt>Your picks made</dt><dd>{yourPicks}</dd></div>
        <div><dt>On the clock</dt><dd>{currentPick && !finished ? `R${pickRound(currentPick)} · No. ${pickNumber(currentPick)} · ${currentPick.team?.name || "—"}` : "—"}</dd></div>
      </dl>
      {latest ? <p className="p28-auto-draft__latest" aria-live="polite">Latest: No. {pickNumber(latest)} {latest.team?.name} — {latest.player.name}, {latest.player.position}</p> : null}
      {paused && !finished ? <div className="p28-auto-draft__issue" role="alert">
        <p>{issue?.message || "The simulation is paused. Your draft is saved."}</p>
        <div>
          {recoveryRequired
            ? <button type="button" className="p28-button p28-button--gold" onClick={() => window.location.reload()}>Reload saved draft</button>
            : <button type="button" className="p28-button p28-button--gold" onClick={onContinue}>Continue simulation</button>}
          <Link className="p28-button p28-button--quiet" to="/">Back to the simulator</Link>
        </div>
      </div> : null}
    </section>
  </main>;
}
