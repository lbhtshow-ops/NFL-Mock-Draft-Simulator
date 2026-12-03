import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { lbhtApi } from "../auth/lbhtApi.js";
import { listApplicationProspects } from "../data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js";
import "../styles/lbht-scouting.css";
import LBHTGuidedTour, { LBHTTourPrompt } from "../components/tutorial/LBHTGuidedTour.jsx";
import { TUTORIAL_IDS } from "../components/tutorial/tutorialPreferences.js";
import { useTutorial } from "../components/tutorial/useTutorial.js";

// Scouting Administration (P34 + BETA-06F-E; BETA-09A UI integration).
// Every action is authorized server-side (content administrators only); this page only
// reflects what the API allows.
const blankOrganization = { display_name: "", biography: "", logo_url: "", website_url: "", social_links: [] };
const blankContributor = { organization_id: "", display_name: "", biography: "", avatar_url: "", website_url: "", social_links: [] };
const blankReport = { application_prospect_ref: "", organization_id: "", contributor_id: "", title: "", report_type: "FULL_REPORT", sections: { overview: "", strengths: "", development_areas: "", athletic_observations: "", football_iq: "", position_traits: "", projected_role: "", scheme_compatibility: "" }, grade_value: "", grade_scale: "", observation_date: "", film_context: "", references: [], video_url: "", publication_permission: false, featured: false, change_summary: "" };
const STATUS_LABELS = { DRAFT: "Draft", SUBMITTED: "Awaiting review", REJECTED: "Returned for changes", PUBLISHED: "Published", UNPUBLISHED: "Withdrawn", ARCHIVED: "Archived" };
const TABS = [["review", "Awaiting review", (row) => row.status === "SUBMITTED"], ["published", "Published", (row) => row.status === "PUBLISHED"], ["returned", "Returned", (row) => row.status === "REJECTED"], ["closed", "Withdrawn / archived", (row) => row.status === "UNPUBLISHED" || row.status === "ARCHIVED"], ["all", "All reports", () => true]];
// BETA-10: administrator tutorial. Kept separate from the Contributor Studio tour.
// BETA-11: administrator tutorial (permissions, review, revision requests, publishing, featuring,
// archival). It only points at the page; it never changes a report or an account.
const ADMIN_TOUR_STEPS = [
  { id: "permissions", target: "admin-access", title: "Permissions and member access", body: ["Contributors can only write, submit, retract and withdraw their own reports. Publishing, returning, featuring and archiving are editorial actions for LBHT administrators.", "Link an analyst to the LBHT member account that writes their reports, or Revoke access when they leave. Only designate people LBHT has approved."] },
  { id: "setup", target: "admin-setup", title: "Organizations and analysts", body: ["Create the organization first, for example a college scouting service, then add its analysts. Reports are always attributed to an analyst and organization."] },
  { id: "queue", target: "admin-tabs", title: "Editorial review", body: ["Submitted reports wait under Awaiting review. Use Read report to review the whole report: are the strengths and development areas specific and supported by film?", "Returned, Published and Withdrawn / archived keep the history of every decision."] },
  { id: "return", target: "admin-queue", title: "Revision requests", body: ["Return for changes sends a report back with a required note, for example “Add the games you watched and a projection for his NFL role.”", "The contributor sees your note, revises and resubmits; every revision is recorded."] },
  { id: "publish", target: "admin-queue", title: "Publishing", body: ["Publish sends a report to the prospect's Prospect Intelligence page with the contributor's name and organization. It needs the contributor's publication permission and, for contributor-written reports, their submission.", "Publishing never creates an LBHT grade; the contributor's grade stays theirs."] },
  { id: "feature", target: "admin-featured", title: "Featuring", body: ["Tick Featured report while editing a report to list it first among the published reports for that prospect, for example the most complete film study of a top-10 prospect.", "Save revision applies the change; it is recorded like any other revision."] },
  { id: "archive", target: "admin-queue", title: "Withdrawal and archival", body: ["Withdraw takes a published report out of public view; it can be published again later. Archive closes a report for good; archived reports are never republished.", "In both cases any evidence linked to the report becomes unavailable."] },
  { id: "editor", target: "admin-editor", title: "Editorial reports", body: ["Administrators can write or revise a report for an analyst. Revisions are recorded with your account."] },
  { id: "help", target: "admin-help", title: "Reopen this tour", body: ["Use the Tutorial button whenever you want to see this guide again."] },
];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const errorText = (error) => error?.response?.data?.detail || error?.message || "Request failed";
const shortId = (value) => (value ? `${String(value).slice(0, 8)}…${String(value).slice(-4)}` : "");

