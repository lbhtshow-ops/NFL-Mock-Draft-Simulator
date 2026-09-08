import {
  COMPETITIVE_WINDOW_CLASSIFICATIONS,
  COMPETITIVE_WINDOW_STATES,
  POSITIONAL_PRIORITY_STATES,
  createCanonicalCompetitiveWindowPriorityResult,
} from "./CanonicalCompetitiveWindowPriorityContract.js";

function validWindowEvidence(evidence, teamAbbreviation) {
  if (!evidence || evidence.authorized !== true) return null;

  if (
    evidence.teamAbbreviation &&
    evidence.teamAbbreviation !== teamAbbreviation
  ) {
    return null;
  }

  if (
    !Object.values(COMPETITIVE_WINDOW_CLASSIFICATIONS).includes(
      evidence.classification,
    )
  ) {
    return null;
  }

  return evidence;
}

function contractExposureEvidence(rosterPlanning, asOfYear = null) {
  const players = Array.isArray(rosterPlanning?.players)
    ? rosterPlanning.players
    : [];

  return players
    .filter(
      (player) =>
        player.yearsRemaining === 0 ||
        player.yearsRemaining === 1 ||
        (typeof asOfYear === "number" &&
          Number.isFinite(asOfYear) &&
          typeof player.freeAgencyYear === "number" &&
          player.freeAgencyYear <= asOfYear + 1),
    )
    .map((player) => ({
      code: "SHORT_CONTROL_HORIZON",
      playerId: player.playerId,
      displayName: player.displayName,
      yearsRemaining: player.yearsRemaining,
      freeAgencyYear: player.freeAgencyYear,
      source: "CanonicalRosterPlanningEvidenceResult",
    }));
}

export function evaluateCanonicalCompetitiveWindowPriority({
  teamAbbreviation = null,
  position = null,
  rosterPlanning = null,
  dynamicNeeds = null,
  competitiveWindowEvidence = null,
  transitionalContext = null,
  asOfYear = null,
} = {}) {
  const windowEvidence = validWindowEvidence(
    competitiveWindowEvidence,
    teamAbbreviation,
  );

  const competitiveWindow = windowEvidence
    ? {
        state: COMPETITIVE_WINDOW_STATES.EVIDENCE_BACKED,
        classification: windowEvidence.classification,
        evidence: [
          {
            code: "GOVERNED_COMPETITIVE_WINDOW_EVIDENCE",
            source: windowEvidence.source ?? "GOVERNED_WINDOW_EVIDENCE",
            detail: windowEvidence.rationale ?? null,
          },
        ],
        rationale: [
          "Competitive Window is accepted only from explicitly governed evidence in INT-5D.",
        ],
      }
    : {
        state:
          teamAbbreviation
            ? COMPETITIVE_WINDOW_STATES.UNRESOLVED
            : COMPETITIVE_WINDOW_STATES.UNAVAILABLE,
        classification: COMPETITIVE_WINDOW_CLASSIFICATIONS.UNKNOWN,
        evidence: [],
        rationale: [
          "Competitive Window remains unresolved because no explicitly governed window evidence was supplied.",
        ],
      };

  const controlExposure = contractExposureEvidence(rosterPlanning, asOfYear);

  const currentNeedCandidate =
    dynamicNeeds?.currentNeed?.candidate === true;

  const futureNeedCandidate =
    dynamicNeeds?.futureNeed?.candidate === true;

  const priorityEvidence = [];

  if (currentNeedCandidate) {
    priorityEvidence.push({
      code: "CANONICAL_CURRENT_NEED_CANDIDATE",
      source: dynamicNeeds.contractVersion ?? "CanonicalDynamicTeamNeedsResult",
    });
  }

  if (futureNeedCandidate) {
    priorityEvidence.push({
      code: "CANONICAL_FUTURE_NEED_CANDIDATE",
      source: dynamicNeeds.contractVersion ?? "CanonicalDynamicTeamNeedsResult",
    });
  }

  priorityEvidence.push(...controlExposure);

  const candidate =
    priorityEvidence.length > 0 &&
    Boolean(teamAbbreviation) &&
    Boolean(position);

  const missingEvidence = [];

  if (!rosterPlanning || rosterPlanning.readiness === "UNAVAILABLE") {
    missingEvidence.push("ROSTER_PLANNING_EVIDENCE_REQUIRED");
  }

  if (!windowEvidence) {
    missingEvidence.push("GOVERNED_COMPETITIVE_WINDOW_EVIDENCE_REQUIRED");
  }

  if (!dynamicNeeds) {
    missingEvidence.push("CANONICAL_DYNAMIC_TEAM_NEEDS_REQUIRED");
  }

  return createCanonicalCompetitiveWindowPriorityResult({
    teamAbbreviation,
    position,
    competitiveWindow,
    positionalPriority: {
      state: !teamAbbreviation || !position
        ? POSITIONAL_PRIORITY_STATES.UNAVAILABLE
        : candidate
          ? POSITIONAL_PRIORITY_STATES.EVIDENCE_BACKED_CANDIDATE
          : POSITIONAL_PRIORITY_STATES.UNRESOLVED,
      candidate,
      evidence: priorityEvidence,
      rationale: candidate
        ? [
            "Canonical Team Needs and/or roster-control evidence support a positional-priority candidate.",
            "INT-5D does not convert that evidence into a numeric rank, draft multiplier, or trade preference.",
          ]
        : [
            "No canonical positional-priority candidate is established by available INT-5D evidence.",
          ],
    },
    rosterPlanning,
    dynamicNeeds,
    readiness:
      rosterPlanning?.readiness !== "UNAVAILABLE" &&
      Boolean(dynamicNeeds) &&
      Boolean(windowEvidence)
        ? "AVAILABLE"
        : "PARTIAL",
    missingEvidence,
    provenance: {
      rosterPlanningBoundary:
        rosterPlanning?.contract ?? "CanonicalRosterPlanningEvidenceResult",
      dynamicNeedsBoundary:
        dynamicNeeds?.contract ?? "CanonicalDynamicTeamNeedsResult",
      transitionalContextAvailable: Boolean(transitionalContext),
      transitionalContextCanonical: false,
    },
  });
}

export default {
  evaluateCanonicalCompetitiveWindowPriority,
};
