import { createCanonical2027ProspectReadinessMatrix } from "./Canonical2027ProspectReadinessMatrix.js";

export const INT4_PLAYER_INTELLIGENCE_CLOSURE_CONTRACT = "INT4PlayerIntelligenceClosure";
export const INT4_PLAYER_INTELLIGENCE_CLOSURE_VERSION = "FIE-INT4-PLAYER-INTELLIGENCE-CLOSURE-1.0.0";

const deepFreeze = (value, seen = new WeakSet()) => {
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  Object.values(value).forEach((child) => deepFreeze(child, seen));
  return Object.freeze(value);
};

export function createINT4PlayerIntelligenceClosureDecision() {
  const matrix = createCanonical2027ProspectReadinessMatrix();
  const architectureReady = true;
  const realCohortCoverageReady = matrix.positionCoverageComplete && matrix.representativeCount === 11;
  const failClosedGovernanceValidated =
    matrix.activation.activationState === "FAIL_CLOSED_NO_CANONICAL_MAPPINGS" &&
    matrix.summary.fabricatedGradeCount === 0 &&
    matrix.summary.liveEvaluationAuthorizedCount === 0;
  const researchPopulationReady = matrix.summary.canonicalIdentityReadyCount > 0;

  const int4Closable = architectureReady && realCohortCoverageReady && failClosedGovernanceValidated;

  return deepFreeze({
    contract: INT4_PLAYER_INTELLIGENCE_CLOSURE_CONTRACT,
    contractVersion: INT4_PLAYER_INTELLIGENCE_CLOSURE_VERSION,
    decision: int4Closable
      ? "INT4_PLAYER_INTELLIGENCE_ARCHITECTURE_COMPLETE_REAL_COHORT_FAIL_CLOSED_VALIDATED"
      : "INT4_PLAYER_INTELLIGENCE_CLOSURE_BLOCKED",
    int4Closable,
    gates: {
      architectureReady,
      realCohortCoverageReady,
      failClosedGovernanceValidated,
      researchPopulationReady,
      liveConsumerReady: false,
    },
    interpretation: {
      architectureClosureRequiresFull2027ResearchPopulation: false,
      researchPopulationMayContinueAfterINT4: true,
      canonicalActivationMayBeInferredFromApplicationInventory: false,
      missingEvidenceMayBeConvertedToPoorQuality: false,
      syntheticFixturesMaySatisfyRealCohortCoverage: false,
    },
    trackedHandoff: {
      nextDevelopmentSprint: "INT5_ROSTER_INTELLIGENCE_DYNAMIC_TEAM_NEEDS",
      researchPopulationWorkstream: "CONTINUE_2027_CANONICAL_FID_EVIDENCE_POPULATION",
      liveDomainMigration: "REMAINS_UNAUTHORIZED_PENDING_CALIBRATION_AND_REAL_EVIDENCE",
    },
    readinessMatrix: matrix,
  });
}

export default Object.freeze({ createINT4PlayerIntelligenceClosureDecision });
