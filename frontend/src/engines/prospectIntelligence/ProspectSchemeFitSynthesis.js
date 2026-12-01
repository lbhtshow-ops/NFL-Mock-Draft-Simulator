// Prospect scheme fit and team fit synthesis (BETA-07D).
//
// Builds position-specific scheme and role conclusions from evidence FIE already
// holds: the canonical scouting synthesis (trait-level strengths and concerns from
// ScoutingReportSynthesis.js), official-bio career records (positions and starts),
// attributed publisher role projections and the selected team's identity and needs.
//
// It never invents a trait, a team scheme or a personnel need:
//   - a scheme fit is listed only when a scouting strength supports it;
//   - a scheme limitation is listed only when a scouting concern supports it;
//   - team compatibility is stated only when the team's system is identified;
//     adaptive or unidentified systems are reported as such.
// Every conclusion carries `support` (the trait ids behind it). Scheme compatibility
// is an inference from scouting traits, marked `inferred: true`; it is not a film
// study of the prospect in that scheme. No numerical score is produced.

import { positionGroup } from "./ScoutingReportSynthesis.js";

export const SCHEME_FIT_SYNTHESIS_VERSION = "FIE-SCHEME-FIT-SYNTHESIS-1.0.0";

// Scheme families used to compare prospect traits with team systems.
export const SCHEME_FAMILIES = {
  WIDE_ZONE: "outside-zone run game",
  GAP_POWER: "gap and power run game",
  PLAY_ACTION: "play-action passing game",
  WEST_COAST: "timing-based West Coast passing game",
  VERTICAL: "vertical passing game",
  SPREAD_RPO: "spread and RPO offense",
  DROPBACK: "pass-heavy dropback offense",
  ONE_GAP: "attacking one-gap front",
  TWO_GAP: "block-control, two-gap front",
  PRESSURE: "pressure-heavy defense",
  PRESS_MAN: "press-man coverage scheme",
  ZONE_MATCH: "zone and match coverage scheme",
};

