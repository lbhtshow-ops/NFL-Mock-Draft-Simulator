import {
  CANONICAL_NFL_TEAM_BOARD_ENTRY_CLASSIFICATIONS,
  CANONICAL_NFL_TEAM_BOARD_READINESS,
  createCanonicalNFLTeamBoardEntry,
  createCanonicalNFLTeamBoardResult,
} from "./CanonicalNFLTeamBoardContract.js";
import {
  CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CONTRACT,
  CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS,
  CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS,
} from "../teamFit/CanonicalNFLTeamSpecificPlayerValuationContract.js";

function normalizeTeam(value) {
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;
}

function valuationTeam(value) {
  return normalizeTeam(value?.teamAbbreviation ?? value?.team?.abbreviation ?? value?.team);
}

function composeEntry(valuation, teamAbbreviation) {
  const canonical = valuation?.contract === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CONTRACT;
  const sameTeam = !valuationTeam(valuation) || valuationTeam(valuation) === teamAbbreviation;
  const supported = canonical && valuation?.supported === true && sameTeam;
  const available = supported && valuation?.readiness === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.AVAILABLE;
  const partial = supported && valuation?.readiness === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_READINESS.PARTIAL;
  const evidenceBacked = available && valuation?.valuation?.classification === CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CLASSIFICATIONS.EVIDENCE_BACKED_CANDIDATE;
  const missingEvidence = [];
  if (!canonical) missingEvidence.push("CANONICAL_TEAM_SPECIFIC_PLAYER_VALUATION_REQUIRED");
  if (!sameTeam) missingEvidence.push(`CONTEXT_MISMATCH:TEAM_SPECIFIC_VALUATION:${valuationTeam(valuation)}`);
  (valuation?.missingEvidence || []).forEach((item) => missingEvidence.push(item));

  return createCanonicalNFLTeamBoardEntry({
    playerRef: valuation?.playerRef ?? null,
    playerId: valuation?.playerId ?? null,
    position: valuation?.position ?? null,
    teamAbbreviation,
    supported,
    readiness: available
      ? CANONICAL_NFL_TEAM_BOARD_READINESS.AVAILABLE
      : partial
        ? CANONICAL_NFL_TEAM_BOARD_READINESS.PARTIAL
        : CANONICAL_NFL_TEAM_BOARD_READINESS.UNAVAILABLE,
    classification: evidenceBacked
      ? CANONICAL_NFL_TEAM_BOARD_ENTRY_CLASSIFICATIONS.EVIDENCE_BACKED_CANDIDATE
      : CANONICAL_NFL_TEAM_BOARD_ENTRY_CLASSIFICATIONS.UNRESOLVED,
    teamSpecificValuation: valuation ?? null,
    missingEvidence,
    provenance: {
      teamSpecificValuationContract: valuation?.contract ?? null,
      teamSpecificValuationContractVersion: valuation?.contractVersion ?? null,
      valuationProjectedReadOnly: true,
      legacyDraftBoardConsumed: false,
      consensusConsumed: false,
      draftRangeConsumed: false,
      expectedAvailabilityConsumed: false,
    },
  });
}

export function composeCanonicalNFLTeamBoard(input = {}) {
  const teamAbbreviation = normalizeTeam(input.teamAbbreviation);
  const valuations = Array.isArray(input.teamSpecificValuations) ? input.teamSpecificValuations : [];
  const entries = teamAbbreviation ? valuations.map((value) => composeEntry(value, teamAbbreviation)) : [];
  const availableCount = entries.filter((entry) => entry.readiness === CANONICAL_NFL_TEAM_BOARD_READINESS.AVAILABLE).length;
  const partialCount = entries.filter((entry) => entry.readiness === CANONICAL_NFL_TEAM_BOARD_READINESS.PARTIAL).length;
  const unavailableCount = entries.filter((entry) => entry.readiness === CANONICAL_NFL_TEAM_BOARD_READINESS.UNAVAILABLE).length;
  const candidateCount = entries.filter((entry) => entry.classification === CANONICAL_NFL_TEAM_BOARD_ENTRY_CLASSIFICATIONS.EVIDENCE_BACKED_CANDIDATE).length;
  const supported = Boolean(teamAbbreviation) && entries.length > 0 && entries.some((entry) => entry.supported);
  const readiness = !supported
    ? CANONICAL_NFL_TEAM_BOARD_READINESS.UNAVAILABLE
    : unavailableCount === 0 && partialCount === 0
      ? CANONICAL_NFL_TEAM_BOARD_READINESS.AVAILABLE
      : CANONICAL_NFL_TEAM_BOARD_READINESS.PARTIAL;
  const missingEvidence = [];
  if (!teamAbbreviation) missingEvidence.push("CANONICAL_TEAM_IDENTITY_REQUIRED");
  if (valuations.length === 0) missingEvidence.push("TEAM_SPECIFIC_PLAYER_VALUATIONS_REQUIRED");
  if (partialCount > 0) missingEvidence.push("PARTIAL_TEAM_SPECIFIC_PLAYER_VALUATION_EVIDENCE");
  if (unavailableCount > 0) missingEvidence.push("UNAVAILABLE_TEAM_SPECIFIC_PLAYER_VALUATION_EVIDENCE");

  return createCanonicalNFLTeamBoardResult({
    teamAbbreviation,
    season: input.season,
    asOf: input.asOf ?? null,
    supported,
    readiness,
    entries,
    composition: { inputCount: valuations.length, candidateCount, availableCount, partialCount, unavailableCount },
    missingEvidence,
    provenance: {
      sourceContract: CANONICAL_NFL_TEAM_SPECIFIC_PLAYER_VALUATION_CONTRACT,
      sourceValuationsProjectedReadOnly: true,
      inputOrderPreserved: true,
      exactOrderingAuthorized: false,
      legacyDraftBoardConsumed: false,
      legacyTeamFitEngineConsumed: false,
      consensusConsumed: false,
      draftRangeConsumed: false,
      expectedAvailabilityConsumed: false,
      pickContextConsumed: false,
    },
  });
}

export default { composeCanonicalNFLTeamBoard };
