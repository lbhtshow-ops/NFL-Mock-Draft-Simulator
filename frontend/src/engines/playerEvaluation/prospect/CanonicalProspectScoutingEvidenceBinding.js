export const CANONICAL_PROSPECT_SCOUTING_EVIDENCE_BINDING_VERSION =
  "FIE-P27-SCOUTING-EVIDENCE-BINDING-1.0.0";

const POSITION_COMPONENTS = Object.freeze({
  WR: Object.freeze({
    production: ["production", "receptions", "receiving yards", "touchdowns"],
    playerTraits: ["separation", "hands", "catch radius", "body control", "contested", "press coverage", "route"],
    athleticism: ["accelerates", "decelerates", "speed", "burst"],
    footballIQ: ["coverage recognition", "recognition", "processing"],
  }),
  OT: Object.freeze({
    production: ["starts", "snaps", "sack", "pressures"],
    playerTraits: ["grip strength", "recovery", "pass protection", "anchor", "long-arm", "body control", "timing"],
    athleticism: ["lateral range", "range", "movement"],
    footballIQ: ["recognition", "timing"],
  }),
  EDGE: Object.freeze({
    production: ["sacks", "pressures", "tackles for loss"],
    playerTraits: ["pass-rush", "cross", "size disadvantage", "physical tackles", "hand usage"],
    athleticism: ["burst", "quickness", "speed", "power clean"],
    footballIQ: ["recognition", "counter", "plan"],
  }),
});

const clean = value => typeof value === "string" && value.trim() ? value.trim() : null;
const freeze = value => Object.freeze(value);

function observationTexts(record) {
  const context = record?.repositoryContext || {};
  const entries = [
    ...(Array.isArray(context.strengths) ? context.strengths : []),
    ...(Array.isArray(context.development) ? context.development : []),
    ...(Array.isArray(context.productionFacts) ? context.productionFacts : []),
    ...(Array.isArray(context.athleticFacts) ? context.athleticFacts : []),
  ];
  return entries.map(clean).filter(Boolean);
}

function matchingComponents(position, observation) {
  const normalized = observation.toLowerCase();
  const contract = POSITION_COMPONENTS[position] || {};
  return Object.entries(contract)
    .filter(([, terms]) => terms.some(term => normalized.includes(term)))
    .map(([component]) => component);
}

function independentGroup(record) {
  return clean(record?.publisherGroup) || clean(record?.publisherId) || clean(record?.sourceId);
}

export function bindCanonicalProspectScoutingEvidence({
  playerRef = null,
  position = null,
  evidenceRecords = [],
} = {}) {
  const normalizedPosition = clean(position)?.toUpperCase() || null;
  const records = (Array.isArray(evidenceRecords) ? evidenceRecords : [])
    .filter(record => !playerRef || record?.repositoryContext?.playerRef === playerRef);
  const bindings = [];

  for (const record of records) {
    const category = clean(record?.repositoryContext?.category);
    for (const observation of observationTexts(record)) {
      const components = matchingComponents(normalizedPosition, observation);
      for (const component of components) {
        bindings.push(freeze({
          playerRef,
          position: normalizedPosition,
          component,
          observation,
          observationClass: category === "OFFICIAL_PROFILE"
            ? (component === "production" ? "STATISTICAL_OR_OFFICIAL_FACT" : "OFFICIAL_MEASUREMENT_OR_FACT")
            : "INDIVIDUAL_ANALYST_OBSERVATION",
          stance: record?.stance || null,
          sourceReference: record?.sourceReference || null,
          evidenceRef: record?.recordId || null,
          analyst: clean(record?.repositoryContext?.analyst),
          independentGroup: independentGroup(record),
          modelInputState: "CONTEXT_BOUND_NOT_NUMERIC",
          numericScoreDerived: false,
        }));
      }
    }
  }

  const componentEvidence = {};
  for (const component of Object.keys(POSITION_COMPONENTS[normalizedPosition] || {})) {
    const rows = bindings.filter(binding => binding.component === component);
    const supports = rows.filter(row => row.stance === "SUPPORTS");
    const contradicts = rows.filter(row => row.stance === "CONTRADICTS");
    const independentSupportGroups = new Set(supports.map(row => row.independentGroup).filter(Boolean));
    componentEvidence[component] = freeze({
      component,
      observations: freeze(rows),
      supportCount: supports.length,
      contradictionCount: contradicts.length,
      independentSourceCount: independentSupportGroups.size,
      corroborationState: contradicts.length
        ? "CONTRADICTORY_OBSERVATIONS_PRESENT"
        : independentSupportGroups.size >= 2
          ? "INDEPENDENTLY_CORROBORATED"
          : supports.length
            ? "SINGLE_SOURCE_OBSERVATION"
            : "NO_BOUND_OBSERVATION",
      scoringState: "NO_AUTHORIZED_SCALAR_INPUT",
    });
  }

  return freeze({
    contract: "CanonicalProspectScoutingEvidenceBindingResult",
    contractVersion: CANONICAL_PROSPECT_SCOUTING_EVIDENCE_BINDING_VERSION,
    playerRef,
    position: normalizedPosition,
    bindings: freeze(bindings),
    componentEvidence: freeze(componentEvidence),
    summary: freeze({
      evidenceRecordCount: records.length,
      bindingCount: bindings.length,
      independentlyCorroboratedComponentCount: Object.values(componentEvidence)
        .filter(value => value.corroborationState === "INDEPENDENTLY_CORROBORATED").length,
      numericTraitScoresCreated: 0,
    }),
    governance: freeze({
      qualitativeObservationConvertedToNumericScore: false,
      existingPositionComponentContractsReused: true,
      evidenceMayInformReviewAndCalibration: true,
      gradeMutationAuthorized: false,
    }),
  });
}

export default Object.freeze({ bindCanonicalProspectScoutingEvidence });
