import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { lbhtApi, lbhtMemberAuth } from "../auth/lbhtApi.js";
import "../styles/lbht-scouting.css";
import { listApplicationProspects } from "../data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js";
import LBHTGuidedTour, { LBHTTourPrompt } from "../components/tutorial/LBHTGuidedTour.jsx";
import { TUTORIAL_IDS } from "../components/tutorial/tutorialPreferences.js";
import { useTutorial } from "../components/tutorial/useTutorial.js";
import { REPORT_SECTIONS, STUDIO_FILTERS, STUDIO_STATUS, positionTraitGuide, reportCompleteness } from "../components/scouting/scoutingReportGuide.js";

// Maintenance RC: guided onboarding for new contributors. Shown until the contributor has sent a report
// for review (or hides it). It only points at the page; it never changes a report or an account.
const ONBOARDING_SENT = new Set(["SUBMITTED", "PUBLISHED", "REJECTED", "UNPUBLISHED", "ARCHIVED"]);
export function ContributorOnboarding({ profile, reports, onTour, onStart, tourAvailable }) {
  const storageKey = `lbht.scouting.onboarding.hidden.${profile?.contributor?.id ?? "me"}`;
  const [hidden, setHidden] = useState(() => { try { return window.localStorage.getItem(storageKey) === "1"; } catch { return false; } });
  const started = reports.length > 0;
  const sent = reports.some((row) => ONBOARDING_SENT.has(row.status));
  if (hidden || sent) return null;
  const hide = () => { try { window.localStorage.setItem(storageKey, "1"); } catch { /* private mode: hide for this visit only */ } setHidden(true); };
  const hasPhoto = Boolean(profile?.contributor?.avatar_url);
  const steps = [
    { done: true, title: "Your analyst profile is set up", body: `You write as ${profile?.contributor?.display_name || "your analyst name"} for ${profile?.organization?.display_name || "your organization"}. ${hasPhoto ? "Your photo appears on published reports." : "Your photo and your organization's logo are added by LBHT editors: send them to your editor if they're missing."}` },
    { done: false, title: "Learn the report format", body: "A complete report has a summary, strengths, and weaknesses and development areas. Position traits, football IQ, athletic profile, NFL projection and scheme fit make it stronger.", action: tourAvailable ? ["Take the two-minute tour", onTour] : null },
    { done: started, title: "Start your first report", body: "Choose a prospect from the LBHT prospect list, give the report a title and save a draft whenever you like. Drafts are private to you.", action: started ? null : ["Start a report", onStart] },
    { done: sent, title: "Send it for review", body: "When the checklist is complete, submit it. An LBHT editor reads every report; they may return it with a note asking for changes before it's published." },
    { done: false, title: "Publication", body: "Published reports appear on the prospect's Prospect Intelligence page with your name, photo, organization, evaluation date and your grade. Your grade is always shown as your own opinion, never as an LBHT evaluation." },
  ];
  return <section className="lbht-onboarding" aria-labelledby="lbht-onboarding-heading">
    <header><h2 id="lbht-onboarding-heading">Getting started</h2><button type="button" onClick={hide}>Hide</button></header>
    <ol>{steps.map((step) => <li key={step.title} className={step.done ? "is-done" : ""}><span aria-hidden="true">{step.done ? "✓" : ""}</span><div><b>{step.title}{step.done ? <span className="lbht-visually-hidden"> (done)</span> : null}</b><p>{step.body}</p>{step.action ? <button type="button" className="is-primary" onClick={step.action[1]}>{step.action[0]}</button> : null}</div></li>)}</ol>
  </section>;
}

