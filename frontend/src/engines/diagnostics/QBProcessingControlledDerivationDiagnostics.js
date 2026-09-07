import { projectCanonicalPlayerDomainEvidence } from "../playerEvaluation/universal/CanonicalPlayerDomainEvidenceProjection.js";
import { deriveQBProcessingIntelligence } from "../playerEvaluation/universal/QBProcessingControlledDerivation.js";

function artifact(id, sourceRef, overrides = {}) {
  return {
    evidenceId: id,
    sourceRefs: [sourceRef],
    state: "ACTIVE",
    verification: { state: "VERIFIED" },
    review: { outcome: "ACCEPTED" },
    conflicts: { state: "NONE" },
    classification: { domains: ["PLAYER_TRAITS"], categories: [], tags: ["processing"] },
    targets: [
      { targetType: "SUBJECT", targetRef: "player:qb:test" },
      { targetType: "TRAIT", targetRef: "processing" },
    ],
    ...overrides,
  };
}

function projection(overrides = {}) {
  return projectCanonicalPlayerDomainEvidence({
    domain: "playerTraits",
    subjectRef: "player:qb:test",
    position: "QB",
    targetRefs: ["processing"],
    evidenceArtifacts: [artifact("evidence:film:1", "source:film:1"), artifact("evidence:scout:1", "source:scout:1")],
    derivationMethod: "QB_PROCESSING_DIRECT_OBSERVATION_SYNTHESIS",
    derivationVersion: "FIE-QB-PROCESSING-CONTROLLED-DERIVATION-1.0.0",
    confidenceMethod: "FIE-QB-PROCESSING-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0",
    ...overrides,
  });
}

function signal(evidenceId, sourceRef, independenceGroup, overrides = {}) {
  return {
    evidenceId,
    sourceRef,
    role: "DIRECT",
    polarity: "POSITIVE",
    strength: 0.8,
    confidence: 0.8,
    independenceGroup,
    reviewedSignal: true,
    ...overrides,
  };
}

function derive(overrides = {}) {
  return deriveQBProcessingIntelligence({
    projection: projection(),
    evidenceSignals: [
      signal("evidence:film:1", "source:film:1", "FILM_SOURCE_A"),
      signal("evidence:scout:1", "source:scout:1", "SCOUT_SOURCE_B", { strength: 0.6, confidence: 0.7 }),
    ],
    ...overrides,
  });
}

