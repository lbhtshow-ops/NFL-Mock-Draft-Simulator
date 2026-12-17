// FIE scouting report synthesis (BETA-06F).
//
// Interprets attributed scouting observations into an original, position-specific
// qualitative report: summary, strengths, concerns, Football IQ observations, source
// attribution, corroboration and disagreements. It is deterministic and needs no
// external model or service.
//
// Evidence tiers (never numeric):
//   VERIFIED_FACT                 - official/verified facts (not produced here)
//   ATTRIBUTED_OBSERVATION        - one publisher reports it
//   CORROBORATED_ASSESSMENT       - two or more independent publishers agree
//   CONFLICTING_EVIDENCE          - sources (or one source in different situations) disagree
// This module never produces a grade, score, percentage or confidence value, and its
// output is not a decision input: numerical evaluation and CPU authorization are
// unchanged and remain governed elsewhere.

export const SCOUTING_SYNTHESIS_VERSION = "FIE-SCOUTING-SYNTHESIS-2.0.0";

const IQ = (dimension, label) => ({ dimension, label });

// Position-specific traits. `iq` marks a Football IQ dimension (per the BETA-06F
// position lists). Patterns are matched against observation wording.
const TAXONOMY = {
  QB: [
    { id: "placement", label: "Ball placement and accuracy", patterns: /placement|accura|places|touch|catch point|on target/i },
    { id: "arm", label: "Arm strength", patterns: /velocity|arm strength|arm talent|drive (?:an |the )?(?:intermediate |deep )?throw|zip/i },
    { id: "decisions", label: "Decision-making", patterns: /decision|turnover|interception|protect the ball|take what/i, iq: IQ("decisionMaking", "Decision-making") },
    { id: "processing", label: "Processing and progressions", patterns: /progression|next answer|first route|\breads?\b|\breading\b|processing|full-field/i, iq: IQ("processing", "Processing") },
    { id: "anticipation", label: "Anticipation and timing", patterns: /anticipat|timing|on-time|early answer|rhythm/i, iq: IQ("anticipation", "Anticipation") },
    { id: "pocket", label: "Pocket management", patterns: /pocket|pressure|sack|buy time|disrupted base|feet ready/i, iq: IQ("pocketAwareness", "Pocket awareness") },
    { id: "composure", label: "Composure", patterns: /composure|poise|game speed|difficult stretch|big games/i },
    { id: "mobility", label: "Mobility", patterns: /mobilit|scrambl|extend plays|with his legs/i },
    { id: "readiness", label: "Pro readiness", patterns: /pro-ready|pro ready/i },
  ],
  RB: [
    { id: "vision", label: "Vision", patterns: /vision|cutback|lane|read(?:s)? (?:the )?block/i, iq: IQ("runLaneRecognition", "Run-lane recognition") },
    { id: "patience", label: "Patience and timing", patterns: /patien|timing|press(?:es)? the hole|set up block/i, iq: IQ("patienceTiming", "Patience and timing") },
    { id: "contact", label: "Contact balance", patterns: /contact|balance|break(?:s)? tackle|through arm/i },
    { id: "burst", label: "Burst and speed", patterns: /burst|speed|explos|accelerat|breakaway|long run/i },
    { id: "receiving", label: "Receiving ability", patterns: /catch|receiv|hands|out of the backfield/i },
    { id: "protection", label: "Pass protection", patterns: /protection|blitz|pickup|pick up/i, iq: IQ("passProtectionAwareness", "Pass protection awareness") },
    { id: "security", label: "Ball security", patterns: /fumble|ball security/i },
  ],
  RECEIVER: [
    { id: "routes", label: "Route running", patterns: /route|\bstems?\b|release|break point|separat|against (?:physical )?press|beat press/i },
    { id: "receiving", label: "Receiving ability", patterns: /receiv|pass catcher|catch radius/i },
    { id: "hands", label: "Hands and catch reliability", patterns: /hands|drop|contested|catch point|secure/i },
    { id: "speed", label: "Speed and vertical threat", patterns: /speed|vertical|deep|stretch the field|accelerat/i },
    { id: "yac", label: "Run after the catch", patterns: /after the catch|yards after|run after|yac/i },
    { id: "bodyControl", label: "Body control and ball tracking", patterns: /body control|track|adjust to the ball|sideline/i },
    { id: "spatial", label: "Spatial and coverage awareness", patterns: /zone|soft spot|coverage|leverage|settle|find space|spacing/i, iq: IQ("coverageRecognition", "Coverage recognition") },
    { id: "adjustments", label: "Route adjustments and timing", patterns: /adjust(?:s|ment)? (?:his )?route|timing|sight adjust|scramble drill/i, iq: IQ("routeAdjustments", "Route adjustments") },
    { id: "blocking", label: "Blocking", patterns: /block/i },
    { id: "versatility", label: "Versatility", patterns: /versatil|align(?:s|ment)? (?:in|out)|multiple spots/i },
  ],
  OL: [
    { id: "passPro", label: "Pass protection", patterns: /pass protection|pass set|anchor|protect|pass rush/i },
    { id: "runBlock", label: "Run blocking", patterns: /run block|drive block|displace|move people|create movement|finish/i },
    { id: "technique", label: "Hand use and technique", patterns: /hands|punch|leverage|pad level|footwork|feet|technique|balance/i },
    { id: "recognition", label: "Stunt and blitz recognition", patterns: /stunt|twist|blitz|pick up|picks up|recogni/i, iq: IQ("blitzStuntRecognition", "Blitz and stunt recognition") },
    { id: "assignments", label: "Assignments and communication", patterns: /assignment|communicat|calls|identif/i, iq: IQ("blockingAssignments", "Blocking assignments") },
    { id: "athleticism", label: "Movement skills", patterns: /athlet|second level|pull|reach block|lateral|range/i },
  ],
  FRONT: [
    { id: "getOff", label: "Get-off and burst", patterns: /get-off|get off|first step|burst|explos|quickness/i },
    { id: "rushPlan", label: "Pass-rush moves and counters", patterns: /counter|rush move|pass rush|bend|corner|hand use|hands/i, iq: IQ("counterSelection", "Counter selection") },
    { id: "runDefense", label: "Run defense", patterns: /run defen|set the edge|anchor|shed|stack|hold (?:the )?point/i },
    { id: "gap", label: "Gap discipline", patterns: /gap|lane integrity|disciplin/i, iq: IQ("gapDiscipline", "Gap discipline") },
    { id: "recognition", label: "Play and blocking recognition", patterns: /\breads?\b|diagnos|recogni|blocking scheme|\bkeys?\b/i, iq: IQ("playRecognition", "Play recognition") },
    { id: "motor", label: "Motor and pursuit", patterns: /motor|effort|pursuit|relentless|chase/i },
    { id: "power", label: "Power and strength", patterns: /power|strength|bull rush|long-arm|long arm/i },
  ],
  LB: [
    { id: "diagnosis", label: "Run/pass diagnosis", patterns: /\breads?\b|diagnos|\bkeys?\b|trigger|recogni|instinct/i, iq: IQ("runPassDiagnosis", "Run/pass diagnosis") },
    { id: "coverage", label: "Coverage", patterns: /coverage|\bzone\b|\bman\b|\bdrops?\b/i, iq: IQ("coverageAwareness", "Coverage awareness") },
    { id: "pursuit", label: "Range and pursuit", patterns: /pursuit|range|sideline|chase|speed/i, iq: IQ("pursuitDecisions", "Pursuit decisions") },
    { id: "tackling", label: "Tackling", patterns: /tackl|wrap|finish/i },
    { id: "runDefense", label: "Run defense", patterns: /fill|gap|shed|take on|downhill|run defen/i, iq: IQ("assignmentDiscipline", "Assignment discipline") },
    { id: "rush", label: "Pass rush", patterns: /blitz|rush|pressure/i },
  ],
  DB: [
    { id: "coverage", label: "Man coverage", patterns: /\bpress\b|\bman\b|man-coverage|mirror|in phase|\btrail|coverage/i },
    { id: "ballSkills", label: "Ball skills", patterns: /ball skills|interception|pass breakup|break(?:s)? up|play the ball|hands/i },
    { id: "routeRecognition", label: "Route recognition and anticipation", patterns: /route|anticipat|break on|\breads?\b|\beyes\b|recogni/i, iq: IQ("routeRecognition", "Route recognition") },
    { id: "leverage", label: "Leverage and positioning", patterns: /leverage|position|zone|landmark|technique/i, iq: IQ("leverageAwareness", "Leverage awareness") },
    { id: "speed", label: "Speed and recovery", patterns: /speed|recover|range|long|burst/i },
    { id: "tackling", label: "Tackling and run support", patterns: /tackl|run support|support(?:s)? the run|run fit|physicality as a tackler/i },
    { id: "versatility", label: "Versatility", patterns: /versatil|slot|nickel|multiple/i },
  ],
};

