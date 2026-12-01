export const CANONICAL_PROSPECT_SCHEME_ROLE_EVIDENCE_CONTRACT =
  "CanonicalProspectSchemeRoleEvidence";
export const CANONICAL_PROSPECT_SCHEME_ROLE_EVIDENCE_VERSION =
  "FIE-G2C-1B-PROSPECT-SCHEME-ROLE-EVIDENCE-1.0.0";

export const CANONICAL_PROSPECT_SCHEME_ROLE_READINESS = Object.freeze({
  FOUNDATION_ONLY: "FOUNDATION_ONLY",
  PARTIAL: "PARTIAL",
  AVAILABLE: "AVAILABLE",
});

export const CANONICAL_PROSPECT_SCHEME_DIMENSION_STATE = Object.freeze({
  UNRESOLVED: "UNRESOLVED",
  PARTIAL: "PARTIAL",
  SUPPORTED: "SUPPORTED",
});

const POSITION_DIMENSIONS = Object.freeze({
  WR: Object.freeze([
    "ALIGNMENT_ROLE",
    "RELEASE_AND_PRESS_PROFILE",
    "ROUTE_TREE_AND_BREAK_PROFILE",
    "VERTICAL_AND_CONTESTED_ROLE",
    "MOTION_FORMATION_VERSATILITY",
    "RUN_BLOCKING_ROLE",
  ]),
  QB: Object.freeze([
    "DROPBACK_STRUCTURE",
    "POCKET_OPERATION",
    "PLAY_ACTION_PROFILE",
    "RPO_QUICK_GAME_PROFILE",
    "MOVEMENT_BOOT_PROFILE",
    "FIELD_AREA_THROWING_PROFILE",
  ]),
  OT: Object.freeze([
    "PASS_SET_PROFILE",
    "ANCHOR_POWER_PROTECTION_ROLE",
    "ZONE_RUN_ROLE",
    "GAP_POWER_RUN_ROLE",
    "SPACE_MOVEMENT_ROLE",
    "PROTECTION_ALIGNMENT_VERSATILITY",
  ]),
  EDGE: Object.freeze([
    "ALIGNMENT_PROFILE",
    "PASS_RUSH_ROLE",
    "STUNT_GAME_ROLE",
    "RUN_EDGE_ROLE",
    "COVERAGE_DROP_ROLE",
    "FRONT_VERSATILITY",
  ]),
});

function array(value) {
  return Array.isArray(value) ? value : [];
}

export function getCanonicalProspectSchemeDimensions(position) {
  return POSITION_DIMENSIONS[position] ?? Object.freeze([]);
}