// BETA-06F-E designated scouting contributor workspace; BETA-10 Package D "Contributor Studio".
// All permissions are enforced by the backend (/contributor/scouting/*); this page only reflects
// what the server allows. Contributors never publish, archive or feature: those stay editorial.
const blankReport = {
  application_prospect_ref: "", title: "", report_type: "FULL_REPORT",
  sections: Object.fromEntries(REPORT_SECTIONS.map(({ key }) => [key, ""])),
  grade_value: "", grade_scale: "", observation_date: "", film_context: "",
  references: [""], video_url: "", publication_permission: false, change_summary: "",
};
const EDITABLE = new Set(["DRAFT", "REJECTED"]);
const errorText = (error) => error?.response?.data?.detail || error?.message || "Request failed";
const formatDate = (value) => { const date = value ? new Date(value) : null; return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""; };

// BETA-11: the tour covers the whole contributor workflow (owner amendment, nine topics). It only
// points at the page: it never saves, submits, publishes or changes a report.
const STUDIO_TOUR_STEPS = [
  { id: "welcome", target: "studio-nav", title: "Welcome to the Contributor Studio", body: ["This is where you write scouting reports on LBHT prospects. An LBHT editor reviews every report before it appears in Prospect Intelligence.", "Use Back to the simulator to return to the draft, New report to start a fresh report, and Tutorial to reopen this guide at any time."] },
  { id: "prospect", target: "studio-prospect", title: "1. Find your prospect", body: ["Type at least two letters of a name, position or school, for example “Mensah”, “EDGE” or “Ohio State”, then choose the player from the list.", "Only prospects in the LBHT inventory can be selected. His position decides which trait prompts you get later."] },
  { id: "required", target: "studio-title", title: "2. Required and optional fields", body: ["Each step is marked Required or Optional. Required: the prospect, a title, Summary, Strengths, and Weaknesses and development areas.", "A good title says what you watched, for example “Darian Mensah — 2026 season film review”. Optional sections such as Football IQ, NFL projection and Scheme fit make the report stronger."] },
  { id: "core", target: "studio-field-strengths", title: "3. Summary, strengths and development areas", body: ["Summary: your overall view in a few sentences, for example “Three-down left tackle with a sturdy anchor; needs to tighten his punch timing against speed.”", "Strengths and development areas should be specific and tied to film: “Wins with a late hand swipe on third down”, not “good pass rusher”. Open See an example under any section for a sample."] },
  { id: "position", target: "studio-field-position_traits", title: "4. Position-specific evaluation", body: ["Once a prospect is selected, this section lists the traits that decide success at his position. An offensive tackle gets pass sets, anchor and recovery; an EDGE gets get-off, bend and run defense.", "Address the prompts that your film actually shows. It is fine to say a trait could not be evaluated."] },
  { id: "save", target: "studio-save", title: "5. Save unfinished work", body: ["Save draft keeps your work without sending it to anyone. You can save as soon as a prospect and a title are set, and come back later from Your reports.", "Drafts stay private to you until you submit them."] },
  { id: "submit", target: "studio-submit", title: "6. Submit for review", body: ["When every required item on the checklist is complete and you have given publication permission in step 5, Save and submit sends the report to an LBHT editor.", "While it is awaiting review you can Retract to edit it. Nothing is published until an editor approves it."] },
  { id: "feedback", target: "studio-reports", title: "7. Editorial feedback and resubmission", body: ["If an editor returns your report, it appears under Returned with the editor's note, for example “Add the 2026 Michigan game to your film list.”", "Choose Revise, make the changes, describe them in What changed, then Resubmit. Each revision is kept in your history."] },
  { id: "publication", target: "studio-filters", title: "8. Publication, attribution and withdrawal", body: ["Published reports appear in the prospect's Prospect Intelligence page with your name and organization. Your grade is always shown as your own and never becomes an LBHT grade.", "You can Withdraw your own published report at any time; it leaves public view and its linked evidence becomes unavailable. Use the filters to see each status."] },
  { id: "help", target: "studio-help", title: "Reopen this tour", body: ["Use the Tutorial button whenever you want to see this guide again."] },
];

