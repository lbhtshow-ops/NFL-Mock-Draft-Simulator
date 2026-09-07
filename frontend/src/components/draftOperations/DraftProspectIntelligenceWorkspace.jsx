import { useEffect, useMemo, useRef, useState } from "react";

const TABS = [
  ["overview", "Overview"],
  ["traits", "Traits"],
  ["scouting", "Scouting"],
  ["athletic", "Athletic"],
  ["football", "Football IQ"],
  ["scheme", "Scheme Fit"],
];

function asArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value].filter(Boolean);
}
function firstDefined(...values) { return values.find((value) => value !== null && value !== undefined && value !== ""); }
function numberValue(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function displayScore(value) {
  const n = numberValue(value);
  return n === null ? "--" : Number.isInteger(n) ? n : n.toFixed(1);
}
function normalizePercent(value) {
  const n = numberValue(value);
  if (n === null) return 0;
  return Math.max(0, Math.min(100, n <= 1 ? n * 100 : n));
}
function labelize(value) {
  return String(value || "").replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\b\w/g, (m) => m.toUpperCase());
}

function Metric({ label, value, accent = false }) {
  return <div className={`dpi-metric${accent ? " is-accent" : ""}`}><span>{label}</span><strong>{value ?? "--"}</strong></div>;
}
function SectionTitle({ eyebrow, title, note }) {
  return <div className="dpi-section-title"><div><span>{eyebrow}</span><h3>{title}</h3></div>{note ? <p>{note}</p> : null}</div>;
}
function Empty({ children }) { return <div className="dpi-empty">{children}</div>; }
function Bullets({ items, empty = "Intelligence coverage pending." }) {
  const values = asArray(items).filter((item) => typeof item === "string" || typeof item === "number").slice(0, 6);
  return values.length ? <ul className="dpi-bullets">{values.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <Empty>{empty}</Empty>;
}
function KeyValues({ rows }) {
  const usable = rows.filter(([, value]) => value !== null && value !== undefined && value !== "");
  return usable.length ? <dl className="dpi-kv">{usable.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{String(value)}</dd></div>)}</dl> : <Empty>Canonical data for this section is not available yet.</Empty>;
}
function TraitRows({ values }) {
  const rows = Object.entries(values || {}).filter(([, value]) => numberValue(value) !== null).slice(0, 12);
  if (!rows.length) return <Empty>Position-model trait grades are pending for this prospect.</Empty>;
  return <div className="dpi-traits">{rows.map(([key, value]) => {
    const score = normalizePercent(value);
    return <div className="dpi-trait" key={key}><div className="dpi-trait-line"><span>{labelize(key)}</span><strong>{displayScore(value)}</strong></div><span className="dpi-trait-track"><i style={{ width: `${score}%` }} /></span></div>;
  })}</div>;
}
function Chips({ items, empty }) {
  const values = asArray(items).filter(Boolean).slice(0, 10);
  return values.length ? <div className="dpi-chip-list">{values.map((item, index) => <span className="dpi-chip" key={`${item}-${index}`}>{String(item)}</span>)}</div> : <Empty>{empty}</Empty>;
}