// Position rules. `fit` entries need the trait as a strength; `limit` entries need it
// as a concern. `families` link the conclusion to team systems.
const RULES = {
  QB: {
    fit: [
      { traits: ["placement", "anticipation", "processing"], families: ["WEST_COAST"], text: "Accuracy and timing suit rhythm-based West Coast concepts." },
      { traits: ["arm"], families: ["VERTICAL", "PLAY_ACTION"], text: "Arm strength supports vertical shots and play-action throws." },
      { traits: ["mobility"], families: ["SPREAD_RPO"], text: "Mobility adds RPO, bootleg and designed-run options." },
      { traits: ["pocket", "composure"], families: ["DROPBACK"], text: "Pocket management suits a dropback passing game." },
    ],
    limit: [
      { traits: ["pocket"], families: ["DROPBACK"], text: "Pocket management under pressure is a risk in a dropback-heavy offense." },
      { traits: ["decisions"], families: ["DROPBACK", "VERTICAL"], text: "Decision-making needs to tighten before he carries a high-volume passing offense." },
      { traits: ["arm"], families: ["VERTICAL"], text: "Arm strength may limit how much a vertical offense can ask of him." },
      { traits: ["placement", "anticipation"], families: ["WEST_COAST"], text: "Accuracy and timing need refinement for a rhythm-based passing game." },
      { traits: ["processing"], families: ["WEST_COAST", "DROPBACK"], text: "Progression reading needs development for full-field passing concepts." },
    ],
  },
  RB: {
    fit: [
      { traits: ["vision", "patience"], families: ["WIDE_ZONE"], text: "Vision and patience suit one-cut zone running." },
      { traits: ["contact"], families: ["GAP_POWER"], text: "Contact balance suits downhill gap and power runs." },
      { traits: ["burst"], families: ["WIDE_ZONE", "SPREAD_RPO"], text: "Burst gives him big-play potential when the run is blocked to the perimeter." },
      { traits: ["receiving"], families: ["SPREAD_RPO", "DROPBACK"], text: "Receiving ability fits spread formations and passing-down usage." },
      { traits: ["protection"], families: ["DROPBACK"], text: "Pass protection makes him usable on third down." },
    ],
    limit: [
      { traits: ["protection"], families: ["DROPBACK"], text: "Pass protection needs development before a full third-down role." },
      { traits: ["vision", "patience"], families: ["WIDE_ZONE"], text: "Reading zone blocking needs refinement for a one-cut zone scheme." },
      { traits: ["security"], families: [], text: "Ball security needs to improve to earn a featured workload." },
      { traits: ["contact"], families: ["GAP_POWER"], text: "Contact balance is a question in a downhill, between-the-tackles role." },
    ],
  },
  RECEIVER: {
    fit: [
      { traits: ["routes", "adjustments"], families: ["WEST_COAST", "DROPBACK"], text: "Route running suits timing-based passing concepts." },
      { traits: ["speed"], families: ["VERTICAL", "PLAY_ACTION"], text: "Speed lets him stretch the field in vertical and play-action concepts." },
      { traits: ["yac"], families: ["SPREAD_RPO", "WEST_COAST"], text: "Run-after-catch ability suits quick-game, screen and RPO concepts." },
      { traits: ["hands", "bodyControl", "receiving"], families: ["DROPBACK"], text: "Reliable hands and ball skills give a quarterback a trusted target." },
      { traits: ["spatial"], families: ["WEST_COAST", "DROPBACK"], text: "Coverage awareness helps him find space against zone." },
      { traits: ["blocking"], families: ["GAP_POWER", "WIDE_ZONE", "PLAY_ACTION"], text: "Blocking lets him stay on the field in run-first and play-action personnel." },
      { traits: ["versatility"], families: ["SPREAD_RPO"], text: "Versatility lets an offense move him across formations." },
    ],
    limit: [
      { traits: ["routes"], families: ["WEST_COAST", "DROPBACK"], text: "Route running needs refinement for a timing-based passing game." },
      { traits: ["speed"], families: ["VERTICAL"], text: "May not consistently threaten defenses vertically." },
      { traits: ["hands"], families: [], text: "Catch reliability needs to improve to earn high-volume targets." },
      { traits: ["blocking"], families: ["GAP_POWER", "WIDE_ZONE"], text: "Blocking limits his early usage in run-heavy personnel." },
    ],
  },
  OL: {
    fit: [
      { traits: ["athleticism"], families: ["WIDE_ZONE"], text: "Movement skills suit outside-zone reach and climb blocks." },
      { traits: ["runBlock"], families: ["GAP_POWER"], text: "Run-blocking power suits gap and power schemes." },
      { traits: ["passPro"], families: ["DROPBACK", "VERTICAL"], text: "Pass protection holds up in pass-heavy and dropback offenses." },
      { traits: ["technique"], families: [], text: "Hand use and technique give him a reliable foundation in any blocking scheme." },
      { traits: ["recognition", "assignments"], families: ["DROPBACK"], text: "Recognition of stunts and blitzes helps against pressure-heavy defenses." },
    ],
    limit: [
      { traits: ["passPro"], families: ["DROPBACK", "VERTICAL"], text: "Pass protection is a risk in offenses that ask him to hold up on long-developing dropbacks." },
      { traits: ["athleticism"], families: ["WIDE_ZONE"], text: "Movement skills are a concern in zone schemes that require reach blocks." },
      { traits: ["runBlock"], families: ["GAP_POWER"], text: "Run blocking needs to improve for a gap and power scheme." },
      { traits: ["technique"], families: [], text: "Hand technique needs refinement against NFL power and speed." },
      { traits: ["recognition"], families: ["DROPBACK"], text: "Stunt and blitz recognition needs work against pressure-heavy defenses." },
    ],
  },
  FRONT: {
    fit: [
      { traits: ["getOff"], families: ["ONE_GAP", "PRESSURE"], text: "First-step quickness suits an attacking one-gap front." },
      { traits: ["power", "runDefense"], families: ["TWO_GAP"], text: "Strength at the point of attack suits block-control responsibilities." },
      { traits: ["rushPlan"], families: ["PRESSURE", "ONE_GAP"], text: "Pass-rush skill gives him value in sub-packages and pressure-heavy fronts." },
      { traits: ["gap", "recognition"], families: ["TWO_GAP"], text: "Gap discipline and recognition suit assignment-sound run defense." },
      { traits: ["motor"], families: [], text: "Motor and pursuit add value on every down." },
    ],
    limit: [
      { traits: ["runDefense"], families: ["TWO_GAP"], text: "Run defense may limit him to passing-down snaps early." },
      { traits: ["power"], families: ["TWO_GAP"], text: "Lacks the power profile for two-gap responsibilities." },
      { traits: ["getOff"], families: ["ONE_GAP"], text: "Get-off is a concern in a front built on penetration." },
      { traits: ["rushPlan"], families: ["PRESSURE"], text: "Pass-rush plan needs development to win consistently as a rusher." },
      { traits: ["gap"], families: ["TWO_GAP"], text: "Gap discipline needs work against NFL run schemes." },
    ],
  },
  LB: {
    fit: [
      { traits: ["coverage", "pursuit"], families: ["ZONE_MATCH"], text: "Range and coverage ability suit zone-heavy, sub-package defenses." },
      { traits: ["runDefense", "tackling"], families: ["TWO_GAP", "ONE_GAP"], text: "Downhill run defense fits an every-down, run-stopping role." },
      { traits: ["rush"], families: ["PRESSURE"], text: "Blitz ability adds value in pressure-heavy schemes." },
      { traits: ["diagnosis"], families: [], text: "Quick diagnosis lets him play fast in any front." },
    ],
    limit: [
      { traits: ["coverage"], families: ["ZONE_MATCH"], text: "Coverage concerns could limit him to early downs at first." },
      { traits: ["tackling"], families: [], text: "Tackling needs to be more consistent for an every-down role." },
      { traits: ["runDefense"], families: ["TWO_GAP"], text: "Taking on blocks is a concern in run-first fronts." },
      { traits: ["diagnosis"], families: [], text: "Diagnosis needs to speed up against NFL offenses." },
    ],
  },
  DB: {
    fit: [
      { traits: ["coverage"], families: ["PRESS_MAN"], text: "Man-coverage ability suits press-man and Cover 1 schemes." },
      { traits: ["routeRecognition", "leverage"], families: ["ZONE_MATCH"], text: "Route recognition and leverage suit zone and match coverage." },
      { traits: ["ballSkills"], families: ["ZONE_MATCH", "PRESS_MAN"], text: "Ball skills give him takeaway potential in any coverage." },
      { traits: ["speed"], families: ["PRESS_MAN"], text: "Speed and recovery let him survive in man coverage." },
      { traits: ["tackling"], families: ["ZONE_MATCH"], text: "Run support fits schemes that ask defensive backs to tackle in space." },
      { traits: ["versatility"], families: [], text: "Versatility lets a defense use him in more than one alignment." },
    ],
    limit: [
      { traits: ["coverage"], families: ["PRESS_MAN"], text: "Man-coverage concerns limit his fit in press-heavy schemes." },
      { traits: ["tackling"], families: ["ZONE_MATCH"], text: "Tackling is a risk in schemes that ask him to support the run." },
      { traits: ["speed"], families: ["PRESS_MAN"], text: "Long speed may be tested in man coverage." },
      { traits: ["routeRecognition", "leverage"], families: ["ZONE_MATCH"], text: "Route recognition needs development for zone and match coverage." },
    ],
  },
};

