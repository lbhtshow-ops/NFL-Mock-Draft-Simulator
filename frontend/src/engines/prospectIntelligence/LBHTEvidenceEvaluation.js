// LBHT qualitative evaluation from available evidence (BETA-07D).
//
// LBHT's own conclusions drawn from the evidence FIE holds for a prospect: the
// canonical scouting synthesis, the scheme/role synthesis, official career records
// and the consensus market position. It weighs that evidence (what matters most at the
// position, how well it is corroborated, where reports disagree, how experienced the
// player is) rather than repeating any publisher's projection.
//
// It is an EVIDENCE SYNTHESIS. It is not an original LBHT film evaluation and not a
// contributor-authored evaluation; `evaluationType` and `disclosure` say so.
// No numerical grade, score or confidence percentage is produced. When no usable
// scouting evidence exists, `available` is false and nothing is presented.

import { careerStarts, listJoin, possessive } from "./ProspectSchemeFitSynthesis.js";

export const LBHT_EVIDENCE_EVALUATION_VERSION = "FIE-LBHT-EVIDENCE-EVALUATION-1.0.0";

// Traits in order of how much they drive NFL value at each position group.
const PRIORITY = {
  QB: ["placement", "processing", "decisions", "anticipation", "pocket", "arm", "composure", "mobility", "readiness"],
  RB: ["vision", "burst", "contact", "receiving", "protection", "patience", "security"],
  RECEIVER: ["routes", "hands", "speed", "receiving", "yac", "bodyControl", "spatial", "adjustments", "blocking", "versatility"],
  OL: ["passPro", "technique", "athleticism", "runBlock", "recognition", "assignments"],
  FRONT: ["rushPlan", "getOff", "power", "runDefense", "gap", "recognition", "motor"],
  LB: ["diagnosis", "coverage", "pursuit", "runDefense", "tackling", "rush"],
  DB: ["coverage", "routeRecognition", "ballSkills", "speed", "leverage", "tackling", "versatility"],
};

const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const article = (text) => /^[aeiou]/i.test(text) ? "an" : "a";

