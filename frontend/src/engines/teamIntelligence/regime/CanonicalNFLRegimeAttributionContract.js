export const CANONICAL_NFL_REGIME_ATTRIBUTION_CONTRACT =
  "CanonicalNFLRegimeAttributionResult";

export const CANONICAL_NFL_REGIME_ATTRIBUTION_VERSION =
  "FIE-NFL-REGIME-ATTRIBUTION-1.0.0";

export const CANONICAL_NFL_REGIME_ATTRIBUTION_METHODOLOGY =
  "FIE-NFL-REGIME-ATTRIBUTION-METHODOLOGY-1.0.0";

export const NFL_REGIME_ATTRIBUTION_STATUS = Object.freeze({
  UNAVAILABLE: "UNAVAILABLE",
  PARTIAL: "PARTIAL",
  AVAILABLE: "AVAILABLE",
});

export const NFL_REGIME_MEMBER_ROLE_FAMILY = Object.freeze({
  OWNERSHIP: "OWNERSHIP",
  EXECUTIVE: "EXECUTIVE",
  COACHING: "COACHING",
  PERSONNEL: "PERSONNEL",
  OTHER_FOOTBALL_DECISION_MAKER: "OTHER_FOOTBALL_DECISION_MAKER",
});

const clean = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const freezeArray = (value) =>
  Object.freeze(Array.isArray(value) ? value.map((item) => Object.freeze({ ...item })) : []);

export function createCanonicalNFLRegimeAttributionResult(input = {}) {
  const result = {
    contract: CANONICAL_NFL_REGIME_ATTRIBUTION_CONTRACT,
    contractVersion: CANONICAL_NFL_REGIME_ATTRIBUTION_VERSION,
    methodologyVersion: CANONICAL_NFL_REGIME_ATTRIBUTION_METHODOLOGY,

    team: clean(input.team)?.toUpperCase() || null,
    season: Number.isInteger(input.season) ? input.season : null,
    asOf: clean(input.asOf),

    status: Object.values(NFL_REGIME_ATTRIBUTION_STATUS).includes(input.status)
      ? input.status
      : NFL_REGIME_ATTRIBUTION_STATUS.UNAVAILABLE,

    supported: input.supported === true,

    regime: Object.freeze({
      regimeId: clean(input.regime?.regimeId),
      organizationRef: clean(input.regime?.organizationRef),
      teamRef: clean(input.regime?.teamRef),
      effectiveFrom: clean(input.regime?.effectiveFrom),
      effectiveTo: clean(input.regime?.effectiveTo),
      leadershipPersonRefs: Object.freeze(
        [...new Set((Array.isArray(input.regime?.leadershipPersonRefs)
          ? input.regime.leadershipPersonRefs
          : [])
          .map(clean)
          .filter(Boolean))]
      ),
      memberCount: Number.isInteger(input.regime?.memberCount)
        ? input.regime.memberCount
        : 0,
      resolvedMemberCount: Number.isInteger(input.regime?.resolvedMemberCount)
        ? input.regime.resolvedMemberCount
        : 0,
      unresolvedMemberCount: Number.isInteger(input.regime?.unresolvedMemberCount)
        ? input.regime.unresolvedMemberCount
        : 0,
      members: freezeArray(input.regime?.members),
    }),

    readiness: Object.freeze({
      identityReady: input.readiness?.identityReady === true,
      temporalReady: input.readiness?.temporalReady === true,
      attributionReady: input.readiness?.attributionReady === true,
      populationReady: input.readiness?.populationReady === true,
    }),

    missingEvidence: Object.freeze(
      [...new Set((Array.isArray(input.missingEvidence) ? input.missingEvidence : [])
        .map(clean)
        .filter(Boolean))]
    ),

    provenance: Object.freeze({
      teamContextVersion: clean(input.provenance?.teamContextVersion),
      organizationContextVersion: clean(input.provenance?.organizationContextVersion),
      organizationEvidenceStatus: clean(input.provenance?.organizationEvidenceStatus),
      sourceIds: Object.freeze(
        [...new Set((Array.isArray(input.provenance?.sourceIds)
          ? input.provenance.sourceIds
          : [])
          .map(clean)
          .filter(Boolean))]
      ),
      sourceTypes: Object.freeze(
        [...new Set((Array.isArray(input.provenance?.sourceTypes)
          ? input.provenance.sourceTypes
          : [])
          .map(clean)
          .filter(Boolean))]
      ),
    }),

    governance: Object.freeze({
      fidOwnsPersonFacts: true,
      fidOwnsCoachFacts: true,
      fidOwnsExecutiveFacts: true,
      teamContextOwnsCurrentTeamObservation: true,
      regimeIsDerivedTemporalAttribution: true,
      unresolvedPersonRefFailsClosed: true,
      displayNameMatchingUnauthorized: true,
      franchiseLabelIsNotPermanentTendencyOwner: true,
      missingHistoryIsNotBehavior: true,
      regimeDoesNotScoreDecisionQuality: true,
      regimeDoesNotInferDraftTendency: true,
      regimeDoesNotInferTradeTendency: true,
      regimeDoesNotInferRiskTolerance: true,
      teamFitUnauthorized: true,
      draftDecisionUnauthorized: true,
      tradeDecisionUnauthorized: true,
      cpuBehaviorUnauthorized: true,
    }),
  };

  return Object.freeze(result);
}

