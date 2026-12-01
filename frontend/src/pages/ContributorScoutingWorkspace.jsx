import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { lbhtApi, lbhtMemberAuth } from "../auth/lbhtApi.js";
import "../styles/lbht-scouting.css";
import { listApplicationProspects } from "../data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js";

// BETA-06F-E: designated scouting contributor workspace. All permissions are enforced by
// the backend (/contributor/scouting/*); this page only reflects what the server allows.
const SECTIONS = [
  ["overview", "Summary"],
  ["strengths", "Strengths"],
  ["development_areas", "Weaknesses and development areas"],
  ["position_traits", "Position-specific traits"],
  ["football_iq", "Football IQ observations"],
  ["athletic_observations", "Athletic observations"],
  ["projected_role", "NFL projection"],
  ["scheme_compatibility", "Scheme fit"],
];
const blankReport = {
  application_prospect_ref: "", title: "", report_type: "FULL_REPORT",
  sections: Object.fromEntries(SECTIONS.map(([key]) => [key, ""])),
  grade_value: "", grade_scale: "", observation_date: "", film_context: "",
  references: [""], video_url: "", publication_permission: false, change_summary: "",
};
const STATUS_LABELS = { DRAFT: "Draft", SUBMITTED: "Awaiting review", REJECTED: "Returned for changes", PUBLISHED: "Published", UNPUBLISHED: "Withdrawn", ARCHIVED: "Archived" };
const EDITABLE = new Set(["DRAFT", "REJECTED"]);
const errorText = (error) => error?.response?.data?.detail || error?.message || "Request failed";

