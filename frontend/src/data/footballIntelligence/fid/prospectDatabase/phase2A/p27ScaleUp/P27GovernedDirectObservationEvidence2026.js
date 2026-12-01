export const P27_FIEE_DIRECT_OBSERVATION_EVIDENCE_VERSION =
  "P27-FIE-EVIDENCE-EXPANSION-DIRECT-OBSERVATION-1.0.0";
export const P27_FIEE_CAPTURE_DATE = "2026-09-22";

const freeze = (value) => {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(freeze);
  return Object.freeze(value);
};

const source = (entry) => freeze({
  ...entry,
  accessedDate: P27_FIEE_CAPTURE_DATE,
  reviewStatus: "ACCEPTED_WITH_LIMITATIONS",
});

const evidence = (entry) => freeze({
  evidenceId: entry.evidenceId,
  sourceRefs: [entry.sourceRef],
  state: "ACTIVE",
  verification: { state: "VERIFIED_WITH_LIMITATIONS" },
  review: { outcome: "ACCEPTED_WITH_LIMITATIONS", reviewedBy: "LBHT_RESEARCH" },
  conflicts: { state: "NONE" },
  targets: [
    { targetType: "SUBJECT", targetRef: entry.subjectRef },
    { targetType: "TRAIT", targetRef: entry.trait },
  ],
  classification: {
    domains: ["playerTraits"],
    categories: ["DIRECT_OBSERVATION", "PUBLIC_SCOUTING_REPORT"],
    tags: [entry.trait],
  },
  boundedSummary: entry.summary,
  interpretation: {
    role: "DIRECT",
    polarity: entry.polarity,
    strength: entry.strength,
    confidence: entry.confidence,
    independenceGroup: entry.independenceGroup,
    reviewedSignal: true,
  },
  limitations: [
    "Secondary public scouting observation; LBHT did not independently chart the underlying film for this evidence item.",
    "Observation strength is a bounded analyst encoding for controlled synthesis, not a player grade.",
    "This evidence does not establish NFL Draft eligibility, ranking authority, recommendation authority, or live-consumer authorization.",
  ],
});

const ARCH = "app-prospect:2027:arch-manning";
const DANTE = "app-prospect:2027:dante-moore";

export const P27_FIEE_SOURCES = freeze([
  source({
    sourceRef: "source:p27fiee:arch:athlon",
    publisher: "Athlon Sports",
    title: "2027 NFL Draft Scouting Report: Texas QB Arch Manning",
    url: "https://athlonsports.com/nfl/arch-manning-scouting-report-2027-nfl-draft-texas-longhorns",
    publishedDate: "2026-08-31",
    sourceType: "PUBLIC_SCOUTING_REPORT",
    independenceGroup: "ATHLON_SPORTS",
  }),
  source({
    sourceRef: "source:p27fiee:arch:vikings-wire",
    publisher: "Vikings Wire / Yahoo Sports",
    title: "2027 NFL Draft Summer Scouting Report: Arch Manning, QB, Texas",
    url: "https://sports.yahoo.com/articles/2027-nfl-draft-summer-scouting-181138580.html",
    publishedDate: "2026-07-09",
    sourceType: "PUBLIC_SCOUTING_REPORT",
    independenceGroup: "VIKINGS_WIRE",
  }),
  source({
    sourceRef: "source:p27fiee:dante:athlon",
    publisher: "Athlon Sports",
    title: "2027 NFL Draft Scouting Report: Oregon QB Dante Moore",
    url: "https://athlonsports.com/nfl/dante-moore-scouting-report-2027-nfl-draft-oregon-ducks",
    publishedDate: "2026-08-31",
    sourceType: "PUBLIC_SCOUTING_REPORT",
    independenceGroup: "ATHLON_SPORTS",
  }),
  source({
    sourceRef: "source:p27fiee:dante:vikings-wire",
    publisher: "Vikings Wire / Yahoo Sports",
    title: "2027 NFL Draft Summer Scouting Report: Dante Moore, QB, Oregon",
    url: "https://sports.yahoo.com/articles/2027-nfl-draft-summer-scouting-011357538.html",
    publishedDate: "2026-07-10",
    sourceType: "PUBLIC_SCOUTING_REPORT",
    independenceGroup: "VIKINGS_WIRE",
  }),
  source({
    sourceRef: "source:p27fiee:dante:scouting-grade",
    publisher: "Scouting Grade",
    title: "Dante Moore Scouting Report | 2027 NFL Draft QB Rankings",
    url: "https://scoutinggrade.com/2027/players/dante-moore",
    publishedDate: "2026-06-01",
    sourceType: "PUBLIC_SCOUTING_REPORT",
    independenceGroup: "SCOUTING_GRADE",
  }),
]);

