import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { lbhtApi, resolveLBHTMediaUrl } from "../auth/lbhtApi.js";
import { listApplicationProspects } from "../data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js";
import "../styles/lbht-scouting.css";
import LBHTGuidedTour, { LBHTTourPrompt } from "../components/tutorial/LBHTGuidedTour.jsx";
import { TUTORIAL_IDS } from "../components/tutorial/tutorialPreferences.js";
import { useTutorial } from "../components/tutorial/useTutorial.js";
import ScoutingImageField from "../components/scouting/ScoutingImageField.jsx";
import { REPORT_SECTIONS } from "../components/scouting/scoutingReportGuide.js";

// Scouting Administration (P34 + BETA-06F-E; BETA-09A UI integration; maintenance RC layout).
// Every action is authorized server-side (content administrators only); this page only
// reflects what the API allows. Report review and contributor management are separate views.
const blankOrganization = { display_name: "", biography: "", website_url: "", social_links: [] };
const blankContributor = { organization_id: "", display_name: "", biography: "", website_url: "", social_links: [] };
const blankReport = { application_prospect_ref: "", organization_id: "", contributor_id: "", title: "", report_type: "FULL_REPORT", sections: Object.fromEntries(REPORT_SECTIONS.map((section) => [section.key, ""])), grade_value: "", grade_scale: "", observation_date: "", film_context: "", references: [], video_url: "", publication_permission: false, featured: false, change_summary: "" };
const STATUS_LABELS = { DRAFT: "Draft", SUBMITTED: "Awaiting review", REJECTED: "Returned for changes", PUBLISHED: "Published", UNPUBLISHED: "Withdrawn", ARCHIVED: "Archived" };
const TABS = [["review", "Awaiting review", (row) => row.status === "SUBMITTED"], ["published", "Published", (row) => row.status === "PUBLISHED"], ["returned", "Returned", (row) => row.status === "REJECTED"], ["drafts", "Drafts", (row) => row.status === "DRAFT"], ["closed", "Withdrawn and archived", (row) => row.status === "UNPUBLISHED" || row.status === "ARCHIVED"], ["all", "All reports", () => true]];
const VIEWS = [["reports", "Review reports"], ["contributors", "Analysts and organizations"], ["write", "Write a report"]];
const sectionLabel = (key) => REPORT_SECTIONS.find((section) => section.key === key)?.label || key.replaceAll("_", " ");
const formatDate = (value) => { const d = value ? new Date(value) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : null; };
// BETA-11 administrator tutorial, updated for the separate views. Steps whose section is on
// another view point at the view switcher instead. It never changes a report or an account.
const ADMIN_TOUR_STEPS = [
  { id: "views", target: "admin-views", title: "Three views", body: ["Review reports is the editorial queue. Analysts and organizations is where you manage who writes for LBHT. Write a report is for reports an administrator writes for an analyst."] },
  { id: "permissions", target: ["admin-access", "admin-views"], title: "Permissions and member access", body: ["Analysts can only write, submit, retract and withdraw their own reports. Publishing, returning, featuring and archiving are editorial actions for LBHT administrators.", "Find the member by username or email and link them to the analyst they write as. Revoke access when they leave. Only link people LBHT has approved."] },
  { id: "setup", target: ["admin-setup", "admin-views"], title: "Organizations and analysts", body: ["Create the organization first, for example a college scouting service, then add its analysts. Upload the organization's logo and each analyst's photo; they appear on published reports."] },
  { id: "queue", target: ["admin-tabs", "admin-views"], title: "Editorial review", body: ["Submitted reports wait under Awaiting review. Read report opens the whole report in a readable column: are the strengths and development areas specific and supported by film?", "Returned, Published and Withdrawn and archived keep the history of every decision."] },
  { id: "return", target: ["admin-queue", "admin-views"], title: "Revision requests", body: ["Return for changes sends a report back with a required note, for example “Add the games you watched and a projection for his NFL role.”", "The analyst sees your note, revises and resubmits; every revision is recorded."] },
  { id: "publish", target: ["admin-queue", "admin-views"], title: "Publishing", body: ["Publish sends a report to the prospect's Prospect Intelligence page with the analyst's name, photo and organization. It needs the analyst's publication permission and, for reports they wrote, their submission.", "Publishing never creates an LBHT grade; the contributor grade stays theirs."] },
  { id: "feature", target: ["admin-featured", "admin-views"], title: "Featuring", body: ["Tick Featured report while editing a report to list it first among the published reports for that prospect.", "Save revision applies the change; it is recorded like any other revision."] },
  { id: "archive", target: ["admin-queue", "admin-views"], title: "Withdrawal and archival", body: ["Withdraw takes a published report out of public view; it can be published again later. Archive closes a report for good; archived reports are never republished.", "In both cases any evidence linked to the report becomes unavailable."] },
  { id: "help", target: "admin-help", title: "Reopen this tour", body: ["Use the Tutorial button whenever you want to see this guide again."] },
];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const errorText = (error) => error?.response?.data?.detail || error?.message || "Request failed";
const shortId = (value) => (value ? `${String(value).slice(0, 8)}…${String(value).slice(-4)}` : "");

