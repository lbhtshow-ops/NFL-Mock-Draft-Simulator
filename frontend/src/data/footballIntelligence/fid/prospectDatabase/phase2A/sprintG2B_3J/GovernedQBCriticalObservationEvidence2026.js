export const G2B_3J_QB_CRITICAL_OBSERVATION_EVIDENCE_VERSION =
  "FID-G2B-3J-QB-CRITICAL-OBSERVATION-EVIDENCE-1.0.0";
export const G2B_3J_CAPTURE_DATE = "2026-09-13";

const DJ = "app-prospect:2027:dj-lagway";

const freeze = (value) => {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(freeze);
  return Object.freeze(value);
};

const source = (entry) =>
  freeze({
    ...entry,
    accessedDate: G2B_3J_CAPTURE_DATE,
    reviewStatus: "ACCEPTED_WITH_LIMITATIONS",
  });

const evidence = (entry) =>
  freeze({
    evidenceId: entry.evidenceId,
    sourceRefs: [entry.sourceRef],
    state: "ACTIVE",
    verification: { state: "VERIFIED_WITH_LIMITATIONS" },
    review: { outcome: "ACCEPTED_WITH_LIMITATIONS", reviewedBy: "LBHT_RESEARCH" },
    conflicts: { state: "NONE" },
    targets: [
      { targetType: "SUBJECT", targetRef: DJ },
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
      "Secondary public observation; LBHT did not independently chart the underlying film for this evidence item.",
      "Observation strength is a bounded analyst encoding for controlled synthesis, not a player grade.",
      "Current Baylor practice/coaching observations may not fully represent in-game NFL translation.",
    ],
  });

export const G2B_3J_QB_SOURCES = freeze([
  source({
    sourceRef: "source:g2b3j:dj:baylor-on-si-spavital",
    publisher: "Baylor Bears on SI",
    title: "Baylor OC Jake Spavital Reveals What Has Surprised Him About DJ Lagway So Far",
    url: "https://www.si.com/college/baylor/football/baylor-oc-jake-spavital-reveals-what-has-surprised-him-about-dj-lagway-so-far",
    publishedDate: "2026-03-29",
    sourceType: "COACH_OBSERVATION_REPORTED_BY_MEDIA",
    independenceGroup: "BAYLOR_COACHING_OBSERVATION",
  }),
  source({
    sourceRef: "source:g2b3j:dj:bipslist",
    publisher: "Bipslist",
    title: "DJ Lagway - Baylor QB Film Grade",
    url: "https://www.bipslist.com/players/dj-lagway?season=2026&source=transfer",
    publishedDate: null,
    sourceType: "PUBLIC_FILM_SCOUTING_REPORT",
    independenceGroup: "BIPSLIST_FILM",
  }),
]);

export const G2B_3J_QB_EVIDENCE_ARTIFACTS = freeze([
  evidence({
    evidenceId: "evidence:g2b3j:dj:pocket-presence:spavital",
    sourceRef: "source:g2b3j:dj:baylor-on-si-spavital",
    trait: "pocketPresence",
    summary:
      "Baylor offensive coordinator Jake Spavital described Lagway as showing poise in the pocket, handling communication well, avoiding panic, and moving through reads with veteran calm.",
    polarity: "POSITIVE",
    strength: 0.65,
    confidence: 0.76,
    independenceGroup: "BAYLOR_COACHING_OBSERVATION",
  }),
  evidence({
    evidenceId: "evidence:g2b3j:dj:pocket-presence:bipslist",
    sourceRef: "source:g2b3j:dj:bipslist",
    trait: "pocketPresence",
    summary:
      "Independent film grading identifies pocket presence as a positive trait while still noting pressure-management and movement-mechanics development needs.",
    polarity: "POSITIVE",
    strength: 0.60,
    confidence: 0.74,
    independenceGroup: "BIPSLIST_FILM",
  }),
]);

export const G2B_3J_QB_EVIDENCE_SIGNALS = freeze(
  G2B_3J_QB_EVIDENCE_ARTIFACTS.map((entry) => ({
    evidenceId: entry.evidenceId,
    sourceRef: entry.sourceRefs[0],
    role: entry.interpretation.role,
    polarity: entry.interpretation.polarity,
    strength: entry.interpretation.strength,
    confidence: entry.interpretation.confidence,
    independenceGroup: entry.interpretation.independenceGroup,
    reviewedSignal: entry.interpretation.reviewedSignal,
  }))
);

export function getG2B3JQBCriticalObservationEvidence(subjectRef) {
  if (subjectRef !== DJ) {
    return freeze({ subjectRef: subjectRef || null, sources: [], artifacts: [], signals: [] });
  }
  return freeze({
    subjectRef,
    sources: G2B_3J_QB_SOURCES,
    artifacts: G2B_3J_QB_EVIDENCE_ARTIFACTS,
    signals: G2B_3J_QB_EVIDENCE_SIGNALS,
  });
}

export default freeze({
  version: G2B_3J_QB_CRITICAL_OBSERVATION_EVIDENCE_VERSION,
  sources: G2B_3J_QB_SOURCES,
  evidenceArtifacts: G2B_3J_QB_EVIDENCE_ARTIFACTS,
  evidenceSignals: G2B_3J_QB_EVIDENCE_SIGNALS,
});