// Team scheme text -> families. Only concrete system descriptions map; adaptive or
// blended systems are left unmapped and reported as not specifically identified.
const OFFENSE_PATTERNS = [
  [/wide zone|mcvay|outside zone/i, ["WIDE_ZONE", "PLAY_ACTION"]],
  [/power/i, ["GAP_POWER"]],
  [/play action/i, ["PLAY_ACTION"]],
  [/west coast|timing|mcvay/i, ["WEST_COAST"]],
  [/vertical/i, ["VERTICAL"]],
  [/spread|rpo|qb run/i, ["SPREAD_RPO"]],
  [/pass first|vertical passing|modern pass|shotgun|motion passing|spread concepts/i, ["DROPBACK"]],
];
const DEFENSE_PATTERNS = [
  [/man coverage/i, ["PRESS_MAN"]],
  [/\bzone\b/i, ["ZONE_MATCH"]],
  [/pressure|aggressive|attack/i, ["PRESSURE"]],
  [/4-3/i, ["ONE_GAP"]],
  [/3-4/i, ["TWO_GAP"]],
];

const humanize = (value) => String(value || "").toLowerCase().replace(/_/g, " ");
// Readable description of a team system that may be a label or a structured record.
export function describeTeamSystem(value) {
  if (!value) return null;
  if (typeof value === "string") return /^(not yet established|pending|unavailable)$/i.test(value.trim()) ? null : value.trim();
  if (typeof value !== "object") return null;
  const parts = [];
  if (value.baseAlignment) parts.push(`${value.baseAlignment} base${value.changeFromPriorBase ? ` (changed from ${value.changeFromPriorBase})` : ""}`);
  if (value.status === "NEW_2026_SYSTEM" || value.status === "NEW_2026_OFFENSE") parts.push("New system in 2026");
  if (value.composition) parts.push(/STAFF/.test(value.composition) ? "Blend of the staff's prior systems" : "Blend of prior systems");
  if (value.emphasis === "RUN_PASS_BALANCE") parts.push("Balanced run/pass approach");
  else if (value.emphasis === "MATCHUP_DRIVEN") parts.push("Matchup-driven game plans");
  else if (value.emphasis) parts.push(humanize(value.emphasis));
  if (value.designPrinciple) parts.push({ PERSONNEL_STRENGTH_ADAPTIVE: "Built around personnel strengths", ADAPT_TO_QUARTERBACK_STRENGTHS: "Built around the quarterback's strengths", ADAPT_TO_PLAYER_STRENGTHS: "Built around player strengths", ADAPT_TO_CURRENT_PERSONNEL: "Adapted to current personnel", QUARTERBACK_FRIENDLY: "Quarterback-friendly concepts", BUILD_AROUND_PLAYER_STRENGTHS: "Built around player strengths" }[value.designPrinciple] || humanize(value.designPrinciple));
  if (value.personnelAdaptive && !value.designPrinciple) parts.push("Adapts to personnel");
  if (value.continuityModel === "EVOLUTION_NOT_OVERHAUL") parts.push("Evolution of the prior offense");
  if (value.quarterbackUsage === "MORE_UNDER_CENTER") parts.push("more under center");
  if (value.runPassApproach === "MORE_BALANCED") parts.push("more balanced run/pass");
  const text = parts.filter(Boolean).join("; ");
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
}

