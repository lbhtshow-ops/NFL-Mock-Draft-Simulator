// V25.7 Results page grade checks (design §9 tests 7 and 11).
// - Every case of planResultsGrade / planSharedGrade gives the right outcome and wording.
// - Drafts graded by LBHT are never graded in the browser, whatever the flag; a failed read computes nothing.
// - The page source has exactly one browser grading call, reachable only from the earlier-draft "compute" outcome,
//   and the shared view never grades.
// - Member-facing wording never says "snapshot", "provenance" or "engine".
// - The draft API client and router allow the two grade routes.
// Usage (from frontend/): node scripts/v257/runResultsGradeChecks.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GRADE_TEXT, currentModelText, planResultsGrade, planSharedGrade } from "../../src/engines/draftEvaluation/ResultsGradePlan.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` (${detail})` : ""}`); };

const grade = (team) => ({ evaluations: [{ team: { id: team }, grade: "B", overallScore: 84 }], created_at: "2026-12-18T15:00:00Z" });
const local = [{ team: { id: 9 }, grade: "C", overallScore: 74 }];
const lbht = (extra) => ({ rules: "GRADED_BY_LBHT", verified: null, status: null, saved_original: null, current_model: null, current_model_status: null, can_save_original: false, can_request_current_model: false, ...extra });
const earlier = (extra) => ({ ...lbht(), rules: "EARLIER_DRAFT", ...extra });

// Graded by LBHT
let plan = planResultsGrade({ grading: lbht({ verified: grade(1), status: "READY" }), localSaved: local, justCompleted: true });
check("graded by LBHT: the stored grade is shown, never a local one", plan.kind === "verified" && plan.evaluations[0].team.id === 1);
for (const justCompleted of [false, true]) for (const localSaved of [null, local]) {
  const preparing = planResultsGrade({ grading: lbht({ status: "PREPARING" }), localSaved, justCompleted });
  const missing = planResultsGrade({ grading: lbht({ status: "UNAVAILABLE" }), localSaved, justCompleted });
  check(`graded by LBHT, not stored (completed now: ${justCompleted}, local grade: ${!!localSaved}): prepared or unavailable, never computed`,
    preparing.kind === "preparing" && missing.kind === "unavailable");
}
check("graded by LBHT with an earlier-draft field present still never computes", planResultsGrade({ grading: lbht({ status: "UNAVAILABLE", can_save_original: true, saved_original: grade(2) }), justCompleted: true }).kind === "unavailable");
for (const grading of [null, undefined, "x", {}, { rules: "SOMETHING_NEW" }]) {
  check(`unreadable grade (${JSON.stringify(grading)}): error, nothing computed`, planResultsGrade({ grading, localSaved: local, justCompleted: true }).kind === "error");
}

// Earlier drafts
plan = planResultsGrade({ grading: earlier({ saved_original: grade(3) }), localSaved: local });
check("earlier draft: the browser grade kept on the server is shown first", plan.kind === "saved" && plan.evaluations[0].team.id === 3 && !plan.upload);
plan = planResultsGrade({ grading: earlier({ can_save_original: true }), localSaved: local });
check("earlier draft: this device's saved grade is shown and kept on the server once", plan.kind === "saved" && plan.evaluations === local && plan.upload);
plan = planResultsGrade({ grading: earlier({ can_save_original: false }), localSaved: local });
check("earlier draft: a non-owner's view never uploads", plan.kind === "saved" && !plan.upload);
plan = planResultsGrade({ grading: earlier({ can_save_original: true }), justCompleted: true });
check("earlier draft completed in this visit: graded here, as before", plan.kind === "compute" && plan.upload);
plan = planResultsGrade({ grading: earlier({ current_model: grade(4) }) });
check("earlier draft: a current-model grade is shown with its own label", plan.kind === "current" && plan.evaluations[0].team.id === 4 && plan.createdAt);
plan = planResultsGrade({ grading: earlier({ saved_original: grade(3), current_model: grade(4) }) });
check("earlier draft: a current-model grade never replaces the original", plan.kind === "saved" && plan.evaluations[0].team.id === 3);
check("earlier draft: a requested grade being prepared", planResultsGrade({ grading: earlier({ current_model_status: "PREPARING" }) }).kind === "requested");
plan = planResultsGrade({ grading: earlier({ can_request_current_model: true }) });
check("earlier draft with no grade: original unavailable, owner may ask for one", plan.kind === "originalUnavailable" && plan.canRequest && !plan.failed);
plan = planResultsGrade({ grading: earlier({ current_model_status: "UNAVAILABLE" }) });
check("earlier draft: a failed request is reported, not offered again", plan.kind === "originalUnavailable" && !plan.canRequest && plan.failed);
check("earlier draft first viewed later: never graded automatically", planResultsGrade({ grading: earlier({ can_save_original: true, can_request_current_model: true }) }).kind === "originalUnavailable");

