// BETA-10 Package D: Contributor Studio report guidance. Pure data and functions, shared by the
// Studio page and scripts/runBeta10Checks.mjs. The server enforces the same required sections
// (backend/apps/contributor_workflow.py CONTRIBUTOR_REQUIRED_SECTIONS); this only guides the writer.
//
// Examples are short illustrations written for LBHT, not quotations of any published report.

export const REQUIRED_SECTION_KEYS = Object.freeze(["overview", "strengths", "development_areas"]);

export const REPORT_SECTIONS = Object.freeze([
  {
    key: "overview", label: "Summary", required: true, rows: 4,
    hint: "Two to four sentences: who the player is, how he wins, and the headline of your evaluation.",
    example: "A three-year starter who wins with timing and anticipation rather than arm strength. He is at his best working the middle of the field on schedule, and the questions are about creating outside of structure.",
  },
  {
    key: "strengths", label: "Strengths", required: true, rows: 4,
    hint: "The traits that will translate. Tie each one to something you saw on film.",
    example: "Throws with anticipation on in-breaking routes; ball is out before the receiver clears the linebacker. Consistent footwork on play-action boots in both games reviewed.",
  },
  {
    key: "development_areas", label: "Weaknesses and development areas", required: true, rows: 4,
    hint: "What has to improve, how often it showed up, and whether it is coachable.",
    example: "Velocity drops on throws outside the numbers to the far hash. Against pressure up the middle he drifts rather than climbing, which cost two sacks in one game.",
  },
  {
    key: "position_traits", label: "Position-specific traits", required: false, rows: 4,
    hint: "Use the prompts for this player's position below.",
    example: null, // replaced by the position prompts
  },
  {
    key: "football_iq", label: "Football IQ observations", required: false, rows: 3,
    hint: "Recognition, adjustments, communication, situational awareness.",
    example: "Identifies the rotating safety pre-snap and changes protection; rarely fooled by simulated pressure.",
  },
  {
    key: "athletic_observations", label: "Athletic observations", required: false, rows: 3,
    hint: "Play speed, change of direction, play strength as seen on film. Leave testing numbers to verified sources.",
    example: "Plays faster than his size suggests; sudden in short areas but long speed is average.",
  },
  {
    key: "projected_role", label: "NFL projection", required: false, rows: 3,
    hint: "Likely role and timeline (for example: rotational year one, starter by year two).",
    example: "Developmental backup with starter upside in a timing-based offense by year two.",
  },
  {
    key: "scheme_compatibility", label: "Scheme fit", required: false, rows: 3,
    hint: "Systems or roles where he fits best, and where he would struggle.",
    example: "Best in a West Coast passing game with heavy play-action; less suited to a vertical, isolation-based scheme.",
  },
]);

// Official positions in the LBHT prospect catalog: QB RB WR TE OT OG C OL DT NT DL DE EDGE ER LB CB S DB K P.
const POSITION_GROUPS = Object.freeze({
  QB: "QB", RB: "RB", FB: "RB", WR: "WR", TE: "TE",
  OT: "OT", OG: "IOL", C: "IOL", G: "IOL", IOL: "IOL", OL: "IOL",
  DT: "DL", NT: "DL", DL: "DL", IDL: "DL",
  EDGE: "EDGE", ER: "EDGE", DE: "EDGE", OLB: "EDGE",
  LB: "LB", ILB: "LB", MLB: "LB",
  CB: "CB", S: "S", FS: "S", SS: "S", DB: "S",
  K: "ST", P: "ST", LS: "ST",
});

export function positionGroup(position) {
  return POSITION_GROUPS[String(position || "").trim().toUpperCase()] || null;
}

