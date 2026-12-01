export const CANONICAL_CONTROLLED_DOMAIN_DERIVATION_VERSION =
  "FIE-CANONICAL-CONTROLLED-DOMAIN-DERIVATION-1.0.0";

const POLARITY = Object.freeze({ POSITIVE: 1, NEUTRAL: 0, NEGATIVE: -1 });
const DIRECT_ROLES = new Set(["DIRECT"]);

function isObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizedToken(value) {
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;
}

function toFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function inspectSignal(signal, projection) {
  const blockers = [];
  if (!isObject(signal)) {
    return { eligible: false, evidenceId: null, blockers: ["INVALID_EVIDENCE_SIGNAL"] };
  }

  const evidenceId = typeof signal.evidenceId === "string" && signal.evidenceId.trim()
    ? signal.evidenceId.trim()
    : null;
  const sourceRef = typeof signal.sourceRef === "string" && signal.sourceRef.trim()
    ? signal.sourceRef.trim()
    : null;
  const role = normalizedToken(signal.role);
  const polarity = normalizedToken(signal.polarity);
  const strength = toFiniteNumber(signal.strength);
  const evidenceConfidence = toFiniteNumber(signal.confidence);
  const independenceGroup = typeof signal.independenceGroup === "string" && signal.independenceGroup.trim()
    ? signal.independenceGroup.trim()
    : null;
  const reviewedSignal = signal.reviewedSignal === true;

  if (!evidenceId || !projection.evidenceRefs.includes(evidenceId)) blockers.push("SIGNAL_EVIDENCE_NOT_PROJECTED");
  if (!sourceRef || !projection.sourceRefs.includes(sourceRef)) blockers.push("SIGNAL_SOURCE_NOT_PROJECTED");
  if (!DIRECT_ROLES.has(role)) blockers.push("SIGNAL_NOT_AUTHORIZED_FOR_DIRECT_DERIVATION");
  if (!(polarity in POLARITY)) blockers.push("SIGNAL_POLARITY_REQUIRED");
  if (strength === null || strength < 0 || strength > 1) blockers.push("SIGNAL_STRENGTH_OUT_OF_RANGE");
  if (evidenceConfidence === null || evidenceConfidence < 0 || evidenceConfidence > 1) blockers.push("SIGNAL_CONFIDENCE_OUT_OF_RANGE");
  if (!independenceGroup) blockers.push("INDEPENDENCE_GROUP_REQUIRED");
  if (!reviewedSignal) blockers.push("REVIEWED_SIGNAL_REQUIRED");

  const normalizedScore = blockers.length === 0
    ? 50 + (POLARITY[polarity] * strength * 50)
    : null;

  return Object.freeze({
    eligible: blockers.length === 0,
    evidenceId,
    sourceRef,
    role,
    polarity,
    strength,
    confidence: evidenceConfidence,
    independenceGroup,
    normalizedScore,
    blockers: Object.freeze(blockers),
  });
}

function aggregateIndependenceGroup(group, items) {
  const totalWeight = items.reduce((sum, item) => sum + item.confidence, 0);
  const score = totalWeight > 0
    ? items.reduce((sum, item) => sum + (item.normalizedScore * item.confidence), 0) / totalWeight
    : items.reduce((sum, item) => sum + item.normalizedScore, 0) / items.length;
  const confidence = items.reduce((sum, item) => sum + item.confidence, 0) / items.length;
  return Object.freeze({
    independenceGroup: group,
    evidenceCount: items.length,
    score: Math.round(score),
    confidence: Number(confidence.toFixed(3)),
    evidenceRefs: Object.freeze(items.map((item) => item.evidenceId)),
    sourceRefs: Object.freeze([...new Set(items.map((item) => item.sourceRef))]),
  });
}

