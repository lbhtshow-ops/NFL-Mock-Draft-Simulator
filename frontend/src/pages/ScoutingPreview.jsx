import { useState } from "react";
import ContributorScoutingAdmin from "./ContributorScoutingAdmin.jsx";
import ContributorScoutingReports from "../components/draftOperations/ContributorScoutingReports.jsx";
import { ContributorOnboarding } from "./ContributorScoutingWorkspace.jsx";

// DEV-only fixture preview of the contributor scouting screens (maintenance RC). Fixture data by default; with
// ?live=1 the admin view talks to the LOCAL acceptance backend through the dev proxy (isolated database, test
// sign-in header). Mounted only where the other __dev previews are enabled.
const PROSPECT = "app-prospect:2027:darian-mensah";
const AVATAR = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#2a4a6a"/><circle cx="40" cy="30" r="14" fill="#c9d6e2"/><rect x="16" y="50" width="48" height="30" rx="20" fill="#c9d6e2"/></svg>');
const LOGO = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#fff"/><path d="M10 60 L40 15 L70 60 Z" fill="#b8860b"/></svg>');
const organization = { id: 1, display_name: "Fixture Scouting Service", status: "ACTIVE", logo_url: LOGO };
const contributors = [{ id: 1, organization_id: 1, display_name: "Fixture Analyst", status: "ACTIVE", avatar_url: AVATAR }, { id: 2, organization_id: 1, display_name: "Second Analyst", status: "ACTIVE", avatar_url: null }];
const sections = { overview: "Fixture summary. A composed pocket passer who wins with timing and anticipation.\n\nSecond paragraph to check spacing.", strengths: "Fixture strengths: footwork, ball placement on intermediate throws.", development_areas: "Fixture development areas: off-platform throws under pressure.", projected_role: "Fixture projection: developmental starter." };
const report = (id, status, extra = {}) => ({ id, status, revision_number: 2, title: `Fixture report ${id}`, application_prospect_ref: PROSPECT, sections, grade_value: "2nd round", grade_scale: "1st round – 7th round", observation_date: "2026-11-28T00:00:00Z", film_context: "Fixture: three 2026 games.", references: ["https://example.com/fixture"], publication_permission: true, featured: id === 1, organization, contributor: contributors[0], ...extra });
const reports = [report(1, "SUBMITTED"), report(2, "PUBLISHED"), report(3, "REJECTED", { contributor: contributors[1] })];
const ok = (data) => Promise.resolve({ data });
const fixtureApi = {
  get: (path) => {
    if (path === "/admin/scouting/organizations") return ok([organization]);
    if (path === "/admin/scouting/contributors") return ok(contributors);
    if (path === "/admin/scouting/reports") return ok(reports);
    if (path === "/admin/scouting/contributors/designations") return ok([{ contributor_id: 1, account_user_id: "00000000-0000-4000-8000-00000000a11c" }, { contributor_id: 2, account_user_id: null }]);
    if (path === "/admin/scouting/members/search") return ok([{ account_user_id: "00000000-0000-4000-8000-0000000000b0", username: "fixture_member", email: "member@example.test", linked_contributor: null }]);
    if (path.endsWith("/contributor-reports")) return ok(reports.filter((row) => row.status === "PUBLISHED").concat(report(4, "PUBLISHED", { contributor: contributors[1], grade_value: null })));
    return Promise.reject(new Error(`Fixture has no ${path}`));
  },
  post: () => ok({}), put: () => ok({}), delete: () => ok({}),
};

const liveCall = async (method, path, body, config) => {
  const query = config?.params ? `?${new URLSearchParams(config.params)}` : "";
  const response = await fetch(`/api${path}${query}`, { method, headers: { "Content-Type": "application/json", "X-Test-User": "00000000-0000-4000-8000-0000000000aa" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  if (!response.ok) { const error = new Error(data?.detail || response.statusText); error.response = { status: response.status, data }; throw error; }
  return { data };
};
const liveApi = { get: (path, config) => liveCall("GET", path, undefined, config), post: (path, body) => liveCall("POST", path, body ?? {}), put: (path, body) => liveCall("PUT", path, body ?? {}), delete: (path) => liveCall("DELETE", path) };
const live = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("live") === "1";
const onboardingProfile = { contributor: { id: 99, display_name: "Fixture Analyst", avatar_url: null }, organization: { display_name: "Fixture Scouting Service" } };

export default function ScoutingPreview() {
  const [view, setView] = useState(new URLSearchParams(window.location.search).get("view") || "admin");
  return <div>
    <nav style={{ display: "flex", gap: 8, padding: 8, background: "#000" }}><button type="button" onClick={() => setView("admin")}>Admin</button><button type="button" onClick={() => setView("public")}>Published reports</button><button type="button" onClick={() => setView("onboarding")}>Onboarding</button>{live ? <strong style={{ color: "#f6c453" }}>LIVE local backend</strong> : null}</nav>
    {view === "onboarding" ? <main style={{ maxWidth: 900, margin: "0 auto", padding: 20 }}><ContributorOnboarding profile={onboardingProfile} reports={[]} tourAvailable onTour={() => {}} onStart={() => {}} /></main> : view === "admin" ? <ContributorScoutingAdmin api={live ? liveApi : fixtureApi} /> : <main style={{ maxWidth: 900, margin: "0 auto", padding: 20, background: "#071019" }}><ContributorScoutingReports applicationProspectRef={PROSPECT} api={live ? liveApi : fixtureApi} /></main>}
  </div>;
}