export const P27_FIEE_EVIDENCE_ARTIFACTS = freeze([
  evidence({evidenceId:"evidence:p27fiee:arch:accuracy:athlon",subjectRef:ARCH,sourceRef:"source:p27fiee:arch:athlon",trait:"accuracy",summary:"Report describes Manning's accuracy and ball placement as inconsistent and links some misses to mechanical inconsistency.",polarity:"NEGATIVE",strength:.44,confidence:.80,independenceGroup:"ATHLON_SPORTS"}),
  evidence({evidenceId:"evidence:p27fiee:arch:accuracy:vikings",subjectRef:ARCH,sourceRef:"source:p27fiee:arch:vikings-wire",trait:"accuracy",summary:"Report notes easy-throw misses and a need for greater passing consistency while also identifying flashes of receiver-leading placement.",polarity:"NEGATIVE",strength:.34,confidence:.78,independenceGroup:"VIKINGS_WIRE"}),
  evidence({evidenceId:"evidence:p27fiee:arch:decision:athlon",subjectRef:ARCH,sourceRef:"source:p27fiee:arch:athlon",trait:"decisionMaking",summary:"Report identifies unnecessary turnovers as a decision-making concern.",polarity:"NEGATIVE",strength:.40,confidence:.78,independenceGroup:"ATHLON_SPORTS"}),
  evidence({evidenceId:"evidence:p27fiee:arch:decision:vikings",subjectRef:ARCH,sourceRef:"source:p27fiee:arch:vikings-wire",trait:"decisionMaking",summary:"Report says turnover reduction remains a developmental priority despite growth in pre-snap awareness.",polarity:"NEGATIVE",strength:.30,confidence:.76,independenceGroup:"VIKINGS_WIRE"}),
  evidence({evidenceId:"evidence:p27fiee:arch:processing:athlon",subjectRef:ARCH,sourceRef:"source:p27fiee:arch:athlon",trait:"processing",summary:"Report says Manning can work through progressions and make proper reads from a clean pocket.",polarity:"POSITIVE",strength:.42,confidence:.76,independenceGroup:"ATHLON_SPORTS"}),
  evidence({evidenceId:"evidence:p27fiee:arch:processing:vikings",subjectRef:ARCH,sourceRef:"source:p27fiee:arch:vikings-wire",trait:"processing",summary:"Report describes improving pre-snap awareness, line adjustments and protection identification over the prior season.",polarity:"POSITIVE",strength:.46,confidence:.78,independenceGroup:"VIKINGS_WIRE"}),
  evidence({evidenceId:"evidence:p27fiee:arch:arm:athlon",subjectRef:ARCH,sourceRef:"source:p27fiee:arch:athlon",trait:"armStrength",summary:"Report identifies arm strength sufficient to attack every level and create vertical plays.",polarity:"POSITIVE",strength:.68,confidence:.82,independenceGroup:"ATHLON_SPORTS"}),
  evidence({evidenceId:"evidence:p27fiee:arch:arm:vikings",subjectRef:ARCH,sourceRef:"source:p27fiee:arch:vikings-wire",trait:"armStrength",summary:"Report describes high-end downfield arm talent and the ability to make throws across the field.",polarity:"POSITIVE",strength:.66,confidence:.80,independenceGroup:"VIKINGS_WIRE"}),

  evidence({evidenceId:"evidence:p27fiee:dante:accuracy:athlon",subjectRef:DANTE,sourceRef:"source:p27fiee:dante:athlon",trait:"accuracy",summary:"Report describes high-level ball placement, touch and accuracy from the pocket and on challenging throws.",polarity:"POSITIVE",strength:.72,confidence:.84,independenceGroup:"ATHLON_SPORTS"}),
  evidence({evidenceId:"evidence:p27fiee:dante:accuracy:vikings",subjectRef:DANTE,sourceRef:"source:p27fiee:dante:vikings-wire",trait:"accuracy",summary:"Report identifies accuracy to every level as a defining strength.",polarity:"POSITIVE",strength:.70,confidence:.82,independenceGroup:"VIKINGS_WIRE"}),
  evidence({evidenceId:"evidence:p27fiee:dante:decision:athlon",subjectRef:DANTE,sourceRef:"source:p27fiee:dante:athlon",trait:"decisionMaking",summary:"Report describes sound reads and avoidance of turnover-worthy decisions while noting some pressure-related disruption.",polarity:"POSITIVE",strength:.56,confidence:.80,independenceGroup:"ATHLON_SPORTS"}),
  evidence({evidenceId:"evidence:p27fiee:dante:decision:scoutinggrade",subjectRef:DANTE,sourceRef:"source:p27fiee:dante:scouting-grade",trait:"decisionMaking",summary:"Charted profile reports a low turnover-worthy-play rate while flagging pressure response as a remaining review area.",polarity:"POSITIVE",strength:.50,confidence:.78,independenceGroup:"SCOUTING_GRADE"}),
  evidence({evidenceId:"evidence:p27fiee:dante:processing:athlon",subjectRef:DANTE,sourceRef:"source:p27fiee:dante:athlon",trait:"processing",summary:"Report describes recognition of defensive changes, composed post-snap reactions and sound progression work.",polarity:"POSITIVE",strength:.62,confidence:.82,independenceGroup:"ATHLON_SPORTS"}),
  evidence({evidenceId:"evidence:p27fiee:dante:processing:vikings",subjectRef:DANTE,sourceRef:"source:p27fiee:dante:vikings-wire",trait:"processing",summary:"Report highlights anticipation, passer vision and pocket composure as strengths.",polarity:"POSITIVE",strength:.58,confidence:.80,independenceGroup:"VIKINGS_WIRE"}),
  evidence({evidenceId:"evidence:p27fiee:dante:arm:athlon",subjectRef:DANTE,sourceRef:"source:p27fiee:dante:athlon",trait:"armStrength",summary:"Report considers Moore's arm strength NFL-adequate but below the elite physical tier.",polarity:"POSITIVE",strength:.38,confidence:.78,independenceGroup:"ATHLON_SPORTS"}),
  evidence({evidenceId:"evidence:p27fiee:dante:arm:vikings",subjectRef:DANTE,sourceRef:"source:p27fiee:dante:vikings-wire",trait:"armStrength",summary:"Report identifies arm talent as a meaningful strength supporting his passing profile.",polarity:"POSITIVE",strength:.52,confidence:.78,independenceGroup:"VIKINGS_WIRE"}),
]);

