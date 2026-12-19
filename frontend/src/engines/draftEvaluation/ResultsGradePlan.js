// V25.7: what the Results page shows for a draft's grade (design §7, §8, §8.1).
//
// The server decides which rules apply ("grading.rules") from when the draft's current run was completed and the
// owner's activation step. This module only follows that decision; it never looks at a flag, a browser setting or
// the clock. Drafts graded by LBHT are never graded in the browser: the only "compute" outcome is for an earlier
// draft completed in this visit, which is how its original grade has always been made.
//
// Member-facing wording never says "snapshot", "provenance" or "engine" (§6.7).

export const GRADE_POLL_MS = 3000;
export const GRADE_POLL_LIMIT_MS = 60000;

export const GRADE_TEXT = Object.freeze({
  verified: "Graded by LBHT when this draft was completed.",
  saved: "This grade was saved on this device when the draft was first viewed. It hasn't been verified by LBHT.",
  preparing: "Your grade is being prepared.",
  delayed: "Your grade will be ready shortly. You can come back to this page later.",
  unavailable: "Your grade isn't available yet. You can come back to this page later.",
  originalUnavailable: "This draft's original grade isn't available.",
  requestAction: "Grade this draft with the current model",
  requestFailed: "We couldn't start grading this draft. Please try again later.",
  error: "We couldn't load this draft's grade.",
  retry: "Try again",
  shared: "This draft's grade isn't shown in shared links.",
});

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function currentModelText(createdAt, now = new Date()) {
  const made = createdAt ? new Date(createdAt) : null;
  const when = !made || Number.isNaN(made.getTime()) || sameDay(made, now)
    ? "today"
    : `on ${made.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
  return `Graded ${when} with the current model, at your request.`;
}

const hasGrade = (grade) => Array.isArray(grade?.evaluations) && grade.evaluations.length > 0;

// grading: the server's "grading" object (or null when it couldn't be read).
// localSaved: evaluations this browser saved for the same selections and trades (earlier drafts only), or null.
// Returns one of:
//   { kind: "error" }                                    the grade couldn't be read; nothing is computed
//   { kind: "verified", evaluations }                     graded by LBHT
//   { kind: "preparing" } / { kind: "unavailable" }       graded by LBHT, grade not stored yet
//   { kind: "saved", evaluations, upload }                earlier draft, grade saved by a browser
//   { kind: "compute", upload }                           earlier draft completed in this visit
//   { kind: "current", evaluations, createdAt }           earlier draft, current-model grade the owner asked for
//   { kind: "requested" }                                 earlier draft, that grade is being prepared
//   { kind: "originalUnavailable", canRequest, failed }   earlier draft, no grade anywhere
export function planResultsGrade({ grading, localSaved = null, justCompleted = false } = {}) {
  if (!grading || typeof grading !== "object") return { kind: "error" };
  if (hasGrade(grading.verified)) return { kind: "verified", evaluations: grading.verified.evaluations };
  if (grading.rules === "GRADED_BY_LBHT") return { kind: grading.status === "PREPARING" ? "preparing" : "unavailable" };
  if (grading.rules !== "EARLIER_DRAFT") return { kind: "error" };
  if (hasGrade(grading.saved_original)) return { kind: "saved", evaluations: grading.saved_original.evaluations, upload: false };
  if (Array.isArray(localSaved) && localSaved.length) return { kind: "saved", evaluations: localSaved, upload: grading.can_save_original === true };
  if (justCompleted) return { kind: "compute", upload: grading.can_save_original === true };
  if (hasGrade(grading.current_model)) return { kind: "current", evaluations: grading.current_model.evaluations, createdAt: grading.current_model.created_at || null };
  if (grading.current_model_status === "PREPARING") return { kind: "requested" };
  return { kind: "originalUnavailable", canRequest: grading.can_request_current_model === true, failed: grading.current_model_status === "UNAVAILABLE" };
}

// Shared links show the grade made by LBHT's grader only (decision D2).
export function planSharedGrade(grade) {
  return hasGrade(grade?.verified) ? { kind: "verified", evaluations: grade.verified.evaluations } : { kind: "shared" };
}