// Direct mapping for publisher superlatives ("Most Accurate", "Best Pass-Blocker", ...).
// Keys are normalized (lowercase, hyphens as spaces). Each maps to candidate trait ids;
// the first one that exists for the prospect's position group is used.
const SUPERLATIVES = {
  "most accurate": ["placement"], "best arm strength": ["arm"], "best mobility": ["mobility"],
  "most pro ready": ["readiness"], "best vision": ["vision"], "best contact balance": ["contact"],
  "best speed": ["burst", "speed"], "best hands": ["hands", "receiving", "ballSkills"],
  "best route runner": ["routes"], "best deep threat": ["speed"], "best receiver": ["receiving", "routes"],
  "most versatile": ["versatility"], "best pass blocker": ["passPro"], "best run blocker": ["runBlock"],
  "best zone blocker": ["athleticism", "runBlock"], "best pass rusher": ["rushPlan", "rush"],
  "best speed rusher": ["getOff"], "best power rusher": ["power"], "best run stopper": ["runDefense", "tackling"],
  "best run defender": ["runDefense", "tackling"], "best ball skills": ["ballSkills"], "best tackler": ["tackling"],
  "best in coverage": ["coverage"], "best instincts": ["diagnosis", "routeRecognition", "recognition"],
};
const GENERAL_TRAITS = [
  { id: "readiness", label: "Pro readiness", patterns: /pro-ready|pro ready|nfl-ready|day-one|day one/i },
  { id: "versatility", label: "Versatility", patterns: /versatil|multiple spots|move around/i },
];

