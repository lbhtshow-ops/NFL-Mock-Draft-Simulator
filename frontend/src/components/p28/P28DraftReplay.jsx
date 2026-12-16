import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Draft replay (owner-approved broadcast feature, 2026-12-16). On Draft Results,
// "Replay draft" plays every saved pick back in order with the broadcast "pick is in"
// graphic. Read only: it shows the picks it is given and never changes the draft,
// its results or its grades. Stop (or Escape) closes it.

const STEP_MS = 1800;
// Same team colours as the Draft Room's team takeover.
const TEAM_COLORS = { Cardinals: "#97233f", Falcons: "#a71930", Ravens: "#6b4c9a", Bills: "#2f78c4", Panthers: "#45a8d8", Bears: "#d96b27", Bengals: "#fb4f14", Browns: "#d56a1f", Cowboys: "#6d91b5", Broncos: "#fb4f14", Lions: "#4ca3dd", Packers: "#2f7353", Texans: "#3f6d8f", Colts: "#4b83b5", Jaguars: "#39a7a9", Chiefs: "#e31837", Raiders: "#a5acaf", Chargers: "#5bb6e5", Rams: "#4178c0", Dolphins: "#33a6a8", Vikings: "#8c63b8", Patriots: "#567da6", Saints: "#d3aa55", Giants: "#3f72b8", Jets: "#398064", Eagles: "#3d7f7b", Steelers: "#f5b544", "49ers": "#d86b68", Seahawks: "#4b78a5", Buccaneers: "#d15a55", Titans: "#4e88b8", Commanders: "#c59a45" };
const WHITE_INK = new Set(["Cardinals", "Falcons", "Ravens", "Packers", "Texans", "Chiefs", "Giants", "Jets", "Eagles", "Seahawks"]);

const pickNo = (pick) => Number(pick?.draft_pick?.pick_number);

export default function P28DraftReplay({ picks = [] }) {
  const order = useMemo(() => picks.filter((pick) => pick?.player).sort((a, b) => pickNo(a) - pickNo(b)), [picks]);
  const [index, setIndex] = useState(null);
  const [playing, setPlaying] = useState(false);
  const stopRef = useRef(null);
  const open = index != null;
  const finished = open && index >= order.length - 1;

  useEffect(() => {
    if (!open || !playing || finished) return undefined;
    const timer = window.setTimeout(() => setIndex((value) => value + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [open, playing, finished, index]);

  useEffect(() => {
    if (!open) return undefined;
    stopRef.current?.focus();
    const onKey = (event) => { if (event.key === "Escape") setIndex(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const start = () => { setIndex(0); setPlaying(true); };
  const pick = open ? order[index] : null;
  const team = pick?.team?.name || "";
  const player = pick?.player || {};
  const recent = open ? order.slice(Math.max(0, index - 4), index).reverse() : [];

  return <>
    <button type="button" className="p28-replay-open" onClick={start} disabled={!order.length}>Replay Draft</button>
    {open && pick ? createPortal(
      <div className="p28-replay" role="dialog" aria-modal="true" aria-label="Draft replay">
        <header>
          <span>DRAFT REPLAY</span>
          <b>Pick {index + 1} of {order.length}</b>
          <i aria-hidden="true"><em style={{ width: `${((index + 1) / order.length) * 100}%` }} /></i>
        </header>
        <section key={pick.id || index} className="p28-replay-card" style={{ "--pick-team": TEAM_COLORS[team] || "#3d91e8", "--pick-ink": WHITE_INK.has(team) ? "#fff" : "#000" }} aria-live="polite">
          <span>THE PICK IS IN</span>
          <h2>{team} select {player.name}</h2>
          <p>Round {pick.draft_pick?.round ?? "—"} · Pick {pickNo(pick) || "—"} · {player.position || "—"} · {player.school || player.college || "College pending"}</p>
        </section>
        {recent.length ? <ol className="p28-replay-recent" aria-label="Previous picks">{recent.map((item) => <li key={item.id || pickNo(item)}><b>{pickNo(item)}</b> {item.team?.name} · {item.player?.name}</li>)}</ol> : null}
        <footer>
          {finished ? <button type="button" onClick={start}>Replay again</button> : <button type="button" onClick={() => setPlaying((value) => !value)}>{playing ? "Pause" : "Resume"}</button>}
          <button type="button" onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index === 0}>Previous</button>
          <button type="button" onClick={() => setIndex((value) => Math.min(order.length - 1, value + 1))} disabled={finished}>Next</button>
          <button type="button" className="is-stop" ref={stopRef} onClick={() => setIndex(null)}>{finished ? "Close" : "Stop replay"}</button>
        </footer>
      </div>, document.body) : null}
  </>;
}
