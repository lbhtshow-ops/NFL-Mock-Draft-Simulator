import {
  listApplicationProspects,
  getApplicationProspectCatalogDiagnostics,
} from "../../../data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js";
import {
  listSupportedProspectPositions,
  normalizeProspectPosition,
} from "../prospectModels/registry/ProspectModelRegistry.js";

export const REAL_2027_PROSPECT_COHORT_MANIFEST_CONTRACT = "Real2027ProspectCohortManifest";
export const REAL_2027_PROSPECT_COHORT_MANIFEST_VERSION = "FIE-INT4F-REAL-2027-PROSPECT-COHORT-MANIFEST-1.0.0";

const deepFreeze = (value, seen = new WeakSet()) => {
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  Object.values(value).forEach((child) => deepFreeze(child, seen));
  return Object.freeze(value);
};

const IMPLEMENTED_POSITIONS = Object.freeze(
  listSupportedProspectPositions()
    .filter((entry) => entry.implemented)
    .map((entry) => entry.position)
);

function coveragePriority(entry) {
  const level = entry?.intelligenceCoverage?.level;
  if (level === "ENRICHED_RESEARCH") return 0;
  if (level === "CANONICAL_PROFILE") return 1;
  if (level === "BASE_PROFILE") return 2;
  return 3;
}

function candidateView(entry) {
  const normalization = normalizeProspectPosition(entry?.identity?.officialPosition);
  return {
    applicationProspectRef: entry?.applicationProspectRef ?? null,
    fidProspectRef: entry?.fidProspectRef ?? null,
    canonicalIdentifier: entry?.canonicalIdentifier ?? null,
    draftYear: entry?.draftYear ?? null,
    displayName: entry?.identity?.displayName ?? null,
    sourcePosition: entry?.identity?.officialPosition ?? null,
    canonicalPosition: normalization.canonicalPosition,
    positionResolution: normalization.reason,
    program: entry?.identity?.program?.displayName ?? null,
    intelligenceCoverage: entry?.intelligenceCoverage?.level ?? "UNAVAILABLE",
    identityAuthority: entry?.identityAuthority ?? null,
    verificationStatus: entry?.verification?.status ?? null,
    footballIntelligenceEligible: entry?.verification?.footballIntelligenceEligible === true,
    sourceId: entry?.inventoryMetadata?.sourceId ?? null,
    sourceOrdinal: entry?.inventoryMetadata?.sourceOrdinal ?? null,
  };
}

export function createReal2027ProspectCohortManifest() {
  const catalogDiagnostics = getApplicationProspectCatalogDiagnostics();
  const real2027Entries = listApplicationProspects({ draftYear: 2027 });
  const candidates = real2027Entries.map(candidateView);
  const byPosition = new Map(IMPLEMENTED_POSITIONS.map((position) => [position, []]));
  const unresolvedPositions = [];

  candidates.forEach((candidate) => {
    if (candidate.canonicalPosition && byPosition.has(candidate.canonicalPosition)) {
      byPosition.get(candidate.canonicalPosition).push(candidate);
    } else {
      unresolvedPositions.push(candidate);
    }
  });

  const positionCoverage = IMPLEMENTED_POSITIONS.map((position) => {
    const entries = [...(byPosition.get(position) ?? [])].sort((a, b) => {
      const priorityDelta = coveragePriority(a) - coveragePriority(b);
      if (priorityDelta !== 0) return priorityDelta;
      const ordinalA = Number.isFinite(a.sourceOrdinal) ? a.sourceOrdinal : Number.MAX_SAFE_INTEGER;
      const ordinalB = Number.isFinite(b.sourceOrdinal) ? b.sourceOrdinal : Number.MAX_SAFE_INTEGER;
      if (ordinalA !== ordinalB) return ordinalA - ordinalB;
      return String(a.displayName ?? "").localeCompare(String(b.displayName ?? ""));
    });
    const representative = entries[0] ?? null;
    return {
      position,
      candidateCount: entries.length,
      covered: entries.length > 0,
      representative,
    };
  });

  const representativeCohort = positionCoverage
    .filter((entry) => entry.representative)
    .map((entry) => ({ ...entry.representative, validationPosition: entry.position }));

  const missingPositions = positionCoverage.filter((entry) => !entry.covered).map((entry) => entry.position);

  return deepFreeze({
    contract: REAL_2027_PROSPECT_COHORT_MANIFEST_CONTRACT,
    contractVersion: REAL_2027_PROSPECT_COHORT_MANIFEST_VERSION,
    draftYear: 2027,
    sourceBoundary: "APPLICATION_PROSPECT_CATALOG_REAL_INVENTORY",
    applicationCatalogCount: real2027Entries.length,
    canonicalSourceCount: catalogDiagnostics.canonicalSourceCount,
    canonicalIdentifierCount: catalogDiagnostics.canonicalIdentifierCount,
    implementedPositions: [...IMPLEMENTED_POSITIONS],
    positionCoverage,
    representativeCohort,
    representativeCount: representativeCohort.length,
    missingPositions,
    unresolvedPositionCount: unresolvedPositions.length,
    unresolvedPositions,
    canonicalActivationAuthorizedByManifest: false,
    limitations: [
      "Application inventory identity is not canonical FID identity.",
      "Representative selection validates coverage only and does not imply LBHT ranking or player quality.",
      "This manifest never authorizes canonical activation, grading, or live consumer migration.",
    ],
  });
}

export default Object.freeze({ createReal2027ProspectCohortManifest });