function ReportReader({ row, prospectName }) {
  const sections = REPORT_SECTIONS.map((section) => [section.key, row.sections?.[section.key]]).concat(Object.entries(row.sections || {}).filter(([key]) => !REPORT_SECTIONS.some((section) => section.key === key))).filter(([, value]) => String(value || "").trim());
  return <div className="lbht-scouting-reader">
    <dl className="lbht-scouting-reader__facts">
      <div><dt>Prospect</dt><dd>{prospectName(row.application_prospect_ref)}</dd></div>
      <div><dt>Analyst</dt><dd>{row.contributor?.display_name || "—"}{row.organization?.display_name ? `, ${row.organization.display_name}` : ""}</dd></div>
      <div><dt>Evaluation date</dt><dd>{formatDate(row.observation_date) || "Not given"}</dd></div>
      <div><dt>Contributor grade</dt><dd>{row.grade_value ? `${row.grade_value}${row.grade_scale ? ` (${row.grade_scale})` : ""}` : "None given"}</dd></div>
      <div><dt>Publication permission</dt><dd>{row.publication_permission ? "Granted" : "Not granted"}</dd></div>
    </dl>
    {sections.map(([key, value]) => <section key={key}><h4>{sectionLabel(key)}</h4>{String(value).split(/\n{2,}/).map((text, index) => <p key={index}>{text}</p>)}</section>)}
    {row.film_context ? <section><h4>Film studied</h4><p>{row.film_context}</p></section> : null}
    {row.references?.length ? <section><h4>Supporting references</h4><ul>{row.references.map((url) => <li key={url}>{url}</li>)}</ul></section> : null}
  </div>;
}