export function positionGroup(position) {
  const value = String(position || "").toUpperCase();
  if (value === "QB") return "QB";
  if (["RB", "HB", "FB"].includes(value)) return "RB";
  if (["WR", "TE"].includes(value)) return "RECEIVER";
  if (["OT", "OG", "C", "OC", "IOL", "OL", "G", "T"].includes(value)) return "OL";
  if (["EDGE", "ER", "DE", "DT", "DL", "IDL", "NT"].includes(value)) return "FRONT";
  if (["LB", "ILB", "OLB", "MLB"].includes(value)) return "LB";
  if (["CB", "S", "FS", "SS", "DB", "SAF"].includes(value)) return "DB";
  return null;
}

// All position traits whose wording matches (no superlative shortcut). Used by the
// narrative extractor, which accepts a sentence only when exactly one trait matches.
export function classifyObservationTraits(text, position) {
  const group = positionGroup(position);
  if (!group) return [];
  const traits = [...TAXONOMY[group], ...GENERAL_TRAITS.filter((general) => !TAXONOMY[group].some((trait) => trait.id === general.id))];
  return traits.filter((trait) => trait.patterns.test(text)).map((trait) => trait.id);
}

// FIE permitted-sources change (2026-12-17): published scouting wording is not shipped. Each
// observation is classified ahead of time (one trait per position group), and the shipped record
// carries only that classification: { t: { QB: "placement", RB: null, ... } }.
const traitsForGroup = (group) => [...TAXONOMY[group], ...GENERAL_TRAITS.filter((general) => !TAXONOMY[group].some((trait) => trait.id === general.id))];
export const SCOUTING_TRAIT_GROUPS = Object.freeze(Object.keys(TAXONOMY));
export function preclassifyObservation(text) {
  return Object.fromEntries(SCOUTING_TRAIT_GROUPS.map((group) => [group, classifyText(text, traitsForGroup(group))[0]?.id || null]));
}