export function runQBProcessingControlledDerivationDiagnostics() {
  const cases = [];
  const check = (name, passed) => cases.push({ name, passed: Boolean(passed) });

  const ready = derive();
  check("two-independent-reviewed-signals-produce-provisional-processing-score", ready.available === true && ready.score === 85);
  check("derived-processing-remains-provisional-uncalibrated", ready.status === "PROVISIONAL_UNCALIBRATED" && ready.calibrationStatus === "BENCHMARK_CALIBRATION_REQUIRED");
  check("confidence-is-derived-separately-from-quality", ready.confidence === 0.75 && ready.score !== ready.confidence);
  check("live-consumer-migration-remains-disabled", ready.liveConsumerAuthorized === false);
  check("evidence-and-source-provenance-are-preserved", ready.evidenceRefs.length === 2 && ready.sourceRefs.length === 2);
  check("independent-groups-receive-equal-influence", ready.independentEvidenceGroups === 2 && ready.groupResults.length === 2);

  const sameGroup = deriveQBProcessingIntelligence({
    projection: projection(),
    evidenceSignals: [
      signal("evidence:film:1", "source:film:1", "SAME_ANALYTICAL_FAMILY"),
      signal("evidence:scout:1", "source:scout:1", "SAME_ANALYTICAL_FAMILY"),
    ],
  });
  check("correlated-evidence-cannot-satisfy-independence-gate", sameGroup.available === false && sameGroup.blockers.includes("MINIMUM_INDEPENDENT_EVIDENCE_NOT_MET"));

  const oneSignal = deriveQBProcessingIntelligence({
    projection: projection(),
    evidenceSignals: [signal("evidence:film:1", "source:film:1", "FILM_SOURCE_A")],
  });
  check("single-observation-cannot-produce-processing-score", oneSignal.available === false && oneSignal.score === null);

  const legacyRole = deriveQBProcessingIntelligence({
    projection: projection(),
    evidenceSignals: [
      signal("evidence:film:1", "source:film:1", "FILM_SOURCE_A", { role: "CALIBRATION_ONLY" }),
      signal("evidence:scout:1", "source:scout:1", "SCOUT_SOURCE_B"),
    ],
  });
  check("calibration-only-signal-cannot-score", legacyRole.available === false);

  const unreviewedSignal = deriveQBProcessingIntelligence({
    projection: projection(),
    evidenceSignals: [
      signal("evidence:film:1", "source:film:1", "FILM_SOURCE_A", { reviewedSignal: false }),
      signal("evidence:scout:1", "source:scout:1", "SCOUT_SOURCE_B"),
    ],
  });
  check("unreviewed-normalized-signal-cannot-score", unreviewedSignal.available === false);

  const unprojectedSignal = deriveQBProcessingIntelligence({
    projection: projection(),
    evidenceSignals: [
      signal("evidence:unknown", "source:film:1", "FILM_SOURCE_A"),
      signal("evidence:scout:1", "source:scout:1", "SCOUT_SOURCE_B"),
    ],
  });
  check("signal-must-map-to-projected-evidence", unprojectedSignal.available === false);

  const wrongPosition = deriveQBProcessingIntelligence({
    projection: projection({ position: "WR" }),
    evidenceSignals: [],
  });
  check("non-qb-projection-is-rejected", wrongPosition.status === "INVALID_PROCESSING_PROJECTION");

  const wrongTrait = deriveQBProcessingIntelligence({
    projection: projectCanonicalPlayerDomainEvidence({
      domain: "playerTraits",
      subjectRef: "player:qb:test",
      position: "QB",
      targetRefs: ["decision_making"],
      evidenceArtifacts: [],
      derivationMethod: "QB_PROCESSING_DIRECT_OBSERVATION_SYNTHESIS",
      derivationVersion: "FIE-QB-PROCESSING-CONTROLLED-DERIVATION-1.0.0",
      confidenceMethod: "FIE-QB-PROCESSING-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0",
    }),
    evidenceSignals: [],
  });
  check("non-processing-target-is-rejected", wrongTrait.status === "INVALID_PROCESSING_PROJECTION");

  const blockedProjection = deriveQBProcessingIntelligence({
    projection: projection({ evidenceArtifacts: [artifact("evidence:film:1", "source:film:1", { conflicts: { state: "UNRESOLVED" } })] }),
    evidenceSignals: [],
  });
  check("projection-governance-blocker-prevents-derivation", blockedProjection.available === false && blockedProjection.status === "DERIVATION_NOT_AUTHORIZED");

  const disagreement = deriveQBProcessingIntelligence({
    projection: projection(),
    evidenceSignals: [
      signal("evidence:film:1", "source:film:1", "FILM_SOURCE_A", { polarity: "POSITIVE", strength: 0.9 }),
      signal("evidence:scout:1", "source:scout:1", "SCOUT_SOURCE_B", { polarity: "NEGATIVE", strength: 0.8, confidence: 0.7 }),
    ],
  });
  check("material-directional-disagreement-is-exposed-not-hidden", disagreement.available === true && disagreement.disagreementPresent === true && disagreement.limitations.includes("MATERIAL_DIRECTIONAL_DISAGREEMENT_PRESENT"));
  check("disagreement-does-not-silently-change-confidence-formula", disagreement.confidence === 0.75);

  const neutral = deriveQBProcessingIntelligence({
    projection: projection(),
    evidenceSignals: [
      signal("evidence:film:1", "source:film:1", "FILM_SOURCE_A", { polarity: "NEUTRAL", strength: 0.9 }),
      signal("evidence:scout:1", "source:scout:1", "SCOUT_SOURCE_B", { polarity: "NEUTRAL", strength: 0.4 }),
    ],
  });
  check("neutral-evidence-maps-to-neutral-signal-without-quality-assumption", neutral.score === 50);

  check("processing-definition-remains-position-specific", ready.position === "QB" && ready.traitId === "processing" && ready.footballMeaning.includes("before and after the snap"));
  check("raw-production-consensus-and-recognition-are-prohibited-direct-inputs", ready.prohibitedDirectInputs.includes("RAW_PRODUCTION_STATISTIC") && ready.prohibitedDirectInputs.includes("CONSENSUS_RANKING") && ready.prohibitedDirectInputs.includes("RECOGNITION_OR_AWARD"));

  const failed = cases.filter((item) => !item.passed).length;
  return {
    suite: "QB Processing Controlled Derivation Diagnostics",
    version: "FIE-QB-PROCESSING-CONTROLLED-DERIVATION-DIAGNOSTICS-1.0.0",
    status: failed === 0 ? "PASS" : "FAIL",
    total: cases.length,
    passed: cases.length - failed,
    failed,
    cases,
    sample: ready,
    handoff: {
      next: "INT4B_CONTROLLED_DERIVATION_EXPANSION_OR_REVIEW",
      pilotTrait: "QB_PROCESSING",
      scoringActivatedForLiveConsumers: false,
      benchmarkCalibrationRequired: true,
    },
  };
}

export default { runQBProcessingControlledDerivationDiagnostics };
