// BETA-13: one monitoring view for intelligence freshness, research coverage and job health.
// Reads the canonical sources only; nothing here acquires or edits data.
import { getNFLOrganizationalFreshness } from "../../../data/footballIntelligence/nfl/organizationalChanges/NFLOrganizationalChangeLedger.js";
import { currentDynamicDraftOrderSnapshot as draftOrder } from "../../../data/footballIntelligence/nfl/draftOrder/CurrentDynamicDraftOrderSnapshot.js";
import research from "../../../data/footballIntelligence/researchRepository/ProspectResearchCoverageSnapshot.js";

const LABELS = {
  identityEligibility: "Identity and eligibility",
  currentStats: "Current-season statistics",
  careerStats: "Career statistics",
  scouting: "Scouting reports",
  consensus: "Consensus ranking",
  projections: "Projections",
  measurements: "Measurements",
  news: "News",
};
const today = () => new Date().toISOString().slice(0, 10);
const ageDays = (date) => (date ? Math.round((Date.parse(today()) - Date.parse(String(date).slice(0, 10))) / 86400000) : null);
const days = (n) => (n === null || n === undefined ? "age unknown" : `${n} ${n === 1 ? "day" : "days"}`);
const Status = ({ stale }) => <strong className={stale ? "fio-freshness__stale" : "fio-freshness__fresh"}>{stale ? "Needs refresh" : "Current"}</strong>;

export default function IntelligenceFreshness() {
  const org = getNFLOrganizationalFreshness(today());
  const orderAge = ageDays(draftOrder.freshness?.asOf);
  const researchAge = ageDays(research.asOf);
  const monitoringAge = ageDays(research.jobs?.directSourceMonitoring?.lastCheckedAt);
  return (
    <section className="fio-panel fio-freshness" aria-labelledby="fio-freshness-title">
      <header><h2 id="fio-freshness-title">Intelligence Freshness</h2><p>Organizational changes, draft order and prospect research: age, coverage, failures and conflicts.</p></header>
      <div className="fio-freshness__grid">
        <article>
          <h3>Organizational changes</h3>
          <p>Last reconciled {org.lastReconciledAt} ({days(org.ageDays)}) · <Status stale={org.stale} /></p>
          <p>{org.changeCount} verified changes; {org.pendingSchemeReassessments.length} scheme reassessments awaiting evidence.</p>
          <ul>{org.interimAppointments.map((item) => <li key={item}>{item} (interim)</li>)}</ul>
        </article>
        <article>
          <h3>Draft order</h3>
          <p>{draftOrder.freshness?.label} · games through {draftOrder.freshness?.asOf} ({days(orderAge)}) · {draftOrder.status === "FINAL" ? "final" : "projected"} · <Status stale={orderAge === null || orderAge > 8} /></p>
          <p>Snapshot {draftOrder.snapshotId}. Saved and active drafts keep the order they started with.</p>
        </article>
        <article>
          <h3>Research jobs</h3>
          <p>Coverage report {research.asOf} ({days(researchAge)}) · <Status stale={researchAge === null || researchAge > 8} /></p>
          <p>Source monitoring: {research.jobs?.directSourceMonitoring?.sources} sources, {research.jobs?.directSourceMonitoring?.retrievalFailures} failures, last checked {days(monitoringAge)} ago; {research.jobs?.directSourceMonitoring?.materialChangesAwaitingReview?.length || 0} material changes awaiting review.</p>
          <p>Discovery requests: {research.jobs?.discoveryRequestJournal?.entries} recorded, {research.jobs?.discoveryRequestJournal?.failedOrUncommitted} failed or uncommitted.{research.jobs?.orphanTempFiles?.length ? ` ${research.jobs.orphanTempFiles.length} interrupted-write file to review.` : ""}</p>
        </article>
      </div>
      <table className="fio-freshness__table">
        <caption>Prospect research coverage ({research.population?.draftable} draftable prospects; market top 100)</caption>
        <thead><tr><th scope="col">Category</th><th scope="col">Draftable</th><th scope="col">Top 100</th></tr></thead>
        <tbody>{Object.entries(LABELS).map(([key, label]) => (
          <tr key={key}><th scope="row" title={research.definitions?.[key]}>{label}</th><td>{research.coverage?.draftable?.[key]?.percent ?? "—"}% ({research.coverage?.draftable?.[key]?.covered}/{research.coverage?.draftable?.[key]?.of})</td><td>{research.coverage?.top100?.[key]?.percent ?? "—"}%</td></tr>
        ))}</tbody>
      </table>
      <p>Stale: {research.staleRecords?.statsOnlyFromPriorSeason} prospects have statistics only from a prior season. Conflicts: {research.conflicts?.prospectsWithScoutingConflicts} prospects with differing scouting views; {research.conflicts?.consensusWideRanges} with a consensus range of 50+ places; {research.conflicts?.consensusSingleSource} ranked by a single source. Unavailable values are shown as unavailable, never as zero.</p>
      <h3>Research priorities</h3>
      <ol className="fio-freshness__priorities">{(research.researchPriorities || []).map((row) => <li key={row.name}>{row.name}, {row.position}, {row.school} (market {row.rank}): missing {row.missing.map((key) => LABELS[key]?.toLowerCase() || key).join(", ")}</li>)}</ol>
    </section>
  );
}
