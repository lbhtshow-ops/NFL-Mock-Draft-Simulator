// The generated evidence source is ~4 MB (6,068 records). It used to be a static
// import, which put it in the eagerly loaded Draft Room chunk even though the Draft
// Room never queries it. It is now loaded on demand:
//   - Node (diagnostics/scripts): loaded synchronously at module init, so script
//     behavior is unchanged.
//   - Browser: fetched as a separate chunk the first time any accessor below is
//     called. Until it arrives, accessors see an empty record set (the same state
//     as "no evidence available"). Call loadNFLPlayerAvailabilityEvidence() and
//     await it when evidence must be present.
import generatedManifest from "./sources/generatedNFLPlayerAvailabilityManifest.js";

import {
  isNFLPlayerAvailabilityEvidence,
} from "./NFLPlayerAvailabilityEvidenceContract.js";

import {
  assessNFLAvailabilityRuntime,
} from "./NFLAvailabilityAcquisitionRuntime.js";

import {
  getNFLAvailabilityRuntimeEvidenceForTeam,
  getNFLAvailabilityRuntimeEvidenceState,
} from "./NFLAvailabilityRuntimeEvidenceStore.js";

// Stable array instance: filled in place once the source loads, so existing
// references (including the default export) stay valid.
export const nflPlayerAvailabilityEvidenceRecords = [];

const SOURCE_SPECIFIER = "./sources/generatedNFLPlayerAvailabilitySource.js";
let availabilityLoad = null;

function adoptGeneratedSource(generatedSource) {
  if (nflPlayerAvailabilityEvidenceRecords.length) return;
  if (Array.isArray(generatedSource)) {
    nflPlayerAvailabilityEvidenceRecords.push(
      ...generatedSource.filter(isNFLPlayerAvailabilityEvidence)
    );
  }
}

const nodeModuleApi =
  typeof window === "undefined" && globalThis.process?.getBuiltinModule
    ? globalThis.process.getBuiltinModule("module")
    : null;

if (nodeModuleApi) {
  const requireModule = nodeModuleApi.createRequire(import.meta.url);
  adoptGeneratedSource(requireModule(SOURCE_SPECIFIER).default);
  availabilityLoad = Promise.resolve(nflPlayerAvailabilityEvidenceRecords);
}

export function loadNFLPlayerAvailabilityEvidence() {
  if (!availabilityLoad) {
    availabilityLoad = import("./sources/generatedNFLPlayerAvailabilitySource.js")
      .then((module) => {
        adoptGeneratedSource(module.default);
        return nflPlayerAvailabilityEvidenceRecords;
      })
      .catch((error) => {
        availabilityLoad = null;
        console.warn("NFL player availability evidence could not be loaded", error);
        return nflPlayerAvailabilityEvidenceRecords;
      });
  }
  return availabilityLoad;
}

function availabilityRecords() {
  if (!availabilityLoad) loadNFLPlayerAvailabilityEvidence();
  return nflPlayerAvailabilityEvidenceRecords;
}

function normalizeTeam(team) {
  return typeof team === "string"
    ? team.trim().toUpperCase()
    : null;
}

function generatedTeamEvidence(
  abbreviation,
  {
    season = null,
    week = null,
    gameType = null,
  } = {}
) {
  const candidates = availabilityRecords()
    .filter((record) => record.team === abbreviation)
    .filter(
      (record) =>
        season === null ||
        record.season === Number(season)
    )
    .filter(
      (record) =>
        week === null ||
        record.week === Number(week)
    )
    .filter(
      (record) =>
        gameType === null ||
        record.gameType === String(gameType).toUpperCase()
    );

  if (week !== null) return candidates;

  const latestWeek = candidates.reduce(
    (max, record) => Math.max(max, record.week),
    -1
  );

  return latestWeek >= 0
    ? candidates.filter((record) => record.week === latestWeek)
    : [];
}

export function getNFLTeamAvailabilityEvidence(
  team,
  {
    season = null,
    week = null,
    gameType = null,
  } = {}
) {
  const abbreviation = normalizeTeam(team);
  if (!abbreviation) return [];

  if (season !== null && week !== null) {
    const runtime = getNFLAvailabilityRuntimeEvidenceForTeam({
      season: Number(season),
      week: Number(week),
      gameType: gameType || "REG",
      team: abbreviation,
    });

    if (runtime.length) return runtime;
  }

  return generatedTeamEvidence(abbreviation, {
    season,
    week,
    gameType,
  });
}

export function getLatestNFLAvailabilityWeek(season) {
  return availabilityRecords()
    .filter(
      (record) =>
        season === null ||
        record.season === Number(season)
    )
    .reduce(
      (max, record) => Math.max(max, record.week),
      -1
    );
}

export function getNFLAvailabilityRuntimeStatus({
  season,
  week = null,
  team = null,
  gameType = "REG",
  now = new Date().toISOString(),
} = {}) {
  const normalizedTeam = normalizeTeam(team);

  if (normalizedTeam && season !== null && week !== null) {
    const runtimeState = getNFLAvailabilityRuntimeEvidenceState({
      season: Number(season),
      week: Number(week),
      gameType,
      team: normalizedTeam,
    });

    if (runtimeState.recordCount > 0) {
      return {
        version: "NFL-AVAILABILITY-RUNTIME-1.0.0",
        season: Number(season),
        week: Number(week),
        state: "READY",
        freshness: runtimeState.freshness || "UNKNOWN",
        recordCount: runtimeState.recordCount,
        seasonRecordCount: runtimeState.recordCount,
        latestWeek: Number(week),
        latestModifiedAt: null,
        ageHours: null,
        providerStatus: "RESEARCH_REPOSITORY",
        sourceUrl: null,
        checkedAt: runtimeState.loadedAt || null,
        evidenceSource: runtimeState.source || "RESEARCH_REPOSITORY",
        message: null,
      };
    }
  }

  return assessNFLAvailabilityRuntime({
    records: availabilityRecords(),
    manifest: generatedManifest,
    season,
    week,
    now,
  });
}

export function getNFLAvailabilityAcquisitionManifest() {
  return generatedManifest;
}

export default {
  nflPlayerAvailabilityEvidenceRecords,
  loadNFLPlayerAvailabilityEvidence,
  getNFLTeamAvailabilityEvidence,
  getLatestNFLAvailabilityWeek,
  getNFLAvailabilityRuntimeStatus,
  getNFLAvailabilityAcquisitionManifest,
};
