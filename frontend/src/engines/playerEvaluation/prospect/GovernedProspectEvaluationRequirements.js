import { getPositionProductionSpecification } from "../../production/contextual/PositionProductionSpecificationRegistry.js";

export const GOVERNED_PROSPECT_EVALUATION_REQUIREMENTS_VERSION =
  "P27-POSITION-COMPONENT-REQUIREMENTS-1.3.0";

function freezeList(values = []) {
  return Object.freeze([...new Set(values.filter(Boolean))]);
}

function requirement({ code, category, domain, priority, description, evidencePaths = [] }) {
  return Object.freeze({
    code,
    category,
    domain,
    priority,
    description,
    evidencePaths: freezeList(evidencePaths),
  });
}

function qbRequirements(spec) {
  return Object.freeze({
    position: "QB",
    modelMinimum: freezeList(["accuracy", "processing", "decisionMaking"]),
    requirements: Object.freeze([
      requirement({
        code: "QB_GOVERNED_DIRECT_OBSERVATION_REQUIRED",
        category: "DIRECT_OBSERVATION",
        domain: "playerTraits/footballIQ",
        priority: "BLOCKING",
        description: "Governed direct-observation evidence is required for the QB model's critical Accuracy, Processing, and Decision Making components. Production efficiency may support confidence/context but may not substitute for these components.",
        evidencePaths: ["Accuracy", "Processing", "mentalProcessing.processingSpeed", "mentalProcessing.playRecognition", "mentalProcessing.decisionMaking", "mentalProcessing.anticipation", "mentalProcessing.situationalAwareness"],
      }),
      requirement({
        code: "QB_POSITION_RELATIVE_PRODUCTION_BENCHMARK_RECOMMENDED",
        category: "CALIBRATION",
        domain: "production",
        priority: "ENRICHMENT",
        description: "A governed position-relative QB production benchmark may contextualize factual efficiency metrics, but it cannot authorize or replace critical QB trait/Football IQ grades.",
        evidencePaths: spec?.derivedMetrics || [],
      }),
      requirement({
        code: "QB_ATHLETIC_TESTING_OPTIONAL_FOR_MOBILITY",
        category: "ATHLETIC_TESTING",
        domain: "athleticism",
        priority: "ENRICHMENT",
        description: "Governed athletic testing can strengthen the optional Mobility component when available.",
      }),
    ]),
  });
}

function otRequirements(spec) {
  return Object.freeze({
    position: "OT",
    modelMinimum: freezeList(["playerTraits"]),
    requirements: Object.freeze([
      requirement({
        code: "OT_GOVERNED_PLAYER_TRAIT_OBSERVATION_REQUIRED",
        category: "DIRECT_OBSERVATION",
        domain: "playerTraits",
        priority: "BLOCKING",
        description: "The OT foundation model requires governed Player Traits evidence. Participation totals and measurements do not establish pass protection, anchor, footwork, hand usage, recovery, or technique quality.",
      }),
      requirement({
        code: "OT_ADVANCED_PRODUCTION_EVIDENCE_REQUIRED",
        category: "ADVANCED_PRODUCTION",
        domain: "production",
        priority: "ENRICHMENT",
        description: "Position-applicable OT production context requires advanced offensive-line evidence rather than conventional box-score totals.",
        evidencePaths: spec?.factualInputs || [],
      }),
      requirement({
        code: "OT_ATHLETIC_BENCHMARK_REQUIRED_FOR_ATHLETIC_QUALITY",
        category: "ATHLETIC_TESTING",
        domain: "athleticism",
        priority: "ENRICHMENT",
        description: "Measurements alone may be carried as facts; an approved position-relative testing benchmark is required before athletic quality may be scored.",
      }),
      requirement({
        code: "OT_FOOTBALL_IQ_DIRECT_OBSERVATION_REQUIRED",
        category: "DIRECT_OBSERVATION",
        domain: "footballIQ",
        priority: "ENRICHMENT",
        description: "Governed direct-observation evidence is required before Football IQ quality may contribute.",
      }),
    ]),
  });
}

