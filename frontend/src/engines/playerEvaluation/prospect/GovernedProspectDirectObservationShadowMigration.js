import { resolveGovernedProspectDirectObservationIntelligence } from "./GovernedProspectDirectObservationIntelligence.js";

export const GOVERNED_PROSPECT_DIRECT_OBSERVATION_SHADOW_MIGRATION_VERSION =
  "P27-EVIDENCE-TO-COMPONENT-SHADOW-MIGRATION-1.2.0";

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function strings(values) {
  return Object.freeze([
    ...new Set(
      (Array.isArray(values) ? values : [])
        .filter((value) => typeof value === "string" && value.trim())
        .map((value) => value.trim())
    ),
  ]);
}

function traitSnapshot(result) {
  if (!result || typeof result !== "object") return null;
  return Object.freeze({
    available: result.available === true,
    score: finite(result.score) ? result.score : null,
    confidence: finite(result.confidence) ? result.confidence : null,
    status: result.status || result.modelStatus || null,
    blockers: Object.freeze(Array.isArray(result.blockers) ? [...result.blockers] : []),
    evidenceRefs: strings(result.evidenceRefs),
    sourceRefs: strings(result.sourceRefs || result.sources),
    independentEvidenceGroups:
      Number.isInteger(result.independentEvidenceGroups) ? result.independentEvidenceGroups :
      Number.isInteger(result.independentGroupCount) ? result.independentGroupCount : null,
    directionalSpread: finite(result.directionalSpread) ? result.directionalSpread : null,
    liveConsumerAuthorized: result.liveConsumerAuthorized === true,
  });
}

function collectRefs(traits, field) {
  return strings(Object.values(traits).flatMap((entry) => Array.isArray(entry?.[field]) ? entry[field] : []));
}

function confidenceFloor(traits) {
  const values = Object.values(traits)
    .map((entry) => entry?.confidence)
    .filter(finite);
  return values.length ? Math.min(...values) : null;
}

function allAvailable(traits, keys) {
  return keys.every((key) => traits?.[key]?.available === true && finite(traits?.[key]?.score));
}

function shadowDomain({ domain, subjectRef, position, traits, requiredTraits = [], rationale = [] }) {
  const sourceRefs = collectRefs(traits, "sourceRefs");
  const evidenceRefs = collectRefs(traits, "evidenceRefs");
  const requiredCoverageComplete = allAvailable(traits, requiredTraits);

  return Object.freeze({
    contract: "GovernedProspectShadowCanonicalDomainResult",
    version: GOVERNED_PROSPECT_DIRECT_OBSERVATION_SHADOW_MIGRATION_VERSION,
    domain,
    subjectRef,
    position,
    available: Object.values(traits).some((entry) => entry?.available === true),
    score: null,
    confidence: confidenceFloor(traits),
    value: Object.freeze({
      vector: Object.freeze({ ...traits }),
      requiredTraits: Object.freeze([...requiredTraits]),
      requiredCoverageComplete,
    }),
    sourceRefs,
    evidenceRefs,
    sources: sourceRefs,
    missingEvidence: Object.freeze(
      requiredTraits.filter((key) => !(traits?.[key]?.available === true && finite(traits?.[key]?.score)))
    ),
    canonicalDerivation: true,
    methodId: `G2B_3H_${position}_${domain}_SHADOW_MIGRATION`,
    liveConsumerAuthorized: false,
    status: "SHADOW_MIGRATION_ONLY",
    rationale: Object.freeze([
      ...rationale,
      "The canonical domain result remains shadow-only and may not mutate a Player Evaluation grade.",
      "No scalar domain score is fabricated from the trait vector.",
    ]),
    governance: Object.freeze({
      canonicalDerivation: true,
      provenanceComplete: sourceRefs.length > 0,
      evidenceReferencesComplete: evidenceRefs.length > 0,
      gradeMutationAuthorized: false,
      scalarAggregationAuthorized: false,
      liveConsumerAuthorized: false,
      calibrationStatus: "PROVISIONAL_UNCALIBRATED",
      secondaryScoutingRequiresFutureFilmVerification: true,
    }),
  });
}

