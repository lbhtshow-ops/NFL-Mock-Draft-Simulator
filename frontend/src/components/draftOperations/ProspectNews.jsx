import { useEffect, useState } from "react";
import { lbhtApi } from "../../auth/lbhtApi.js";
import { LIVE_WIRE_REFRESH_MS, normalizeLiveWireFeed } from "../../data/sportsIntelligence/draft/LiveWireFeedAdapter.js";

// BETA-13 Package C: recent public reporting linked to this prospect by the backend (full name AND school
// both in the story). Read-only; nothing here changes evaluations. Shows nothing when no story is linked.
const NEWS_TYPE_LABELS = Object.freeze({
  INJURY: "Injury", TRANSFER: "Transfer", DECLARATION: "Declaration", ELIGIBILITY: "Eligibility",
  ATHLETIC_TESTING: "Testing", PERFORMANCE: "Performance", SCOUTING_OR_GENERAL: "Report",
});
let shared = { at: 0, promise: null };
function loadLinkedFeed() {
  const now = Date.now();
  if (!shared.promise || now - shared.at > LIVE_WIRE_REFRESH_MS) {
    shared = { at: now, promise: lbhtApi.get("/live-wire").then(response => normalizeLiveWireFeed(response.data)).catch(() => { shared.at = 0; return []; }) };
  }
  return shared.promise;
}
export function newsForProspect(items, applicationProspectRef) {
  if (!applicationProspectRef) return [];
  return (Array.isArray(items) ? items : []).flatMap(item => {
    const link = (item.prospects || []).find(entry => entry.applicationProspectRef === applicationProspectRef);
    return link ? [{ ...item, newsType: link.newsType }] : [];
  }).slice(0, 6);
}
const formatDate = (value) => { const d = new Date(value); return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); };

export default function ProspectNews({ applicationProspectRef }) {
  const [stories, setStories] = useState([]);
  useEffect(() => {
    let live = true; setStories([]);
    if (applicationProspectRef) loadLinkedFeed().then(items => { if (live) setStories(newsForProspect(items, applicationProspectRef)); });
    return () => { live = false; };
  }, [applicationProspectRef]);
  if (!stories.length) return null;
  return <section className="p34-contributor-reports p34-prospect-news" aria-label="Recent prospect news">
    <header><span>Prospect news</span><h3>Recent reporting</h3><p>Public stories that name this prospect and the prospect's school. Reporting is attributed to its publisher and does not change LBHT evaluations.</p></header>
    {stories.map(story => <article key={story.canonicalStoryId || story.id}>
      <div className="p34-contributor-brand"><div><b>{story.attribution || story.publisher}</b><span className="p34-contributor-date">{[NEWS_TYPE_LABELS[story.newsType] || "Report", formatDate(story.publishedAt)].filter(Boolean).join(" · ")}</span></div></div>
      <h4><a href={story.href} target="_blank" rel="noopener noreferrer">{story.headline}</a></h4>
      {story.detail ? <p>{story.detail}</p> : null}
    </article>)}
  </section>;
}
