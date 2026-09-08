export const CANONICAL_NFL_ROSTER_INTELLIGENCE_INTEGRATION_CONTRACT =
  "CanonicalNFLRosterIntelligenceIntegrationResult";

export const CANONICAL_NFL_ROSTER_INTELLIGENCE_INTEGRATION_VERSION =
  "FIE-NFL-ROSTER-INTELLIGENCE-INTEGRATION-1.0.0";

export const CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS = Object.freeze({
  AVAILABLE: "AVAILABLE",
  PARTIAL: "PARTIAL",
  UNAVAILABLE: "UNAVAILABLE",
});

const array = (value) => (Array.isArray(value) ? value : []);

function freezeObject(value) {
  return Object.freeze({ ...(value || {}) });
}

export function createCanonicalNFLRosterIntelligenceIntegrationResult(input = {}) {
  const positions = freezeObject(input.positions);

  return Object.freeze({
    contract: CANONICAL_NFL_ROSTER_INTELLIGENCE_INTEGRATION_CONTRACT,
    contractVersion: CANONICAL_NFL_ROSTER_INTELLIGENCE_INTEGRATION_VERSION,
    teamAbbreviation: input.teamAbbreviation ?? null,
    supported: input.supported === true,
    readiness:
      input.readiness ??
      CANONICAL_NFL_ROSTER_INTELLIGENCE_READINESS.UNAVAILABLE,
    teamContext: input.teamContext ?? null,
    rosterState: input.rosterState ?? null,
    positions,
    coverage: Object.freeze({
      supportedPositionCount: input.coverage?.supportedPositionCount ?? 0,
      evaluatedPositionCount: input.coverage?.evaluatedPositionCount ?? 0,
      availablePositionCount: input.coverage?.availablePositionCount ?? 0,
      partialPositionCount: input.coverage?.partialPositionCount ?? 0,
      unavailablePositionCount: input.coverage?.unavailablePositionCount ?? 0,
    }),
    missingEvidence: Object.freeze(array(input.missingEvidence)),
    provenance: Object.freeze({
      teamSupportBoundary:
        input.provenance?.teamSupportBoundary ?? "NFLTeamContextIntelligence",
      teamContextVersion: input.provenance?.teamContextVersion ?? null,
      teamContextEvidenceStatus:
        input.provenance?.teamContextEvidenceStatus ?? null,
      teamContextProvenance:
        input.provenance?.teamContextProvenance ?? null,
      inputContract: input.provenance?.inputContract ?? null,
      inputVersion: input.provenance?.inputVersion ?? null,
      rosterStateContract: input.provenance?.rosterStateContract ?? null,
      rosterStateContractVersion:
        input.provenance?.rosterStateContractVersion ?? null,
      rawRosterSource: input.provenance?.rawRosterSource ?? null,
      positionGroupContract:
        input.provenance?.positionGroupContract ??
        "CanonicalPositionGroupIntelligenceResult",
      strengthContract:
        input.provenance?.strengthContract ??
        "CanonicalPositionGroupStrengthMethodologyResult",
      needsContract:
        input.provenance?.needsContract ??
        "CanonicalDynamicTeamNeedsResult",
      planningContract:
        input.provenance?.planningContract ??
        "CanonicalCompetitiveWindowPriorityResult",
    }),
    governance: Object.freeze({
      teamSupportRequiresCanonicalContext: true,
      teamSupportDistinctFromRosterEvidence: true,
      legacyNFLTeamRecordIsSupportGate: false,
      missingEvidenceTreatedAsWeakness: false,
      missingRosterTreatedAsZeroStrength: false,
      missingCaliberTreatedAsReplacement: false,
      temporaryAvailabilityCreatesPermanentNeed: false,
      staticNeedsPromotedToCanonical: false,
      staticWindowPromotedToCanonical: false,
      numericStrengthAuthorized: false,
      numericNeedAuthorized: false,
      numericPriorityAuthorized: false,
      playerQualityMutated: false,
      teamFitDerived: false,
      draftDecisionDerived: false,
      tradeDecisionDerived: false,
      cpuBehaviorDerived: false,
      consumerMigrationIncluded: false,
      ...(input.governance || {}),
    }),
  });
}

export function validateCanonicalNFLRosterIntelligenceIntegrationResult(value) {
  const errors = [];

  if (!value || typeof value !== "object") {
    return {
      valid: false,
      errors: ["ROSTER_INTELLIGENCE_INTEGRATION_RESULT_REQUIRED"],
    };
  }

  if (
    value.contract !== CANONICAL_NFL_ROSTER_INTELLIGENCE_INTEGRATION_CONTRACT
  ) {
    errors.push("INVALID_CONTRACT");
  }

  if (
    value.contractVersion !==
    CANONICAL_NFL_ROSTER_INTELLIGENCE_INTEGRATION_VERSION
  ) {
    errors.push("INVALID_CONTRACT_VERSION");
  }

  if (value.governance?.teamSupportRequiresCanonicalContext !== true) {
    errors.push("CANONICAL_TEAM_CONTEXT_SUPPORT_BOUNDARY_REQUIRED");
  }

  if (value.governance?.teamSupportDistinctFromRosterEvidence !== true) {
    errors.push("TEAM_SUPPORT_MUST_BE_DISTINCT_FROM_ROSTER_EVIDENCE");
  }

  if (value.governance?.legacyNFLTeamRecordIsSupportGate !== false) {
    errors.push("LEGACY_NFL_TEAM_RECORD_MUST_NOT_BE_SUPPORT_GATE");
  }

  if (value.governance?.missingEvidenceTreatedAsWeakness !== false) {
    errors.push("MISSING_EVIDENCE_MUST_NOT_BE_WEAKNESS");
  }

  if (value.governance?.missingRosterTreatedAsZeroStrength !== false) {
    errors.push("MISSING_ROSTER_MUST_NOT_BE_ZERO_STRENGTH");
  }

  if (value.governance?.numericStrengthAuthorized !== false) {
    errors.push("NUMERIC_STRENGTH_MUST_REMAIN_UNAUTHORIZED");
  }

  if (value.governance?.numericNeedAuthorized !== false) {
    errors.push("NUMERIC_NEED_MUST_REMAIN_UNAUTHORIZED");
  }

  if (value.governance?.numericPriorityAuthorized !== false) {
    errors.push("NUMERIC_PRIORITY_MUST_REMAIN_UNAUTHORIZED");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
