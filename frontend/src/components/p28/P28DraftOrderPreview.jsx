import snapshot from "../../data/footballIntelligence/nfl/draftOrder/CurrentDynamicDraftOrderSnapshot.js";
import "../../styles/p28-draft-order.css";

export default function P28DraftOrderPreview() {
  return <section className="p28-order-preview" aria-labelledby="p28-order-title">
    <header><div><span>DYNAMIC DRAFT ORDER</span><h2 id="p28-order-title">Latest 2027 projection</h2><p>{snapshot.freshness.label} · {snapshot.status.toLowerCase()} · updates weekly from final scores</p></div><a href={snapshot.source.url} target="_blank" rel="noreferrer">Scores: {snapshot.source.publisher} ↗</a></header>
    <div className="p28-order-strip">{snapshot.firstRound.slice(0,10).map(row=><article key={row.slot}><b>{String(row.slot).padStart(2,"0")}</b><span><strong>{row.currentTeam}</strong><small>{row.currentTeam===row.originalTeam?"Own selection":`via ${row.originalTeam}`}</small></span>{!row.change?<i>—</i>:<i className={row.change>0?"is-up":"is-down"}>{row.change>0?`↑${row.change}`:`↓${Math.abs(row.change)}`}</i>}</article>)}</div>
    <footer><span>Arrows show movement since last week.</span><strong>All saved mocks keep their original baseline.</strong></footer>
  </section>;
}