const POSITION_PROMPTS = Object.freeze({
  QB: { label: "Quarterback", prompts: ["Accuracy and ball placement by level", "Processing and progression speed", "Pocket presence and play under pressure", "Arm talent and throwing platforms"] },
  RB: { label: "Running back", prompts: ["Vision and patience at the line", "Contact balance and yards after contact", "Receiving value and route running", "Pass protection"] },
  WR: { label: "Wide receiver", prompts: ["Release against press", "Route detail and separation", "Hands and catch radius", "Run after the catch"] },
  TE: { label: "Tight end", prompts: ["In-line blocking", "Route running and separation", "Hands in traffic", "Alignment flexibility"] },
  OT: { label: "Offensive tackle", prompts: ["Pass-set quickness and depth", "Hand usage and punch timing", "Anchor against power", "Run-game movement and finishing"] },
  IOL: { label: "Interior offensive line (guard / center)", prompts: ["Anchor against interior power", "Combination blocks and climbing to the second level", "Pulling and space blocking", "Snap and line calls (centers)"] },
  DL: { label: "Interior defensive line", prompts: ["First-step quickness", "Block shedding and run anchor", "Interior pass-rush plan", "Gap versatility"] },
  EDGE: { label: "Edge rusher", prompts: ["Get-off and bend", "Pass-rush moves and counters", "Setting the edge against the run", "Effort and pursuit"] },
  LB: { label: "Linebacker", prompts: ["Run fits and diagnosis", "Range sideline to sideline", "Coverage drops and man coverage", "Blitz timing and tackling"] },
  CB: { label: "Cornerback", prompts: ["Press technique and footwork", "Transitions and recovery speed", "Ball skills at the catch point", "Run support and tackling"] },
  S: { label: "Safety", prompts: ["Range from the deep middle", "Box play and run support", "Matching tight ends and slots", "Communication and disguise"] },
  ST: { label: "Specialist", prompts: ["Leg strength and consistency", "Operation time and hang time", "Performance in weather and pressure situations", "Directional control"] },
});

export function positionTraitGuide(position) {
  const group = positionGroup(position);
  return group ? { group, ...POSITION_PROMPTS[group] } : null;
}

const filled = (value) => String(value || "").trim().length > 0;

// The checklist shown beside the editor. `ready` means the server will accept the submission and the
// report can be published with the contributor's name (publication permission).
export function reportCompleteness(report) {
  const sections = report?.sections || {};
  const items = [
    { id: "prospect", label: "Prospect selected", required: true, done: filled(report?.application_prospect_ref) },
    { id: "title", label: "Report title", required: true, done: filled(report?.title) },
    ...REPORT_SECTIONS.filter((section) => section.required).map((section) => ({ id: section.key, label: section.label, required: true, done: filled(sections[section.key]) })),
    { id: "grade", label: "Grade has a grading scale", required: true, done: !filled(report?.grade_value) || filled(report?.grade_scale) },
    { id: "permission", label: "Publication permission", required: true, done: Boolean(report?.publication_permission) },
    { id: "film", label: "Games or film reviewed", required: false, done: filled(report?.film_context) },
    { id: "position_traits", label: "Position-specific traits", required: false, done: filled(sections.position_traits) },
    { id: "projected_role", label: "NFL projection", required: false, done: filled(sections.projected_role) },
  ];
  return { items, ready: items.every((item) => !item.required || item.done), canSaveDraft: items[0].done && items[1].done };
}

export const STUDIO_STATUS = Object.freeze({
  DRAFT: { label: "Draft", tone: "draft", help: "Only you can see this report." },
  SUBMITTED: { label: "Awaiting review", tone: "submitted", help: "An LBHT editor is reviewing it. Retract it to make changes." },
  REJECTED: { label: "Returned for changes", tone: "returned", help: "Read the editor's note, revise and resubmit." },
  PUBLISHED: { label: "Published", tone: "published", help: "Visible in Prospect Intelligence with your name and organization." },
  UNPUBLISHED: { label: "Withdrawn", tone: "withdrawn", help: "No longer public. An editor can republish or archive it." },
  ARCHIVED: { label: "Archived", tone: "archived", help: "Kept for the record; no further changes." },
});

export const STUDIO_FILTERS = Object.freeze([
  ["all", "All", () => true],
  ["drafts", "Drafts", (row) => row.status === "DRAFT"],
  ["returned", "Returned", (row) => row.status === "REJECTED"],
  ["review", "In review", (row) => row.status === "SUBMITTED"],
  ["published", "Published", (row) => row.status === "PUBLISHED"],
  ["closed", "Withdrawn / archived", (row) => row.status === "UNPUBLISHED" || row.status === "ARCHIVED"],
]);