export function deriveControlledCanonicalDomainSignal({
  projection,
  evidenceSignals = [],
  methodId,
  methodVersion,
  confidenceMethod,
  minimumEvidenceCount = 2,
  minimumIndependentGroups = 2,
} = {}) {
  if (!isObject(projection)) throw new TypeError("Canonical evidence projection is required.");
  if (projection.readiness?.canonicalDerivationAuthorized !== true) {
    return Object.freeze({
      version: CANONICAL_CONTROLLED_DOMAIN_DERIVATION_VERSION,
      available: false,
      score: null,
      confidence: null,
      confidenceKnown: false,
      status: "DERIVATION_NOT_AUTHORIZED",
      blockers: Object.freeze([...(projection.readiness?.blockers || ["PROJECTION_NOT_DERIVATION_READY"])]),
      methodId: methodId || null,
      methodVersion: methodVersion || null,
      confidenceMethod: confidenceMethod || null,
      liveConsumerAuthorized: false,
    });
  }

  const inspected = (Array.isArray(evidenceSignals) ? evidenceSignals : [])
    .map((signal) => inspectSignal(signal, projection));
  const eligible = inspected.filter((item) => item.eligible);
  const rejected = inspected.filter((item) => !item.eligible);
  const groups = new Map();
  eligible.forEach((item) => {
    if (!groups.has(item.independenceGroup)) groups.set(item.independenceGroup, []);
    groups.get(item.independenceGroup).push(item);
  });
  const groupResults = [...groups.entries()].map(([group, items]) => aggregateIndependenceGroup(group, items));

  const blockers = [];
  if (!methodId || !methodVersion) blockers.push("CONTROLLED_DERIVATION_METHOD_REQUIRED");
  if (!confidenceMethod) blockers.push("CONTROLLED_CONFIDENCE_METHOD_REQUIRED");
  if (eligible.length < minimumEvidenceCount) blockers.push("MINIMUM_DIRECT_EVIDENCE_NOT_MET");
  if (groupResults.length < minimumIndependentGroups) blockers.push("MINIMUM_INDEPENDENT_EVIDENCE_NOT_MET");

  if (blockers.length > 0) {
    return Object.freeze({
      version: CANONICAL_CONTROLLED_DOMAIN_DERIVATION_VERSION,
      available: false,
      score: null,
      confidence: null,
      confidenceKnown: false,
      status: "INSUFFICIENT_CONTROLLED_EVIDENCE",
      blockers: Object.freeze(blockers),
      eligibleEvidenceCount: eligible.length,
      rejectedEvidenceCount: rejected.length,
      independentEvidenceGroups: groupResults.length,
      groupResults: Object.freeze(groupResults),
      methodId,
      methodVersion,
      confidenceMethod,
      liveConsumerAuthorized: false,
    });
  }

  // Each independent group receives equal influence so repeated observations from
  // one source family cannot overpower genuinely independent evidence.
  const score = Math.round(groupResults.reduce((sum, item) => sum + item.score, 0) / groupResults.length);
  // Confidence, like ability, is consolidated once per independent publisher
  // group so repeated articles from one group cannot inflate the composite.
  const meanEvidenceConfidence = groupResults.reduce((sum, item) => sum + item.confidence, 0) / groupResults.length;
  const coverageFactor = clamp(eligible.length / minimumEvidenceCount, 0, 1);
  const independenceFactor = clamp(groupResults.length / minimumIndependentGroups, 0, 1);
  const confidence = Number((meanEvidenceConfidence * coverageFactor * independenceFactor).toFixed(3));
  const groupScores = groupResults.map((item) => item.score);
  const directionalSpread = groupScores.length > 1 ? Math.max(...groupScores) - Math.min(...groupScores) : 0;

  return Object.freeze({
    version: CANONICAL_CONTROLLED_DOMAIN_DERIVATION_VERSION,
    available: true,
    score,
    confidence,
    confidenceKnown: true,
    status: "PROVISIONAL_UNCALIBRATED",
    calibrationStatus: "BENCHMARK_CALIBRATION_REQUIRED",
    methodId,
    methodVersion,
    confidenceMethod,
    eligibleEvidenceCount: eligible.length,
    rejectedEvidenceCount: rejected.length,
    independentEvidenceGroups: groupResults.length,
    groupResults: Object.freeze(groupResults),
    directionalSpread,
    disagreementPresent: directionalSpread >= 30,
    evidenceRefs: Object.freeze([...projection.evidenceRefs]),
    sourceRefs: Object.freeze([...projection.sourceRefs]),
    limitations: Object.freeze([
      "PROVISIONAL_UNCALIBRATED_SCALE",
      "LIVE_CONSUMER_MIGRATION_NOT_AUTHORIZED",
      ...(directionalSpread >= 30 ? ["MATERIAL_DIRECTIONAL_DISAGREEMENT_PRESENT"] : []),
    ]),
    liveConsumerAuthorized: false,
  });
}

export default { deriveControlledCanonicalDomainSignal };
