const finiteNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

const array = (value) => (Array.isArray(value) ? value : []);

const ratioOrNull = (numerator, denominator) =>
  finiteNumber(numerator) &&
  finiteNumber(denominator) &&
  denominator > 0
    ? numerator / denominator
    : null;

function countKnown(values) {
  return array(values).filter((value) => value !== null && value !== undefined).length;
}

function summarizePlayerEvidence(players = []) {
  const rosterPlayers = array(players);

  const starterObserved = rosterPlayers.filter(
    (player) => typeof player?.starter === "boolean",
  ).length;

  const starterCount = rosterPlayers.filter(
    (player) => player?.starter === true,
  ).length;

  const depthObserved = rosterPlayers.filter(
    (player) =>
      player?.depthChartRole ||
      (finiteNumber(player?.depthChartRank) && player.depthChartRank > 0),
  ).length;

  const caliberObserved = rosterPlayers.filter(
    (player) => finiteNumber(player?.caliberGrade),
  ).length;

  const availabilityObserved = rosterPlayers.filter(
    (player) => player?.availabilityStatus !== null &&
      player?.availabilityStatus !== undefined,
  ).length;

  const modeledImpact = rosterPlayers.filter(
    (player) =>
      player?.impactModelState === "MODELED" &&
      finiteNumber(player?.overallImpact),
  ).length;

  return Object.freeze({
    rosterPlayerCount: rosterPlayers.length,
    starterObservedCount: starterObserved,
    starterCount,
    depthObservedCount: depthObserved,
    caliberObservedCount: caliberObserved,
    availabilityObservedCount: availabilityObserved,
    modeledImpactCount: modeledImpact,
    starterCoverage: ratioOrNull(starterObserved, rosterPlayers.length),
    depthCoverage: ratioOrNull(depthObserved, rosterPlayers.length),
    caliberCoverage: ratioOrNull(caliberObserved, rosterPlayers.length),
    availabilityCoverage: ratioOrNull(availabilityObserved, rosterPlayers.length),
  });
}

export function projectCanonicalPositionGroupStrengthCalibrationEvidence({
  positionGroupIntelligence = null,
  replacementEvidence = null,
} = {}) {
  const players = array(positionGroupIntelligence?.players);
  const summary = summarizePlayerEvidence(players);

  const replacementIdentityKnown =
    replacementEvidence?.replacementPlayerId !== null &&
    replacementEvidence?.replacementPlayerId !== undefined;

  const replacementCaliberKnown =
    finiteNumber(replacementEvidence?.replacementCaliberGrade);

  const affectedCaliberKnown =
    finiteNumber(replacementEvidence?.affectedPlayerCaliberGrade);

  const replacementGapKnown =
    finiteNumber(replacementEvidence?.replacementCaliberGap);

  return Object.freeze({
    contract: "CanonicalPositionGroupStrengthCalibrationEvidence",
    contractVersion:
      "FIE-NFL-POSITION-GROUP-STRENGTH-CALIBRATION-EVIDENCE-1.0.0",
    teamAbbreviation: positionGroupIntelligence?.teamAbbreviation ?? null,
    position: positionGroupIntelligence?.position ?? null,

    baseline: Object.freeze({
      rosterComposition: Object.freeze({
        available: summary.rosterPlayerCount > 0,
        rosterPlayerCount: summary.rosterPlayerCount,
      }),
      starterStructure: Object.freeze({
        available: summary.starterObservedCount > 0,
        starterCount: summary.starterCount,
        observedCount: summary.starterObservedCount,
        coverage: summary.starterCoverage,
      }),
      depthStructure: Object.freeze({
        available: summary.depthObservedCount > 0,
        observedCount: summary.depthObservedCount,
        coverage: summary.depthCoverage,
      }),
      playerCaliber: Object.freeze({
        available: summary.caliberObservedCount > 0,
        observedCount: summary.caliberObservedCount,
        coverage: summary.caliberCoverage,
        grades: Object.freeze(
          players
            .filter((player) => finiteNumber(player?.caliberGrade))
            .map((player) =>
              Object.freeze({
                playerId: player?.playerId ?? null,
                starter:
                  typeof player?.starter === "boolean"
                    ? player.starter
                    : null,
                depthChartRole: player?.depthChartRole ?? null,
                depthChartRank:
                  finiteNumber(player?.depthChartRank)
                    ? player.depthChartRank
                    : null,
                caliberGrade: player.caliberGrade,
              }),
            ),
        ),
      }),
      replacementSensitivity: Object.freeze({
        available:
          replacementIdentityKnown &&
          replacementCaliberKnown &&
          affectedCaliberKnown &&
          replacementGapKnown,
        replacementPlayerId: replacementIdentityKnown
          ? replacementEvidence.replacementPlayerId
          : null,
        affectedPlayerCaliberGrade: affectedCaliberKnown
          ? replacementEvidence.affectedPlayerCaliberGrade
          : null,
        replacementCaliberGrade: replacementCaliberKnown
          ? replacementEvidence.replacementCaliberGrade
          : null,
        replacementCaliberGap: replacementGapKnown
          ? replacementEvidence.replacementCaliberGap
          : null,
        inferred: false,
      }),
    }),

    current: Object.freeze({
      availability: Object.freeze({
        available: summary.availabilityObservedCount > 0,
        observedCount: summary.availabilityObservedCount,
        coverage: summary.availabilityCoverage,
        statusCounts: Object.freeze({
          ...(positionGroupIntelligence?.current?.statusCounts || {}),
        }),
      }),
      playerImpact: Object.freeze({
        available: summary.modeledImpactCount > 0,
        modeledImpactCount: summary.modeledImpactCount,
        observations: Object.freeze(
          players
            .filter(
              (player) =>
                player?.impactModelState === "MODELED" &&
                finiteNumber(player?.overallImpact),
            )
            .map((player) =>
              Object.freeze({
                playerId: player?.playerId ?? null,
                availabilityStatus: player?.availabilityStatus ?? null,
                overallImpact: player.overallImpact,
              }),
            ),
        ),
      }),
    }),

    completeness: Object.freeze({
      baselineObservedDomains: countKnown([
        summary.rosterPlayerCount > 0 ? true : null,
        summary.starterObservedCount > 0 ? true : null,
        summary.depthObservedCount > 0 ? true : null,
        summary.caliberObservedCount > 0 ? true : null,
        replacementIdentityKnown &&
        replacementCaliberKnown &&
        affectedCaliberKnown &&
        replacementGapKnown
          ? true
          : null,
      ]),
      baselineTotalDomains: 5,
      currentObservedDomains: countKnown([
        summary.availabilityObservedCount > 0 ? true : null,
        summary.modeledImpactCount > 0 ? true : null,
      ]),
      currentTotalDomains: 2,
      meaning: "EVIDENCE_COVERAGE_NOT_POSITION_GROUP_QUALITY",
    }),

    governance: Object.freeze({
      numericStrengthCalculated: false,
      replacementIdentityInferred: false,
      replacementCaliberInvented: false,
      playerCaliberRegraded: false,
      teamNeedDerived: false,
      competitiveWindowDerived: false,
    }),
  });
}
