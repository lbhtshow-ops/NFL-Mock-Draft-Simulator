import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "../../styles/p28-results.css";
import "../../styles/p28-beta08-results.css";
import { summarizeTeamTrades } from "../../utils/teamTradeSummary.js";
import { buildDraftCapitalIndex, describeDraftCapital, draftCapitalOwnership, sortDraftCapital } from "../../utils/draftCapitalOrdering.js";
import { nflTeamAbbreviation } from "../../utils/nflTeamAbbreviations.js";
import { resolveSchoolLogo } from "../../data/schools/schoolLogos.js";
import LBHTGuidedTour, { LBHTTourPrompt } from "../tutorial/LBHTGuidedTour.jsx";
import { useTutorial } from "../tutorial/useTutorial.js";
import P28DraftReplay from "./P28DraftReplay.jsx";
import P28ShareDialog from "./P28ShareDialog.jsx";
import { PHONE, useDraftPicture, usePhoneShare } from "./draftShareHooks.js";
import { buildDraftClasses, buildDraftShareText } from "../../utils/draftSharing.js";
// V25.5 grade colors: one tone per letter band (A green, B light green, C amber, D orange, F red).
// Letters come from the engine; category meters use the same score bands. "Limited" and missing grades stay neutral.
function gradeTone(grade) {
  const letter = String(grade || "").trim().charAt(0).toUpperCase();
  return "ABCDF".includes(letter) && letter ? letter.toLowerCase() : undefined;
}
function scoreTone(score) {
  const v = Number(score);
  if (!Number.isFinite(v)) return undefined;
  return v >= 90 ? "a" : v >= 80 ? "b" : v >= 70 ? "c" : v >= 60 ? "d" : "f";
}

import { TUTORIAL_IDS } from "../tutorial/tutorialPreferences.js";
import { DRAFT_EVALUATION_VERSION } from "../../engines/draftEvaluation/CanonicalDraftEvaluationEngine.js";
import evaluationIntelligence from "../../data/footballIntelligence/prospectCatalog/generated/P27EvaluationIntelligenceSnapshot.json" with { type: "json" };

const teamLogo = (name = "") => `/logos/nfl/${name.toLowerCase().replaceAll(" ", "_")}.png`;
const number = (pick) => Number(pick?.draft_pick?.pick_number ?? 0);
const round = (pick) => Number(pick?.draft_pick?.round ?? 0);
const playerRefs = (player) => [player?.playerRef, player?.applicationProspectRef, player?.application_prospect_ref, player?.canonicalRef, player?.canonical_prospect_ref].filter(Boolean);
function evaluationLabel(player) {
  const refs = playerRefs(player);
  const evaluation = refs.length ? (evaluationIntelligence?.results || []).find((item) => refs.includes(item.playerRef)) : null;
  if (!evaluation) return null;
  if (evaluation.overallGradeAuthorized && Number.isFinite(Number(evaluation.overallGrade))) return `${Number(evaluation.overallGrade).toFixed(1)} overall`;
  if (evaluation.availableComponentCount > 0) return "Scouting report in progress";
  if ((evaluation.qualitative?.strengths?.length || 0) + (evaluation.qualitative?.weaknesses?.length || 0) > 0) return "Scouting report available";
  return null;
}

function IdentityImage({ pick, team = false }) {
  const source = team ? teamLogo(pick?.team?.name) : resolveSchoolLogo(pick?.player?.college);
  return <span className="p28-recap-identity">{source ? <img src={source} alt="" onError={(event) => { event.currentTarget.hidden = true; }} /> : null}<b>{team ? nflTeamAbbreviation(pick?.team) : pick?.player?.position || "NFL"}</b></span>;
}