export function teamSchemeFamilies(value, side) {
  if (!value) return [];
  if (typeof value === "object") {
    // Structured records only map when they name a concrete alignment.
    if (side === "defense" && value.baseAlignment) return teamSchemeFamilies(String(value.baseAlignment), side);
    return [];
  }
  const patterns = side === "offense" ? OFFENSE_PATTERNS : DEFENSE_PATTERNS;
  return [...new Set(patterns.filter(([pattern]) => pattern.test(value)).flatMap(([, families]) => families))];
}

const OFFENSIVE_GROUPS = new Set(["QB", "RB", "RECEIVER", "OL"]);
const POSITION_ALIASES = { OT: ["OT", "OL", "T"], IOL: ["IOL", "OG", "G", "C", "OC", "OL"], OG: ["IOL", "OG", "G", "OL"], G: ["IOL", "OG", "G", "OL"], C: ["IOL", "C", "OC", "OL"], EDGE: ["EDGE", "ER", "DE", "OLB"], ER: ["EDGE", "ER", "DE"], DE: ["EDGE", "DE", "ER", "DL"], DT: ["DT", "DL", "IDL", "NT"], DL: ["DT", "DL", "IDL", "DE"], IDL: ["DT", "DL", "IDL"], S: ["S", "SAF", "FS", "SS", "DB"], SAF: ["S", "SAF"], FS: ["S", "FS", "SAF"], SS: ["S", "SS", "SAF"], CB: ["CB", "DB"], LB: ["LB", "ILB", "OLB", "MLB"], ILB: ["LB", "ILB"], OLB: ["LB", "OLB", "EDGE"] };
const DISPLAY_POSITION = { ER: "EDGE", DE: "EDGE", OG: "IOL", G: "IOL", OC: "C", SAF: "S" };
const samePosition = (a, b) => { const left = String(a || "").toUpperCase(); const right = String(b || "").toUpperCase(); return left === right || (POSITION_ALIASES[left] || []).includes(right); };
// Oxford comma when an item already contains "and", so lists never read "X and Y and Z".
export const listJoin = (items) => items.length <= 1 ? (items[0] || "") : items.length === 2 && !items.some((item) => / and /.test(item)) ? `${items[0]} and ${items[1]}` : `${items.slice(0, -1).join(", ")}${items.length > 2 || items.some((item) => / and /.test(item)) ? "," : ""} and ${items[items.length - 1]}`;
export const possessive = (name) => /s$/i.test(name) ? `${name}'` : `${name}'s`;
const sentenceCase = (text) => `${String(text).charAt(0).toUpperCase()}${String(text).slice(1)}`;

