const finite = (value) => typeof value === "number" && Number.isFinite(value);
const list = (value) => (Array.isArray(value) ? value : []);

function addSignal(target, code, detail = null, source = null) {
  target.push(
    Object.freeze({
      code,
      detail,
      source,
    }),
  );
}

function normalizedFutureEvidence(futureEvidence, teamAbbreviation, position) {
  if (!futureEvidence || futureEvidence.authorized !== true) {
    return null;
  }

  if (
    futureEvidence.teamAbbreviation &&
    futureEvidence.teamAbbreviation !== teamAbbreviation
  ) {
    return null;
  }

  if (futureEvidence.position && futureEvidence.position !== position) {
    return null;
  }

  return futureEvidence;
}

export function projectCanonicalDynamicTeamNeedsEvidence({
  positionGroupIntelligence = null,
  positionGroupStrengthMethodology = null,
  futureEvidence = null,
  transitionalContext = null,
} = {}) {
  const teamAbbreviation = positionGroupIntelligence?.teamAbbreviation ?? null;
  const position = positionGroupIntelligence?.position ?? null;

  const currentNeedEvidence = [];
  const currentReadinessGaps = [];
  const temporaryAvailabilityEvidence = [];
  const futureNeedEvidence = [];
  const futureReadinessGaps = [];

  const baseline = positionGroupIntelligence?.baseline || {};
  const current = positionGroupIntelligence?.current || {};
  const statusCounts = current?.statusCounts || {};

  const rosterObserved = finite(baseline.rosterPlayerCount)
    ? baseline.rosterPlayerCount > 0
    : false;

  const starterStateObserved = finite(baseline.starterStateObservedCount)
    ? baseline.starterStateObservedCount > 0
    : false;

  const noKnownStarter =
    starterStateObserved &&
    finite(baseline.knownStarterCount) &&
    baseline.knownStarterCount === 0;

  if (noKnownStarter) {
    addSignal(
      currentNeedEvidence,
      "NO_KNOWN_STARTER_IN_OBSERVED_STARTER_STATE",
      "Starter state is observed and no known starter is present.",
      "CanonicalPositionGroupIntelligenceResult",
    );
  }

  if (!rosterObserved) {
    addSignal(
      currentReadinessGaps,
      "ROSTER_EVIDENCE_REQUIRED",
      "No canonical roster players are available for this position group.",
      "CanonicalPositionGroupIntelligenceResult",
    );
  }

  if (!starterStateObserved) {
    addSignal(
      currentReadinessGaps,
      "STARTER_STATE_EVIDENCE_REQUIRED",
      "Starter-state coverage is unavailable.",
      "CanonicalPositionGroupIntelligenceResult",
    );
  }

  if (
    !finite(baseline.caliberCoverage) ||
    baseline.caliberCoverage < 1
  ) {
    addSignal(
      currentReadinessGaps,
      "PLAYER_CALIBER_COVERAGE_INCOMPLETE",
      "Incomplete Player Caliber coverage reduces needs readiness but is not itself evidence of weakness.",
      "CanonicalPositionGroupIntelligenceResult",
    );
  }

  if (
    !finite(baseline.depthChartCoverage) ||
    baseline.depthChartCoverage < 1
  ) {
    addSignal(
      currentReadinessGaps,
      "DEPTH_CHART_COVERAGE_INCOMPLETE",
      "Incomplete depth-chart coverage reduces needs readiness but is not itself evidence of weakness.",
      "CanonicalPositionGroupIntelligenceResult",
    );
  }

  if (positionGroupStrengthMethodology?.status !== "SCORING_UNAUTHORIZED") {
    addSignal(
      currentReadinessGaps,
      "POSITION_GROUP_STRENGTH_GOVERNANCE_STATE_UNEXPECTED",
      "INT-5C expects the INT-5B strength boundary to remain scoring-unauthorized.",
      "CanonicalPositionGroupStrengthMethodologyResult",
    );
  }

  const unavailableCount =
    (finite(statusCounts.OUT) ? statusCounts.OUT : 0) +
    (finite(statusCounts.IR) ? statusCounts.IR : 0) +
    (finite(statusCounts.DOUBTFUL) ? statusCounts.DOUBTFUL : 0);

  if (unavailableCount > 0) {
    addSignal(
      temporaryAvailabilityEvidence,
      "CURRENT_AVAILABILITY_CONSTRAINT_PRESENT",
      `${unavailableCount} tracked player(s) are OUT, IR, or DOUBTFUL.`,
      "CanonicalPositionGroupIntelligenceResult",
    );
  }

  if (finite(current.modeledImpactCount) && current.modeledImpactCount > 0) {
    addSignal(
      temporaryAvailabilityEvidence,
      "MODELED_PLAYER_IMPACT_EVIDENCE_PRESENT",
      `${current.modeledImpactCount} player-impact observation(s) are modeled.`,
      "CanonicalPositionGroupIntelligenceResult",
    );
  }

  const governedFuture = normalizedFutureEvidence(
    futureEvidence,
    teamAbbreviation,
    position,
  );

  if (governedFuture?.candidate === true) {
    addSignal(
      futureNeedEvidence,
      "GOVERNED_FUTURE_NEED_CANDIDATE",
      governedFuture.rationale || "Explicit governed future-needs evidence is available.",
      governedFuture.source || "GOVERNED_FUTURE_EVIDENCE",
    );
  } else {
    addSignal(
      futureReadinessGaps,
      "GOVERNED_FUTURE_EVIDENCE_REQUIRED",
      "Future need is not inferred from static team context, age, contracts, or roster projection in INT-5C.",
      "INT5C_GOVERNANCE",
    );
  }

  const transitionalSignals = Object.freeze({
    available: Boolean(transitionalContext),
    canonical: false,
    contextOnly: true,
    source: transitionalContext?.source ?? null,
    urgentNeeds: Object.freeze(list(transitionalContext?.urgentNeeds)),
    futureNeeds: Object.freeze(list(transitionalContext?.futureNeeds)),
  });

  return Object.freeze({
    contract: "CanonicalDynamicTeamNeedsEvidenceProjection",
    contractVersion: "FIE-NFL-DYNAMIC-TEAM-NEEDS-EVIDENCE-1.0.0",
    teamAbbreviation,
    position,
    current: Object.freeze({
      needEvidence: Object.freeze(currentNeedEvidence),
      readinessGaps: Object.freeze(currentReadinessGaps),
    }),
    future: Object.freeze({
      needEvidence: Object.freeze(futureNeedEvidence),
      readinessGaps: Object.freeze(futureReadinessGaps),
    }),
    temporaryAvailability: Object.freeze({
      evidence: Object.freeze(temporaryAvailabilityEvidence),
      structuralNeedInferred: false,
    }),
    transitionalContext: transitionalSignals,
    governance: Object.freeze({
      staticContextUsedAsCanonicalEvidence: false,
      missingCoverageConvertedToNeed: false,
      availabilityConvertedToPermanentNeed: false,
      strengthScoreInvented: false,
    }),
  });
}