function classify(item, traits, group = null) {
  if (item && typeof item === "object" && item.t) {
    const id = group ? item.t[group] : null;
    const trait = id ? traits.find((candidate) => candidate.id === id) : null;
    return trait ? [trait] : [];
  }
  return classifyText(item, traits);
}

function classifyText(text, traits) {
  const key = String(text).trim().toLowerCase().replace(/-/g, " ").replace(/\s+/g, " ");
  const candidates = SUPERLATIVES[key] || [];
  const direct = candidates.map((id) => traits.find((trait) => trait.id === id)).filter(Boolean);
  if (direct.length) return [direct[0]];
  // Superlatives that name a trait outside this position's list (e.g. "Best Hands"
  // for a running back) fall back to the same wording-based classification.
  return traits.filter((trait) => trait.patterns.test(text));
}

const lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const upperFirst = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// When the final label already contains "and" ("tackling and run support"), commas
// separate the earlier items so the sentence never chains "... and ... and ...".
const joinList = (items) => items.length <= 1 ? (items[0] || "") : / and /.test(items[items.length - 1]) ? items.join(", ") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const possessive = (name) => /s$/i.test(name) ? `${name}'` : `${name}'s`;

// Short forms used when several traits share one sentence, so a list never reads
// "man coverage and tackling and run support". The last item keeps its full label.
const SHORT = {
  placement: "ball placement", processing: "processing", anticipation: "anticipation", patience: "patience",
  burst: "burst", hands: "hands", speed: "speed", bodyControl: "body control", spatial: "coverage awareness",
  adjustments: "route adjustments", technique: "hand technique", recognition: "recognition", assignments: "blocking assignments",
  getOff: "get-off", rushPlan: "pass-rush moves", motor: "motor", power: "power", routeRecognition: "route recognition",
  leverage: "leverage", pursuit: "range", diagnosis: "run/pass diagnosis",
};
const SHORT_BY_GROUP = { OL: { recognition: "stunt/blitz recognition" }, FRONT: { recognition: "play recognition" } };
// Strength wording where the bare trait label would read awkwardly as a bullet.
const STRENGTH_TEXT_BY_GROUP = { DB: { speed: "Speed and recovery ability" } };

// One item keeps its full label; in a list each item uses its short form where one exists.
// Publisher role labels keep acronyms (OLB, DT) and are otherwise lower case mid-sentence.
const roleText = (role) => String(role).split(" ").map((word) => word.split(/([-/])/).map((part) => /^[A-Z0-9]{2,}$/.test(part) ? part : part.toLowerCase()).join("")).join(" ");
const listLabels = (items, group = null) => items.length === 1 ? [lowerFirst(items[0].label)] : items.map((item) => SHORT_BY_GROUP[group]?.[item.trait] || SHORT[item.trait] || lowerFirst(item.label));

