import { evaluateNFLTeamContext } from "../../../engines/teamIntelligence/context/NFLTeamContextIntelligenceService.js";

export const MDS_TEAM_CONTEXT_PRESENTATION_ADAPTER_VERSION =
  "MDS-FIE-TEAM-CONTEXT-PRESENTATION-1.0.0";

function normalizeTeam(team) {
  if (typeof team !== "string") return null;
  const value = team.trim().toUpperCase();
  return value || null;
}

function displayName(entry) {
  return typeof entry?.displayName === "string" && entry.displayName.trim()
    ? entry.displayName.trim()
    : null;
}

function resolvedValue(entry) {
  return entry && Object.prototype.hasOwnProperty.call(entry, "value")
    ? entry.value
    : null;
}

function playCaller(entry) {
  const value = resolvedValue(entry);
  if (typeof value === "string" && value.trim()) return value.trim();
  return value?.playCaller || value?.caller || null;
}

function canonicalField(value, sourceEntry = null) {
  return Object.freeze({
    value: value ?? null,
    available: value !== null && value !== undefined && value !== "",
    classification: sourceEntry?.classification || null,
    sourceId: sourceEntry?.sourceId || null,
    sourceType: sourceEntry?.sourceType || null,
    confidence: Number.isFinite(sourceEntry?.confidence) ? sourceEntry.confidence : null,
    verifiedAt: sourceEntry?.verifiedAt || null,
    effectiveFrom: sourceEntry?.effectiveFrom || null,
    effectiveTo: sourceEntry?.effectiveTo || null,
  });
}

