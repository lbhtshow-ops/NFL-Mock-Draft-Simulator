import {
  NFL_REGIME_ATTRIBUTION_STATUS,
  createCanonicalNFLRegimeAttributionResult,
} from "./CanonicalNFLRegimeAttributionContract.js";

const clean = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const normalizeTeam = (value) => clean(value)?.toUpperCase() || null;

function roleFamily(role = "") {
  const normalized = clean(role) || "";
  if (normalized.includes("OWNER")) return "OWNERSHIP";
  if (
    normalized.includes("GENERAL_MANAGER") ||
    normalized.includes("EXECUTIVE") ||
    normalized.includes("PRESIDENT_FOOTBALL") ||
    normalized.includes("FOOTBALL_OPERATIONS")
  ) return "EXECUTIVE";
  if (
    normalized.includes("SCOUT") ||
    normalized.includes("PERSONNEL")
  ) return "PERSONNEL";
  if (
    normalized.includes("COACH") ||
    normalized.includes("COORDINATOR") ||
    normalized.includes("PLAY_CALLER")
  ) return "COACHING";
  return "OTHER_FOOTBALL_DECISION_MAKER";
}

function normalizeMember(item = {}, sourceLayer) {
  return Object.freeze({
    personRef: clean(item.personRef),
    displayName: clean(item.displayName),
    role: clean(item.role),
    title: clean(item.title),
    roleFamily: roleFamily(item.role),
    authorityScopes: Object.freeze(
      [...new Set((Array.isArray(item.authorityScopes) ? item.authorityScopes : [])
        .map(clean)
        .filter(Boolean))]
    ),
    reportsToRole: clean(item.reportsToRole),
    effectiveFrom: clean(item.effectiveFrom),
    effectiveTo: clean(item.effectiveTo),
    sourceId: clean(item.sourceId),
    sourceType: clean(item.sourceType),
    confidence: Number.isFinite(item.confidence) ? item.confidence : null,
    sourceLayer,
  });
}

function collectCurrentMembers(teamContext = {}) {
  const organization =
    teamContext?.organization?.organization ||
    teamContext?.organization ||
    {};

  const decisionMakers = Array.isArray(organization?.decisionMakers)
    ? organization.decisionMakers
    : [];

  return Object.freeze(
    decisionMakers
      .map((item) => normalizeMember(item, "TEAM_ORGANIZATIONAL_CONTEXT"))
      .filter((item) => item.role && item.displayName)
  );
}

function deriveTemporalBounds(members = [], asOf = null) {
  const starts = members.map((item) => item.effectiveFrom).filter(Boolean).sort();
  const ends = members.map((item) => item.effectiveTo).filter(Boolean).sort();

  return Object.freeze({
    effectiveFrom: starts.length ? starts.at(-1) : null,
    effectiveTo: ends.length ? ends.at(0) : null,
    temporalEvidenceCount: starts.length + ends.length,
    asOf: clean(asOf),
  });
}

function regimeIdFor({ team, season, effectiveFrom }) {
  if (!team || !Number.isInteger(season) || !effectiveFrom) return null;
  return `nfl-regime:${team}:${season}:${effectiveFrom}`;
}

export function evaluateCanonicalNFLRegimeAttribution(input = {}) {
  const teamContext = input.teamContext || null;
  const team =
    normalizeTeam(input.team) ||
    normalizeTeam(teamContext?.team);

  const season = Number.isInteger(input.season)
    ? input.season
    : Number.isInteger(teamContext?.season)
      ? teamContext.season
      : null;

  const asOf = clean(input.asOf) || clean(teamContext?.asOf);

  const organizationResolved =
    teamContext?.organization?.resolver?.resolved === true ||
    teamContext?.organization?.evidenceStatus === "AVAILABLE" ||
    teamContext?.organization?.organization?.status === "AVAILABLE";

  const supported = Boolean(team && season && organizationResolved);

  if (!supported) {
    return createCanonicalNFLRegimeAttributionResult({
      team,
      season,
      asOf,
      status: NFL_REGIME_ATTRIBUTION_STATUS.UNAVAILABLE,
      supported: false,
      missingEvidence: ["CANONICAL_TEAM_ORGANIZATIONAL_CONTEXT_REQUIRED"],
      provenance: {
        teamContextVersion: teamContext?.contextVersion,
        organizationContextVersion: teamContext?.organization?.contextVersion,
        organizationEvidenceStatus: teamContext?.organization?.evidenceStatus,
        sourceIds: teamContext?.organization?.provenance?.sourceIds,
        sourceTypes: teamContext?.organization?.provenance?.sourceTypes,
      },
    });
  }

  const members = collectCurrentMembers(teamContext);
  const resolvedMembers = members.filter((item) => item.personRef);
  const unresolvedMembers = members.filter((item) => !item.personRef);
  const temporal = deriveTemporalBounds(members, asOf);

  const identityReady = members.length > 0 && unresolvedMembers.length === 0;
  const temporalReady =
    members.length > 0 &&
    Boolean(temporal.effectiveFrom) &&
    Number.isInteger(season);

  const attributionReady = identityReady && temporalReady;
  const populationReady = identityReady;

  let status = NFL_REGIME_ATTRIBUTION_STATUS.UNAVAILABLE;
  if (members.length > 0) status = NFL_REGIME_ATTRIBUTION_STATUS.PARTIAL;
  if (attributionReady) status = NFL_REGIME_ATTRIBUTION_STATUS.AVAILABLE;

  const missingEvidence = [];
  if (!members.length) missingEvidence.push("ORGANIZATIONAL_DECISION_MAKERS_REQUIRED");
  if (unresolvedMembers.length) missingEvidence.push("CANONICAL_PERSON_REFS_REQUIRED");
  if (!temporal.effectiveFrom) missingEvidence.push("REGIME_EFFECTIVE_FROM_REQUIRED");

  const leadershipPersonRefs = resolvedMembers
    .filter((item) =>
      ["OWNERSHIP", "EXECUTIVE", "COACHING"].includes(item.roleFamily)
    )
    .map((item) => item.personRef);

  return createCanonicalNFLRegimeAttributionResult({
    team,
    season,
    asOf,
    status,
    supported: true,
    regime: {
      regimeId: attributionReady
        ? regimeIdFor({ team, season, effectiveFrom: temporal.effectiveFrom })
        : null,
      organizationRef: clean(input.organizationRef),
      teamRef: clean(input.teamRef),
      effectiveFrom: temporal.effectiveFrom,
      effectiveTo: temporal.effectiveTo,
      leadershipPersonRefs,
      memberCount: members.length,
      resolvedMemberCount: resolvedMembers.length,
      unresolvedMemberCount: unresolvedMembers.length,
      members,
    },
    readiness: {
      identityReady,
      temporalReady,
      attributionReady,
      populationReady,
    },
    missingEvidence,
    provenance: {
      teamContextVersion: teamContext?.contextVersion,
      organizationContextVersion: teamContext?.organization?.contextVersion,
      organizationEvidenceStatus: teamContext?.organization?.evidenceStatus,
      sourceIds: teamContext?.organization?.provenance?.sourceIds,
      sourceTypes: teamContext?.organization?.provenance?.sourceTypes,
    },
  });
}

export default Object.freeze({
  evaluateCanonicalNFLRegimeAttribution,
});