// records: [{ publisherName, publisherId, url, reportTitle, analyst, retrievedAt,
//             strengths: [..], concerns: [..], context: [..], projectedRole }]
//
// Output wording is natural football language. Attribution is NOT written into each
// sentence: every item keeps `sources`, `tier` and `corroborated` internally, the report
// carries `sources` for the references list, and `basis` gives one report-level note.
// Single-source and corroborated points stay distinguishable (`corroborated`, and the
// "(multiple reports)" marker on the item text).
export function synthesizeScoutingReport({ displayName = null, position = null, records = [] } = {}) {
  const group = positionGroup(position);
  // Position traits first; general traits only where the position list has no equivalent.
  const traits = group ? [...TAXONOMY[group], ...GENERAL_TRAITS.filter((general) => !TAXONOMY[group].some((trait) => trait.id === general.id))] : [];
  const usable = (records || []).filter((record) => (record.strengths?.length || record.concerns?.length));
  if (!usable.length || !traits.length) {
    return { available: false, version: SCOUTING_SYNTHESIS_VERSION, reason: usable.length ? "POSITION_NOT_SUPPORTED" : "NO_RETAINED_SCOUTING_OBSERVATIONS" };
  }

  // Independence is by original publisher: the same report syndicated on several sites,
  // or several observations from one report, count once.
  const publisherOf = (record) => record.originalPublisherName || record.publisherName || record.publisherId || "Unattributed source";
  // trait -> { strength: Map(publisher -> [observation provenance]), concern: Map(...) }
  const ledger = new Map();
  let unclassified = 0;
  // Secondary summaries (sites that restate other evaluators) add observations but never
  // count toward corroboration.
  const independentPublishers = new Set(usable.filter((record) => record.corroborationEligible !== false).map(publisherOf));
  for (const record of usable) {
    const publisher = publisherOf(record);
    for (const [polarity, items] of [["strength", record.strengths || []], ["concern", record.concerns || []]]) {
      for (const item of items) {
        const matched = classify(item, traits, group);
        if (!matched.length) { unclassified += 1; continue; }
        // An observation supports its most specific trait only (first match), so one
        // sentence is never counted as several separate strengths.
        const trait = matched[0];
        if (!ledger.has(trait.id)) ledger.set(trait.id, { trait, strength: new Map(), concern: new Map() });
        const side = ledger.get(trait.id)[polarity];
        if (!side.has(publisher)) side.set(publisher, []);
        side.get(publisher).push({ url: record.url || null, kind: record.kind || null, extraction: record.extractionMethod || "PUBLISHER_LIST" });
      }
    }
  }

  const strengthText = (trait) => STRENGTH_TEXT_BY_GROUP[group]?.[trait.id] || trait.label;
  const describe = (entry) => {
    const creditedBy = [...entry.strength.keys()];
    const flaggedBy = [...entry.concern.keys()];
    const label = entry.trait.label;
    const provenance = [...entry.strength.values(), ...entry.concern.values()].flat();
    const base = { trait: entry.trait.id, label, provenance };
    if (creditedBy.length && flaggedBy.length) {
      // Same source credits and flags it (situational) vs. sources that disagree.
      const sameSources = flaggedBy.every((publisher) => creditedBy.includes(publisher)) && creditedBy.every((publisher) => flaggedBy.includes(publisher));
      return {
        ...base, polarity: "mixed", tier: "CONFLICTING_EVIDENCE", conflictType: sameSources ? "SITUATIONAL" : "SOURCE_DISAGREEMENT",
        sources: [...new Set([...creditedBy, ...flaggedBy])], creditedBy, flaggedBy, corroborated: false,
        assessment: sameSources
          ? `Shows ${lowerFirst(label)} at times; consistency remains an area for further evaluation.`
          : `Evaluations of his ${lowerFirst(label)} differ between reports.`,
      };
    }
    const polarity = creditedBy.length ? "strength" : "concern";
    const backers = polarity === "strength" ? creditedBy : flaggedBy;
    const corroborated = backers.filter((publisher) => independentPublishers.has(publisher)).length >= 2;
    const marker = corroborated ? " (multiple reports)" : "";
    return {
      ...base, polarity, tier: corroborated ? "CORROBORATED_ASSESSMENT" : "ATTRIBUTED_OBSERVATION", sources: backers, corroborated,
      assessment: polarity === "strength" ? `${strengthText(entry.trait)}${marker}.` : `Improvement needed in ${lowerFirst(label)}${marker}.`,
    };
  };

  const entries = [...ledger.values()].map(describe);
  const bySupport = (a, b) => b.sources.length - a.sources.length;
  const strengths = entries.filter((item) => item.polarity === "strength").sort(bySupport);
  const concerns = entries.filter((item) => item.polarity === "concern").sort(bySupport);
  const mixed = entries.filter((item) => item.polarity === "mixed");

  // BETA-07D: natural football wording per Football IQ dimension (no "X: a strength").
  const IQ_TEXT = {
    decisionMaking: ["Makes sound decisions with the football", "Decision-making needs to become more consistent"],
    processing: ["Works through progressions and reads the field well", "Reading the field and working through progressions needs development"],
    anticipation: ["Throws with anticipation and timing", "Anticipation and timing need refinement"],
    pocketAwareness: ["Senses pressure and manages the pocket well", "Pocket awareness under pressure needs development"],
    runLaneRecognition: ["Finds running lanes and reads his blocks well", "Reading blocks and finding running lanes needs refinement"],
    patienceTiming: ["Shows patience and lets his blocks develop", "Patience and timing as a runner need refinement"],
    passProtectionAwareness: ["Recognizes blitzes and picks up rushers in protection", "Recognizing blitzes in pass protection needs development"],
    coverageRecognition: ["Recognizes coverages and finds open space", "Recognizing coverages and finding open space needs work"],
    routeAdjustments: ["Adjusts his routes to the coverage and the quarterback", "Adjusting routes to the coverage needs refinement"],
    blitzStuntRecognition: ["Recognizes stunts and blitzes in protection", "Picking up stunts and blitzes needs development"],
    blockingAssignments: ["Handles his blocking assignments reliably", "Blocking assignments and communication need work"],
    counterSelection: ["Sets up rushes and counters with a plan", "Needs a more developed pass-rush plan and counters"],
    gapDiscipline: ["Plays with gap discipline", "Gap discipline needs to improve"],
    playRecognition: ["Reads blocking schemes and diagnoses plays quickly", "Reading blocking schemes and diagnosing plays needs work"],
    runPassDiagnosis: ["Diagnoses run and pass quickly", "Run/pass diagnosis needs to speed up"],
    coverageAwareness: ["Shows good awareness in coverage", "Coverage awareness needs development"],
    pursuitDecisions: ["Takes efficient pursuit angles", "Pursuit angles need to be more consistent"],
    assignmentDiscipline: ["Plays his run fits with discipline", "Run-fit discipline needs to improve"],
    routeRecognition: ["Recognizes routes and anticipates breaks", "Route recognition needs development"],
    leverageAwareness: ["Plays with good leverage and positioning", "Leverage and positioning need refinement"],
  };
  const iqWording = (item, iq) => {
    const [strong, weak] = IQ_TEXT[iq.dimension] || [`${iq.label} is a strength`, `${iq.label} needs further development`];
    const marker = item.corroborated ? " (multiple reports)" : "";
    if (item.polarity === "strength") return `${strong}${marker}.`;
    if (item.polarity === "concern") return `${weak}${marker}.`;
    return item.conflictType === "SITUATIONAL" ? `${iq.label} shows up at times but is not yet consistent.` : `Reports differ on his ${lowerFirst(iq.label)}.`;
  };
  const footballIQ = [...strengths, ...concerns, ...mixed]
    .map((item) => ({ item, iq: traits.find((trait) => trait.id === item.trait)?.iq }))
    .filter(({ iq }) => iq)
    .map(({ item, iq }) => ({ dimension: iq.dimension, label: iq.label, polarity: item.polarity, tier: item.tier, corroborated: item.corroborated, assessment: iqWording(item, iq), sources: item.sources, provenance: item.provenance }));

  const publishers = [...new Set(usable.map(publisherOf).filter(Boolean))];
  const projection = usable.map((record) => record.projectedRole ? { role: record.projectedRole, source: record.publisherName } : null).find(Boolean) || null;
  const name = displayName || "This prospect";
  const sentences = [];
  // Detail follows the evidence: up to four strengths and three concerns in the summary,
  // with the full lists below it. Nothing is added when evidence is thin.
  const topStrengths = strengths.slice(0, 4);
  const topConcerns = concerns.slice(0, 3);
  if (topStrengths.length >= 2) sentences.push(`${possessive(name)} strengths include ${joinList(listLabels(topStrengths, group))}.`);
  else if (topStrengths.length === 1) sentences.push(`${upperFirst(lowerFirst(topStrengths[0].label))} is a noted asset in ${displayName ? possessive(displayName) : "his"} game.`);
  if (topConcerns.length >= 2) sentences.push(`The main areas for improvement are ${joinList(listLabels(topConcerns, group))}.`);
  else if (topConcerns.length === 1) sentences.push(`The main area for improvement is ${lowerFirst(topConcerns[0].label)}.`);
  const situational = mixed.filter((item) => item.conflictType === "SITUATIONAL");
  const disputed = mixed.filter((item) => item.conflictType === "SOURCE_DISAGREEMENT");
  if (situational.length) sentences.push(`Consistency in ${joinList(listLabels(situational, group))} remains an area for further evaluation.`);
  if (disputed.length) sentences.push(`Reports differ on his ${joinList(listLabels(disputed, group))}.`);
  // A publisher's projection keeps explicit attribution.
  if (projection) sentences.push(`${projection.source} projects him as ${/^[aeiou]/i.test(projection.role) ? "an" : "a"} ${roleText(projection.role)}.`);

  if (!sentences.length) {
    return { available: false, version: SCOUTING_SYNTHESIS_VERSION, reason: "NO_CLASSIFIABLE_OBSERVATIONS", unclassifiedObservationCount: unclassified };
  }

  const corroboratedCount = entries.filter((item) => item.corroborated).length;
  // Older reports keep their date and class context (e.g. written for the 2026 class).
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const dated = usable.filter((record) => record.historicalContext && record.publishedAt && !Number.isNaN(new Date(record.publishedAt).getTime()));
  const historicalNote = dated.length ? ` Includes ${dated.map((record) => { const date = new Date(record.publishedAt); const month = MONTHS[date.getUTCMonth()]; return `${/^[AEIOU]/.test(month) ? "an" : "a"} ${month} ${date.getUTCFullYear()} ${record.publisherName ? `${record.publisherName} ` : ""}scouting report written for the ${record.reportClassYear} draft class`; }).join(" and ")}.` : "";
  const independentCount = publishers.filter((publisher) => independentPublishers.has(publisher)).length;
  const secondaryCount = publishers.length - independentCount;
  const sourceWord = (count) => count === 1 ? "one published scouting report" : `${count} independent published scouting reports`;
  const basisNote = [
    independentCount ? `Based on ${sourceWord(independentCount)}${secondaryCount ? ` and ${secondaryCount === 1 ? "a secondary summary" : `${secondaryCount} secondary summaries`} of other evaluations` : ""}` : "Based on a secondary summary of other evaluations",
    corroboratedCount ? "; points marked “multiple reports” are supported by more than one independent report." : (independentCount <= 1 ? "; these points have not been independently corroborated." : "."),
    " LBHT has not conducted its own film review.",
  ].join("") + historicalNote;

  return {
    available: true,
    version: SCOUTING_SYNTHESIS_VERSION,
    positionGroup: group,
    summary: sentences.join(" "),
    strengths,
    concerns,
    mixed,
    footballIQ,
    projection,
    basis: { publisherCount: publishers.length, independentPublisherCount: independentCount, secondaryPublisherCount: secondaryCount, reportCount: usable.length, corroboratedCount, singleSource: independentCount <= 1, note: basisNote },
    sources: usable.map((record) => ({ publisher: record.publisherName || record.publisherId, title: record.reportTitle || null, analyst: record.analyst || null, url: record.url, retrievedAt: record.retrievedAt || null, classification: "ATTRIBUTED_SCOUTING_SOURCE" })),
    sourceCount: publishers.length,
    unclassifiedObservationCount: unclassified,
    numericalEvaluationAuthorized: false,
    limitations: [
      publishers.length === 1
        ? "Assessments come from a single scouting source and have not been independently corroborated."
        : "Assessments are attributed to the cited sources; agreement between independent sources is noted where it exists.",
      "LBHT has not conducted its own film review; observations belong to the cited sources.",
    ],
  };
}

export default synthesizeScoutingReport;