export function evaluateProspectEvidence({ displayName = null, report = null, schemeFit = null, careerRecord = null, market = null } = {}) {
  // A secondary summary alone (no independent report) is not enough to evaluate on.
  if (!report?.available || !(report.basis?.independentPublisherCount >= 1)) {
    return { available: false, version: LBHT_EVIDENCE_EVALUATION_VERSION, reason: "INSUFFICIENT_SCOUTING_EVIDENCE", numericalEvaluationAuthorized: false };
  }
  const group = report.positionGroup;
  const priority = PRIORITY[group] || [];
  const rank = (item) => { const index = priority.indexOf(item.trait); return index < 0 ? priority.length : index; };
  const byValue = (a, b) => Number(b.corroborated) - Number(a.corroborated) || rank(a) - rank(b);
  const strengths = [...(report.strengths || [])].sort(byValue);
  const concerns = [...(report.concerns || [])].sort(byValue);
  const situational = (report.mixed || []).filter((item) => item.conflictType === "SITUATIONAL");
  const disputed = (report.mixed || []).filter((item) => item.conflictType === "SOURCE_DISAGREEMENT");
  const independent = report.basis?.independentPublisherCount || 0;
  const classified = strengths.length + concerns.length + (report.mixed || []).length;
  // One isolated observation is not enough for an LBHT conclusion.
  if (classified < 2) return { available: false, version: LBHT_EVIDENCE_EVALUATION_VERSION, reason: "INSUFFICIENT_SCOUTING_EVIDENCE", numericalEvaluationAuthorized: false };
  const evidenceLevel = independent >= 2 && classified >= 4 ? "EXTENSIVE" : "PARTIAL";
  const name = displayName || "He";
  const role = schemeFit?.role || null;
  const starts = careerStarts(careerRecord);

  const topStrengths = strengths.slice(0, 3);
  const topConcerns = [...concerns, ...situational].sort(byValue).slice(0, 3);
  // A concern on one of the position's two most important traits is a core question.
  const coreConcern = topConcerns.find((item) => priority.indexOf(item.trait) >= 0 && priority.indexOf(item.trait) <= 1) || null;

  // Overall outlook: role, calling cards and the main question, in LBHT's words.
  const outlook = [];
  const strengthWords = topStrengths.slice(0, 2).map((item) => lowerFirst(item.label));
  if (role && strengthWords.length) outlook.push(`${name} projects as ${article(role)} ${lowerFirst(role)} whose ${listJoin(strengthWords)} ${strengthWords.length > 1 ? "are" : "is"} the foundation of his game${topStrengths.slice(0, 2).some((item) => item.corroborated) ? ", a view shared across multiple reports" : ""}.`);
  else if (strengthWords.length) outlook.push(`${possessive(name)} ${listJoin(strengthWords)} ${strengthWords.length > 1 ? "are" : "is"} the foundation of his game.`);
  else if (role) outlook.push(`${name} projects as ${article(role)} ${lowerFirst(role)}, though the available reports identify more questions than clear strengths.`);
  const concernPhrase = (item) => item.conflictType === "SITUATIONAL" ? `the consistency of his ${lowerFirst(item.label)}` : lowerFirst(item.label);
  if (coreConcern) outlook.push(`The central question is ${concernPhrase(coreConcern)}, which matters a great deal at his position.`);
  else if (topConcerns.length) outlook.push(`His development will center on ${listJoin(topConcerns.slice(0, 2).map((item) => lowerFirst(item.label)))}.`);
  else outlook.push("The available reports do not single out a major weakness.");
  if (disputed.length) outlook.push(`Evaluators disagree about his ${listJoin(disputed.slice(0, 2).map((item) => lowerFirst(item.label)))}.`);

  // Readiness: experience plus whether the concerns sit on core traits.
  const pro = strengths.some((item) => item.trait === "readiness");
  let readiness;
  if ((starts !== null && starts >= 24) || pro) {
    const lead = starts !== null && starts >= 24 ? `Experienced (${starts} college starts)` : "Viewed as pro-ready";
    readiness = coreConcern
      ? `${lead}, but ${concernPhrase(coreConcern)} needs to hold up against NFL competition before he is a reliable starter.`
      : `${lead} and positioned to compete for early playing time.`;
  } else if (coreConcern || topConcerns.length >= 3) {
    readiness = `Likely needs development time, particularly in ${concernPhrase(coreConcern || topConcerns[0])}, before a full-time role.`;
  } else if (starts !== null && starts >= 12) {
    readiness = `Has started regularly (${starts} college starts); can compete for a role early while he continues to develop.`;
  } else if (starts !== null) {
    readiness = `Limited starting experience (${starts} college starts); can contribute in a defined role while he develops.`;
  } else {
    readiness = topStrengths.length ? "Can contribute in a defined role early; his readiness for a full-time role is not established by the available evidence." : null;
  }

  // Draft considerations weigh the evidence against the consensus market position.
  const considerations = [];
  const marketRank = Number(market?.rank);
  if (Number.isFinite(marketRank) && marketRank > 0) {
    if (marketRank <= 32 && evidenceLevel === "PARTIAL") considerations.push("His first-round consensus standing rests on limited published scouting; further evaluation is warranted before a premium pick.");
    else if (marketRank <= 32 && coreConcern) considerations.push(`A first-round consensus standing with an open question on ${concernPhrase(coreConcern)} — weigh the upside against that risk.`);
    else if (marketRank > 64 && topStrengths.some((item) => item.corroborated)) considerations.push("Corroborated strengths suggest possible value relative to his consensus standing.");
  }
  if (disputed.length) considerations.push(`Settle the disagreement on his ${lowerFirst(disputed[0].label)} before selecting him.`);
  if (schemeFit?.bestFits?.length) considerations.push(`Best value to a team running ${article(schemeFit.bestFits[0].label)} ${schemeFit.bestFits[0].label}${schemeFit.bestFits[1] ? ` or ${article(schemeFit.bestFits[1].label)} ${schemeFit.bestFits[1].label}` : ""}.`);

  return {
    available: true,
    version: LBHT_EVIDENCE_EVALUATION_VERSION,
    evaluationType: "LBHT_EVIDENCE_SYNTHESIS",
    evidenceLevel,
    outlook: outlook.join(" "),
    strengths: topStrengths.map((item) => `${item.label}${item.corroborated ? " (multiple reports)" : ""}`),
    concerns: topConcerns.map((item) => item.conflictType === "SITUATIONAL" ? `${item.label} (inconsistent)` : `${item.label}${item.corroborated ? " (multiple reports)" : ""}`),
    nflRole: role,
    readiness,
    schemeCompatibility: schemeFit?.bestFits?.length ? `Best suited to ${listJoin(schemeFit.bestFits.map((fit) => `${article(fit.label)} ${fit.label}`))}.` : null,
    draftConsiderations: considerations,
    disclosure: `LBHT evidence synthesis based on ${independent === 1 ? "one published scouting report" : `${independent} independent published scouting reports`}${starts !== null ? ", official career records" : ""} and team context. It is not an original LBHT film evaluation or a contributor evaluation, and it carries no numerical grade.`,
    numericalEvaluationAuthorized: false,
  };
}

export default evaluateProspectEvidence;