export function resolveMDSTeamContextPresentation(team, options = {}) {
  const abbreviation = normalizeTeam(team);
  const season = Number.isInteger(options.season) ? options.season : 2026;
  const asOf = typeof options.asOf === "string" && options.asOf.trim()
    ? options.asOf.trim()
    : null;

  const context = abbreviation
    ? evaluateNFLTeamContext({
        team: abbreviation,
        season,
        asOf,
        observations: [],
      })
    : null;

  const organizationKnowledge = context?.organization || null;
  const organization = organizationKnowledge?.organization || null;
  const leadership = organization?.leadership || {};
  const identityKnowledge = context?.identity || null;
  const identity = identityKnowledge?.identity || {};
  const offense = identity?.offense || {};
  const defense = identity?.defense || {};
  const teamBuilding = identity?.teamBuilding || {};
  const continuity = identity?.continuity || {};

  const principalOwner = displayName(leadership.principalOwner);
  const ownershipGroup = displayName(leadership.ownershipGroup);
  const chairman = displayName(leadership.chairman);
  const president = displayName(leadership.president);
  const chiefExecutiveOfficer =
    displayName(leadership.chiefExecutiveOfficer) ||
    displayName(leadership.ceo);
  const presidentFootballOperations = displayName(leadership.presidentFootballOperations);
  const generalManager = displayName(leadership.generalManager);
  const headCoach = displayName(leadership.headCoach);
  const offensiveCoordinator = displayName(leadership.offensiveCoordinator);
  const defensiveCoordinator = displayName(leadership.defensiveCoordinator);
  const specialTeamsCoordinator = displayName(leadership.specialTeamsCoordinator);

  const offensiveSystem = resolvedValue(offense.system);
  const passGameIdentity = resolvedValue(offense.passGame);
  const runGameIdentity = resolvedValue(offense.runGame);
  const formationPersonnelIdentity = resolvedValue(offense.formationPersonnel);
  const motionIdentity = resolvedValue(offense.motion);
  const playActionRpoIdentity = resolvedValue(offense.playActionRpo);
  const offensivePlayCaller = playCaller(offense.playCalling);

  const defensiveSystem = resolvedValue(defense.system);
  const defensiveFront = resolvedValue(defense.front);
  const coverageIdentity = resolvedValue(defense.coverage);
  const pressureIdentity = resolvedValue(defense.pressure);
  const subpackageIdentity = resolvedValue(defense.subpackage);
  const defensivePlayCaller = playCaller(defense.playCalling);

  const personnelPreferences = resolvedValue(identity?.personnel?.preferences);
  const teamBuildingPhilosophy =
    resolvedValue(teamBuilding.teamBuildingPhilosophy) ??
    resolvedValue(teamBuilding.philosophy);
  const draftPhilosophy = resolvedValue(teamBuilding.draftPhilosophy);
  const rosterConstructionPhilosophy =
    resolvedValue(teamBuilding.rosterConstructionPhilosophy) ??
    resolvedValue(teamBuilding.rosterConstruction);
  const developmentPhilosophy = resolvedValue(teamBuilding.developmentPhilosophy);
  const staffContinuity = resolvedValue(continuity.staff);
  const systemContinuity = resolvedValue(continuity.system);

  return Object.freeze({
    adapterVersion: MDS_TEAM_CONTEXT_PRESENTATION_ADAPTER_VERSION,
    team: abbreviation,
    season,
    asOf,
    available: Boolean(
      abbreviation &&
      (organizationKnowledge?.resolver?.resolved || identityKnowledge?.resolver?.resolved)
    ),
    canonicalContext: context,
    organization: Object.freeze({
      evidenceStatus: organizationKnowledge?.evidenceStatus || "UNAVAILABLE",
      resolver: organizationKnowledge?.resolver || null,
      provenance: organizationKnowledge?.provenance || null,
      freshness: organizationKnowledge?.freshness || null,
      leadership,
      roleGroups: organization?.roleGroups || {},
      decisionMakers: organization?.decisionMakers || [],
      coachingStaff: context?.coaching?.staff || [],
      coachingRoleGroups: context?.coaching?.roleGroups || {},
      fields: Object.freeze({
        owner: canonicalField(principalOwner, leadership.principalOwner),
        ownershipGroup: canonicalField(ownershipGroup, leadership.ownershipGroup),
        chairman: canonicalField(chairman, leadership.chairman),
        president: canonicalField(president, leadership.president),
        chiefExecutiveOfficer: canonicalField(
          chiefExecutiveOfficer,
          leadership.chiefExecutiveOfficer || leadership.ceo
        ),
        presidentFootballOperations: canonicalField(
          presidentFootballOperations,
          leadership.presidentFootballOperations
        ),
        generalManager: canonicalField(generalManager, leadership.generalManager),
        headCoach: canonicalField(headCoach, leadership.headCoach),
        offensiveCoordinator: canonicalField(
          offensiveCoordinator,
          leadership.offensiveCoordinator
        ),
        defensiveCoordinator: canonicalField(
          defensiveCoordinator,
          leadership.defensiveCoordinator
        ),
        specialTeamsCoordinator: canonicalField(
          specialTeamsCoordinator,
          leadership.specialTeamsCoordinator
        ),
      }),
    }),
    identity: Object.freeze({
      evidenceStatus: identityKnowledge?.evidenceStatus || "UNAVAILABLE",
      resolver: identityKnowledge?.resolver || null,
      provenance: identityKnowledge?.provenance || null,
      freshness: identityKnowledge?.freshness || null,
      fields: Object.freeze({
        offensiveSystem: canonicalField(offensiveSystem, offense.system),
        passGameIdentity: canonicalField(passGameIdentity, offense.passGame),
        runGameIdentity: canonicalField(runGameIdentity, offense.runGame),
        formationPersonnelIdentity: canonicalField(
          formationPersonnelIdentity,
          offense.formationPersonnel
        ),
        motionIdentity: canonicalField(motionIdentity, offense.motion),
        playActionRpoIdentity: canonicalField(
          playActionRpoIdentity,
          offense.playActionRpo
        ),
        offensivePlayCaller: canonicalField(
          offensivePlayCaller,
          offense.playCalling
        ),
        defensiveSystem: canonicalField(defensiveSystem, defense.system),
        defensiveFront: canonicalField(defensiveFront, defense.front),
        coverageIdentity: canonicalField(coverageIdentity, defense.coverage),
        pressureIdentity: canonicalField(pressureIdentity, defense.pressure),
        subpackageIdentity: canonicalField(subpackageIdentity, defense.subpackage),
        defensivePlayCaller: canonicalField(
          defensivePlayCaller,
          defense.playCalling
        ),
        personnelPreferences: canonicalField(
          personnelPreferences,
          identity?.personnel?.preferences
        ),
        teamBuildingPhilosophy: canonicalField(
          teamBuildingPhilosophy,
          teamBuilding.teamBuildingPhilosophy || teamBuilding.philosophy
        ),
        draftPhilosophy: canonicalField(
          draftPhilosophy,
          teamBuilding.draftPhilosophy
        ),
        rosterConstructionPhilosophy: canonicalField(
          rosterConstructionPhilosophy,
          teamBuilding.rosterConstructionPhilosophy || teamBuilding.rosterConstruction
        ),
        developmentPhilosophy: canonicalField(
          developmentPhilosophy,
          teamBuilding.developmentPhilosophy
        ),
        staffContinuity: canonicalField(staffContinuity, continuity.staff),
        systemContinuity: canonicalField(systemContinuity, continuity.system),
      }),
    }),
  });
}

export default {
  MDS_TEAM_CONTEXT_PRESENTATION_ADAPTER_VERSION,
  resolveMDSTeamContextPresentation,
};