// Shared links
check("shared link: the grade made by LBHT", planSharedGrade({ verified: grade(5) }).kind === "verified");
check("shared link: otherwise no grade", ["shared"].includes(planSharedGrade({ verified: null }).kind) && planSharedGrade(null).kind === "shared" && planSharedGrade(undefined).kind === "shared");

// Wording
const now = new Date(2026, 11, 18, 12);
check("current-model label: today", currentModelText(new Date(2026, 11, 18, 9).toISOString(), now) === "Graded today with the current model, at your request.");
check("current-model label: an earlier day", currentModelText(new Date(2026, 10, 2, 9).toISOString(), now) === "Graded on Nov 2, 2026 with the current model, at your request.");
check("design wording: saved on this device", GRADE_TEXT.saved === "This grade was saved on this device when the draft was first viewed. It hasn't been verified by LBHT.");
check("design wording: original unavailable and the request button", GRADE_TEXT.originalUnavailable === "This draft's original grade isn't available." && GRADE_TEXT.requestAction === "Grade this draft with the current model");
check("design wording: being prepared", GRADE_TEXT.preparing === "Your grade is being prepared.");
const wording = [...Object.values(GRADE_TEXT), currentModelText(null)].join(" ");
check("member wording never says snapshot, provenance or engine", !/snapshot|provenance|engine/i.test(wording));

// Page source
const page = read("src/pages/Results.jsx").replace(/\r/g, "");
const calls = page.match(/evaluateDraft\(/g) || [];
check("Results has exactly one browser grading call", calls.length === 1, `${calls.length}`);
const computeBranch = page.slice(page.indexOf('if (plan.kind === "compute") {'), page.indexOf('show([], { text: GRADE_TEXT.error, action: retry })'));
check("that call is inside the earlier-draft compute outcome only", computeBranch.includes("evaluateDraft(") && page.indexOf("evaluateDraft(") > page.indexOf('if (plan.kind === "compute") {'));
const sharedBranch = page.slice(page.indexOf("if (shared) {\n      const plan = planSharedGrade"), page.indexOf("const teamIds = controlledTeams"));
check("shared view reads the verified grade only and grades nothing", sharedBranch.includes("planSharedGrade(sharedGrade)") && !/evaluateDraft|loadEvaluationSnapshot|lbhtApi/.test(sharedBranch));
check("the page never decides from a flag or setting", !/EVALUATION_SERVER|import\.meta\.env|localStorage\.getItem\(["'`]lbht:grading/.test(page));
check("the page re-checks every 3 seconds for up to 60 seconds", page.includes("GRADE_POLL_MS") && page.includes("GRADE_POLL_LIMIT_MS") && read("src/engines/draftEvaluation/ResultsGradePlan.js").includes("GRADE_POLL_MS = 3000") && read("src/engines/draftEvaluation/ResultsGradePlan.js").includes("GRADE_POLL_LIMIT_MS = 60000"));
check("server-read grades are never written to this device's store", !/saveEvaluationSnapshot\([^)]*plan\.evaluations|saveEvaluationSnapshot\([^)]*stored/.test(page));
const recap = read("src/components/p28/P28DraftRecap.jsx");
check("the grade note renders between the header and the grade cards", recap.indexOf("p28-recap-grade-note") > recap.indexOf("p28-recap-hero") && recap.indexOf("p28-recap-grade-note") < recap.indexOf("evaluations.map((evaluation) => <GradeCard"));

// Routes
const route = "/mock_drafts/12/evaluation-snapshot", request = "/mock_drafts/12/evaluation-request";
const patterns = (file) => [...read(file).matchAll(/\/\^\\\/mock_drafts\\\/\[0-9\]\+\\\/\(\?:([a-z|-]+)\)\$\//g)].flatMap((m) => m[1].split("|"));
for (const file of ["src/auth/LBHTDraftApiClient.js", "src/auth/LBHTApiRouter.js"]) {
  const names = patterns(file);
  check(`${path.basename(file)} allows the grade read and the grade request`, names.includes("evaluation-snapshot") && names.includes("evaluation-request") && route && request, names.join(","));
}

const passed = results.filter(Boolean).length;
console.log(`V25.7 Results grade checks: ${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
