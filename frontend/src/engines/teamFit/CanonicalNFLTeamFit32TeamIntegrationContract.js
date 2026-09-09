export const CANONICAL_NFL_TEAM_FIT_32_TEAM_INTEGRATION_CONTRACT =
  "CanonicalNFLTeamFit32TeamIntegrationResult";

export const CANONICAL_NFL_TEAM_FIT_32_TEAM_INTEGRATION_VERSION =
  "FIE-NFL-TEAM-FIT-32-TEAM-INTEGRATION-1.0.0";

export const CANONICAL_NFL_TEAM_CODES = Object.freeze([
  "ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE",
  "DAL","DEN","DET","GB","HOU","IND","JAX","KC",
  "LAC","LAR","LV","MIA","MIN","NE","NO","NYG",
  "NYJ","PHI","PIT","SEA","SF","TB","TEN","WAS",
]);

export function createCanonicalNFLTeamFit32TeamIntegrationResult(input = {}) {
  const teams = Object.freeze({ ...(input.teams || {}) });
  const values = Object.values(teams);

  return Object.freeze({
    contract: CANONICAL_NFL_TEAM_FIT_32_TEAM_INTEGRATION_CONTRACT,
    contractVersion: CANONICAL_NFL_TEAM_FIT_32_TEAM_INTEGRATION_VERSION,
    season: Number.isInteger(input.season) ? input.season : null,
    asOf: input.asOf ?? null,
    supported: input.supported === true,
    readiness: input.readiness ?? "UNAVAILABLE",
    teams,
    coverage: Object.freeze({
      expectedTeamCount: CANONICAL_NFL_TEAM_CODES.length,
      evaluatedTeamCount: values.length,
      supportedTeamCount: values.filter((value) => value?.supported === true).length,
      availableTeamCount: values.filter((value) => value?.readiness === "AVAILABLE").length,
      partialTeamCount: values.filter((value) => value?.readiness === "PARTIAL").length,
      unavailableTeamCount: values.filter((value) => value?.readiness === "UNAVAILABLE").length,
    }),
    missingEvidence: Object.freeze(
      Array.isArray(input.missingEvidence) ? [...input.missingEvidence] : [],
    ),
    provenance: Object.freeze({
      teamSupportBoundary: "NFLTeamContextIntelligence",
      rosterIntegrationContract: "CanonicalNFLRosterIntelligenceIntegrationResult",
      organizationalIntegrationContract:
        "CanonicalNFLOrganizationalIntelligenceIntegrationResult",
      teamFitContract: "CanonicalNFLTeamFitResult",
      valuationContract: "CanonicalNFLTeamSpecificPlayerValuationResult",
      teamBoardContract: "CanonicalNFLTeamBoardResult",
      ...(input.provenance || {}),
    }),
    governance: Object.freeze({
      teamSupportDistinctFromEvidenceCompleteness: true,
      playerQualityFabricated: false,
      schemeFitFabricated: false,
      missingEvidenceTreatedAsPoorFit: false,
      numericTeamFitAuthorized: false,
      numericValuationAuthorized: false,
      numericBoardOrderingAuthorized: false,
      consensusConsumed: false,
      draftRangeConsumed: false,
      expectedAvailabilityConsumed: false,
      pickContextConsumed: false,
      draftDecisionDerived: false,
      tradeDecisionDerived: false,
      cpuBehaviorDerived: false,
      consumerMigrationIncluded: false,
      ...(input.governance || {}),
    }),
  });
}

export function validateCanonicalNFLTeamFit32TeamIntegrationResult(value) {
  const errors = [];

  if (!value || typeof value !== "object") {
    return { valid: false, errors: ["INT7E_INTEGRATION_RESULT_REQUIRED"] };
  }

  if (value.contract !== CANONICAL_NFL_TEAM_FIT_32_TEAM_INTEGRATION_CONTRACT) {
    errors.push("INVALID_CONTRACT");
  }

  if (value.contractVersion !== CANONICAL_NFL_TEAM_FIT_32_TEAM_INTEGRATION_VERSION) {
    errors.push("INVALID_CONTRACT_VERSION");
  }

  if (value.coverage?.expectedTeamCount !== 32) {
    errors.push("EXPECTED_32_TEAM_BOUNDARY_REQUIRED");
  }

  if (value.governance?.teamSupportDistinctFromEvidenceCompleteness !== true) {
    errors.push("TEAM_SUPPORT_EVIDENCE_COMPLETENESS_BOUNDARY_REQUIRED");
  }

  if (value.governance?.missingEvidenceTreatedAsPoorFit !== false) {
    errors.push("MISSING_EVIDENCE_MUST_NOT_BECOME_POOR_FIT");
  }

  if (
    value.governance?.numericTeamFitAuthorized !== false ||
    value.governance?.numericValuationAuthorized !== false ||
    value.governance?.numericBoardOrderingAuthorized !== false
  ) {
    errors.push("NUMERIC_INT7_SCORING_MUST_REMAIN_UNAUTHORIZED");
  }

  if (
    value.governance?.draftDecisionDerived !== false ||
    value.governance?.tradeDecisionDerived !== false ||
    value.governance?.cpuBehaviorDerived !== false
  ) {
    errors.push("DOWNSTREAM_DECISION_DOMAINS_MUST_REMAIN_UNAUTHORIZED");
  }

  return { valid: errors.length === 0, errors };
}