function edgeRequirements(spec) {
  return Object.freeze({
    position: "EDGE",
    modelMinimum: freezeList(["production"]),
    requirements: Object.freeze([
      requirement({
        code: "EDGE_PROVISIONAL_PRODUCTION_METHOD_AVAILABLE",
        category: "METHODOLOGY",
        domain: "production",
        priority: "ENRICHMENT",
        description: "A governed provisional EDGE production scalar method is available using equal-weight empirical percentiles for sacks/game and tackles-for-loss/game against a fixed 2025 FBS explicit edge-aligned reference cohort. It remains uncalibrated to NFL outcomes.",
        evidencePaths: ["disruption.sacksPerGame", "disruption.tacklesForLossPerGame"],
      }),
      requirement({
        code: "EDGE_PROVISIONAL_POSITION_RELATIVE_BENCHMARK_AVAILABLE",
        category: "CALIBRATION",
        domain: "production",
        priority: "ENRICHMENT",
        description: "The 2025 FBS explicit edge-aligned bounded disruption cohort supplies provisional position-relative context. It is not the complete FBS EDGE population and does not replace future pressure/snap-level calibration.",
        evidencePaths: ["disruption.sacksPerGame", "disruption.tacklesForLossPerGame"],
      }),
      requirement({
        code: "EDGE_ADVANCED_DISRUPTION_EVIDENCE_RECOMMENDED",
        category: "ADVANCED_PRODUCTION",
        domain: "production",
        priority: "ENRICHMENT",
        description: "Sack totals alone may not determine pass-rush production quality. Pressures, tackles for loss, snap context, and other position-applicable evidence should be acquired where governed sources allow.",
        evidencePaths: spec?.factualInputs || [],
      }),
      requirement({
        code: "EDGE_PLAYER_TRAIT_OBSERVATION_REQUIRED",
        category: "DIRECT_OBSERVATION",
        domain: "playerTraits",
        priority: "ENRICHMENT",
        description: "Governed direct observation is required for pass-rush plan, bend, get-off, hand use, power, counters, run defense, and related player traits.",
      }),
      requirement({
        code: "EDGE_ATHLETIC_BENCHMARK_REQUIRED_FOR_ATHLETIC_QUALITY",
        category: "ATHLETIC_TESTING",
        domain: "athleticism",
        priority: "ENRICHMENT",
        description: "Measurements/testing facts may be retained without becoming athletic quality until an approved position-relative benchmark exists.",
      }),
    ]),
  });
}


function wrRequirements(spec) {
  return Object.freeze({
    position: "WR",
    modelMinimum: freezeList(["production"]),
    requirements: Object.freeze([
      requirement({
        code: "WR_GOVERNED_PRODUCTION_MODEL_MINIMUM_REQUIRED",
        category: "PRODUCTION",
        domain: "production",
        priority: "BLOCKING",
        description: "The canonical WR prospect model defines production as its required and critical component. Governed WR production evidence is therefore the minimum evidence domain for decision eligibility; this does not calibrate the model to NFL outcomes or authorize recommendation/selection.",
        evidencePaths: spec?.factualInputs || [],
      }),
      requirement({
        code: "WR_GOVERNED_PLAYER_TRAIT_OBSERVATION_RECOMMENDED",
        category: "DIRECT_OBSERVATION",
        domain: "playerTraits",
        priority: "ENRICHMENT",
        description: "Governed WR direct observation should enrich route running, release, hands, separation, contested-catch, YAC, blocking, and related receiver traits. Scheme-role evidence is not silently converted into a numeric trait grade.",
      }),
      requirement({
        code: "WR_ATHLETIC_BENCHMARK_REQUIRED_FOR_ATHLETIC_QUALITY",
        category: "ATHLETIC_TESTING",
        domain: "athleticism",
        priority: "ENRICHMENT",
        description: "Measurements/testing facts may be retained without becoming athletic quality until an approved position-relative benchmark exists.",
      }),
      requirement({
        code: "WR_FOOTBALL_IQ_DIRECT_OBSERVATION_RECOMMENDED",
        category: "DIRECT_OBSERVATION",
        domain: "footballIQ",
        priority: "ENRICHMENT",
        description: "Governed direct-observation evidence is required before WR Football IQ quality may contribute.",
      }),
    ]),
  });
}

function rbRequirements(spec) {
  return Object.freeze({
    position: "RB",
    modelMinimum: freezeList(["production"]),
    requirements: Object.freeze([
      requirement({
        code: "RB_GOVERNED_PRODUCTION_MODEL_MINIMUM_REQUIRED",
        category: "PRODUCTION", domain: "production", priority: "BLOCKING",
        description: "The canonical RB prospect model requires governed production. Scouting observations may enrich traits but may not substitute for factual rushing/receiving production.",
        evidencePaths: spec?.factualInputs || [],
      }),
      requirement({
        code: "RB_PLAYER_TRAIT_OBSERVATION_RECOMMENDED",
        category: "DIRECT_OBSERVATION", domain: "playerTraits", priority: "ENRICHMENT",
        description: "Governed direct observation may enrich registered RB traits without replacing the production minimum.",
      }),
    ]),
  });
}