function careerPositions(careerRecord) {
  const seasons = (careerRecord?.seasons || []).filter((row) => row.position);
  if (!seasons.length) return null;
  const counts = new Map();
  for (const row of seasons) counts.set(row.position, (counts.get(row.position) || 0) + (Number(row.starts) || 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([position]) => position);
}
export function careerStarts(careerRecord) {
  if (Number.isFinite(Number(careerRecord?.careerTotals?.starts))) return Number(careerRecord.careerTotals.starts);
  const seasons = (careerRecord?.seasons || []).filter((row) => Number.isFinite(Number(row.starts)));
  return seasons.length ? seasons.reduce((sum, row) => sum + Number(row.starts), 0) : null;
}

// Usage role by position, refined only by evidence (career positions, weight, traits).
function roleDescription({ position, group, strengths, positions, weight }) {
  const pos = String(position || "").toUpperCase();
  const has = (...ids) => ids.some((id) => strengths.has(id));
  const played = positions?.[0] || null;
  if (group === "OL") {
    if (played) return `${sentenceCase(played)}${positions.length > 1 ? ` with experience at ${listJoin(positions.slice(1))}` : ""}`;
    return pos === "OT" ? "Offensive tackle" : pos === "C" ? "Center" : "Interior offensive lineman";
  }
  // Roles are named from documented strengths only; a missing trait never implies a style.
  if (group === "QB") return has("mobility") ? "Dual-threat quarterback" : "Quarterback";
  if (group === "RB") return has("receiving") && has("vision", "contact") ? "Three-down running back" : has("receiving") ? "Receiving back" : has("contact") ? "Early-down, between-the-tackles runner" : "Running back";
  if (group === "RECEIVER") {
    if (pos === "TE") return has("blocking") && has("routes", "receiving", "hands") ? "In-line tight end with receiving value" : has("blocking") ? "In-line blocking tight end" : has("routes", "receiving", "speed", "yac") ? "Move tight end / receiving threat" : "Tight end";
    return has("routes") && has("speed") ? "Route-running receiver with vertical speed" : has("routes") ? "Route-running receiver" : has("speed") ? "Vertical receiver" : has("yac") ? "Run-after-catch receiver" : "Wide receiver";
  }
  if (group === "FRONT") {
    if (["DT", "DL", "IDL", "NT"].includes(pos)) return weight >= 315 && has("power", "runDefense") ? "Nose / two-gap interior lineman" : has("getOff", "rushPlan") ? "Penetrating 3-technique" : has("power", "runDefense") ? "Run-stopping interior lineman" : "Interior defensive lineman";
    return has("rushPlan", "getOff") && has("runDefense", "power") ? "Every-down edge defender" : has("rushPlan", "getOff") ? "Pass-rushing edge" : has("runDefense", "power") ? "Run-defending edge" : "Edge defender";
  }
  if (group === "LB") return has("coverage") && has("runDefense", "tackling") ? "Every-down linebacker" : has("coverage", "pursuit") ? "Coverage linebacker" : has("rush") ? "Blitzing linebacker" : has("runDefense", "tackling") ? "Downhill run-stopping linebacker" : "Linebacker";
  if (group === "DB") {
    if (pos === "CB") return has("versatility") ? "Outside or nickel corner" : has("coverage", "speed") ? "Outside man-coverage corner" : has("routeRecognition", "leverage") ? "Zone corner" : "Cornerback";
    return has("versatility") ? "Movable safety" : has("tackling") && has("speed", "routeRecognition", "coverage") ? "Two-way safety" : has("speed", "routeRecognition") ? "Range safety" : has("tackling") ? "Box safety" : "Safety";
  }
  return null;
}

export function synthesizeSchemeFit({ position = null, report = null, careerRecord = null, measurements = null, projectedRole = null, team = null } = {}) {
  const group = positionGroup(position);
  const rules = group ? RULES[group] : null;
  const items = report?.available ? [...(report.strengths || []), ...(report.concerns || []), ...(report.mixed || [])] : [];
  if (!rules || !items.length) {
    return { available: false, version: SCHEME_FIT_SYNTHESIS_VERSION, reason: !rules ? "POSITION_NOT_SUPPORTED" : "NO_SCOUTING_TRAIT_EVIDENCE", team: teamOnly(team, group) };
  }
  const strengthIds = new Set((report.strengths || []).map((item) => item.trait));
  const concernIds = new Set((report.concerns || []).map((item) => item.trait));
  const corroborated = new Set([...(report.strengths || []), ...(report.concerns || [])].filter((item) => item.corroborated).map((item) => item.trait));
  const fits = rules.fit.map((rule) => ({ rule, support: rule.traits.filter((id) => strengthIds.has(id)) })).filter(({ support }) => support.length)
    .map(({ rule, support }) => ({ text: rule.text, families: rule.families, support, corroborated: support.some((id) => corroborated.has(id)) }))
    .sort((a, b) => Number(b.corroborated) - Number(a.corroborated) || b.support.length - a.support.length);
  const limits = rules.limit.map((rule) => ({ rule, support: rule.traits.filter((id) => concernIds.has(id)) })).filter(({ support }) => support.length)
    .map(({ rule, support }) => ({ text: rule.text, families: rule.families, support, corroborated: support.some((id) => corroborated.has(id)) }));
  // Best scheme families: those backed by strengths and not undercut by a concern.
  const limitFamilies = new Set(limits.flatMap((item) => item.families));
  const familyScore = new Map();
  for (const fit of fits) for (const family of fit.families) familyScore.set(family, (familyScore.get(family) || 0) + fit.support.length + (fit.corroborated ? 1 : 0));
  const bestFamilies = [...familyScore.entries()].filter(([family]) => !limitFamilies.has(family)).sort((a, b) => b[1] - a[1]).map(([family]) => family).slice(0, 3);
  const positions = careerPositions(careerRecord);
  const weight = Number(measurements?.current?.weightPounds ?? measurements?.weightPounds) || null;
  const role = roleDescription({ position, group, strengths: strengthIds, positions, weight });
  const starts = careerStarts(careerRecord);
  const usage = [
    positions ? `Played ${listJoin(positions)} in college${starts !== null ? ` (${starts} career starts)` : ""}.` : (starts !== null ? `Made ${starts} career starts in college.` : null),
    projectedRole ? `${projectedRole.source} projects him as ${/^[aeiou]/i.test(projectedRole.role) ? "an" : "a"} ${String(projectedRole.role).toLowerCase()}.` : null,
  ].filter(Boolean);
  // No position rule matched: nothing to compare with a team system.
  const teamFit = fits.length || limits.length ? compareWithTeam({ team, group, position, fits, limits, bestFamilies }) : teamOnly(team, group);
  return {
    available: fits.length > 0 || limits.length > 0,
    version: SCHEME_FIT_SYNTHESIS_VERSION,
    inferred: true,
    basis: "SCOUTING_TRAIT_INFERENCE",
    side: OFFENSIVE_GROUPS.has(group) ? "offense" : "defense",
    role,
    usage,
    bestFits: bestFamilies.map((family) => ({ family, label: SCHEME_FAMILIES[family] })),
    strengths: fits.map(({ text, support, corroborated: isCorroborated }) => ({ text, support, corroborated: isCorroborated })),
    limitations: limits.map(({ text, support, corroborated: isCorroborated }) => ({ text, support, corroborated: isCorroborated })),
    team: teamFit,
    numericalEvaluationAuthorized: false,
  };
}

function needFor(team, position) {
  const needs = (team?.needs?.sorted || team?.needs || []).filter((need) => need && (need.position || typeof need === "string"));
  const index = needs.findIndex((need) => samePosition(position, need.position || need));
  return index < 0 ? null : { rank: index + 1, label: needs[index].label || null, position: needs[index].position || needs[index] };
}

function teamOnly(team, group) {
  if (!team) return null;
  const side = group && !OFFENSIVE_GROUPS.has(group) ? "defense" : "offense";
  return { name: team.name || null, system: describeTeamSystem(side === "offense" ? team.offense : team.defense), side, compatibility: "NOT_ESTABLISHED" };
}

function compareWithTeam({ team, group, position, fits, limits, bestFamilies }) {
  if (!team) return null;
  const side = OFFENSIVE_GROUPS.has(group) ? "offense" : "defense";
  const raw = side === "offense" ? team.offense : team.defense;
  const system = describeTeamSystem(raw);
  const families = teamSchemeFamilies(raw, side);
  const name = team.name || "This team";
  const need = needFor(team, position);
  const needText = need
    ? `${need.position} is ${possessive(name)} ${need.rank === 1 ? "top" : `No. ${need.rank}`} roster need${need.label ? ` (${String(need.label).toLowerCase()} priority)` : ""}.`
    : `${DISPLAY_POSITION[String(position || "").toUpperCase()] || String(position || "This position").toUpperCase()} is not among ${possessive(name)} top identified needs, so he would be a value or depth selection.`;
  if (!families.length) {
    return { name, side, system, families: [], compatibility: "NOT_ESTABLISHED", need, needText,
      summary: system ? `${possessive(name)} ${side} is described as "${system}", which does not identify a specific system to match against.` : `${possessive(name)} ${side === "offense" ? "offensive" : "defensive"} system has not been identified.` };
  }
  const matched = fits.filter((fit) => fit.families.some((family) => families.includes(family)));
  const conflicts = limits.filter((limit) => limit.families.some((family) => families.includes(family)));
  const compatibility = matched.length && !conflicts.length ? "GOOD" : matched.length ? "MIXED" : conflicts.length ? "CONCERN" : "NEUTRAL";
  const systemName = system || "system";
  const lower = (text) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  const summary = compatibility === "GOOD"
    ? `His traits line up with ${possessive(name)} ${systemName} ${side}: ${lower(matched[0].text)}`
    : compatibility === "MIXED"
      ? `Parts of his game suit ${possessive(name)} ${systemName} ${side}, but ${lower(conflicts[0].text)}`
      : compatibility === "CONCERN"
        ? `${possessive(name)} ${systemName} ${side} would test a known weakness: ${lower(conflicts[0].text)}`
        : `His documented strengths do not point to a specific advantage in ${possessive(name)} ${systemName} ${side}${bestFamilies.length ? `; he is best suited to ${listJoin(bestFamilies.map((family) => `${/^[aeiou]/i.test(SCHEME_FAMILIES[family]) ? "an" : "a"} ${SCHEME_FAMILIES[family]}`))}` : ""}.`;
  return { name, side, system, families, compatibility, matched: matched.map((fit) => fit.text), conflicts: conflicts.map((limit) => limit.text), need, needText, summary };
}

export default synthesizeSchemeFit;
