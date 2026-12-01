import {
  createProspectComponentResult,
  createProspectPositionModelResult,
  createUnavailableProspectPositionModelResult,
  PROSPECT_CONTRIBUTOR_ROLES,
} from "../ProspectPositionModelContract.js";
import {
  readProspectIntelligenceSource,
  createProspectContributor,
} from "../shared/ProspectModelSourceAdapter.js";
import {
  aggregateProspectComponents,
  PROSPECT_MISSING_COMPONENT_STRATEGIES,
} from "../shared/ProspectModelAggregation.js";

const DOMAIN_LABELS = Object.freeze({
  production: "Production",
  athleticism: "Athleticism",
  footballIQ: "Football IQ",
  playerTraits: "Player Traits",
});

function confidenceFor(components, aggregation) {
  const included = aggregation?.aggregation?.includedComponents || [];
  const applied = aggregation?.aggregation?.appliedWeights || {};
  if (!included.length) return 0;
  return Math.max(0, Math.min(1, included.reduce((sum, key) => {
    return sum + (components[key]?.confidence || 0) * (applied[key] || 0);
  }, 0)));
}

function componentFromSource({ key, source, weight, required = false, critical = false }) {
  const adapted = readProspectIntelligenceSource(source, { expectedDomain: key });
  const contributor = createProspectContributor({
    contributorId: key,
    domain: key,
    role: PROSPECT_CONTRIBUTOR_ROLES.DIRECT,
    source,
    evidenceRefs: adapted.evidence.map((_, index) => `${key}.evidence.${index}`),
    contributedToScore: adapted.usability.usableForScore,
    contributedToOverallGrade: adapted.usability.usableForScore,
    componentKeys: [key],
    notes: [`${DOMAIN_LABELS[key] || key} domain contribution.`],
  });

  return createProspectComponentResult({
    key,
    score: adapted.usability.usableForScore ? adapted.score : null,
    confidence: adapted.usability.usableForScore ? adapted.confidence : 0,
    evidenceLevel: adapted.evidenceLevel,
    available: adapted.usability.usableForScore,
    dataState: adapted.dataState,
    weight,
    required,
    critical,
    provenance: { contributors: [contributor] },
    evidence: adapted.evidence,
    missingEvidence: adapted.usability.usableForScore
      ? []
      : adapted.missingEvidence.length
        ? adapted.missingEvidence
        : [`${key}:SCALAR_INTELLIGENCE_SCORE_REQUIRED`],
    diagnostics: {
      sourceUsability: adapted.usability.reason,
      sourceValidation: adapted.validation,
    },
  });
}

function modelProvenance(components, aggregation) {
  const included = new Set(aggregation?.aggregation?.includedComponents || []);
  const contributors = [];
  Object.entries(components).forEach(([key, component]) => {
    (component?.provenance?.contributors || []).forEach((contributor) => {
      contributors.push({
        ...contributor,
        contributedToOverallGrade: included.has(key) && contributor.contributedToScore,
      });
    });
  });
  return { contributors };
}

function modelExplanation({ position, components, aggregation }) {
  const included = aggregation?.aggregation?.includedComponents || [];
  const excluded = aggregation?.aggregation?.excludedComponents || [];
  return {
    summary: `${position} foundation grade uses governed FIE domain intelligence with position-specific weights.`,
    positives: included.map((key) => `${DOMAIN_LABELS[key] || key} contributed to the grade.`),
    concerns: excluded.map((entry) => `${DOMAIN_LABELS[entry.key] || entry.key} was excluded: ${entry.reason}.`),
    notes: [
      "Coverage-first model: domain evidence is reused without inventing missing prospect evidence.",
      "This foundation is intentionally narrower than the future full trait-level position model.",
    ],
  };
}

export function createDomainWeightedProspectModelDescriptor({
  position,
  modelName,
  modelVersion,
  weightVersion,
  weights,
  requiredComponents = [],
  criticalComponents = [],
}) {
  const frozenWeights = Object.freeze({ ...weights });

  function evaluate({ playerId, intelligence = {}, options = {} } = {}) {
    const normalizedPlayerId = typeof playerId === "string" && playerId.trim() ? playerId.trim() : null;
    if (!normalizedPlayerId) {
      return createUnavailableProspectPositionModelResult({
        model: modelName,
        playerId: null,
        position,
        missingEvidence: ["canonicalPlayerId"],
        validationErrors: [{ code: "MISSING_PLAYER_ID", path: "playerId", message: "A canonical player ID is required." }],
        modelVersion,
        weightVersion,
      });
    }

    const components = Object.fromEntries(Object.entries(frozenWeights).map(([key, weight]) => [
      key,
      componentFromSource({
        key,
        source: intelligence?.[key],
        weight,
        required: requiredComponents.includes(key),
        critical: criticalComponents.includes(key),
      }),
    ]));

    const aggregation = aggregateProspectComponents({
      components,
      weights: frozenWeights,
      requiredComponents,
      criticalComponents,
      missingComponentStrategy: PROSPECT_MISSING_COMPONENT_STRATEGIES.EXCLUDE_AND_RENORMALIZE,
    });

    if (!aggregation.available || typeof aggregation.overallGrade !== "number") {
      return createUnavailableProspectPositionModelResult({
        model: modelName,
        playerId: normalizedPlayerId,
        position,
        missingEvidence: aggregation.missingEvidence,
        validationErrors: aggregation.validation?.errors || [],
        validationWarnings: aggregation.validation?.warnings || [],
        modelVersion,
        weightVersion,
        diagnostics: options.includeDiagnostics === true ? { components, aggregation } : null,
      });
    }

    return createProspectPositionModelResult({
      model: modelName,
      playerId: normalizedPlayerId,
      position,
      available: true,
      overallGrade: aggregation.overallGrade,
      confidence: confidenceFor(components, aggregation),
      components,
      conclusions: {
        readiness: aggregation.missingEvidence.length ? "FOUNDATION_PARTIAL" : "FOUNDATION_AVAILABLE",
        calibrationStatus: "PROVISIONAL_UNCALIBRATED",
      },
      explanation: modelExplanation({ position, components, aggregation }),
      missingEvidence: aggregation.missingEvidence,
      provenance: modelProvenance(components, aggregation),
      aggregation: aggregation.aggregation,
      versions: { model: modelVersion, weights: weightVersion, data: null },
      diagnostics: options.includeDiagnostics === true ? { provisional: true, components, aggregation } : null,
    });
  }

  return Object.freeze({ position, modelName, modelVersion, weightVersion, weights: frozenWeights, requiredComponents: Object.freeze([...requiredComponents]), criticalComponents: Object.freeze([...criticalComponents]), evaluate });
}

export default { createDomainWeightedProspectModelDescriptor };
