import { projectCanonicalPlayerDomainEvidence } from "../playerEvaluation/universal/CanonicalPlayerDomainEvidenceProjection.js";
import { deriveCanonicalPlayerTraitIntelligence } from "../playerEvaluation/universal/CanonicalPlayerTraitControlledDerivation.js";
import { deriveCanonicalFootballIQIntelligence, FOOTBALL_IQ_COMPONENT_REGISTRY } from "../playerEvaluation/universal/CanonicalFootballIQControlledDerivation.js";
import { assessCanonicalAthleticDerivationReadiness } from "../playerEvaluation/universal/CanonicalAthleticControlledDerivation.js";
import { validateControlledDerivationSet } from "../playerEvaluation/universal/CanonicalControlledDerivationSet.js";

function artifact({ id, sourceRef, domain, target, subject = "player:test", targetType = "TRAIT" }) {
  return {
    evidenceId: id,
    sourceRefs: [sourceRef],
    state: "ACTIVE",
    verification: { state: "VERIFIED" },
    review: { outcome: "ACCEPTED" },
    conflicts: { state: "NONE" },
    classification: { domains: [domain], categories: [], tags: [target] },
    targets: [
      { targetType: "SUBJECT", targetRef: subject },
      { targetType, targetRef: target },
    ],
  };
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

function traitProjection({ position = "WR", traitId = "routeRunning", ids = ["trait:film:1", "trait:scout:1"] } = {}) {
  return projectCanonicalPlayerDomainEvidence({
    domain: "playerTraits",
    subjectRef: "player:test",
    position,
    targetRefs: [traitId],
    evidenceArtifacts: [
      artifact({ id: ids[0], sourceRef: "source:film:1", domain: "PLAYER_TRAITS", target: traitId }),
      artifact({ id: ids[1], sourceRef: "source:scout:1", domain: "PLAYER_TRAITS", target: traitId }),
    ],
    derivationMethod: `PLAYER_TRAIT_${position}_${traitId}_DIRECT_OBSERVATION_SYNTHESIS`,
    derivationVersion: "FIE-CANONICAL-PLAYER-TRAIT-CONTROLLED-DERIVATION-1.0.0",
    confidenceMethod: "FIE-CANONICAL-PLAYER-TRAIT-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0",
  });
}

function fiqProjection({ position = "QB", componentId = "decisionMaking", ids = ["fiq:film:1", "fiq:scout:1"] } = {}) {
  return projectCanonicalPlayerDomainEvidence({
    domain: "footballIQ",
    subjectRef: "player:test",
    position,
    targetRefs: [componentId],
    evidenceArtifacts: [
      artifact({ id: ids[0], sourceRef: "source:fiqfilm:1", domain: "FOOTBALL_IQ", target: componentId, targetType: "COMPONENT" }),
      artifact({ id: ids[1], sourceRef: "source:fiqscout:1", domain: "FOOTBALL_IQ", target: componentId, targetType: "COMPONENT" }),
    ],
    derivationMethod: `FOOTBALL_IQ_${position}_${componentId}_DIRECT_OBSERVATION_SYNTHESIS`,
    derivationVersion: "FIE-CANONICAL-FOOTBALL-IQ-CONTROLLED-DERIVATION-1.0.0",
    confidenceMethod: "FIE-CANONICAL-FOOTBALL-IQ-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0",
  });
}

function athleticProjection() {
  return projectCanonicalPlayerDomainEvidence({
    domain: "athleticism",
    subjectRef: "player:test",
    position: "WR",
    targetRefs: ["fortyYardDash"],
    evidenceArtifacts: [artifact({ id: "athletic:test:1", sourceRef: "source:official-testing:1", domain: "ATHLETICISM", target: "fortyYardDash", targetType: "MODEL_INPUT" })],
    derivationMethod: "ATHLETIC_POSITION_RELATIVE_BENCHMARK",
    derivationVersion: "FIE-CANONICAL-ATHLETIC-CONTROLLED-DERIVATION-1.0.0",
    confidenceMethod: "ATHLETIC_BENCHMARK_CONFIDENCE_PENDING",
  });
}

export function runControlledDomainDerivationExpansionDiagnostics() {
  const cases = [];
  const check = (name, passed) => cases.push({ name, passed: Boolean(passed) });

  const trait = deriveCanonicalPlayerTraitIntelligence({
    projection: traitProjection(),
    traitId: "routeRunning",
    evidenceSignals: [
      signal("trait:film:1", "source:film:1", "FILM_A", { strength: 0.9, confidence: 0.85 }),
      signal("trait:scout:1", "source:scout:1", "SCOUT_B", { strength: 0.7, confidence: 0.75 }),
    ],
  });
  check("registered-position-trait-can-use-generic-controlled-derivation", trait.available === true && trait.score === 90);
  check("trait-confidence-remains-separate-from-quality", trait.confidence === 0.8 && trait.score !== trait.confidence);
  check("trait-remains-provisional-and-live-disabled", trait.status === "PROVISIONAL_UNCALIBRATED" && trait.liveConsumerAuthorized === false);
  check("trait-preserves-position-registration", trait.position === "WR" && trait.traitId === "routeRunning" && trait.registeredForPosition === true);

  const invalidTrait = deriveCanonicalPlayerTraitIntelligence({
    projection: traitProjection({ position: "QB", traitId: "routeRunning" }),
    traitId: "routeRunning",
    evidenceSignals: [],
  });
  check("trait-not-registered-for-position-fails-closed", invalidTrait.available === false && invalidTrait.blockers.includes("TRAIT_NOT_REGISTERED_FOR_POSITION"));

  const fiq = deriveCanonicalFootballIQIntelligence({
    projection: fiqProjection(),
    componentId: "decisionMaking",
    evidenceSignals: [
      signal("fiq:film:1", "source:fiqfilm:1", "FILM_A", { strength: 0.8, confidence: 0.8 }),
      signal("fiq:scout:1", "source:fiqscout:1", "SCOUT_B", { strength: 0.6, confidence: 0.7 }),
    ],
  });
  check("registered-football-iq-component-can-derive", fiq.available === true && fiq.score === 85);
  check("football-iq-is-position-aware", fiq.positionAware === true && fiq.position === "QB");
  check("football-iq-definition-is-explicit", typeof fiq.footballMeaning === "string" && fiq.footballMeaning.includes("declared position"));
  check("football-iq-registry-covers-current-profile-components", ["processingSpeed", "playRecognition", "anticipation", "decisionMaking", "situationalAwareness", "leadership", "communication", "coachability", "competitiveToughness", "discipline"].every((key) => key in FOOTBALL_IQ_COMPONENT_REGISTRY));
  check("football-iq-legacy-scores-remain-prohibited", fiq.prohibitedDirectInputs.includes("LEGACY_AUTHORED_FOOTBALL_IQ_SCORE"));

  const invalidFIQ = deriveCanonicalFootballIQIntelligence({
    projection: fiqProjection({ componentId: "overallFootballIQ" }),
    componentId: "overallFootballIQ",
    evidenceSignals: [],
  });
  check("unregistered-overall-football-iq-shortcut-is-blocked", invalidFIQ.available === false && invalidFIQ.blockers.includes("FOOTBALL_IQ_COMPONENT_NOT_REGISTERED"));

  const athleticNoBenchmark = assessCanonicalAthleticDerivationReadiness({
    projection: athleticProjection(),
    metricId: "fortyYardDash",
  });
  check("athletic-facts-do-not-directly-become-quality", athleticNoBenchmark.available === false && athleticNoBenchmark.score === null && athleticNoBenchmark.factualEvidenceMayDirectlySetQuality === false);
  check("athletic-requires-approved-position-relative-benchmark", athleticNoBenchmark.blockers.includes("APPROVED_POSITION_RELATIVE_BENCHMARK_REQUIRED"));

  const athleticApprovedContext = assessCanonicalAthleticDerivationReadiness({
    projection: athleticProjection(),
    metricId: "fortyYardDash",
    benchmarkContext: { approved: true, position: "WR", populationId: "WR_DRAFTABLE_COHORT", methodVersion: "PENDING-1.0.0" },
  });
  check("athletic-still-fails-closed-until-benchmark-method-is-implemented", athleticApprovedContext.available === false && athleticApprovedContext.status === "ATHLETIC_BENCHMARK_METHOD_NOT_IMPLEMENTED" && athleticApprovedContext.blockers.includes("POSITION_RELATIVE_ATHLETIC_SCORING_METHOD_NOT_IMPLEMENTED"));

  const sharedIds = ["shared:evidence:1", "shared:evidence:2"];
  const sharedTrait = deriveCanonicalPlayerTraitIntelligence({
    projection: traitProjection({ position: "LB", traitId: "processing", ids: sharedIds }),
    traitId: "processing",
    evidenceSignals: [
      signal(sharedIds[0], "source:film:1", "FILM_A"),
      signal(sharedIds[1], "source:scout:1", "SCOUT_B"),
    ],
  });
  const sharedFIQ = deriveCanonicalFootballIQIntelligence({
    projection: fiqProjection({ position: "LB", componentId: "processingSpeed", ids: sharedIds }),
    componentId: "processingSpeed",
    evidenceSignals: [
      signal(sharedIds[0], "source:fiqfilm:1", "FILM_A"),
      signal(sharedIds[1], "source:fiqscout:1", "SCOUT_B"),
    ],
  });
  const duplicatedSet = validateControlledDerivationSet([sharedTrait, sharedFIQ]);
  check("same-observation-cannot-silently-count-through-trait-and-fiq-aliases", duplicatedSet.valid === false && duplicatedSet.blockers.includes("EVIDENCE_REUSED_ACROSS_CONTROLLED_DERIVATIONS"));

  const independentSet = validateControlledDerivationSet([trait, fiq]);
  check("independent-domain-evidence-set-is-valid", independentSet.valid === true && independentSet.duplicateEvidence.length === 0);
  check("cross-domain-reuse-policy-defaults-to-no-double-counting", independentSet.policy.sameEvidenceMaySetMultipleCanonicalQualitySignalsByDefault === false);

  check("production-remains-out-of-scope", ![trait.domain, fiq.domain, athleticNoBenchmark.domain].includes("production"));
  check("team-fit-and-draft-value-remain-prohibited-inputs", trait.prohibitedDirectInputs.includes("TEAM_FIT_SCORE") && trait.prohibitedDirectInputs.includes("DRAFT_VALUE"));
  check("all-derived-scoring-remains-live-disabled", trait.liveConsumerAuthorized === false && fiq.liveConsumerAuthorized === false && athleticNoBenchmark.liveConsumerAuthorized === false);

  const failed = cases.filter((item) => !item.passed).length;
  return {
    suite: "Controlled Domain Derivation Expansion & INT-4B Closure Diagnostics",
    version: "FIE-CONTROLLED-DOMAIN-DERIVATION-EXPANSION-DIAGNOSTICS-1.0.0",
    status: failed === 0 ? "PASS" : "FAIL",
    total: cases.length,
    passed: cases.length - failed,
    failed,
    cases,
    coverage: {
      playerTraits: "GENERIC_POSITION_REGISTERED_CONTROLLED_DERIVATION_AVAILABLE_PROVISIONAL_UNCALIBRATED",
      footballIQ: "REGISTERED_COMPONENT_CONTROLLED_DERIVATION_AVAILABLE_PROVISIONAL_UNCALIBRATED",
      athleticism: "FACTUAL_EVIDENCE_PRESERVED_POSITION_RELATIVE_BENCHMARK_REQUIRED_NO_QUALITY_SCORE",
      production: "DEFERRED_TO_INT4C",
      crossDomainDoubleCounting: "BLOCKED_BY_DEFAULT",
      liveConsumerMigration: false,
    },
    closure: {
      int4bDecision: failed === 0 ? "INT4B_DERIVATION_FOUNDATION_COMPLETE_HANDOFF_TO_INT4C" : "INT4B_REMAINS_OPEN",
      next: "INT4C_CONTEXTUAL_PRODUCTION_INTELLIGENCE",
    },
  };
}

export default { runControlledDomainDerivationExpansionDiagnostics };
