import {
  CANONICAL_DYNAMIC_TEAM_NEEDS_METHODOLOGY,
  DYNAMIC_TEAM_NEED_STATES,
  createCanonicalDynamicTeamNeedsResult,
} from "./CanonicalDynamicTeamNeedsContract.js";

import {
  projectCanonicalDynamicTeamNeedsEvidence,
} from "./CanonicalDynamicTeamNeedsEvidenceProjection.js";

function readiness(projection) {
  if (!projection?.teamAbbreviation || !projection?.position) {
    return "UNAVAILABLE";
  }

  const currentGaps = projection.current?.readinessGaps?.length || 0;
  const futureGaps = projection.future?.readinessGaps?.length || 0;

  if (currentGaps === 0 && futureGaps === 0) {
    return "AVAILABLE";
  }

  if (
    (projection.current?.needEvidence?.length || 0) > 0 ||
    (projection.future?.needEvidence?.length || 0) > 0
  ) {
    return "PARTIAL";
  }

  return "PARTIAL";
}

function completeness(projection) {
  const dimensions = [
    Boolean(projection?.teamAbbreviation),
    Boolean(projection?.position),
    (projection?.current?.readinessGaps?.length || 0) === 0,
    (projection?.future?.readinessGaps?.length || 0) === 0,
  ];

  const available = dimensions.filter(Boolean).length;

  return Object.freeze({
    availableDomains: available,
    totalDomains: dimensions.length,
    ratio: dimensions.length ? available / dimensions.length : null,
    meaning: "EVIDENCE_READINESS_NOT_TEAM_NEED_MAGNITUDE",
  });
}

function rationaleForCurrent(projection) {
  const rationale = [];

  if ((projection.current?.needEvidence?.length || 0) > 0) {
    rationale.push(
      "Canonical structural roster evidence identifies a current-needs candidate.",
    );
  } else {
    rationale.push(
      "No canonical structural-needs candidate is established by currently available INT-5C evidence.",
    );
  }

  if ((projection.temporaryAvailability?.evidence?.length || 0) > 0) {
    rationale.push(
      "Current availability pressure is tracked separately and does not create a permanent roster need.",
    );
  }

  return rationale;
}

function rationaleForFuture(projection) {
  if ((projection.future?.needEvidence?.length || 0) > 0) {
    return [
      "Explicit governed future-needs evidence identifies a future-needs candidate.",
    ];
  }

  return [
    "Future need remains unresolved until governed future evidence is supplied; transitional context is not promoted to canonical truth.",
  ];
}

export function evaluateCanonicalDynamicTeamNeeds({
  positionGroupIntelligence = null,
  positionGroupStrengthMethodology = null,
  futureEvidence = null,
  transitionalContext = null,
} = {}) {
  const projection = projectCanonicalDynamicTeamNeedsEvidence({
    positionGroupIntelligence,
    positionGroupStrengthMethodology,
    futureEvidence,
    transitionalContext,
  });

  const currentCandidate =
    (projection.current?.needEvidence?.length || 0) > 0;

  const futureCandidate =
    (projection.future?.needEvidence?.length || 0) > 0;

  const currentState = !projection.teamAbbreviation || !projection.position
    ? DYNAMIC_TEAM_NEED_STATES.UNAVAILABLE
    : currentCandidate
      ? DYNAMIC_TEAM_NEED_STATES.CANDIDATE
      : DYNAMIC_TEAM_NEED_STATES.UNRESOLVED;

  const futureState = !projection.teamAbbreviation || !projection.position
    ? DYNAMIC_TEAM_NEED_STATES.UNAVAILABLE
    : futureCandidate
      ? DYNAMIC_TEAM_NEED_STATES.CANDIDATE
      : DYNAMIC_TEAM_NEED_STATES.UNRESOLVED;

  const missingEvidence = [
    ...(projection.current?.readinessGaps || []).map((item) => item.code),
    ...(projection.future?.readinessGaps || []).map((item) => item.code),
  ];

  return createCanonicalDynamicTeamNeedsResult({
    teamAbbreviation: projection.teamAbbreviation,
    position: projection.position,
    currentNeed: {
      state: currentState,
      candidate: currentCandidate,
      evidence: projection.current?.needEvidence,
      rationale: rationaleForCurrent(projection),
    },
    futureNeed: {
      state: futureState,
      candidate: futureCandidate,
      evidence: projection.future?.needEvidence,
      rationale: rationaleForFuture(projection),
    },
    temporaryAvailabilityConstraint: {
      present: (projection.temporaryAvailability?.evidence?.length || 0) > 0,
      evidence: projection.temporaryAvailability?.evidence,
    },
    readiness: readiness(projection),
    completeness: completeness(projection),
    missingEvidence,
    provenance: {
      inputBoundary: "CanonicalPositionGroupIntelligenceResult",
      strengthBoundary:
        positionGroupStrengthMethodology?.contract ||
        "CanonicalPositionGroupStrengthMethodologyResult",
      evidenceProjection: projection.contractVersion,
      transitionalContextAvailable:
        projection.transitionalContext?.available === true,
      transitionalContextCanonical: false,
    },
    governance: {
      methodologyContractVersion:
        CANONICAL_DYNAMIC_TEAM_NEEDS_METHODOLOGY.contractVersion,
    },
  });
}

export default {
  evaluateCanonicalDynamicTeamNeeds,
};