export default function ContributorScoutingWorkspace() {
  const [profile, setProfile] = useState(null);
  const [reports, setReports] = useState([]);
  const [report, setReport] = useState(blankReport);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("Checking contributor access…");
  const [search, setSearch] = useState("");
  // BETA-09A: a member who is not yet designated sees their own account ID to give an administrator.
  const [accountId, setAccountId] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { let active = true; Promise.resolve().then(() => lbhtMemberAuth.getSession()).then((session) => { if (active) setAccountId(session?.user?.id || null); }).catch(() => {}); return () => { active = false; }; }, []);
  const prospects = useMemo(() => listApplicationProspects(), []);
  const prospectName = useCallback((ref) => prospects.find((row) => row.applicationProspectRef === ref)?.identity?.displayName || ref, [prospects]);
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (query.length < 2) return [];
    return prospects.filter((row) => [row.identity?.displayName, row.identity?.officialPosition, row.identity?.program?.displayName]
      .some((value) => String(value || "").toLowerCase().includes(query))).slice(0, 12);
  }, [prospects, search]);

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
  useEffect(() => { window.scrollTo(0, 0); }, []); // open at the top when reached from another page

  const setSection = (key, value) => setReport((current) => ({ ...current, sections: { ...current.sections, [key]: value } }));
  const reset = () => { setReport(blankReport); setEditing(null); setSearch(""); };

  const save = async (event) => {
    event.preventDefault();
    try {
      const payload = {
        ...report,
        observation_date: report.observation_date ? new Date(report.observation_date).toISOString() : null,
        references: report.references.map((value) => value.trim()).filter(Boolean),
        grade_value: report.grade_value || null,
        grade_scale: report.grade_scale || null,
        video_url: report.video_url || null,
      };
      if (editing) await lbhtApi.put(`/contributor/scouting/reports/${editing}`, payload);
      else await lbhtApi.post("/contributor/scouting/reports", payload);
      reset();
      setNotice("Draft saved.");
      await load();
    } catch (error) { setNotice(errorText(error)); }
  };

  const transition = async (id, action) => {
    try {
      await lbhtApi.post(`/contributor/scouting/reports/${id}/${action}`, {});
      setNotice(action === "submit" ? "Submitted for editorial review." : "Returned to draft.");
      await load();
    } catch (error) { setNotice(errorText(error)); }
  };

  const edit = (row) => {
    setEditing(row.id);
    setSearch(prospectName(row.application_prospect_ref));
    setReport({
      ...blankReport, ...row,
      sections: { ...blankReport.sections, ...(row.sections || {}) },
      grade_value: row.grade_value || "", grade_scale: row.grade_scale || "", video_url: row.video_url || "",
      observation_date: row.observation_date ? String(row.observation_date).slice(0, 10) : "",
      references: row.references?.length ? row.references : [""], change_summary: "",
    });
  };

  if (!profile) {
    const notDesignated = /not designated/i.test(notice);
    return <main className="p34-contributor-admin"><header><span>LBHT SCOUTING</span><h1>Contributor Workspace</h1><Link className="lbht-scouting-back" to="/">← Back to the simulator</Link></header><p role="status">{notice}</p>
      {notDesignated && accountId ? <section className="lbht-scouting-account"><h2>Become a scouting contributor</h2><p>Send this LBHT account ID to an LBHT administrator. Once they link it to your analyst profile, reload this page.</p><p><code>{accountId}</code> <button type="button" onClick={() => { navigator.clipboard?.writeText(accountId).then(() => setCopied(true)).catch(() => setCopied(false)); }}>{copied ? "Copied" : "Copy ID"}</button></p><p className="lbht-scouting-muted">Your account ID is not a password and gives no access by itself.</p></section> : null}
    </main>;
  }

  return (
    <main className="p34-contributor-admin">
      <header>
        <span>LBHT SCOUTING · {profile.organization?.display_name}</span>
        <h1>Contributor Workspace</h1>
        <p>Signed in as {profile.contributor?.display_name}. Reports are reviewed by LBHT editors before they appear in Prospect Intelligence.</p>
        <Link className="lbht-scouting-back" to="/">← Back to the simulator</Link>
      </header>
      {notice ? <p role="status">{notice}</p> : null}

      <section>
        <h2>Your reports</h2>
        {reports.length ? (
          <ul>
            {reports.map((row) => (
              <li key={row.id}>
                <strong>{row.title}</strong> — {prospectName(row.application_prospect_ref)} · {STATUS_LABELS[row.status] || row.status} · revision {row.revision_number}
                {EDITABLE.has(row.status) ? <> <button type="button" onClick={() => edit(row)}>Edit</button> <button type="button" onClick={() => transition(row.id, "submit")}>Submit for review</button></> : null}
                {row.status === "SUBMITTED" ? <> <button type="button" onClick={() => transition(row.id, "retract")}>Retract</button></> : null}
                {row.status === "REJECTED" && row.review_note ? <p className="lbht-scouting-review-note"><b>Editor's note:</b> {row.review_note}</p> : null}
              </li>
            ))}
          </ul>
        ) : <p>You have not started any reports yet.</p>}
      </section>

      <form onSubmit={save}>
        <h2>{editing ? "Edit report" : "New scouting report"}</h2>
        <label>Prospect
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, position or school" />
        </label>
        {matches.length && !report.application_prospect_ref ? (
          <ul>{matches.map((row) => <li key={row.applicationProspectRef}><button type="button" onClick={() => { setReport((current) => ({ ...current, application_prospect_ref: row.applicationProspectRef })); setSearch(row.identity?.displayName || ""); }}>{row.identity?.displayName} · {row.identity?.officialPosition} · {row.identity?.program?.displayName}</button></li>)}</ul>
        ) : null}
        {report.application_prospect_ref ? <p>Selected: {prospectName(report.application_prospect_ref)} <button type="button" onClick={() => { setReport((current) => ({ ...current, application_prospect_ref: "" })); setSearch(""); }}>Change</button></p> : null}
        <label>Report title<input required maxLength={220} value={report.title} onChange={(event) => setReport({ ...report, title: event.target.value })} /></label>
        {SECTIONS.map(([key, label]) => (
          <label key={key}>{label}<textarea rows={key === "overview" ? 4 : 3} value={report.sections[key] || ""} onChange={(event) => setSection(key, event.target.value)} /></label>
        ))}
        <fieldset>
          <legend>Your grade (optional, shown as your own grade, separate from LBHT evaluations)</legend>
          <label>Grade<input maxLength={40} value={report.grade_value} onChange={(event) => setReport({ ...report, grade_value: event.target.value })} /></label>
          <label>Grading scale<input maxLength={120} placeholder="e.g. 1-10, or Round 1-7" value={report.grade_scale} onChange={(event) => setReport({ ...report, grade_scale: event.target.value })} /></label>
        </fieldset>
        <label>Games or film reviewed<textarea rows={2} value={report.film_context} onChange={(event) => setReport({ ...report, film_context: event.target.value })} /></label>
        <label>Observation date<input type="date" value={report.observation_date} onChange={(event) => setReport({ ...report, observation_date: event.target.value })} /></label>
        <label>Supporting video (YouTube)<input type="url" value={report.video_url} onChange={(event) => setReport({ ...report, video_url: event.target.value })} /></label>
        <fieldset>
          <legend>Supporting source links</legend>
          {report.references.map((value, index) => (
            <input key={index} type="url" value={value} placeholder="https://" onChange={(event) => setReport({ ...report, references: report.references.map((item, position) => position === index ? event.target.value : item) })} />
          ))}
          <button type="button" onClick={() => setReport({ ...report, references: [...report.references, ""] })}>Add link</button>
        </fieldset>
        <label><input type="checkbox" checked={report.publication_permission} onChange={(event) => setReport({ ...report, publication_permission: event.target.checked })} /> I give LBHT permission to publish this report with my name and organization.</label>
        <label>What changed<input maxLength={500} value={report.change_summary} onChange={(event) => setReport({ ...report, change_summary: event.target.value })} /></label>
        <button type="submit" disabled={!report.application_prospect_ref || !report.title}>{editing ? "Save changes" : "Save draft"}</button>
        {editing ? <button type="button" onClick={reset}>Cancel</button> : null}
      </form>
    </main>
  );
}