export default function DraftProspectIntelligenceWorkspace({ player, intelligence, decisionContext, onClose }) {
  const [activeTab, setActiveTab] = useState("overview");
  const shellRef = useRef(null);
  const stickyRef = useRef(null);

  useEffect(() => {
    const shell = shellRef.current;
    const sticky = stickyRef.current;
    if (!shell || !sticky) return undefined;

    const handleStickyWheel = (event) => {
      if (!event.deltaY) return;
      const maxScrollTop = Math.max(0, shell.scrollHeight - shell.clientHeight);
      if (maxScrollTop <= 0) return;

      const nextScrollTop = Math.max(0, Math.min(maxScrollTop, shell.scrollTop + event.deltaY));
      if (nextScrollTop === shell.scrollTop) return;

      event.preventDefault();
      event.stopPropagation();
      shell.scrollTop = nextScrollTop;
    };

    sticky.addEventListener("wheel", handleStickyWheel, { passive: false });
    return () => sticky.removeEventListener("wheel", handleStickyWheel);
  }, []);

  const model = useMemo(() => {
    const sports = intelligence || {};
    const bio = sports?.profile?.bio || {};
    const evaluationSummary = sports?.intelligence?.evaluation || sports?.evaluation || {};
    const evaluationRoot = evaluationSummary?.value?.data || evaluationSummary?.data || {};
    const evaluation = evaluationRoot?.evaluation || evaluationRoot || {};
    const development = sports?.developmentProjection || {};
    const status = sports?.sportsIntelligence || {};
    const canonical = sports?.canonicalProspectModelResult || {};
    const displayPlayer = {
      ...(player || {}),
      name: firstDefined(bio.playerName, bio.name, development?.subject?.name, player?.name, "Selected prospect"),
      position: firstDefined(bio.position, development?.subject?.position, player?.position, "--"),
      school: firstDefined(bio.school, development?.subject?.school, player?.school, player?.college, "School pending"),
    };
    const unavailable = status.canonicalProspectConnected && !status.canonicalProspectAvailable;
    const grade = firstDefined(numberValue(canonical.overallGrade), numberValue(evaluation.overallGrade), "--");
    const tier = firstDefined(evaluation.tier, unavailable ? "Model N/A" : "Pending");
    const projection = firstDefined(evaluation.draftProjection, evaluation.projection, unavailable ? "Model N/A" : "Pending");
    const confidenceRaw = numberValue(evaluationSummary.confidence);
    const confidence = confidenceRaw === null ? (unavailable ? "0%" : "Pending") : `${Math.round(normalizePercent(confidenceRaw))}%`;

    return {
      sports, status, displayPlayer, evaluation, evaluationSummary, grade, tier, projection, confidence,
      readiness: status.canonicalProspectConnected ? (status.canonicalProspectAvailable ? status.canonicalProspectReadiness || "Connected" : "Model pending") : (status.footballIntelligenceAvailable ? "FIE connected" : "Coverage pending"),
      traits: sports?.intelligence?.traits?.value?.data || sports?.traits?.value?.data || sports?.traits || evaluation?.traits || {},
      scouting: sports?.intelligence?.scouting?.value?.data || sports?.scouting?.value?.data || sports?.scouting || evaluation?.scouting || {},
      athletic: sports?.intelligence?.athletic?.value?.data || sports?.athletic?.value?.data || sports?.athletic || evaluation?.athletic || {},
      football: sports?.intelligence?.football?.value?.data || sports?.football?.value?.data || sports?.football || evaluation?.footballIQ || evaluation?.football || {},
      scheme: sports?.intelligence?.schemeFit?.value?.data || sports?.schemeFit?.value?.data || sports?.schemeFit || evaluation?.schemeFit || {},
    };
  }, [player, intelligence]);

  const recommendation = decisionContext?.recommendation || null;
  const teamFit = displayScore(recommendation?.components?.teamFitScore);
  const strengths = firstDefined(model.scouting?.strengths, model.evaluation?.strengths, model.scheme?.strengths);
  const concerns = firstDefined(model.scouting?.weaknesses, model.scouting?.concerns, model.evaluation?.weaknesses, model.scheme?.concerns);
  const development = firstDefined(model.scouting?.developmentAreas, model.scouting?.development, model.evaluation?.developmentAreas);
  const overviewSummary = firstDefined(model.evaluation?.summary, model.evaluation?.scoutingSummary, model.scouting?.summary, model.sports?.developmentProjection?.summary);

  const overview = <div className="dpi-view dpi-view--overview">
    <section className="dpi-decision-panel dpi-overview-hero">
      <div className="dpi-decision-primary">
        <span className="dpi-kicker">Draft Decision</span>
        <div className="dpi-decision-score"><strong>{displayScore(recommendation?.decisionScore)}</strong><span>{decisionContext?.topNeed || model.displayPlayer.position}</span></div>
        <p>{recommendation?.summary || recommendation?.headline || "Prospect decision support will become more specific as canonical evidence coverage expands."}</p>
      </div>
      <div className="dpi-decision-context">
        <span>{decisionContext?.teamName || "Team"}</span>
        <strong>{decisionContext?.pickNumber ? `Pick ${decisionContext.pickNumber}` : "Current Pick"}</strong>
        <small>{decisionContext?.round ? `Round ${decisionContext.round}` : model.tier}</small>
      </div>
    </section>

    <section className="dpi-section dpi-section--decision-support">
      <SectionTitle eyebrow="Decision Support" title="Why this prospect?" />
      <Bullets items={recommendation?.reasons} empty="MDS decision explanation is not available for this prospect yet." />
    </section>

    <section className="dpi-section dpi-section--scouting-summary">
      <SectionTitle eyebrow="Scouting File" title="Executive Scouting Summary" />
      {overviewSummary ? <p className="dpi-body dpi-body--lead">{overviewSummary}</p> : <Empty>Executive scouting summary will appear as prospect evidence coverage expands.</Empty>}
    </section>

    <div className="dpi-split-sections">
      <section className="dpi-section">
        <SectionTitle eyebrow="What Translates" title="Strengths" />
        <Bullets items={strengths} empty="Scouting strengths pending." />
      </section>
      <section className="dpi-section">
        <SectionTitle eyebrow="Risk / Development" title="Concerns" />
        <Bullets items={[...asArray(concerns), ...asArray(development)]} empty="Development and risk notes pending." />
      </section>
    </div>

    <section className="dpi-section">
      <SectionTitle eyebrow="Team Application" title="Fit Context" />
      <KeyValues rows={[["Top need", decisionContext?.topNeed], ["Offense", decisionContext?.offense], ["Defense", decisionContext?.defense], ["FIE coverage", decisionContext?.canonicalState]]} />
    </section>
  </div>;

  const traitValues = model.traits?.scores || model.traits?.traitScores || model.traits;
  const traits = <div className="dpi-view"><section className="dpi-section"><SectionTitle eyebrow="Position Model" title="Trait Board" note="Position-specific grades and translation." /><TraitRows values={traitValues} /></section><section className="dpi-section"><SectionTitle eyebrow="Coverage" title="Model Status" /><KeyValues rows={[["Readiness", model.readiness], ["Position", model.displayPlayer.position], ["Confidence", model.confidence]]} /></section></div>;

  const scouting = <div className="dpi-view"><section className="dpi-section"><SectionTitle eyebrow="Film + Evidence" title="Scouting Report" />{model.scouting?.summary ? <p className="dpi-body dpi-body--lead">{model.scouting.summary}</p> : <Empty>Scouting evidence synthesis pending.</Empty>}</section><div className="dpi-split-sections"><section className="dpi-section"><SectionTitle eyebrow="Strengths" title="Winning Traits" /><Bullets items={strengths} /></section><section className="dpi-section"><SectionTitle eyebrow="Concerns" title="Risk Factors" /><Bullets items={concerns} /></section></div><section className="dpi-section"><SectionTitle eyebrow="Development" title="Development Plan" /><Bullets items={development} /></section></div>;

  const athleticScores = model.athletic?.scores || model.athletic?.athleticScores || {};
  const measurements = model.athletic?.testing || model.athletic?.measurements || {};
  const athletic = <div className="dpi-view"><section className="dpi-section"><SectionTitle eyebrow="Athletic Model" title="Athletic Profile" /><TraitRows values={athleticScores} /></section><section className="dpi-section"><SectionTitle eyebrow="Verified Data" title="Measurements & Testing" /><KeyValues rows={Object.entries(measurements).slice(0, 12).map(([k, v]) => [labelize(k), v])} /></section><section className="dpi-section"><SectionTitle eyebrow="Projection" title="Athletic Translation" />{model.athletic?.notes || model.athletic?.summary ? <p className="dpi-body">{model.athletic.notes || model.athletic.summary}</p> : <Empty>Verified athletic projection notes pending.</Empty>}</section></div>;

  const footballScores = { ...(model.football?.scores || {}), ...(model.football?.mentalProcessing || {}) };
  const football = <div className="dpi-view"><section className="dpi-section"><SectionTitle eyebrow="Processing" title="Football IQ Profile" /><TraitRows values={footballScores} /></section><section className="dpi-section"><SectionTitle eyebrow="Character" title="Football Character" /><TraitRows values={model.football?.footballCharacter || {}} /></section><section className="dpi-section"><SectionTitle eyebrow="Evidence" title="Intelligence Notes" />{model.football?.notes || model.football?.summary ? <p className="dpi-body">{model.football.notes || model.football.summary}</p> : <Empty>Recognition, instincts, processing and decision-making evidence pending.</Empty>}</section></div>;

  const roleFits = firstDefined(model.scheme?.roleFits, [...asArray(model.scheme?.offensiveSchemes), ...asArray(model.scheme?.defensiveSchemes)]);
  const scheme = <div className="dpi-view"><section className="dpi-section"><SectionTitle eyebrow="Deployment" title="Role & Scheme Fits" /><Chips items={roleFits} empty="Scheme-role coverage pending." /></section><div className="dpi-split-sections"><section className="dpi-section"><SectionTitle eyebrow="Translation" title="Fit Strengths" /><Bullets items={model.scheme?.strengths} /></section><section className="dpi-section"><SectionTitle eyebrow="Limitations" title="Fit Concerns" /><Bullets items={model.scheme?.concerns} /></section></div><section className="dpi-section"><SectionTitle eyebrow="Team Application" title="Scheme Notes" />{model.scheme?.notes || model.scheme?.summary ? <p className="dpi-body">{model.scheme.notes || model.scheme.summary}</p> : <Empty>Team-specific role and scheme evidence pending.</Empty>}</section></div>;

  const views = { overview, traits, scouting, athletic, football, scheme };

  return <div ref={shellRef} className="dpi-shell dpi-shell--single-scroll dpi-dossier">
    <div ref={stickyRef} className="dpi-sticky-stack">
      <header className="dpi-command dpi-dossier-command">
        <div className="dpi-command-top">
          <span className="dpi-kicker">Football Intelligence</span>
          <button type="button" className="dpi-close" onClick={onClose} aria-label="Close Prospect Intelligence and return to War Room" title="Return to War Room">×</button>
        </div>
        <div className="dpi-dossier-identity">
          <span className="dpi-position">{model.displayPlayer.position}</span>
          <div className="dpi-dossier-nameblock"><h2 className="dpi-player-name">{model.displayPlayer.name}</h2><p className="dpi-player-meta">{model.displayPlayer.school} <span>•</span> {model.readiness}</p></div>
          <span className="dpi-identity-spacer" aria-hidden="true" />
        </div>
        <div className="dpi-dossier-summary">
          <Metric label="LBHT Grade" value={model.grade} accent />
          <Metric label="Team Fit" value={teamFit} />
          <Metric label="Confidence" value={model.confidence} />
          <div className="dpi-projection-line"><span>Projection</span><strong>{model.projection}</strong>{model.tier && model.tier !== model.projection ? <small>Tier: {model.tier}</small> : null}</div>
        </div>
      </header>
      <nav className="dpi-tabs dpi-dossier-tabs" aria-label="Prospect intelligence categories">{TABS.map(([id, label]) => <button type="button" key={id} className={`dpi-tab${activeTab === id ? " is-active" : ""}`} onClick={() => setActiveTab(id)}>{label}</button>)}</nav>
    </div>
    <main className="dpi-content dpi-dossier-content">{views[activeTab] || overview}</main>
  </div>;
}