export function validateCanonicalNFLRegimeAttributionResult(result = {}) {
  const errors = [];

  if (result.contract !== CANONICAL_NFL_REGIME_ATTRIBUTION_CONTRACT) {
    errors.push("INVALID_CONTRACT");
  }

  if (result.contractVersion !== CANONICAL_NFL_REGIME_ATTRIBUTION_VERSION) {
    errors.push("INVALID_CONTRACT_VERSION");
  }

  if (!Object.values(NFL_REGIME_ATTRIBUTION_STATUS).includes(result.status)) {
    errors.push("INVALID_STATUS");
  }

  const governance = result.governance || {};
  for (const key of [
    "fidOwnsPersonFacts",
    "fidOwnsCoachFacts",
    "fidOwnsExecutiveFacts",
    "teamContextOwnsCurrentTeamObservation",
    "regimeIsDerivedTemporalAttribution",
    "unresolvedPersonRefFailsClosed",
    "displayNameMatchingUnauthorized",
    "franchiseLabelIsNotPermanentTendencyOwner",
    "missingHistoryIsNotBehavior",
    "regimeDoesNotScoreDecisionQuality",
    "regimeDoesNotInferDraftTendency",
    "regimeDoesNotInferTradeTendency",
    "regimeDoesNotInferRiskTolerance",
    "teamFitUnauthorized",
    "draftDecisionUnauthorized",
    "tradeDecisionUnauthorized",
    "cpuBehaviorUnauthorized",
  ]) {
    if (governance[key] !== true) errors.push(`GOVERNANCE_${key}_REQUIRED`);
  }

  if (result.status === NFL_REGIME_ATTRIBUTION_STATUS.AVAILABLE) {
    if (!result.regime?.regimeId) errors.push("REGIME_ID_REQUIRED_WHEN_AVAILABLE");
    if (!result.readiness?.identityReady) errors.push("IDENTITY_READY_REQUIRED_WHEN_AVAILABLE");
    if (!result.readiness?.temporalReady) errors.push("TEMPORAL_READY_REQUIRED_WHEN_AVAILABLE");
    if (!result.readiness?.attributionReady) errors.push("ATTRIBUTION_READY_REQUIRED_WHEN_AVAILABLE");
    if ((result.regime?.unresolvedMemberCount || 0) > 0) {
      errors.push("UNRESOLVED_MEMBERS_NOT_ALLOWED_WHEN_AVAILABLE");
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
  });
}

export default Object.freeze({
  CANONICAL_NFL_REGIME_ATTRIBUTION_CONTRACT,
  CANONICAL_NFL_REGIME_ATTRIBUTION_VERSION,
  CANONICAL_NFL_REGIME_ATTRIBUTION_METHODOLOGY,
  NFL_REGIME_ATTRIBUTION_STATUS,
  NFL_REGIME_MEMBER_ROLE_FAMILY,
  createCanonicalNFLRegimeAttributionResult,
  validateCanonicalNFLRegimeAttributionResult,
});