function MemberLink({ contributor, link, directory, onSearch, onLink, onRevoke }) {
  const [query, setQuery] = useState(""), [results, setResults] = useState(null), [manual, setManual] = useState(""), [busy, setBusy] = useState(false);
  if (link?.account_user_id) {
    return <div className="lbht-member-link is-linked"><span>Linked member account <code>{shortId(link.account_user_id)}</code></span><button type="button" onClick={() => onRevoke(contributor.id)}>Revoke access</button></div>;
  }
  const search = async (event) => { event.preventDefault(); setBusy(true); try { setResults(await onSearch(query.trim())); } finally { setBusy(false); } };
  return <div className="lbht-member-link">
    {directory !== "unavailable" ? <form onSubmit={search} className="lbht-member-link__search">
      <label>Find the member's LBHT account<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Username, or full email address" minLength={3} required /></label>
      <button type="submit" disabled={busy}>{busy ? "Searching…" : "Search"}</button>
    </form> : <p className="lbht-scouting-muted">Member search is not set up on this server yet. Link by account ID instead: the member finds it in their Contributor Workspace.</p>}
    {Array.isArray(results) ? (results.length ? <ul className="lbht-member-link__results">{results.map((member) => <li key={member.account_user_id}><div><b>{member.username}</b><span>{member.email}</span></div>{member.linked_contributor ? <em>Already linked to {member.linked_contributor.display_name}</em> : <button type="button" className="is-primary" onClick={() => onLink(contributor.id, member.account_user_id)}>Link to {contributor.display_name}</button>}</li>)}</ul> : <p className="lbht-scouting-muted">No member matches that username or email.</p>) : null}
    <details className="lbht-member-link__manual" open={directory === "unavailable"}><summary>Link by account ID</summary><form onSubmit={(event) => { event.preventDefault(); onLink(contributor.id, manual.trim()); }}><input value={manual} onChange={(event) => setManual(event.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" aria-label="Member account ID" /><button type="submit">Link account</button></form></details>
  </div>;
}

export default function ContributorScoutingAdmin({ api = lbhtApi } = {}) {
  const [organizations, setOrganizations] = useState([]), [contributors, setContributors] = useState([]), [designations, setDesignations] = useState(null), [reports, setReports] = useState([]);
  const [organization, setOrganization] = useState(blankOrganization), [contributor, setContributor] = useState(blankContributor), [report, setReport] = useState(blankReport), [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("Checking administrator access…"), [authorized, setAuthorized] = useState(false), [search, setSearch] = useState("");
  const [view, setView] = useState("reports"), [tab, setTab] = useState("review"), [reading, setReading] = useState(null), [returning, setReturning] = useState(null), [returnNote, setReturnNote] = useState(""), [directory, setDirectory] = useState("unknown");
  const tutorial = useTutorial(TUTORIAL_IDS.SCOUTING_ADMIN);
  const [tourOpen, setTourOpen] = useState(false), [promptDismissed, setPromptDismissed] = useState(false);
  const endTour = (result) => { setTourOpen(false); setPromptDismissed(true); if (result === "completed") tutorial.markCompleted(); else tutorial.markSkipped(); };
  const prospects = useMemo(() => listApplicationProspects(), []);
  const prospectName = useCallback((ref) => { const row = prospects.find((item) => item.applicationProspectRef === ref); return row ? `${row.identity?.displayName} · ${row.identity?.officialPosition}` : ref; }, [prospects]);
  const matches = useMemo(() => { const q = search.trim().toLowerCase(); return q.length < 2 ? [] : prospects.filter((row) => [row.identity?.displayName, row.identity?.officialPosition, row.identity?.program?.displayName].some((value) => String(value || "").toLowerCase().includes(q))).slice(0, 12); }, [prospects, search]);

  const load = useCallback(async () => {
    try {
      const [o, c, r] = await Promise.all([api.get("/admin/scouting/organizations"), api.get("/admin/scouting/contributors"), api.get("/admin/scouting/reports")]);
      setOrganizations(o.data || []); setContributors(c.data || []); setReports(r.data || []); setAuthorized(true); setNotice((current) => (current === "Checking administrator access…" ? "" : current)); // keep action confirmations
      try { setDesignations((await api.get("/admin/scouting/contributors/designations")).data || []); }
      catch (error) { setDesignations(error?.response?.status === 404 ? "unavailable" : []); }
    } catch (error) {
      setAuthorized(false);
      const status = error?.response?.status;
      setNotice(status === 401 ? "Sign in with your LBHT account to open Scouting Administration." : status === 403 ? "This account is not an LBHT content administrator." : status === 503 ? "Scouting administration is not configured on this server." : errorText(error));
    }
  }, [api]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { window.scrollTo(0, 0); }, []); // open at the top when reached from another page

  const run = async (work, success) => { try { await work(); if (success) setNotice(success); await load(); } catch (error) { setNotice(errorText(error)); } };
  const createOrganization = (event) => { event.preventDefault(); run(async () => { await api.post("/admin/scouting/organizations", organization); setOrganization(blankOrganization); }, "Organization created. Add its logo below."); };
  const createContributor = (event) => { event.preventDefault(); run(async () => { await api.post("/admin/scouting/contributors", { ...contributor, organization_id: Number(contributor.organization_id) }); setContributor(blankContributor); }, "Analyst created. Add their photo and link their member account below."); };
  const saveReport = (event) => { event.preventDefault(); run(async () => { const payload = { ...report, organization_id: Number(report.organization_id), contributor_id: Number(report.contributor_id), observation_date: report.observation_date ? new Date(report.observation_date).toISOString() : null, references: report.references.filter(Boolean) }; if (editing) await api.put(`/admin/scouting/reports/${editing}`, payload); else await api.post("/admin/scouting/reports", payload); setReport(blankReport); setEditing(null); setSearch(""); setView("reports"); }, editing ? "Revision saved." : "Draft saved. Find it under Drafts."); };
  const transition = (id, action, label) => run(() => api.post(`/admin/scouting/reports/${id}/${action}`, {}), label);
  const returnForChanges = (id) => run(async () => { await api.post(`/admin/scouting/reports/${id}/reject`, { note: returnNote }); setReturning(null); setReturnNote(""); }, "Returned to the analyst for changes.");
  const searchMembers = async (query) => { try { const response = await api.get("/admin/scouting/members/search", { params: { q: query } }); setDirectory("available"); return response.data || []; } catch (error) { if (error?.response?.status === 503) setDirectory("unavailable"); setNotice(errorText(error)); return null; } };
  const linkAccount = (contributorId, value) => { if (!UUID_PATTERN.test(String(value || ""))) { setNotice("That is not a valid LBHT account ID."); return; } run(() => api.post(`/admin/scouting/contributors/${contributorId}/account`, { account_user_id: value }), "Member account linked. They can now open the Contributor Workspace."); };
  const revokeAccount = (contributorId) => run(() => api.delete(`/admin/scouting/contributors/${contributorId}/account`), "Member account access revoked.");
  const uploadImage = (path, label) => async (dataUrl) => { await api.put(path, { data_base64: dataUrl }); setNotice(`${label} saved.`); await load(); };
  const removeImage = (path, label) => async () => { await api.delete(path); setNotice(`${label} removed.`); await load(); };
  const edit = (row) => { setEditing(row.id); setSearch(prospectName(row.application_prospect_ref)); setReport({ ...blankReport, ...row, sections: { ...blankReport.sections, ...(row.sections || {}) }, organization_id: String(row.organization?.id || ""), contributor_id: String(row.contributor?.id || ""), observation_date: row.observation_date ? String(row.observation_date).slice(0, 10) : "", references: row.references || [], change_summary: "" }); setView("write"); window.scrollTo({ top: 0, behavior: "smooth" }); };

  // Publishing a contributor's report requires their submission (enforced by the API);
  // drafts written here by an administrator for an analyst without a linked account can be published directly.
  const linkedContributorIds = new Set(Array.isArray(designations) ? designations.filter((row) => row.account_user_id).map((row) => row.contributor_id) : []);
  const canPublish = (row) => row.status === "SUBMITTED" || row.status === "UNPUBLISHED" || (row.status === "DRAFT" && !linkedContributorIds.has(row.contributor?.id));
  const filtered = reports.filter(TABS.find(([id]) => id === tab)[2]);
  const counts = Object.fromEntries(TABS.map(([id, , test]) => [id, reports.filter(test).length]));

  if (!authorized) {
    return <main className="p34-contributor-admin"><header><span>LBHT ADMINISTRATION</span><h1>Scouting Administration</h1><Link className="lbht-scouting-back" to="/">← Back to the simulator</Link></header><p role="status">{notice}</p></main>;
  }

  return <main className="p34-contributor-admin">
    <header><span>LBHT ADMINISTRATION</span><h1>Scouting Administration</h1><p>Review analysts' scouting reports, manage analysts and their member accounts, and publish to Prospect Intelligence. Publishing a report never creates an LBHT grade.</p><div className="lbht-studio-header__actions"><Link className="lbht-scouting-back" to="/">← Back to the simulator</Link><button type="button" className="lbht-studio-help" data-tour="admin-help" onClick={() => { setPromptDismissed(true); setTourOpen(true); }} disabled={!tutorial.available}>Tutorial</button></div></header>
    <nav className="lbht-admin-views" aria-label="Scouting administration views" data-tour="admin-views">{VIEWS.map(([id, label]) => <button key={id} type="button" aria-current={view === id ? "page" : undefined} className={view === id ? "is-active" : ""} onClick={() => setView(id)}>{label}{id === "reports" && counts.review ? <b>{counts.review}</b> : null}</button>)}</nav>
    {notice ? <p role="status" className="lbht-scouting-notice">{notice}</p> : null}

    {view === "reports" ? <section className="p34-report-list" data-tour="admin-queue">
      <div className="lbht-scouting-tabs" role="tablist" data-tour="admin-tabs">{TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-active" : ""} onClick={() => { setTab(id); setReading(null); }}>{label} <b>{counts[id]}</b></button>)}</div>
      {filtered.length ? null : <p className="lbht-scouting-muted">{tab === "review" ? "No reports are waiting for review." : "No reports here yet."}</p>}
      {filtered.map((row) => <article key={row.id} className={`lbht-scouting-report${reading === row.id ? " is-reading" : ""}`}>
        <header className="lbht-scouting-report__head">
          {row.contributor?.avatar_url ? <img className="lbht-scouting-avatar" src={resolveLBHTMediaUrl(row.contributor.avatar_url)} alt="" /> : null}
          <div>
            <b className={`lbht-scouting-status is-${row.status.toLowerCase()}`}>{STATUS_LABELS[row.status] || row.status} · Revision {row.revision_number}</b>
            <h3>{row.title}</h3>
            <p>{prospectName(row.application_prospect_ref)}</p>
            <p className="lbht-scouting-muted">{row.contributor?.display_name}{row.organization?.display_name ? `, ${row.organization.display_name}` : ""}{formatDate(row.observation_date) ? ` · Evaluated ${formatDate(row.observation_date)}` : ""}</p>
          </div>
        </header>
        <div className="lbht-scouting-actions">
          <button type="button" onClick={() => setReading(reading === row.id ? null : row.id)}>{reading === row.id ? "Close report" : "Read report"}</button>
          {row.status !== "ARCHIVED" ? <button type="button" onClick={() => edit(row)}>Edit</button> : null}
          {row.status === "SUBMITTED" ? <button type="button" onClick={() => { setReturning(row.id); setReturnNote(""); }}>Return for changes</button> : null}
          {canPublish(row) ? <button type="button" className="is-primary" onClick={() => transition(row.id, "publish", "Report published to Prospect Intelligence.")}>Publish</button> : null}
          {row.status === "PUBLISHED" ? <button type="button" onClick={() => transition(row.id, "unpublish", "Report withdrawn from public view.")}>Withdraw</button> : null}
          {row.status !== "ARCHIVED" ? <button type="button" onClick={() => transition(row.id, "archive", "Report archived.")}>Archive</button> : null}
        </div>
        {returning === row.id ? <form className="lbht-scouting-return" onSubmit={(event) => { event.preventDefault(); returnForChanges(row.id); }}>
          <label>Note to the analyst<textarea required maxLength={2000} value={returnNote} onChange={(event) => setReturnNote(event.target.value)} placeholder="What should be revised before publication?" /></label>
          <div><button type="submit" className="is-primary">Send back for changes</button><button type="button" onClick={() => setReturning(null)}>Cancel</button></div>
        </form> : null}
        {reading === row.id ? <ReportReader row={row} prospectName={prospectName} /> : null}
      </article>)}
    </section> : null}

    {view === "contributors" ? <>
      <section className="lbht-scouting-analysts" data-tour="admin-access">
        <h2>Analysts</h2>
        <p className="lbht-scouting-muted">Each analyst writes under their own name and organization. Link the analyst to the LBHT member account they sign in with; only approved people should be linked.</p>
        {designations === "unavailable" ? <p role="status">Member access management needs the updated backend (restart required).</p> : null}
        {contributors.length ? null : <p className="lbht-scouting-muted">No analysts yet. Create an organization and an analyst below.</p>}
        {contributors.map((row) => { const link = Array.isArray(designations) ? designations.find((item) => item.contributor_id === row.id) : null; return <article key={row.id} className="lbht-scouting-analyst">
          <div className="lbht-scouting-analyst__identity"><h3>{row.display_name}</h3><p className="lbht-scouting-muted">{organizations.find((item) => item.id === row.organization_id)?.display_name || "Organization"}{row.status !== "ACTIVE" ? ` · ${row.status.toLowerCase()}` : ""}</p></div>
          <ScoutingImageField label="Analyst photo" shape="avatar" url={row.avatar_url} hint={row.status === "ACTIVE" ? "A clear head-and-shoulders photo. It is cropped to a square." : "This analyst is inactive, so their saved photo is not shown anywhere until they are reactivated."} onUpload={uploadImage(`/admin/scouting/contributors/${row.id}/avatar`, "Analyst photo")} onRemove={removeImage(`/admin/scouting/contributors/${row.id}/avatar`, "Analyst photo")} />
          {Array.isArray(designations) ? <MemberLink contributor={row} link={link} directory={directory} onSearch={searchMembers} onLink={linkAccount} onRevoke={revokeAccount} /> : null}
        </article>; })}
      </section>
      <section className="lbht-scouting-analysts">
        <h2>Organizations</h2>
        {organizations.length ? null : <p className="lbht-scouting-muted">No organizations yet.</p>}
        {organizations.map((row) => <article key={row.id} className="lbht-scouting-analyst">
          <div className="lbht-scouting-analyst__identity"><h3>{row.display_name}</h3><p className="lbht-scouting-muted">{contributors.filter((item) => item.organization_id === row.id).length} analyst(s){row.status !== "ACTIVE" ? ` · ${row.status.toLowerCase()}` : ""}</p></div>
          <ScoutingImageField label="Organization logo" url={row.logo_url} hint="A square or wide logo on a plain background works best." onUpload={uploadImage(`/admin/scouting/organizations/${row.id}/logo`, "Logo")} onRemove={removeImage(`/admin/scouting/organizations/${row.id}/logo`, "Logo")} />
        </article>)}
      </section>
      <div className="p34-admin-grid" data-tour="admin-setup">
        <form onSubmit={createOrganization}><h2>Add an organization</h2><label>Name<input required value={organization.display_name} onChange={(e) => setOrganization({ ...organization, display_name: e.target.value })} /></label><label>About the organization<textarea value={organization.biography} onChange={(e) => setOrganization({ ...organization, biography: e.target.value })} /></label><label>Website<input type="url" value={organization.website_url} onChange={(e) => setOrganization({ ...organization, website_url: e.target.value })} /></label><button>Add organization</button></form>
        <form onSubmit={createContributor}><h2>Add an analyst</h2><label>Organization<select required value={contributor.organization_id} onChange={(e) => setContributor({ ...contributor, organization_id: e.target.value })}><option value="">Select</option>{organizations.map((row) => <option key={row.id} value={row.id}>{row.display_name}</option>)}</select></label><label>Name as it appears on reports<input required value={contributor.display_name} onChange={(e) => setContributor({ ...contributor, display_name: e.target.value })} /></label><label>About the analyst<textarea value={contributor.biography} onChange={(e) => setContributor({ ...contributor, biography: e.target.value })} /></label><button>Add analyst</button></form>
      </div>
    </> : null}

    {view === "write" ? <form className="p34-report-editor" data-tour="admin-editor" onSubmit={saveReport}><h2>{editing ? "Revise report" : "Write a report for an analyst"}</h2><label>Prospect<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, position or school" /></label>{matches.length ? <div className="p34-prospect-results">{matches.map((row) => <button type="button" key={row.applicationProspectRef} onClick={() => { setReport({ ...report, application_prospect_ref: row.applicationProspectRef }); setSearch(`${row.identity.displayName} · ${row.identity.officialPosition} · ${row.identity.program?.displayName || ""}`); }}>{row.identity.displayName}<small>{row.identity.officialPosition} · {row.identity.program?.displayName}</small></button>)}</div> : null}<input type="hidden" required value={report.application_prospect_ref} /><div className="p34-admin-grid"><label>Organization<select required value={report.organization_id} onChange={(e) => setReport({ ...report, organization_id: e.target.value, contributor_id: "" })}><option value="">Select</option>{organizations.map((row) => <option key={row.id} value={row.id}>{row.display_name}</option>)}</select></label><label>Analyst<select required value={report.contributor_id} onChange={(e) => setReport({ ...report, contributor_id: e.target.value })}><option value="">Select</option>{contributors.filter((row) => String(row.organization_id) === String(report.organization_id)).map((row) => <option key={row.id} value={row.id}>{row.display_name}</option>)}</select></label></div><label>Report title<input required value={report.title} onChange={(e) => setReport({ ...report, title: e.target.value })} /></label>{REPORT_SECTIONS.map((section) => <label key={section.key}>{section.label}{section.required ? " (required)" : ""}<textarea rows={section.rows} value={report.sections[section.key] || ""} onChange={(e) => setReport({ ...report, sections: { ...report.sections, [section.key]: e.target.value } })} /></label>)}<div className="p34-admin-grid"><label>Contributor grade (optional)<input value={report.grade_value || ""} onChange={(e) => setReport({ ...report, grade_value: e.target.value })} /></label><label>Grading scale, e.g. “1st round – 7th round”<input value={report.grade_scale || ""} onChange={(e) => setReport({ ...report, grade_scale: e.target.value })} /></label><label>Evaluation date<input type="date" value={report.observation_date || ""} onChange={(e) => setReport({ ...report, observation_date: e.target.value })} /></label><label>YouTube link<input type="url" value={report.video_url || ""} onChange={(e) => setReport({ ...report, video_url: e.target.value })} /></label></div><label>Film studied<textarea value={report.film_context || ""} onChange={(e) => setReport({ ...report, film_context: e.target.value })} placeholder="Games and seasons watched" /></label><label>Supporting references (one HTTPS link per line)<textarea value={(report.references || []).join("\n")} onChange={(e) => setReport({ ...report, references: e.target.value.split(/\r?\n/) })} /></label><label>What changed in this revision<input value={report.change_summary || ""} onChange={(e) => setReport({ ...report, change_summary: e.target.value })} /></label><div><label><input type="checkbox" checked={report.publication_permission} onChange={(e) => setReport({ ...report, publication_permission: e.target.checked })} /> The analyst has given permission to publish</label><label data-tour="admin-featured"><input type="checkbox" checked={report.featured} onChange={(e) => setReport({ ...report, featured: e.target.checked })} /> Featured report</label></div><button>{editing ? "Save revision" : "Save draft"}</button>{editing ? <button type="button" onClick={() => { setEditing(null); setReport(blankReport); setSearch(""); setView("reports"); }}>Cancel</button> : null}</form> : null}
    <LBHTTourPrompt open={tutorial.shouldPrompt && !promptDismissed && !tourOpen} title="Scouting Administration" body="Take a short tour of permissions, editorial review, revision requests, publishing, featuring and archival." onStart={() => { setPromptDismissed(true); setTourOpen(true); }} onSkip={() => endTour("skipped")} />
    <LBHTGuidedTour open={tourOpen && tutorial.available} label="Scouting Administration tour" steps={ADMIN_TOUR_STEPS} onFinish={() => endTour("completed")} onClose={() => endTour("skipped")} onSkip={() => endTour("skipped")} />
  </main>;
}