// BETA-07E: plain-language grading explanation. It describes the existing canonical
// grading engine (draft value, team needs, positional roster building, trades) and
// adds no criteria. Technical persistence notes stay in development documentation.
// Shown when a draft's grade was calculated on its first Results view on this device (no saved grade existed here):
// the grade uses the grading model and prospect rankings available at that time, from the member's original selections.
const LEGACY_DRAFT_LIMITATION = "This draft's original grade wasn't saved on this device, so it was graded the first time its results were opened here, using your original selections and the grading model and prospect rankings available then.";
// BETA-08: category headings, icons and descriptions for "How this grade works".
const GRADE_CATEGORIES = [
  { key: "picks", title: "Pick Quality", text: "Did you select talented players, get good value with your picks and find players who make sense for your team?", icon: <><path d="M4 18l5-6 4 3 7-9" /><path d="M15 6h5v5" /></> },
  { key: "trades", title: "Trade Performance", text: "Did you get good value in your trades? We also consider how well you used the picks you acquired.", icon: <><path d="M5 8h13l-3.5-3.5" /><path d="M19 16H6l3.5 3.5" /></> },
  { key: "roster", title: "Roster Improvement", text: "How well did you address your team's biggest needs and strengthen the roster with your draft class?", icon: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></> },
  { key: "futureCapital", title: "Future Draft Capital", text: "Did you put your team in a better position for future drafts by acquiring picks, or did you give up too much?", icon: <><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></> },
];
// V25.6 language review: category names and the Scouting Coverage note shown to members. Display only; the
// engine's own labels and summaries stay unchanged in the evaluation object, saved snapshots and exports.
const CATEGORY_TITLES = Object.fromEntries(GRADE_CATEGORIES.map((item) => [item.key, item.title]));
const SCOUTING_COVERAGE_TEXT = "Some prospects are still being evaluated. Your draft grade reflects the scouting information currently available.";
// The original model (V1) used different categories; its saved grades keep their own names.
const LEGACY_V1_VERSION = "LBHT-DRAFT-EVALUATION-1.0.0";
const LEGACY_V1_TITLES = { value: "Draft Value", needs: "Team Needs", roster: "Roster Building", trades: "Trades" };
const categoryTitle = (evaluation, key, item) => (evaluation?.version === LEGACY_V1_VERSION ? LEGACY_V1_TITLES[key] : CATEGORY_TITLES[key]) || item?.label || key;
function categoryUnavailableText(key, item) {
  if (key === "trades") return item?.evidenceStatus === "VALUATION_INCOMPLETE" ? "Not graded" : "No trades made";
  if (key === "futureCapital") return /not recorded/i.test(String(item?.summary || "")) ? "Not graded" : "No future picks traded";
  // V25.6.3 (Gate 7 G5): show the engine's actual reason instead of "Not part of this draft".
  if (key === "roster" && /fewer than three selections/i.test(String(item?.summary || ""))) return "Graded with three or more picks";
  return "Not graded";
}
// V25.6.3 (Gate 7 G3): the engine's class sentence is written for several picks. For a one-pick class the same
// score band is described in the singular. Display only; the engine's text stays unchanged in the evaluation.
const SINGLE_PICK_ASSESSMENT = {
  "An exceptional class: strong value, priority needs met and disciplined roster building.": "An exceptional pick: strong value at a priority need.",
  "A strong class with sound value and a clear roster plan.": "A strong pick with sound value and a clear roster purpose.",
  "A solid class with useful additions and a few debatable decisions.": "A solid pick with a few debatable aspects.",
  "An uneven class: some sound picks offset by costly decisions.": "A mixed pick: sound in some respects, costly in others.",
  "A poor class with significant reaches or roster-building errors.": "A poor pick: a significant reach or a roster-building error.",
  "A failing class: costly reaches and decisions that do not address the roster.": "A failing pick: a costly reach that does not address the roster.",
};
const selectionCountOf = (evaluation) => Number.isFinite(Number(evaluation?.selectionCount)) ? Number(evaluation.selectionCount) : (evaluation?.selections || []).length;
function assessmentText(evaluation) {
  const text = evaluation?.assessment;
  if (!text) return text;
  return selectionCountOf(evaluation) === 1 ? SINGLE_PICK_ASSESSMENT[text] || text : text;
}
// V25.6.3 (Gate 7 G2): the engine's bestValue is simply the highest-scoring pick, so a one-pick class always showed
// its pick as "Best Value Pick", even when the same pick was listed as a reach. Show it only with two or more picks,
// for a pick taken at or after its board slot and not listed as a reach. Display only.
function bestValueSelection(evaluation) {
  if (selectionCountOf(evaluation) < 2) return null;
  // Saved evaluations are restored from JSON, so match reaches by pick number and player, not object identity.
  const pickKey = (item) => `${number(item?.pick)}|${item?.pick?.player?.name || ""}`;
  const reaches = new Set((evaluation?.reaches || []).map(pickKey));
  const candidates = (evaluation?.selections || []).filter((item) => item?.pick?.player?.name && Number.isFinite(Number(item.score)) && !reaches.has(pickKey(item))
    && item.factors?.value && !item.factors.value.assumed && Number.isFinite(Number(item.factors.value.delta)) && Number(item.factors.value.delta) >= 0);
  if (!candidates.length) return null;
  return candidates.slice().sort((a, b) => Number(b.score) - Number(a.score))[0];
}
// V25.6 RC2: the trade assessment restates the grading engine's own per-trade results (value direction, the
// market-tolerance cap and how acquired picks were used) in football language. It adds no thresholds and draws no
// conclusion the engine did not reach, so it cannot disagree with the Trade Performance score shown beside it.
// Shared (read-only) recaps describe the team in the third person, matching their trade summary.
const TRADE_VOICE = {
  member: { who: "you", whose: "your", acquired: "the pick you acquired", Whose: "Your" },
  shared: { who: "this team", whose: "its", acquired: "the pick it acquired", Whose: "This team's" },
};
function tradeAssessment(trade, voice = "member") {
  const v = TRADE_VOICE[voice] || TRADE_VOICE.member;
  if (!trade || trade.evidenceStatus === "NOT_APPLICABLE" || (trade.applicable === false && !(trade.trades || []).length && trade.evidenceStatus !== "VALUATION_INCOMPLETE")) {
    return { state: "none", lines: [`No trades made, so trades don't affect ${v.whose} grade.`] };
  }
  if (trade.evidenceStatus === "VALUATION_INCOMPLETE") {
    return { state: "ungraded", lines: [`${v.Whose} trades couldn't be graded because some pick details weren't recorded, so trades don't affect ${v.whose} grade.`] };
  }
  const rows = (trade.trades || []).filter((item) => item && item.valued !== false && Number.isFinite(Number(item.ratio)));
  if (!rows.length) return { state: "historical", lines: ["This trade grade was calculated by the grading model in use when this draft was saved."] };
  const usageWords = [
    [/value or priority-need selection/i, `${v.who} used ${v.acquired} on a value pick or a priority need, which helped this trade's grade`],
    [/significant reach/i, `${v.who} used ${v.acquired} on a significant reach, which lowered this trade's grade`],
  ];
  const lines = rows.map((item, index) => {
    const ratio = Number(item.ratio);
    const parts = [ratio > 0 ? `${v.who} received more draft value than ${v.who === "you" ? "you" : "it"} gave up` : ratio < 0 ? `${v.who} gave up more draft value than ${v.who === "you" ? "you" : "it"} received` : `${v.who} received equal draft value`];
    if (item.anomaly) parts.push(`the deal was more lopsided than a typical trade, so only a normal market gain counts toward ${v.whose} grade`);
    const usage = usageWords.find(([pattern]) => pattern.test(String(item.rationale || "")));
    if (usage) parts.push(usage[1]);
    const sentence = parts.join("; ");
    const prefix = rows.length > 1 ? `Trade ${index + 1}: ` : "";
    return `${prefix}${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
  });
  return { state: "graded", lines };
}
function gradeModelLabel(version) {
  const value = String(version || "");
  if (value === "LBHT-DRAFT-EVALUATION-1.0.0") return "the original grading model (V1)";
  const match = value.match(/EVALUATION-(\d+\.\d+)/);
  return match ? `grading model ${match[1]}` : "the grading model in use at the time";
}
function readableLimitation(text) {
  const value = String(text || "");
  if (/predates server-persisted grading|first-view evaluation|older drafts are evaluated/i.test(value)) return LEGACY_DRAFT_LIMITATION;
  if (/draft-time market ranks were unavailable/i.test(value)) return "Some draft-day prospect rankings were unavailable, so those picks were graded without them instead of receiving extra credit.";
  // V25.5.1: the engine's stored limitation text, in plain football language (the stored evaluation is unchanged).
  if (/talent evaluations were unavailable/i.test(value)) return `${SCOUTING_COVERAGE_TEXT} Talent is never guessed from a player's ranking.`;
  if (/not on the composite board/i.test(value)) return "A few picks weren't on the LBHT Big Board, so their draft value was treated as neutral.";
  if (/need evidence was unavailable/i.test(value)) return "Team need couldn't be confirmed at some positions, so those picks were treated as a neutral need.";
  if (/lack the slot facts/i.test(value)) return "Some trades are missing the pick details needed to grade them, so they don't count toward your grade.";
  return LIMITATION_FALLBACK;   // the engine's own wording is listed under Grading Methodology
}
const LIMITATION_FALLBACK = "Part of this grade is based on limited information. See Grading Methodology for details.";
function unmappedLimitations(evaluation) {
  return [...new Set((evaluation.limitations || []).filter((text) => readableLimitation(text) === LIMITATION_FALLBACK))];
}

// V25.5.1 Draft Recap readability. Presentation only: grades, factor scores, stored snapshots and exports are
// unchanged. Available football evaluations lead in plain language; missing scouting is summarized once instead of
// listed factor by factor; confidence percentages, weights and model details sit in an optional "Grading details".
const FACTOR_LABELS = { talent: "Scouting grade", value: "Draft value", need: "Team need", fit: "Scheme and role fit", positional: "Positional value", opportunity: "Best available" };
const FACTOR_WEIGHT_TEXT = "Scouting grade 30%, draft value 30%, team need 15%, scheme fit 10%, positional value 10%, best available 5%. Anything we don't have yet is left out, and the other factors count for more.";
const SCOUTING_FACTORS = ["talent", "fit", "opportunity"];
const SCOUTING_WORDS = { talent: "scouting grade", fit: "scheme fit", opportunity: "best-available comparison" };
const BASIS_WORDS = { value: "draft value", need: "team need", positional: "positional value", talent: "scouting grade", fit: "scheme fit", opportunity: "the best-available comparison" };
const finiteNumber = (value) => (value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null);
const listWords = (items) => items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
function factorVerdict(item) {
  if (item.assumed) return "Neutral";
  const v = Number(item.score);
  return v >= 90 ? "Excellent" : v >= 80 ? "Strong" : v >= 70 ? "Solid" : v >= 60 ? "Below par" : "Poor";
}
function plainFactorReason(key, item, selection) {
  const reason = String(item?.reason || "");
  const position = selection?.pick?.player?.position || "this position";
  if (key === "value") {
    const rank = finiteNumber(selection?.boardRank);
    const delta = Number(item.delta ?? selection?.market?.delta);
    if (item.assumed || rank === null || !Number.isFinite(delta)) return "Not on the LBHT Big Board, so draft value was treated as neutral.";
    // States the board position only; the verdict beside it is the engine's draft-value score (no display-side threshold).
    if (delta > 0) return `Taken ${delta} spot${delta === 1 ? "" : "s"} after his No. ${rank} board ranking.`;
    if (delta < 0) return `Taken ${Math.abs(delta)} spot${delta === -1 ? "" : "s"} ahead of his No. ${rank} board ranking.`;
    return `Taken at his No. ${rank} board ranking.`;
  }
  if (key === "need") {
    if (item.assumed) return `Team need at ${position} couldn't be confirmed, so it was treated as neutral.`;
    const match = reason.match(/^\S+ (\S+): (a priority need|a moderate need|a depth need|not a current need)/);
    if (!match) return reason;
    return match[2] === "not a current need" ? `${match[1]} isn't a current need for this team.` : `Fills ${match[2]} at ${match[1]}.`;
  }
  if (key === "positional") {
    if (/premium/i.test(reason)) return `${position} is a premium position${/day 3/i.test(reason) ? ", though position matters less on Day 3" : ""}.`;
    if (/lower-value/i.test(reason)) return `${position} is a lower-value position${/day-3/i.test(reason) ? ", but a Day 3 pick keeps the cost low" : " for a pick this early"}.`;
    return `${position} carries standard positional value.`;
  }
  if (key === "talent") return "From LBHT's scouting evaluation of this prospect.";
  if (key === "fit") return "From LBHT's evaluation of how he fits this team's scheme and role.";
  if (key === "opportunity") {
    const match = reason.match(/alternative \((.+)\) evaluated ([\d.]+) points higher/i);
    return match ? `${match[1]} was still available and graded ${match[2]} points higher.` : "He was the best-graded prospect still available.";
  }
  return reason;
}
// V25.5.2: consumer wording for the engine's PROVISIONAL status (the stored status is unchanged).
function incompleteLabel(selections = []) {
  return selections.some((item) => item.factors?.talent && !item.factors.talent.available) ? "Scouting evaluation incomplete" : "Evaluation incomplete";
}
function PickExplanation({ selection, reportLabel = null, modelVersion = null }) {
  // A saved grade from an earlier model keeps its own method; its factor weights are not restated with the current ones.
  const historical = Boolean(modelVersion) && modelVersion !== DRAFT_EVALUATION_VERSION;
  // Current weights only for a grade explicitly saved with the current model; a missing version is never assumed current.
  const currentModel = modelVersion === DRAFT_EVALUATION_VERSION;
  const entries = Object.entries(selection.factors || {});
  const shown = entries.filter(([, item]) => item.available && Number.isFinite(Number(item.score)));
  const missingScouting = SCOUTING_FACTORS.filter((key) => selection.factors?.[key] && !selection.factors[key].available);
  const basis = shown.filter(([key]) => !selection.factors[key].assumed).map(([key]) => BASIS_WORDS[key]).filter(Boolean);
  const name = selection.pick?.player?.name || "this prospect";
  return <details className="p28-pick-explanation"><summary>Why this pick earned {selection.grade}</summary><div className="p28-pick-explanation__body">
    <ul className="p28-pick-reasons">{shown.map(([key, item]) => <li key={key}>
      <div><strong>{FACTOR_LABELS[key] || item.label}</strong><span className="p28-pick-reasons__verdict" data-grade-tone={item.assumed ? undefined : scoreTone(item.score)}>{factorVerdict(item)}</span></div>
      <p>{plainFactorReason(key, item, selection)}</p>
    </li>)}</ul>
    {missingScouting.length ? <p className="p28-pick-coverage">{missingScouting.includes("talent")
      ? `${reportLabel ? `An LBHT scouting report on ${name} exists, but his evaluation isn't complete yet` : `Scouting evaluation incomplete: LBHT hasn't completed an evaluation of ${name} yet`}. This grade is based on ${listWords(basis) || "the evidence available"}.`
      : `This grade doesn't include the ${listWords(missingScouting.map((key) => SCOUTING_WORDS[key]))}, which isn't available for ${name} yet.`}</p> : null}
    <details className="p28-pick-technical"><summary>Grading details</summary><div>
      <p>{selection.status === "SUPPORTED" ? "Complete evaluation" : incompleteLabel([selection])} · Based on {selection.evidenceCoverage}% of the full grading information · Grade confidence {selection.confidence}%</p>
      <dl>{entries.map(([key, item]) => <div key={key}><dt>{FACTOR_LABELS[key] || item.label}</dt><dd>{!item.available ? "Not available yet" : item.assumed ? `${item.score} / 100 (treated as neutral)` : `${item.score} / 100`}{item.available ? <small>{plainFactorReason(key, item, selection)}</small> : null}</dd></div>)}</dl>
      <p>{currentModel ? FACTOR_WEIGHT_TEXT : historical ? `This pick was graded with ${gradeModelLabel(modelVersion)}, which saved its own factor weights; they aren't restated here. See Grading Methodology for this grade's notes.` : "The grading model for this pick wasn't recorded, so its factor weights aren't shown. See Grading Methodology for this grade's notes."}</p>
    </div></details>
  </div></details>;
}
// BETA-07E: Draft Results tour (existing completed-draft page; nothing is created or changed).
const DRAFT_RESULTS_STEPS = [
  { id: "grade", target: "recap-grade", title: "Your draft grade", body: ["See how your draft decisions addressed team needs, found value and managed draft capital.", "Open How this grade works for what each category measures."] },
  { id: "class", target: "recap-class", title: "Your draft class", body: ["Each pick gets its own grade for value, need and fit, alongside the prospect's board rank."], unavailable: "This draft has no controlled team, so there is no draft class to show." },
  { id: "results", target: "recap-results", title: "Full Draft Results", body: ["Browse every selection in the draft. Search or filter by team and round; your picks are highlighted."] },
  { id: "share", target: "recap-actions", title: "Share and export", body: ["Share your draft on social media, by email or with a link, or start a new mock draft. Download the full results as CSV or JSON from Export Results."] },
];

function GradeExplanation({ evaluation }) {
  const limitations = [...new Set((evaluation.limitations || []).map(readableLimitation).filter(Boolean))];
  const unmapped = unmappedLimitations(evaluation);
  const historical = Boolean(evaluation.version) && evaluation.version !== DRAFT_EVALUATION_VERSION;
  // The current model's weights and category descriptions apply only to a grade explicitly saved with the current model.
  const currentModel = evaluation.version === DRAFT_EVALUATION_VERSION;
  return <details className="p28-recap-method">
    <summary>How this grade works</summary>
    <div className="p28-recap-method__content">
      {historical ? <p className="p28-recap-method__intro">This grade was saved with {gradeModelLabel(evaluation.version)}, an earlier version of LBHT's draft grading. It keeps its original method and isn't recalculated, so it may weigh your decisions differently than the current model.</p> : !currentModel ? <p className="p28-recap-method__intro">The grading model for this grade wasn't recorded, so its weights and method aren't described here. The grade is shown as it was saved.</p> : <p className="p28-recap-method__intro">Your class grade is mostly about the quality of your picks (70%), then your trades (15%), how well the class filled roster needs (10%) and future picks gained or spent (5%). Anything we can't evaluate is left out, never guessed.</p>}
      {!currentModel ? null : <dl className="p28-recap-method__categories">{GRADE_CATEGORIES.map((item) => <div key={item.key}>
        <dt><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{item.icon}</svg>{item.title}</dt>
        <dd>{item.text}</dd>
      </div>)}</dl>}
      {evaluation.categories?.trades?.applicable === false && tradeAssessment(evaluation.categories.trades).state === "none" ? <p className="p28-recap-method__note">{tradeAssessment(evaluation.categories.trades).lines[0]}</p> : null}
      <footer className="p28-recap-method__closing">
        <p>Your grade evaluates your draft-day decisions, not a prediction of each player's NFL career.</p>
        {limitations.map((item) => <p className="p28-recap-limitation" key={item}>{item}</p>)}
      </footer>
      <details className="p28-recap-method__technical"><summary>Grading Methodology</summary><div>
        {evaluation.confidence ? <p><strong>Grade confidence: {evaluation.confidence.label}</strong> · Your picks were graded on {evaluation.confidence.evidenceCoverage}% of the full grading information. This measures how much information the grade is built on, not how good your decisions were. It's separate from scouting coverage, which counts how many of your picks have a complete LBHT scouting evaluation.</p> : null}
        {evaluation.version === DRAFT_EVALUATION_VERSION ? <p>Pick factors: {FACTOR_WEIGHT_TEXT}</p> : null}
        {evaluation.version ? <p>Graded with {gradeModelLabel(evaluation.version)}{historical ? ` (the current model is ${gradeModelLabel(DRAFT_EVALUATION_VERSION)})` : ""}. A saved grade is never recalculated when the grading model changes.</p> : null}
        {unmapped.length ? <div className="p28-recap-method__notes"><p><strong>Grading notes</strong></p>{unmapped.map((note) => <p key={note}>{note}</p>)}</div> : null}
      </div></details>
    </div>
  </details>;
}

// BETA-08: "Your Trades" shows a prominent trade count and a plain summary of the
// team's actual pick movement (never a value claim). The engine's technical summary
// stays in the evaluation object and exports.
function TradeSummary({ summary, assessment }) {
  const extra = assessment && assessment.state !== "none" ? assessment.lines : [];
  return <div className="p28-recap-trades"><dt>Your Trades</dt><dd>
    {summary.count !== null ? <span className="p28-recap-trades__count"><strong>{summary.count}</strong><span>{summary.count === 1 ? "completed trade" : "completed trades"}</span></span> : null}
    {summary.sentences.map((sentence) => <span className="p28-recap-trades__line" key={sentence}>{sentence}</span>)}
    {extra.map((line) => <span className="p28-recap-trades__line" key={line}>{line}</span>)}
  </dd></div>;
}

function GradeCard({ evaluation, tradeSummary }) {
  if (!evaluation) return null;
  const bestValue = bestValueSelection(evaluation);
  return <section className="p28-recap-grade" data-tour="recap-grade" aria-label={`${evaluation.team?.name || "Team"} draft evaluation`}>
    <div className="p28-recap-grade__mark"><span>{evaluation.team?.name ? `${evaluation.team.name} draft grade` : "Draft grade"}</span><strong data-grade-tone={gradeTone(evaluation.grade)}>{evaluation.grade}</strong>{evaluation.overallScore == null ? null : <small>{evaluation.overallScore} / 100</small>}{evaluation.status === "PROVISIONAL" ? <em className="p28-recap-status">{incompleteLabel(evaluation.selections)}</em> : evaluation.status === "SUPPORTED" ? <em className="p28-recap-status p28-recap-status--supported">Complete evaluation</em> : null}</div>
    <div className="p28-recap-grade__body">{evaluation.assessment ? <h2>{/does not contain enough evidence/i.test(evaluation.assessment) ? "There isn't enough information yet to give this draft a complete grade." : assessmentText(evaluation)}</h2> : null}<div className="p28-recap-grade__categories">{Object.entries(evaluation.categories || {}).map(([key, item]) => <article key={key}><span>{categoryTitle(evaluation, key, item)}</span><strong>{item.applicable === false ? "N/A" : item.score ?? "—"}</strong>{item.applicable !== false && Number.isFinite(Number(item.score)) ? <i className="p28-recap-meter" data-grade-tone={scoreTone(item.score)} role="meter" aria-label={`${categoryTitle(evaluation, key, item)} score`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(item.score)}><b style={{ width: `${Math.max(0, Math.min(100, Number(item.score)))}%` }} /></i> : <small>{item.applicable === false ? categoryUnavailableText(key, item) : "Not graded"}</small>}</article>)}</div>
      <dl className="p28-recap-grade__summary">
        {bestValue ? <div><dt>Best Value Pick</dt><dd>{bestValue.pick.player.name}{Number.isFinite(number(bestValue.pick)) && number(bestValue.pick) > 0 ? ` at No. ${number(bestValue.pick)}` : ""}</dd></div> : null}
        {evaluation.keyNeed ? <div><dt>Biggest Need Filled</dt><dd>{evaluation.keyNeed.pick.player.position} — {evaluation.keyNeed.pick.player.name}</dd></div> : null}
        {evaluation.strategy ? <div><dt>Draft Strategy</dt><dd>{evaluation.strategy}</dd></div> : null}
        {/* Only this team's own trades; league-wide ownership changes are reported separately. */}
        {tradeSummary?.count === 0 && tradeAssessment(evaluation.categories?.trades, "member").state === "none" ? null : tradeSummary ? <TradeSummary summary={tradeSummary} assessment={tradeAssessment(evaluation.categories?.trades, tradeSummary.count === null ? "shared" : "member")} /> : <div><dt>Your Trades</dt><dd>{tradeAssessment(evaluation.categories?.trades).lines.join(" ")}</dd></div>}
        {(evaluation.reaches || []).length > 0 ? <div><dt>Potential Reaches</dt><dd>{evaluation.reaches.map((item) => `${item.pick.player.name} at No. ${number(item.pick)}`).join(", ")}</dd></div> : null}
      </dl>
      <GradeExplanation evaluation={evaluation} />
    </div>
  </section>;
}

function ShareGraphic({ format, draft, evaluation }) {
  const selections = evaluation?.selections || [];
  const visible = selections.slice(0, format === "square" ? 10 : 8);
  return <section className={`p28-share-card is-${format}`} data-share-format={format} aria-hidden="true">
    <header><b>LBHT</b><span>{draft?.year || 2027} DRAFT RECAP</span><strong>{evaluation?.grade || "—"}</strong></header>
    <div className="p28-share-card__team">{evaluation?.team && <img src={teamLogo(evaluation.team.name)} alt="" />}<div><span>{evaluation?.team?.name || "Your team"}</span><h2>{assessmentText(evaluation) || "Draft complete"}</h2></div></div>
    <div className="p28-share-card__picks">{visible.map((item) => <div key={item.pick.id || number(item.pick)}><b>R{round(item.pick)} · #{number(item.pick)}</b><span>{item.pick.player.name}</span><small>{item.pick.player.position} · {item.pick.player.college}</small></div>)}</div>
    {selections.length > visible.length && <p>+ {selections.length - visible.length} more selection{selections.length - visible.length === 1 ? "" : "s"}</p>}
    <footer><b>Build your draft at LBHTShow.com</b><span>Independent simulator · Not affiliated with the NFL</span></footer>
  </section>;
}

// eslint-disable-next-line no-unused-vars -- onExportPNG is kept for the graphic export (not a primary action).
export default function P28DraftRecap({ draft, picks = [], controlledTeams = [], evaluations = [], onNewDraft, onExportCSV, onExportJSON, onExportPNG, createShareLink, sitePictureURL, getBoardRank = () => "", shared = false, transactions = [], tradeHistoryAvailable = true, gradeNotice = null }) {
  const resultsTour = useTutorial(TUTORIAL_IDS.DRAFT_RESULTS);
  const [tourPhase, setTourPhase] = useState(null);
  const [promptDismissed, setPromptDismissed] = useState(false);
  // Shared (read-only) recaps never offer tutorials; signed-out visitors are never offered one (BETA-08).
  const tourAvailable = !shared && resultsTour.available;
  const showTourPrompt = tourAvailable && picks.length > 0 && resultsTour.shouldPrompt && !promptDismissed && tourPhase === null;
  const startResultsTour = () => { setPromptDismissed(true); setTourPhase("tour"); };
  const endResultsTour = (result) => {
    setTourPhase(null);
    setPromptDismissed(true);
    if (result === "completed") resultsTour.markCompleted(); else resultsTour.markSkipped();
  };
  const [shareOpen, setShareOpen] = useState(false);
  const [teamFilter, setTeamFilter] = useState("all");
  const [roundFilter, setRoundFilter] = useState("all");
  const [query, setQuery] = useState("");
  const primaryTeam = controlledTeams[0]?.team || null;
  // BETA-13: shared chronological order; acquired selections are labelled.
  const capitalIndex = useMemo(() => buildDraftCapitalIndex(picks, picks.find((pick) => pick?.draft_pick?.year)?.draft_pick?.year ?? null), [picks]);
  const teamPicks = useMemo(() => primaryTeam ? sortDraftCapital(picks.filter((pick) => pick.team?.id === primaryTeam.id), capitalIndex) : [], [picks, primaryTeam, capitalIndex]);
  const filtered = useMemo(() => picks.filter((pick) => {
    if (teamFilter !== "all" && String(pick.team?.id) !== teamFilter) return false;
    if (roundFilter !== "all" && String(round(pick)) !== roundFilter) return false;
    const haystack = `${pick.player?.name || ""} ${pick.player?.position || ""} ${pick.player?.college || ""} ${pick.team?.name || ""}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  }), [picks, query, roundFilter, teamFilter]);
  const tradeCount = picks.filter((pick) => pick.original_team?.id && pick.original_team.id !== pick.team?.id).length;
  const primaryEvaluation = evaluations.find((item) => item.team?.id === primaryTeam?.id) || evaluations[0] || null;
  const controlledIds = useMemo(() => new Set(controlledTeams.map((item) => item.team?.id).filter((id) => id !== undefined && id !== null)), [controlledTeams]);
  const draftYear = draft?.year || 2027;
  const shareText = useMemo(() => buildDraftShareText({ year: draftYear, classes: buildDraftClasses({ picks, controlledTeams, evaluations }), shared }), [draftYear, picks, controlledTeams, evaluations, shared]);
  const picture = useDraftPicture({ shareText, year: draftYear, enabled: PHONE || shareOpen });
  const { sharing, prepareLink, shareDraft } = usePhoneShare({ picture, shareText, createShareLink, openOptions: () => setShareOpen(true) });
  const rounds = Math.max(0, ...picks.map(round).filter(Number.isFinite));
  const subtitle = [rounds ? `${rounds} round${rounds === 1 ? "" : "s"}` : null, `${picks.length} pick${picks.length === 1 ? "" : "s"}`, primaryTeam ? `${primaryTeam.name} draft class` : null].filter(Boolean).join(" · ");

  return <main className="p28-recap">
    <section className="p28-recap-hero">
      <div className="p28-recap-hero__identity">
        {primaryTeam ? <span className="p28-recap-team-logo"><img src={teamLogo(primaryTeam.name)} alt="" onError={(event) => { event.currentTarget.hidden = true; }} /><b>{nflTeamAbbreviation(primaryTeam)}</b></span> : <span className="p28-recap-team-logo"><b>LBHT</b></span>}
        <div><h1>{draftYear} NFL Mock Draft</h1><p>{subtitle}</p></div>
      </div>
      <div className="p28-recap-actions" data-tour="recap-actions">{tourAvailable ? <button type="button" className="lbht-help-button" onClick={startResultsTour}>Help &amp; Tutorial</button> : null}<P28DraftReplay picks={picks} /><button type="button" aria-haspopup="dialog" onPointerDown={prepareLink} onClick={shareDraft} aria-busy={sharing || undefined}>Share Draft</button><button className="is-primary" onClick={onNewDraft}>New Mock Draft</button></div>
    </section>
    {shareOpen ? <P28ShareDialog createLink={createShareLink} sitePictureURL={sitePictureURL} shareText={shareText} picture={picture} onClose={() => setShareOpen(false)} /> : null}

    {/* V25.7: where this grade came from, or why there isn't one yet (text from ResultsGradePlan). */}
    {gradeNotice ? <p className="p28-recap-grade-note" role="status" aria-live="polite" aria-busy={gradeNotice.busy ? "true" : undefined}><span>{gradeNotice.text}</span>{gradeNotice.detail ? <span> {gradeNotice.detail}</span> : null}{gradeNotice.action ? <button type="button" onClick={gradeNotice.action.onClick}>{gradeNotice.action.label}</button> : null}</p> : null}
    {evaluations.map((evaluation) => <GradeCard key={evaluation.team?.id || evaluation.team?.name} evaluation={evaluation} tradeSummary={evaluation.team?.id != null ? summarizeTeamTrades({ transactions, teamId: evaluation.team.id, draftYear: draft?.year, picks, historyAvailable: tradeHistoryAvailable }) : null} />)}


    {primaryTeam && <section className="p28-recap-class" data-tour="recap-class">
      <header><div><span>Your draft class</span><h2>{primaryTeam.name} Draft Class</h2><p>{primaryEvaluation?.version === LEGACY_V1_VERSION ? "This draft was graded with LBHT's original model, which graded each pick on draft value, team need and roster building." : primaryEvaluation?.version && primaryEvaluation.version !== DRAFT_EVALUATION_VERSION ? `This draft was graded with ${gradeModelLabel(primaryEvaluation.version)}, an earlier version of LBHT's draft grading, and keeps its original method. See How this grade works.` : primaryEvaluation && !primaryEvaluation.version ? "The grading model for this draft wasn't recorded, so its method isn't described here. See How this grade works." : "Each pick is graded on draft value, team need and positional value, plus LBHT scouting on talent and fit wherever a complete scouting evaluation exists. Missing scouting is never guessed."}</p></div><strong>{teamPicks.length} pick{teamPicks.length === 1 ? "" : "s"}</strong></header>
      {(() => {
        // Only grades that carry factor detail (2.x); original-model (V1) grades never used scouting reports.
        const graded = (primaryEvaluation?.selections || []).filter((item) => item.factors);
        const scouted = graded.filter((item) => item.factors?.talent?.available).length;
        return graded.length && scouted < graded.length ? <p className="p28-recap-coverage"><strong>Scouting Coverage:</strong> {SCOUTING_COVERAGE_TEXT} {scouted ? `Complete LBHT scouting evaluations cover ${scouted} of your ${graded.length} picks.` : `None of your ${graded.length} pick${graded.length === 1 ? " has" : "s have"} a complete LBHT scouting evaluation yet.`}</p> : null;
      })()}
      <div className="p28-recap-class__grid">{teamPicks.length ? teamPicks.map((pick) => {
        const ownership = draftCapitalOwnership(pick, primaryTeam?.id, (id) => String(pick.original_team?.id) === String(id) ? pick.original_team?.name : picks.find((item) => String(item.team?.id) === String(id))?.team?.name || null);
        const pickEvaluation = primaryEvaluation?.selections.find((item) => item.pick.id === pick.id);
        return <article key={pick.id || number(pick)}>
        <div className="p28-recap-pick"><span>ROUND {round(pick)}{describeDraftCapital(pick, capitalIndex).roundPosition ? ` · PICK ${describeDraftCapital(pick, capitalIndex).roundPosition}` : ""}</span><strong>#{number(pick)}</strong></div>
        <IdentityImage pick={pick} />
        <div className="p28-recap-player"><h3>{pick.player?.name}</h3><p><b>{pick.player?.position || "—"}</b>{pick.player?.college ? ` · ${pick.player.college}` : ""}</p></div>
        <dl><div className="p28-recap-pick-grade"><dt>Pick grade</dt><dd data-grade-tone={gradeTone(pickEvaluation?.grade)}>{pickEvaluation?.grade || "—"}</dd></div><div><dt>Board rank</dt><dd>{getBoardRank(pick.player) || "—"}</dd></div>{evaluationLabel(pick.player) ? <div><dt>Prospect evaluation</dt><dd>{evaluationLabel(pick.player)}</dd></div> : null}</dl>
        {ownership.kind === "ACQUIRED" ? <small className="p28-recap-acquired">{ownership.label}</small> : null}
        {pickEvaluation?.factors ? <PickExplanation selection={pickEvaluation} reportLabel={evaluationLabel(pick.player)} modelVersion={primaryEvaluation?.version || null} /> : null}
      </article>;
      }) : <p className="p28-recap-empty">No completed selection is available for this controlled team.</p>}</div>
    </section>}

    <section className="p28-recap-board" data-tour="recap-results">
      <header><div><h2>Full Draft Results</h2><p className="p28-recap-board__facts" aria-label="Draft summary">{(() => { const teamCount = new Set(picks.map((pick) => pick.team?.id).filter(Boolean)).size; return [`${picks.length} selection${picks.length === 1 ? "" : "s"}`, `${teamCount} team${teamCount === 1 ? "" : "s"}`, tradeCount ? `${tradeCount} pick${tradeCount === 1 ? "" : "s"} changed teams` : "No picks changed teams"].join(" · "); })()}</p></div><details className="p28-recap-export-menu"><summary>Export Results</summary><div><button onClick={onExportCSV}>Download CSV</button><button onClick={onExportJSON}>Download JSON</button></div></details></header>
      <div className="p28-recap-filters"><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search player, team, school or position" aria-label="Search draft results" /><select value={roundFilter} onChange={(event) => setRoundFilter(event.target.value)} aria-label="Filter by round"><option value="all">All rounds</option>{[1,2,3,4,5,6,7].map((value) => <option key={value} value={value}>Round {value}</option>)}</select><select value={teamFilter} onChange={(event) => setTeamFilter(event.target.value)} aria-label="Filter by team"><option value="all">All teams</option>{[...new Map(picks.map((pick) => [pick.team?.id, pick.team])).values()].filter(Boolean).sort((a,b) => a.name.localeCompare(b.name)).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></div>
      <div className="p28-recap-table" role="table" aria-label="Full draft results">
        <div className="p28-recap-table__head" role="row"><span>Pick</span><span>Team</span><span>Prospect</span><span>Pos</span><span>Board</span></div>
        {filtered.map((pick) => <div className={`p28-recap-table__row${controlledIds.has(pick.team?.id) ? " is-mine" : ""}`} role="row" key={pick.id || `${number(pick)}-${pick.player?.name}`}>
          <strong><small>R{round(pick)}</small>#{number(pick)}</strong><div><IdentityImage pick={pick} team /><span>{pick.team?.name}{controlledIds.has(pick.team?.id) ? <em className="p28-recap-mine-tag">Your pick</em> : null}</span></div><div><IdentityImage pick={pick} /><span><b>{pick.player?.name}</b><small>{pick.player?.college}</small></span></div><span>{pick.player?.position}</span><span>{getBoardRank(pick.player) || "—"}</span>
        </div>)}
        {!filtered.length && <p className="p28-recap-empty">No selections match these filters.</p>}
      </div>
    </section>
    <div className="p28-share-card-stage"><ShareGraphic format="square" draft={draft} evaluation={primaryEvaluation} /><ShareGraphic format="landscape" draft={draft} evaluation={primaryEvaluation} /></div>
    <footer className="p28-recap-footer"><Link to="/">Return to simulator</Link><span>Independent simulator · Not affiliated with the NFL</span></footer>
    <LBHTTourPrompt open={showTourPrompt} title="Your draft is complete" body="Take a quick tour of your results: your draft grade, your class, the full draft and how to share it." onStart={startResultsTour} onSkip={() => endResultsTour("skipped")} />
    <LBHTGuidedTour open={tourPhase === "tour"} label="Draft Results tour" steps={DRAFT_RESULTS_STEPS} onFinish={() => endResultsTour("completed")} onClose={() => endResultsTour("skipped")} onSkip={() => endResultsTour("skipped")} />
  </main>;
}