function cbRequirements(spec) {
  return Object.freeze({
    position: "CB",
    modelMinimum: freezeList(["playerTraits"]),
    requirements: Object.freeze([
      requirement({
        code: "CB_GOVERNED_PLAYER_TRAIT_OBSERVATION_REQUIRED",
        category: "DIRECT_OBSERVATION", domain: "playerTraits", priority: "BLOCKING",
        description: "The canonical CB prospect model requires governed Player Traits evidence. Coverage observation is retained at trait level and is not silently converted into a live scalar.",
      }),
      requirement({
        code: "CB_CONTEXTUAL_PRODUCTION_RECOMMENDED",
        category: "PRODUCTION", domain: "production", priority: "ENRICHMENT",
        description: "Coverage/tackling production requires governed factual inputs and position-relative context before quality scoring.",
        evidencePaths: spec?.factualInputs || [],
      }),
    ]),
  });
}

function dlRequirements(spec) {
  return Object.freeze({
    position: "DL",
    modelMinimum: freezeList(["playerTraits"]),
    requirements: Object.freeze([
      requirement({
        code: "DL_GOVERNED_PLAYER_TRAIT_OBSERVATION_REQUIRED",
        category: "DIRECT_OBSERVATION", domain: "playerTraits", priority: "BLOCKING",
        description: "The canonical DL prospect model requires governed Player Traits evidence. Run-defense observation is retained at trait level and is not silently converted into a live scalar.",
      }),
      requirement({
        code: "DL_CONTEXTUAL_PRODUCTION_RECOMMENDED",
        category: "PRODUCTION", domain: "production", priority: "ENRICHMENT",
        description: "Interior disruption production requires governed factual inputs and position-relative context before quality scoring.",
        evidencePaths: spec?.factualInputs || [],
      }),
    ]),
  });
}

function generic(position, spec) {
  return Object.freeze({
    position: position || null,
    modelMinimum: Object.freeze([]),
    requirements: Object.freeze([]),
    productionSpecification: spec || null,
  });
}

export function resolveGovernedProspectEvaluationRequirements({ position } = {}) {
  const normalized = typeof position === "string" ? position.trim().toUpperCase() : null;
  const spec = getPositionProductionSpecification(normalized);
  let resolved;
  if (normalized === "QB") resolved = qbRequirements(spec);
  else if (normalized === "RB") resolved = rbRequirements(spec);
  else if (normalized === "OT") resolved = otRequirements(spec);
  else if (normalized === "DL") resolved = dlRequirements(spec);
  else if (normalized === "EDGE") resolved = edgeRequirements(spec);
  else if (normalized === "CB") resolved = cbRequirements(spec);
  else if (normalized === "WR") resolved = wrRequirements(spec);
  else resolved = generic(normalized, spec);

  const blocking = resolved.requirements.filter((item) => item.priority === "BLOCKING");
  return Object.freeze({
    contract: "GovernedProspectEvaluationRequirements",
    version: GOVERNED_PROSPECT_EVALUATION_REQUIREMENTS_VERSION,
    position: resolved.position,
    modelMinimum: resolved.modelMinimum,
    requirements: resolved.requirements,
    blockingRequirementCodes: freezeList(blocking.map((item) => item.code)),
    scoringAuthorized: blocking.length === 0,
    productionSpecification: spec
      ? Object.freeze({
          methodology: spec.methodology,
          methodologyVersion: spec.methodologyVersion,
          factualInputs: spec.factualInputs,
          derivedMetrics: spec.derivedMetrics,
          qualityPolicy: spec.qualityPolicy,
        })
      : null,
    policy: Object.freeze({
      factualMetricsAreNotGrades: true,
      rawTotalsMayDirectlySetQuality: false,
      derivedRatesMayDirectlySetQuality: false,
      directObservationMayNotBeFabricated: true,
      positionRelativeContextRequiredWhereApplicable: true,
    }),
  });
}

export default Object.freeze({ resolveGovernedProspectEvaluationRequirements });