export function resolveGovernedProspectDirectObservationShadowMigration({ subjectRef } = {}) {
  const observation = resolveGovernedProspectDirectObservationIntelligence({ subjectRef });
  if (!observation?.available) {
    return Object.freeze({
      version: GOVERNED_PROSPECT_DIRECT_OBSERVATION_SHADOW_MIGRATION_VERSION,
      subjectRef: subjectRef || null,
      available: false,
      status: "NO_DIRECT_OBSERVATION_SHADOW_MIGRATION",
      canonicalResults: Object.freeze({}),
      gradeMutationAuthorized: false,
    });
  }

  const traits = Object.freeze(
    Object.fromEntries(
      Object.entries(observation.traits || {}).map(([key, result]) => [key, traitSnapshot(result)])
    )
  );

  if (observation.position === "QB") {
    const playerTraitKeys = ["accuracy", "decisionMaking", "armStrength"];
    const footballIqKeys = ["processing"];
    const playerTraitVector = Object.freeze(
      Object.fromEntries(playerTraitKeys.map((key) => [key, traits[key]]).filter(([, value]) => value))
    );
    const footballIqVector = Object.freeze(
      Object.fromEntries(footballIqKeys.map((key) => [key, traits[key]]).filter(([, value]) => value))
    );
    return Object.freeze({
      version: GOVERNED_PROSPECT_DIRECT_OBSERVATION_SHADOW_MIGRATION_VERSION,
      subjectRef,
      position: "QB",
      available: true,
      status: "QB_DIRECT_OBSERVATION_SHADOW_MIGRATION_READY",
      canonicalResults: Object.freeze({
        playerTraits: shadowDomain({
          domain: "playerTraits",
          subjectRef,
          position: "QB",
          traits: playerTraitVector,
          requiredTraits: ["accuracy", "decisionMaking"],
          rationale: ["QB player-trait vector preserves governed direct observation for Accuracy, Decision Making, and Arm Strength."],
        }),
        footballIQ: shadowDomain({
          domain: "footballIQ",
          subjectRef,
          position: "QB",
          traits: footballIqVector,
          requiredTraits: ["processing"],
          rationale: ["QB Processing is staged in the Football IQ shadow domain rather than relabeled as a live score."],
        }),
      }),
      gradeMutationAuthorized: false,
      liveMigrationAuthorized: false,
    });
  }

  if (observation.position === "OT") {
    return Object.freeze({
      version: GOVERNED_PROSPECT_DIRECT_OBSERVATION_SHADOW_MIGRATION_VERSION,
      subjectRef,
      position: "OT",
      available: true,
      status: "OT_DIRECT_OBSERVATION_SHADOW_MIGRATION_READY",
      canonicalResults: Object.freeze({
        playerTraits: shadowDomain({
          domain: "playerTraits",
          subjectRef,
          position: "OT",
          traits,
          requiredTraits: ["passProtection", "anchor", "footwork", "handUsage"],
          rationale: [
            "OT trait vector preserves Pass Protection, Anchor, Footwork, and Hand Usage independently.",
            "Anchor and Hand Usage disagreement remains visible and is not averaged into false certainty.",
          ],
        }),
      }),
      gradeMutationAuthorized: false,
      liveMigrationAuthorized: false,
    });
  }

  if (["CB","DL","EDGE","RB","WR"].includes(observation.position)) {
    const requiredTraitsByPosition = Object.freeze({
      CB:["coverage"], DL:["runDefense"], EDGE:["explosiveness"], RB:["contactBalance"], WR:["routeRunning"],
    });
    const requiredTraits = requiredTraitsByPosition[observation.position];
    return Object.freeze({
      version: GOVERNED_PROSPECT_DIRECT_OBSERVATION_SHADOW_MIGRATION_VERSION,
      subjectRef,
      position: observation.position,
      available: true,
      status: `${observation.position}_DIRECT_OBSERVATION_SHADOW_MIGRATION_READY`,
      canonicalResults: Object.freeze({
        playerTraits: shadowDomain({
          domain: "playerTraits",
          subjectRef,
          position: observation.position,
          traits,
          requiredTraits,
          rationale: [
            "P27 scale-up binds only explicitly reviewed observation families to already-registered position traits.",
            "This shadow result preserves trait-level evidence without authorizing Player Evaluation grade mutation."
          ],
        }),
      }),
      gradeMutationAuthorized: false,
      liveMigrationAuthorized: false,
    });
  }

  return Object.freeze({
    version: GOVERNED_PROSPECT_DIRECT_OBSERVATION_SHADOW_MIGRATION_VERSION,
    subjectRef,
    position: observation.position || null,
    available: false,
    status: "POSITION_NOT_SUPPORTED_FOR_G2B_3H_SHADOW_MIGRATION",
    canonicalResults: Object.freeze({}),
    gradeMutationAuthorized: false,
  });
}

export default Object.freeze({ resolveGovernedProspectDirectObservationShadowMigration });