function SectionField({ section, value, onChange, guide }) {
  const id = `studio-section-${section.key}`;
  return (
    <div className="lbht-studio-field" data-tour={`studio-field-${section.key}`}>
      <div className="lbht-studio-field__head">
        <label htmlFor={id}>{section.label}</label>
        <span className={section.required ? "lbht-studio-badge is-required" : "lbht-studio-badge"}>{section.required ? "Required" : "Optional"}</span>
      </div>
      <p className="lbht-studio-hint" id={`${id}-hint`}>{section.key === "position_traits" && guide ? `${guide.label}: cover the traits that decide success at this position.` : section.hint}</p>
      {section.key === "position_traits" && guide ? <ul className="lbht-studio-prompts">{guide.prompts.map((prompt) => <li key={prompt}>{prompt}</li>)}</ul> : null}
      {section.key === "position_traits" && !guide ? <p className="lbht-studio-hint">Select a prospect to see prompts for his position.</p> : null}
      <textarea id={id} aria-describedby={`${id}-hint`} aria-required={section.required || undefined} rows={section.rows} maxLength={20000} value={value} onChange={(event) => onChange(section.key, event.target.value)} />
      <div className="lbht-studio-field__foot">
        {section.example ? <details><summary>See an example</summary><p>{section.example}</p></details> : <span />}
        <small>{String(value || "").length.toLocaleString()} characters</small>
      </div>
    </div>
  );
}