export const P27_FIEE_EVIDENCE_SIGNALS = freeze(P27_FIEE_EVIDENCE_ARTIFACTS.map((entry) => ({
  evidenceId: entry.evidenceId,
  sourceRef: entry.sourceRefs[0],
  role: entry.interpretation.role,
  polarity: entry.interpretation.polarity,
  strength: entry.interpretation.strength,
  confidence: entry.interpretation.confidence,
  independenceGroup: entry.interpretation.independenceGroup,
  reviewedSignal: entry.interpretation.reviewedSignal,
})));

export function getP27FIEEDirectObservationEvidence(subjectRef) {
  const artifacts = P27_FIEE_EVIDENCE_ARTIFACTS.filter((entry) =>
    entry.targets.some((target) => target.targetType === "SUBJECT" && target.targetRef === subjectRef)
  );
  const ids = new Set(artifacts.map((entry) => entry.evidenceId));
  const sourceRefs = new Set(artifacts.flatMap((entry) => entry.sourceRefs));
  return freeze({
    subjectRef,
    sources: P27_FIEE_SOURCES.filter((entry) => sourceRefs.has(entry.sourceRef)),
    artifacts,
    signals: P27_FIEE_EVIDENCE_SIGNALS.filter((entry) => ids.has(entry.evidenceId)),
  });
}

export default freeze({
  version: P27_FIEE_DIRECT_OBSERVATION_EVIDENCE_VERSION,
  sources: P27_FIEE_SOURCES,
  evidenceArtifacts: P27_FIEE_EVIDENCE_ARTIFACTS,
  evidenceSignals: P27_FIEE_EVIDENCE_SIGNALS,
});