export function createCanonicalProspectSchemeRoleEvidence(input = {}) {
  const position = input.position ?? null;
  const requiredDimensions = getCanonicalProspectSchemeDimensions(position);
  const dimensions = Object.freeze(
    requiredDimensions.map((code) => {
      const supplied = input.dimensions?.[code] ?? null;
      return Object.freeze({
        code,
        state:
          supplied?.state ??
          CANONICAL_PROSPECT_SCHEME_DIMENSION_STATE.UNRESOLVED,
        evidenceRefs: Object.freeze(array(supplied?.evidenceRefs)),
        rationale: Object.freeze(array(supplied?.rationale)),
      });
    }),
  );
  const supportedDimensionCount = dimensions.filter(
    (dimension) =>
      dimension.state === CANONICAL_PROSPECT_SCHEME_DIMENSION_STATE.SUPPORTED,
  ).length;
  const partialDimensionCount = dimensions.filter(
    (dimension) =>
      dimension.state === CANONICAL_PROSPECT_SCHEME_DIMENSION_STATE.PARTIAL,
  ).length;
  const unresolvedDimensionCount = dimensions.filter(
    (dimension) =>
      dimension.state === CANONICAL_PROSPECT_SCHEME_DIMENSION_STATE.UNRESOLVED,
  ).length;

  const readiness =
    requiredDimensions.length > 0 && unresolvedDimensionCount === 0
      ? CANONICAL_PROSPECT_SCHEME_ROLE_READINESS.AVAILABLE
      : supportedDimensionCount > 0 || partialDimensionCount > 0
        ? CANONICAL_PROSPECT_SCHEME_ROLE_READINESS.PARTIAL
        : CANONICAL_PROSPECT_SCHEME_ROLE_READINESS.FOUNDATION_ONLY;

  return Object.freeze({
    contract: CANONICAL_PROSPECT_SCHEME_ROLE_EVIDENCE_CONTRACT,
    contractVersion: CANONICAL_PROSPECT_SCHEME_ROLE_EVIDENCE_VERSION,
    canonicalIdentifier: input.canonicalIdentifier ?? null,
    canonicalProspectRef: input.canonicalProspectRef ?? null,
    displayName: input.displayName ?? null,
    position,
    program: input.program ?? null,
    roleFamily: position,
    readiness,
    requiredDimensions,
    dimensions,
    governedSignals: Object.freeze(array(input.governedSignals)),
    sourceRefs: Object.freeze(array(input.sourceRefs)),
    evidenceRefs: Object.freeze(array(input.evidenceRefs)),
    summary: Object.freeze({
      requiredDimensionCount: requiredDimensions.length,
      supportedDimensionCount,
      partialDimensionCount,
      unresolvedDimensionCount,
    }),
    schemeFitEligible:
      readiness === CANONICAL_PROSPECT_SCHEME_ROLE_READINESS.AVAILABLE,
    governance: Object.freeze({
      positionAloneTreatedAsSchemeFit: false,
      playerEvaluationGradeUsedAsSchemeFit: false,
      playerEvaluationRankUsedAsSchemeFit: false,
      numericSchemeFitScoreAuthorized: false,
      numericSchemeFitMultiplierAuthorized: false,
      teamCompatibilityDerived: false,
      teamFitDerived: false,
      teamSpecificValuationDerived: false,
      teamBoardDerived: false,
      draftDecisionDerived: false,
      cpuBehaviorDerived: false,
      providerSpecificDependencyIntroduced: false,
      ...(input.governance || {}),
    }),
  });
}

export function validateCanonicalProspectSchemeRoleEvidence(value) {
  const errors = [];
  if (!value || typeof value !== "object") return { valid: false, errors: ["RECORD_REQUIRED"] };
  if (value.contract !== CANONICAL_PROSPECT_SCHEME_ROLE_EVIDENCE_CONTRACT) errors.push("INVALID_CONTRACT");
  if (value.contractVersion !== CANONICAL_PROSPECT_SCHEME_ROLE_EVIDENCE_VERSION) errors.push("INVALID_VERSION");
  if (!value.canonicalIdentifier) errors.push("CANONICAL_IDENTIFIER_REQUIRED");
  if (!value.displayName) errors.push("DISPLAY_NAME_REQUIRED");
  if (!value.position) errors.push("POSITION_REQUIRED");
  if (!value.requiredDimensions?.length) errors.push("POSITION_SCHEME_DIMENSIONS_REQUIRED");
  if (value.governance?.positionAloneTreatedAsSchemeFit !== false) errors.push("POSITION_ONLY_SCHEME_FIT_FORBIDDEN");
  if (value.governance?.numericSchemeFitScoreAuthorized !== false) errors.push("NUMERIC_SCHEME_FIT_SCORE_FORBIDDEN");
  if (value.governance?.teamCompatibilityDerived !== false) errors.push("TEAM_COMPATIBILITY_MUST_NOT_BE_DERIVED");
  return { valid: errors.length === 0, errors };
}

export default Object.freeze({
  createCanonicalProspectSchemeRoleEvidence,
  getCanonicalProspectSchemeDimensions,
  validateCanonicalProspectSchemeRoleEvidence,
});
