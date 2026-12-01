// BETA-09A contributor UI integration: source-contract checks (node, no browser/network).
// Run from frontend/:  node scripts/runBeta09AContributorUIChecks.mjs
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8").replace(/\r\n/g, "\n");
const results = [];
const check = (name, ok) => results.push({ name, ok: Boolean(ok) });

const roles = read("src/components/scouting/useScoutingRoles.js");
const landing = read("src/components/p28/P28LandingPage.jsx");
const ops = read("src/components/p28/P28DraftOperationsCenter.jsx");
const admin = read("src/pages/ContributorScoutingAdmin.jsx");
const workspace = read("src/pages/ContributorScoutingWorkspace.jsx");
const router = read("src/auth/LBHTApiRouter.js");
const client = read("src/auth/LBHTDraftApiClient.js");

check("Roles come from /me/scouting-roles; signed-out shows nothing", roles.includes('lbhtApi.get("/me/scouting-roles")') && roles.includes("if (!session?.user?.id) { if (active) setRoles(NONE); return; }"));
check("Entry points only for role holders", roles.includes('if (roles.contentAdministrator) links.push({ to: "/admin/scouting"') && roles.includes('if (roles.contributor) links.push({ to: "/contributor/scouting"'));
check("Landing page entry beside Help & Tutorial (signed in only)", landing.includes("{signedIn && scouting.length ? <nav className=\"lbht-scouting-links\""));
check("Draft Room header and More entries open in a new tab", (ops.match(/target="_blank" rel="noopener"/g) || []).length >= 2 && ops.includes("const scoutingNav=scoutingLinks(useScoutingRoles());"));
check("Both API allowlists include the new routes", [router, client].every((text) => text.includes("designations$/") && text.includes("scouting-roles$/")));
check("Admin: designation link and revoke", admin.includes("/admin/scouting/contributors/${contributorId}/account") && admin.includes("lbhtApi.delete(`/admin/scouting/contributors/${contributorId}/account`)") && admin.includes("UUID_PATTERN.test(value)"));
check("Admin: review queue tabs", admin.includes('["review", "Awaiting review", (row) => row.status === "SUBMITTED"]'));
check("Admin: return for changes with a note", admin.includes("/admin/scouting/reports/${id}/reject`, { note: returnNote }"));
check("Admin: publish offered only where the API allows it", admin.includes('row.status === "SUBMITTED" || row.status === "UNPUBLISHED" || (row.status === "DRAFT" && !linkedContributorIds.has(row.contributor?.id))'));
check("Admin: read-only preview", admin.includes("function ReportPreview("));
check("Contributor: own account id shown when not designated", workspace.includes("Send this LBHT account ID to an LBHT administrator."));
check("Contributor: editor's note on returned reports", workspace.includes('row.status === "REJECTED" && row.review_note'));
check("Action confirmations survive the reload", admin.includes('current === "Checking administrator access…" ? "" : current') && workspace.includes('current === "Checking contributor access…" ? "" : current'));
check("Both pages: back link and open at top", [admin, workspace].every((text) => text.includes("← Back to the simulator") && text.includes("window.scrollTo(0, 0)")));
check("No font-size reductions in the new stylesheet", !/font-size:\s*\.[0-7]/.test(read("src/styles/lbht-scouting.css")));

let failed = 0;
for (const r of results) { if (!r.ok) failed += 1; console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}`); }
console.log(`\nBETA-09A contributor UI checks: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