export default function ContributorScoutingWorkspace() {
  const [profile, setProfile] = useState(null);
  const [reports, setReports] = useState([]);
  const [report, setReport] = useState(blankReport);
  const [editing, setEditing] = useState(null);
  const [editingStatus, setEditingStatus] = useState(null);
  const [notice, setNotice] = useState("Checking contributor access…");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [authorizedRefs, setAuthorizedRefs] = useState(null);
  // BETA-09A: a member who is not yet designated sees their own account ID to give an administrator.
  const [accountId, setAccountId] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { let active = true; Promise.resolve().then(() => lbhtMemberAuth.getSession()).then((session) => { if (active) setAccountId(session?.user?.id || null); }).catch(() => {}); return () => { active = false; }; }, []);

  // BETA-10: first-visit tutorial (signed-in contributors only) with a persistent reopen button.
  const tutorial = useTutorial(TUTORIAL_IDS.CONTRIBUTOR_STUDIO);
  const [tourOpen, setTourOpen] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(false);
  const endTour = (result) => { setTourOpen(false); setPromptDismissed(true); if (result === "completed") tutorial.markCompleted(); else tutorial.markSkipped(); };

  const catalog = useMemo(() => listApplicationProspects(), []);
  // Only prospects the server accepts (the governed LBHT inventory) can be chosen.
  const prospects = useMemo(() => (authorizedRefs ? catalog.filter((row) => authorizedRefs.has(row.applicationProspectRef)) : catalog), [catalog, authorizedRefs]);
  const prospectRow = useCallback((ref) => catalog.find((row) => row.applicationProspectRef === ref) || null, [catalog]);
  const prospectName = useCallback((ref) => prospectRow(ref)?.identity?.displayName || ref, [prospectRow]);
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (query.length < 2) return [];
    return prospects.filter((row) => [row.identity?.displayName, row.identity?.officialPosition, row.identity?.program?.displayName]
      .some((value) => String(value || "").toLowerCase().includes(query))).slice(0, 12);
  }, [prospects, search]);
  const selected = report.application_prospect_ref ? prospectRow(report.application_prospect_ref) : null;
  const guide = positionTraitGuide(selected?.identity?.officialPosition);
  const completeness = reportCompleteness(report);

  const load = useCallback(async () => {
    try {
      const [me, mine] = await Promise.all([lbhtApi.get("/contributor/scouting/me"), lbhtApi.get("/contributor/scouting/reports")]);
      setProfile(me.data);
      setReports(mine.data || []);
      setNotice((current) => (current === "Checking contributor access…" ? "" : current)); // keep action confirmations
    } catch (error) {
      setProfile(null);
      const status = error?.response?.status;
      setNotice(status === 403 ? "This account is not designated as a scouting contributor. Contact an LBHT administrator." : status === 401 ? "Sign in with your LBHT account to submit scouting reports." : errorText(error));
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!profile || authorizedRefs) return;
    lbhtApi.get("/contributor/scouting/prospects").then((response) => setAuthorizedRefs(new Set(response.data || []))).catch(() => {}); // the server still validates every save
  }, [profile, authorizedRefs]);
  useEffect(() => { window.scrollTo(0, 0); }, []); // open at the top when reached from another page

  const setSection = (key, value) => setReport((current) => ({ ...current, sections: { ...current.sections, [key]: value } }));
  const setField = (key, value) => setReport((current) => ({ ...current, [key]: value }));
  const reset = () => { setReport(blankReport); setEditing(null); setEditingStatus(null); setSearch(""); };
  const scrollToEditor = () => window.requestAnimationFrame(() => document.getElementById("lbht-studio-editor")?.scrollIntoView({ block: "start", behavior: "smooth" }));

  const payload = () => ({
    ...report,
    observation_date: report.observation_date ? new Date(report.observation_date).toISOString() : null,
    references: report.references.map((value) => value.trim()).filter(Boolean),
    grade_value: report.grade_value || null,
    grade_scale: report.grade_scale || null,
    video_url: report.video_url || null,
  });

  const save = async (submitAfter) => {
    if (busy) return;
    setBusy(true);
    try {
      const response = editing
        ? await lbhtApi.put(`/contributor/scouting/reports/${editing}`, payload())
        : await lbhtApi.post("/contributor/scouting/reports", payload());
      const id = response?.data?.id ?? editing;
      if (submitAfter && id) await lbhtApi.post(`/contributor/scouting/reports/${id}/submit`, {});
      reset();
      setNotice(submitAfter ? "Report submitted for editorial review." : "Draft saved.");
      await load();
      window.scrollTo(0, 0);
    } catch (error) {
      setNotice(errorText(error));
      if (submitAfter) await load(); // the draft may have been saved even if submission was refused
    } finally { setBusy(false); }
  };

  const transition = async (id, action) => {
    if (action === "withdraw" && !window.confirm("Withdraw this report from Prospect Intelligence? It will no longer be public. An LBHT editor can republish or archive it.")) return;
    try {
      await lbhtApi.post(`/contributor/scouting/reports/${id}/${action}`, {});
      setNotice(action === "submit" ? "Submitted for editorial review." : action === "withdraw" ? "Report withdrawn from public view." : "Returned to draft. You can edit it now.");
      await load();
    } catch (error) { setNotice(errorText(error)); }
  };

  const edit = (row) => {
    setEditing(row.id);
    setEditingStatus(row.status);
    setSearch("");
    setReport({
      ...blankReport, ...row,
      sections: { ...blankReport.sections, ...(row.sections || {}) },
      grade_value: row.grade_value || "", grade_scale: row.grade_scale || "", video_url: row.video_url || "", film_context: row.film_context || "",
      observation_date: row.observation_date ? String(row.observation_date).slice(0, 10) : "",
      references: row.references?.length ? row.references : [""], change_summary: "",
    });
    scrollToEditor();
  };

  if (!profile) {
    const notDesignated = /not designated/i.test(notice);
    return <main className="p34-contributor-admin lbht-studio"><header><span>LBHT SCOUTING</span><h1>Contributor Studio</h1><Link className="lbht-scouting-back" to="/">← Back to the simulator</Link></header><p role="status">{notice}</p>
      {notDesignated && accountId ? <section className="lbht-scouting-account"><h2>Become a scouting contributor</h2><p>Send this LBHT account ID to an LBHT administrator. Once they link it to your analyst profile, reload this page.</p><p><code>{accountId}</code> <button type="button" onClick={() => { navigator.clipboard?.writeText(accountId).then(() => setCopied(true)).catch(() => setCopied(false)); }}>{copied ? "Copied" : "Copy ID"}</button></p><p className="lbht-scouting-muted">Your account ID is not a password and gives no access by itself.</p></section> : null}
    </main>;
  }

  const activeFilter = STUDIO_FILTERS.find(([id]) => id === filter) || STUDIO_FILTERS[0];
  const visible = reports.filter(activeFilter[2]);
  const counts = Object.fromEntries(STUDIO_FILTERS.map(([id, , test]) => [id, reports.filter(test).length]));
  const returnedCount = counts.returned;

  return (
    <main className="p34-contributor-admin lbht-studio">
      <header className="lbht-studio-header" data-tour="studio-header">
        <span>LBHT SCOUTING · {profile.organization?.display_name}</span>
        <h1>Contributor Studio</h1>
        <p>Signed in as {profile.contributor?.display_name}. Reports are reviewed by LBHT editors before they appear in Prospect Intelligence. Your grades are shown as your own and never become LBHT evaluations.</p>
        <div className="lbht-studio-header__actions" data-tour="studio-nav">
          <Link className="lbht-scouting-back" to="/">← Back to the simulator</Link>
          <button type="button" className="lbht-studio-help" data-tour="studio-help" onClick={() => { setPromptDismissed(true); setTourOpen(true); }} disabled={!tutorial.available}>Tutorial</button>
          <button type="button" className="lbht-studio-new" onClick={() => { reset(); scrollToEditor(); }}>New report</button>
        </div>
      </header>
      {notice ? <p role="status" className="lbht-scouting-notice">{notice}</p> : null}
      <ContributorOnboarding profile={profile} reports={reports} onTour={() => { setPromptDismissed(true); setTourOpen(true); }} onStart={() => { reset(); scrollToEditor(); }} tourAvailable={tutorial.available} />
      {returnedCount ? <p className="lbht-studio-alert">{returnedCount === 1 ? "1 report was" : `${returnedCount} reports were`} returned for changes. <button type="button" onClick={() => setFilter("returned")}>Show returned</button></p> : null}

      <section className="lbht-studio-reports" data-tour="studio-reports" aria-labelledby="studio-reports-heading">
        <h2 id="studio-reports-heading">Your reports</h2>
        <div className="lbht-scouting-tabs" role="tablist" aria-label="Filter reports by status" data-tour="studio-filters">
          {STUDIO_FILTERS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={filter === id} className={filter === id ? "is-active" : ""} onClick={() => setFilter(id)}>{label} <b>{counts[id]}</b></button>)}
        </div>
        {reports.length === 0 ? <p className="lbht-scouting-muted">You have not started any reports yet. Choose a prospect below to begin.</p> : null}
        {reports.length > 0 && visible.length === 0 ? <p className="lbht-scouting-muted">No reports in this view.</p> : null}
        <div className="lbht-studio-cards">
          {visible.map((row) => {
            const status = STUDIO_STATUS[row.status] || { label: row.status, tone: "draft", help: "" };
            const prospect = prospectRow(row.application_prospect_ref);
            return (
              <article key={row.id} className={`lbht-studio-card is-${status.tone}`}>
                <div className="lbht-studio-card__body">
                  <b className={`lbht-studio-status is-${status.tone}`}>{status.label}</b>
                  <h3>{row.title}</h3>
                  <p>{prospectName(row.application_prospect_ref)}{prospect ? ` · ${prospect.identity?.officialPosition || ""} · ${prospect.identity?.program?.displayName || ""}` : ""}</p>
                  <p className="lbht-scouting-muted">Revision {row.revision_number}{row.updated_at ? ` · Updated ${formatDate(row.updated_at)}` : ""}</p>
                  <p className="lbht-studio-card__help">{status.help}</p>
                  {row.status === "REJECTED" && row.review_note ? <p className="lbht-scouting-review-note"><b>Editor's note:</b> {row.review_note}</p> : null}
                </div>
                <div className="lbht-scouting-actions">
                  {EDITABLE.has(row.status) ? <button type="button" className="is-primary" onClick={() => edit(row)}>{row.status === "REJECTED" ? "Revise" : "Edit"}</button> : null}
                  {EDITABLE.has(row.status) ? <button type="button" onClick={() => transition(row.id, "submit")}>{row.status === "REJECTED" ? "Resubmit" : "Submit for review"}</button> : null}
                  {row.status === "SUBMITTED" ? <button type="button" onClick={() => transition(row.id, "retract")}>Retract to edit</button> : null}
                  {row.status === "PUBLISHED" ? <button type="button" onClick={() => transition(row.id, "withdraw")}>Withdraw</button> : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <form id="lbht-studio-editor" className="lbht-studio-editor" onSubmit={(event) => { event.preventDefault(); save(false); }}>
        <div className="lbht-studio-editor__title">
          <span>{editing ? (editingStatus === "REJECTED" ? "REVISION" : "EDITING") : "NEW REPORT"}</span>
          <h2>{editing ? `Edit: ${report.title || "report"}` : "New scouting report"}</h2>
          {editing ? <button type="button" onClick={reset}>Cancel editing</button> : null}
        </div>

        <div className="lbht-studio-layout">
          <div className="lbht-studio-main">
            <fieldset className="lbht-studio-step" data-tour="studio-prospect">
              <legend><b>1</b> Prospect <span className="lbht-studio-badge is-required">Required</span></legend>
              {selected || report.application_prospect_ref ? (
                <div className="lbht-studio-selected">
                  <div><strong>{prospectName(report.application_prospect_ref)}</strong><small>{selected ? `${selected.identity?.officialPosition || ""} · ${selected.identity?.program?.displayName || ""}` : ""}</small></div>
                  {editing ? null : <button type="button" onClick={() => { setField("application_prospect_ref", ""); setSearch(""); }}>Change</button>}
                </div>
              ) : (
                <>
                  <label htmlFor="studio-prospect-search">Search the LBHT prospect inventory</label>
                  <input id="studio-prospect-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, position or school (at least 2 letters)" autoComplete="off" />
                  {matches.length ? <div className="p34-prospect-results" role="listbox" aria-label="Matching prospects">{matches.map((row) => <button type="button" role="option" aria-selected="false" key={row.applicationProspectRef} onClick={() => { setField("application_prospect_ref", row.applicationProspectRef); setSearch(""); }}>{row.identity?.displayName}<small>{row.identity?.officialPosition} · {row.identity?.program?.displayName}</small></button>)}</div> : null}
                  {search.trim().length >= 2 && !matches.length ? <p className="lbht-scouting-muted">No prospects match. Only prospects in the LBHT inventory can be selected.</p> : null}
                </>
              )}
            </fieldset>

            <fieldset className="lbht-studio-step" data-tour="studio-title">
              <legend><b>2</b> Report title <span className="lbht-studio-badge is-required">Required</span></legend>
              <label htmlFor="studio-title" className="lbht-studio-visually-hidden">Report title</label>
              <input id="studio-title" required maxLength={220} value={report.title} onChange={(event) => setField("title", event.target.value)} placeholder="For example: Darian Mensah — 2026 season film review" />
            </fieldset>

            <fieldset className="lbht-studio-step" data-tour="studio-sections">
              <legend><b>3</b> Evaluation</legend>
              {REPORT_SECTIONS.map((section) => <SectionField key={section.key} section={section} value={report.sections[section.key] || ""} onChange={setSection} guide={guide} />)}
            </fieldset>

            <fieldset className="lbht-studio-step">
              <legend><b>4</b> Grade and sources <span className="lbht-studio-badge">Optional</span></legend>
              <p className="lbht-studio-hint">Your grade is shown as your own, beside its scale, and is never converted into an LBHT grade.</p>
              <div className="lbht-studio-grid">
                <label>Your grade<input maxLength={40} value={report.grade_value} onChange={(event) => setField("grade_value", event.target.value)} placeholder="e.g. 7.5 or Round 2" /></label>
                <label>Grading scale {report.grade_value ? <span className="lbht-studio-badge is-required">Required with a grade</span> : null}<input maxLength={120} placeholder="e.g. 1-10, or Round 1-7" value={report.grade_scale} onChange={(event) => setField("grade_scale", event.target.value)} /></label>
                <label>Observation date<input type="date" value={report.observation_date} onChange={(event) => setField("observation_date", event.target.value)} /></label>
                <label>Supporting video (YouTube)<input type="url" value={report.video_url} onChange={(event) => setField("video_url", event.target.value)} placeholder="https://www.youtube.com/…" /></label>
              </div>
              <label>Games or film reviewed<textarea rows={2} value={report.film_context} onChange={(event) => setField("film_context", event.target.value)} placeholder="e.g. 2026 vs. Ohio State, Penn State and Michigan (all-22)" /></label>
              <div className="lbht-studio-links">
                <span>Supporting source links</span>
                {report.references.map((value, index) => (
                  <div key={index} className="lbht-studio-link-row">
                    <input type="url" aria-label={`Source link ${index + 1}`} value={value} placeholder="https://" onChange={(event) => setField("references", report.references.map((item, position) => position === index ? event.target.value : item))} />
                    {report.references.length > 1 ? <button type="button" aria-label={`Remove source link ${index + 1}`} onClick={() => setField("references", report.references.filter((_, position) => position !== index))}>Remove</button> : null}
                  </div>
                ))}
                {report.references.length < 10 ? <button type="button" onClick={() => setField("references", [...report.references, ""])}>Add link</button> : null}
              </div>
            </fieldset>

            <fieldset className="lbht-studio-step">
              <legend><b>5</b> Publication</legend>
              <label className="lbht-studio-check"><input type="checkbox" checked={report.publication_permission} onChange={(event) => setField("publication_permission", event.target.checked)} /> <span>I give LBHT permission to publish this report with my name and organization. <span className="lbht-studio-badge is-required">Required to submit</span></span></label>
              <label>What changed {editing ? <span className="lbht-studio-badge">Optional</span> : null}<input maxLength={500} value={report.change_summary} onChange={(event) => setField("change_summary", event.target.value)} placeholder={editingStatus === "REJECTED" ? "Summarize how you addressed the editor's note" : "Short note for your revision history"} /></label>
            </fieldset>
          </div>

          <aside className="lbht-studio-aside" data-tour="studio-checklist" aria-label="Report checklist">
            <h3>Checklist</h3>
            <ul className="lbht-studio-checklist">
              {completeness.items.map((item) => <li key={item.id} className={item.done ? "is-done" : ""}><span aria-hidden="true">{item.done ? "✓" : "○"}</span>{item.label}{item.required ? "" : " (optional)"}<span className="lbht-studio-visually-hidden">{item.done ? " complete" : " not complete"}</span></li>)}
            </ul>
            <button type="submit" data-tour="studio-save" disabled={busy || !completeness.canSaveDraft}>{editing ? "Save changes" : "Save draft"}</button>
            <button type="button" className="is-primary" data-tour="studio-submit" disabled={busy || !completeness.ready} onClick={() => save(true)}>{editingStatus === "REJECTED" ? "Save and resubmit" : "Save and submit for review"}</button>
            {!completeness.ready ? <p className="lbht-scouting-muted">Complete every required item to submit. Drafts can be saved once a prospect and title are set.</p> : <p className="lbht-scouting-muted">Ready for editorial review.</p>}
          </aside>
        </div>
      </form>

      <LBHTTourPrompt open={tutorial.shouldPrompt && !promptDismissed && !tourOpen} title="Welcome to the Contributor Studio" body="Take a short tour: finding a prospect, writing each section, saving, submitting, editor feedback and publication." onStart={() => { setPromptDismissed(true); setTourOpen(true); }} onSkip={() => endTour("skipped")} />
      <LBHTGuidedTour open={tourOpen && tutorial.available} label="Contributor Studio tour" steps={STUDIO_TOUR_STEPS} onFinish={() => endTour("completed")} onClose={() => endTour("skipped")} onSkip={() => endTour("skipped")} />
    </main>
  );
}
