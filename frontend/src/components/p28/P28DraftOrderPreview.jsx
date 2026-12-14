import { useEffect, useState } from "react";
import bundledSnapshot from "../../data/footballIntelligence/nfl/draftOrder/CurrentDynamicDraftOrderSnapshot.js";
import { lbhtApi } from "../../auth/lbhtApi.js";
import "../../styles/p28-draft-order.css";

// BETA-13: show the order new drafts actually use. The backend serves the weekly published snapshot
// (or its bundled copy); the bundled module renders immediately and remains the fallback.
const usableSnapshot = (value) => Boolean(value?.freshness?.asOf && Array.isArray(value?.firstRound) && value.firstRound.length === 32 && value.firstRound.every((row) => row?.originalTeam && row?.currentTeam));
export default function P28DraftOrderPreview() {
  const [snapshot, setSnapshot] = useState(bundledSnapshot);
  useEffect(() => {
    let active = true;
    // A refused or failed request (including a synchronous client refusal) keeps the bundled snapshot.
    Promise.resolve().then(() => lbhtApi.get("/draft-order/current")).then((response) => {
      const live = response?.data;
      if (active && usableSnapshot(live) && live.draftYear === bundledSnapshot.draftYear && live.freshness.asOf >= bundledSnapshot.freshness.asOf) setSnapshot({ ...bundledSnapshot, ...live, source: live.source || bundledSnapshot.source });
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  return <section className="p28-order-preview" aria-labelledby="p28-order-title">
    <header><div><span>DYNAMIC DRAFT ORDER</span><h2 id="p28-order-title">Latest 2027 projection</h2><p>{snapshot.freshness.label}{snapshot.freshness.asOf ? ` (games through ${new Date(`${snapshot.freshness.asOf}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric" })})` : ""} · {snapshot.status === "FINAL" ? "final order" : "projected order"} · updates weekly from final scores</p></div><a href={snapshot.source.url} target="_blank" rel="noreferrer">Scores: {snapshot.source.publisher} ↗</a></header>
    <div className="p28-order-strip">{snapshot.firstRound.slice(0,10).map(row=><article key={row.slot}><b>{String(row.slot).padStart(2,"0")}</b><span><strong>{row.currentTeam}</strong><small>{row.currentTeam===row.originalTeam?"Own selection":`via ${row.originalTeam}`}</small></span>{!row.change?<i>—</i>:<i className={row.change>0?"is-up":"is-down"}>{row.change>0?`↑${row.change}`:`↓${Math.abs(row.change)}`}</i>}</article>)}</div>
    <footer><span>Arrows show movement since last week.</span><strong>Saved mock drafts keep the draft order they started with.</strong></footer>
  </section>;
}