function ReportPreview({ row, prospectName }) {
  const sections = Object.entries(row.sections || {}).filter(([, value]) => String(value || "").trim());
  return <div className="lbht-scouting-preview">
    <p><b>Prospect:</b> {prospectName(row.application_prospect_ref)}</p>
    {row.grade_value ? <p><b>Contributor grade:</b> {row.grade_value} · {row.grade_scale}</p> : null}
    {sections.map(([key, value]) => <section key={key}><h4>{key.replaceAll("_", " ")}</h4><p>{value}</p></section>)}
    {row.film_context ? <section><h4>Film study context</h4><p>{row.film_context}</p></section> : null}
    {row.references?.length ? <section><h4>References</h4><ul>{row.references.map((url) => <li key={url}>{url}</li>)}</ul></section> : null}
    <p className="lbht-scouting-muted">Publication permission: {row.publication_permission ? "granted" : "not granted"}</p>
  </div>;
}

export default function ContributorScoutingAdmin() {
  const [organizations, setOrganizations] = useState([]), [contributors, setContributors] = useState([]), [designations, setDesignations] = useState(null), [reports, setReports] = useState([]);
  const [organization, setOrganization] = useState(blankOrganization), [contributor, setContributor] = useState(blankContributor), [report, setReport] = useState(blankReport), [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("Checking administrator access…"), [authorized, setAuthorized] = useState(false), [search, setSearch] = useState("");
  const [tab, setTab] = useState("review"), [preview, setPreview] = useState(null), [returning, setReturning] = useState(null), [returnNote, setReturnNote] = useState(""), [linkDrafts, setLinkDrafts] = useState({});
  const tutorial = useTutorial(TUTORIAL_IDS.SCOUTING_ADMIN);
  const [tourOpen, setTourOpen] = useState(false), [promptDismissed, setPromptDismissed] = useState(false);
  const endTour = (result) => { setTourOpen(false); setPromptDismissed(true); if (result === "completed") tutorial.markCompleted(); else tutorial.markSkipped(); };
  const prospects = useMemo(() => listApplicationProspects(), []);
  const prospectName = useCallback((ref) => { const row = prospects.find((item) => item.applicationProspectRef === ref); return row ? `${row.identity?.displayName} · ${row.identity?.officialPosition}` : ref; }, [prospects]);
  const matches = useMemo(() => { const q = search.trim().toLowerCase(); return q.length < 2 ? [] : prospects.filter((row) => [row.identity?.displayName, row.identity?.officialPosition, row.identity?.program?.displayName].some((value) => String(value || "").toLowerCase().includes(q))).slice(0, 12); }, [prospects, search]);

  const load = useCallback(async () => {
    try {
      const [o, c, r] = await Promise.all([lbhtApi.get("/admin/scouting/organizations"), lbhtApi.get("/admin/scouting/contributors"), lbhtApi.get("/admin/scouting/reports")]);
      setOrganizations(o.data || []); setContributors(c.data || []); setReports(r.data || []); setAuthorized(true); setNotice((current) => (current === "Checking administrator access…" ? "" : current)); // keep action confirmations
      try { setDesignations((await lbhtApi.get("/admin/scouting/contributors/designations")).data || []); }
      catch (error) { setDesignations(error?.response?.status === 404 ? "unavailable" : []); }
    } catch (error) {
      setAuthorized(false);
      const status = error?.response?.status;
      setNotice(status === 401 ? "Sign in with your LBHT account to open Scouting Administration." : status === 403 ? "This account is not an LBHT content administrator." : status === 503 ? "Scouting administration is not configured on this server." : errorText(error));
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { window.scrollTo(0, 0); }, []); // open at the top when reached from another page

  const run = async (work, success) => { try { await work(); if (success) setNotice(success); await load(); } catch (error) { setNotice(errorText(error)); } };
  const createOrganization = (event) => { event.preventDefault(); run(async () => { await lbhtApi.post("/admin/scouting/organizations", organization); setOrganization(blankOrganization); }, "Organization created."); };
  const createContributor = (event) => { event.preventDefault(); run(async () => { await lbhtApi.post("/admin/scouting/contributors", { ...contributor, organization_id: Number(contributor.organization_id) }); setContributor(blankContributor); }, "Analyst created."); };
  const saveReport = (event) => { event.preventDefault(); run(async () => { const payload = { ...report, organization_id: Number(report.organization_id), contributor_id: Number(report.contributor_id), observation_date: report.observation_date ? new Date(report.observation_date).toISOString() : null, references: report.references.filter(Boolean) }; if (editing) await lbhtApi.put(`/admin/scouting/reports/${editing}`, payload); else await lbhtApi.post("/admin/scouting/reports", payload); setReport(blankReport); setEditing(null); setSearch(""); }, editing ? "Revision saved." : "Draft saved."); };
  const transition = (id, action, label) => run(() => lbhtApi.post(`/admin/scouting/reports/${id}/${action}`, {}), label);
  const returnForChanges = (id) => run(async () => { await lbhtApi.post(`/admin/scouting/reports/${id}/reject`, { note: returnNote }); setReturning(null); setReturnNote(""); }, "Returned to the contributor for changes.");
  const linkAccount = (contributorId) => { const value = String(linkDrafts[contributorId] || "").trim(); if (!UUID_PATTERN.test(value)) { setNotice("Enter the member's LBHT account ID (shown in their Contributor Workspace)."); return; } run(async () => { await lbhtApi.post(`/admin/scouting/contributors/${contributorId}/account`, { account_user_id: value }); setLinkDrafts((current) => ({ ...current, [contributorId]: "" })); }, "Member account linked. They can now open the Contributor Workspace."); };
  const revokeAccount = (contributorId) => run(() => lbhtApi.delete(`/admin/scouting/contributors/${contributorId}/account`), "Member account access revoked.");
  const edit = (row) => { setEditing(row.id); setSearch(prospectName(row.application_prospect_ref)); setReport({ ...blankReport, ...row, organization_id: String(row.organization?.id || ""), contributor_id: String(row.contributor?.id || ""), observation_date: row.observation_date ? String(row.observation_date).slice(0, 10) : "", references: row.references || [], change_summary: "" }); window.scrollTo({ top: document.querySelector(".p34-report-editor")?.offsetTop || 0, behavior: "smooth" }); };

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
    <header><span>LBHT ADMINISTRATION</span><h1>Scouting Administration</h1><p>Review contributor scouting reports, manage analysts and their LBHT member accounts, and publish to Prospect Intelligence. Publishing a report never creates an LBHT numerical grade.</p><div className="lbht-studio-header__actions"><Link className="lbht-scouting-back" to="/">← Back to the simulator</Link><button type="button" className="lbht-studio-help" data-tour="admin-help" onClick={() => { setPromptDismissed(true); setTourOpen(true); }} disabled={!tutorial.available}>Tutorial</button></div></header>
    {notice ? <p role="status" className="lbht-scouting-notice">{notice}</p> : null}

    <section className="p34-report-list" data-tour="admin-queue">
      <h2>Reports</h2>
      <div className="lbht-scouting-tabs" role="tablist" data-tour="admin-tabs">{TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-active" : ""} onClick={() => setTab(id)}>{label} <b>{counts[id]}</b></button>)}</div>
      {filtered.length ? null : <p className="lbht-scouting-muted">{tab === "review" ? "No reports are waiting for review." : "No reports here yet."}</p>}
      {filtered.map((row) => <article key={row.id} className="lbht-scouting-report">
        <div>
          <b className={`lbht-scouting-status is-${row.status.toLowerCase()}`}>{STATUS_LABELS[row.status] || row.status} · Revision {row.revision_number}</b>
          <h3>{row.title}</h3>
          <p>{prospectName(row.application_prospect_ref)}</p>
          <p className="lbht-scouting-muted">{row.organization?.display_name} · {row.contributor?.display_name}</p>
        </div>
        <div className="lbht-scouting-actions">
          <button type="button" onClick={() => setPreview(preview === row.id ? null : row.id)}>{preview === row.id ? "Hide report" : "Read report"}</button>
          {row.status !== "ARCHIVED" ? <button type="button" onClick={() => edit(row)}>Edit</button> : null}
          {row.status === "SUBMITTED" ? <button type="button" onClick={() => { setReturning(row.id); setReturnNote(""); }}>Return for changes</button> : null}
          {canPublish(row) ? <button type="button" className="is-primary" onClick={() => transition(row.id, "publish", "Report published to Prospect Intelligence.")}>Publish</button> : null}
          {row.status === "PUBLISHED" ? <button type="button" onClick={() => transition(row.id, "unpublish", "Report withdrawn from public view.")}>Withdraw</button> : null}
          {row.status !== "ARCHIVED" ? <button type="button" onClick={() => transition(row.id, "archive", "Report archived.")}>Archive</button> : null}
        </div>
        {returning === row.id ? <form className="lbht-scouting-return" onSubmit={(event) => { event.preventDefault(); returnForChanges(row.id); }}>
          <label>Note to the contributor<textarea required maxLength={2000} value={returnNote} onChange={(event) => setReturnNote(event.target.value)} placeholder="What should be revised before publication?" /></label>
          <div><button type="submit" className="is-primary">Send back for changes</button><button type="button" onClick={() => setReturning(null)}>Cancel</button></div>
        </form> : null}
        {preview === row.id ? <ReportPreview row={row} prospectName={prospectName} /> : null}
      </article>)}
    </section>

    <section className="lbht-scouting-analysts" data-tour="admin-access">
      <h2>Analysts and member access</h2>
      <p className="lbht-scouting-muted">Link an analyst to the LBHT member account that will write their reports. The member finds their account ID in the Contributor Workspace.</p>
      {designations === "unavailable" ? <p role="status">Member access management needs the updated backend (restart required).</p> : null}
      {contributors.length ? null : <p className="lbht-scouting-muted">No analysts yet. Create an organization and an analyst below.</p>}
      {contributors.map((row) => { const link = Array.isArray(designations) ? designations.find((item) => item.contributor_id === row.id) : null; return <article key={row.id} className="lbht-scouting-analyst">
        <div><h3>{row.display_name}</h3><p className="lbht-scouting-muted">{organizations.find((item) => item.id === row.organization_id)?.display_name || "Organization"} · {row.status}</p></div>
        {Array.isArray(designations) ? (link?.account_user_id
          ? <div className="lbht-scouting-actions"><span>Linked member: <code>{shortId(link.account_user_id)}</code></span><button type="button" onClick={() => revokeAccount(row.id)}>Revoke access</button></div>
          : <form className="lbht-scouting-actions" onSubmit={(event) => { event.preventDefault(); linkAccount(row.id); }}><label className="lbht-scouting-inline">Member account ID<input value={linkDrafts[row.id] || ""} onChange={(event) => setLinkDrafts((current) => ({ ...current, [row.id]: event.target.value }))} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" /></label><button type="submit" className="is-primary">Link account</button></form>) : null}
      </article>; })}
    </section>

    <div className="p34-admin-grid" data-tour="admin-setup">
      <form onSubmit={createOrganization}><h2>New organization</h2><label>Display name<input required value={organization.display_name} onChange={(e) => setOrganization({ ...organization, display_name: e.target.value })} /></label><label>Biography<textarea value={organization.biography} onChange={(e) => setOrganization({ ...organization, biography: e.target.value })} /></label><label>Logo URL<input type="url" value={organization.logo_url} onChange={(e) => setOrganization({ ...organization, logo_url: e.target.value })} /></label><label>Website<input type="url" value={organization.website_url} onChange={(e) => setOrganization({ ...organization, website_url: e.target.value })} /></label><button>Create organization</button></form>
      <form onSubmit={createContributor}><h2>New analyst</h2><label>Organization<select required value={contributor.organization_id} onChange={(e) => setContributor({ ...contributor, organization_id: e.target.value })}><option value="">Select</option>{organizations.map((row) => <option key={row.id} value={row.id}>{row.display_name}</option>)}</select></label><label>Display name<input required value={contributor.display_name} onChange={(e) => setContributor({ ...contributor, display_name: e.target.value })} /></label><label>Biography<textarea value={contributor.biography} onChange={(e) => setContributor({ ...contributor, biography: e.target.value })} /></label><button>Create analyst</button></form>
    </div>

    <form className="p34-report-editor" data-tour="admin-editor" onSubmit={saveReport}><h2>{editing ? "Revise report" : "New scouting report (written by an administrator)"}</h2><label>Search governed prospect<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, position or school" /></label>{matches.length ? <div className="p34-prospect-results">{matches.map((row) => <button type="button" key={row.applicationProspectRef} onClick={() => { setReport({ ...report, application_prospect_ref: row.applicationProspectRef }); setSearch(`${row.identity.displayName} · ${row.identity.officialPosition} · ${row.identity.program?.displayName || ""}`); }}>{row.identity.displayName}<small>{row.identity.officialPosition} · {row.identity.program?.displayName}</small></button>)}</div> : null}<input type="hidden" required value={report.application_prospect_ref} /><div className="p34-admin-grid"><label>Organization<select required value={report.organization_id} onChange={(e) => setReport({ ...report, organization_id: e.target.value, contributor_id: "" })}><option value="">Select</option>{organizations.map((row) => <option key={row.id} value={row.id}>{row.display_name}</option>)}</select></label><label>Analyst<select required value={report.contributor_id} onChange={(e) => setReport({ ...report, contributor_id: e.target.value })}><option value="">Select</option>{contributors.filter((row) => String(row.organization_id) === String(report.organization_id)).map((row) => <option key={row.id} value={row.id}>{row.display_name}</option>)}</select></label></div><label>Report title<input required value={report.title} onChange={(e) => setReport({ ...report, title: e.target.value })} /></label>{Object.entries(report.sections).map(([key, value]) => <label key={key}>{key.replaceAll("_", " ")}<textarea value={value} onChange={(e) => setReport({ ...report, sections: { ...report.sections, [key]: e.target.value } })} /></label>)}<div className="p34-admin-grid"><label>Contributor grade (optional)<input value={report.grade_value || ""} onChange={(e) => setReport({ ...report, grade_value: e.target.value })} /></label><label>Explicit grading scale<input value={report.grade_scale || ""} onChange={(e) => setReport({ ...report, grade_scale: e.target.value })} /></label><label>Observation date<input type="date" value={report.observation_date || ""} onChange={(e) => setReport({ ...report, observation_date: e.target.value })} /></label><label>YouTube link<input type="url" value={report.video_url || ""} onChange={(e) => setReport({ ...report, video_url: e.target.value })} /></label></div><label>Film study context<textarea value={report.film_context || ""} onChange={(e) => setReport({ ...report, film_context: e.target.value })} /></label><label>Supporting references (one HTTPS URL per line)<textarea value={(report.references || []).join("\n")} onChange={(e) => setReport({ ...report, references: e.target.value.split(/\r?\n/) })} /></label><label>Revision summary<input value={report.change_summary || ""} onChange={(e) => setReport({ ...report, change_summary: e.target.value })} /></label><div><label><input type="checkbox" checked={report.publication_permission} onChange={(e) => setReport({ ...report, publication_permission: e.target.checked })} /> Publication permission verified</label><label data-tour="admin-featured"><input type="checkbox" checked={report.featured} onChange={(e) => setReport({ ...report, featured: e.target.checked })} /> Featured report</label></div><button>{editing ? "Save revision" : "Save draft"}</button>{editing ? <button type="button" onClick={() => { setEditing(null); setReport(blankReport); setSearch(""); }}>Cancel</button> : null}</form>
    <LBHTTourPrompt open={tutorial.shouldPrompt && !promptDismissed && !tourOpen} title="Scouting Administration" body="Take a short tour of permissions, editorial review, revision requests, publishing, featuring and archival." onStart={() => { setPromptDismissed(true); setTourOpen(true); }} onSkip={() => endTour("skipped")} />
    <LBHTGuidedTour open={tourOpen && tutorial.available} label="Scouting Administration tour" steps={ADMIN_TOUR_STEPS} onFinish={() => endTour("completed")} onClose={() => endTour("skipped")} onSkip={() => endTour("skipped")} />
  </main>;
}
