// src/engines/FootballIdentityEngine.js

import {
  footballIdentityProfiles,
  defaultFootballIdentityProfile,
} from "../data/footballIdentityDatabase.js";

import { resolveFootballIntelligence } from "./FootballIntelligenceResolver.js";

export function getFootballIdentity(teamAbbr) {
  if (!teamAbbr) return defaultFootballIdentityProfile;

  const resolvedIntelligence = resolveFootballIntelligence(teamAbbr);

  if (resolvedIntelligence) {
  return {
    ...defaultFootballIdentityProfile,

    meta: {
      ...defaultFootballIdentityProfile.meta,
      teamAbbr,
      teamName: resolvedIntelligence.team.teamName,
      dataConfidence: 4,
      notes:
        "Generated from Football Intelligence Resolver using team, GM, coach, and relationship data.",
    },

    organization: {
      ...defaultFootballIdentityProfile.organization,
      generalManager: resolvedIntelligence.generalManager?.name || "",
    },

    coaching: {
      ...defaultFootballIdentityProfile.coaching,
      headCoach: resolvedIntelligence.headCoach?.name || "",
    },

    // Identity resolution establishes the current organization and coaches; it
    // does not itself establish a team-specific positional draft preference.
    // Retain the neutral defaults until attributable behavioral evidence exists.
    positionPreferences: {
      ...defaultFootballIdentityProfile.positionPreferences,
    },
  };
}

  return footballIdentityProfiles[teamAbbr] || defaultFootballIdentityProfile;
}

export function getPositionPreference(teamAbbr, position) {
  const identity = getFootballIdentity(teamAbbr);

  return identity.positionPreferences?.[position] || 5;
}

export function getArchetypeFitBonus(teamAbbr, player) {
  const identity = getFootballIdentity(teamAbbr);

  if (!player?.archetype) return 1;

  const archetypePreference =
    identity.archetypePreferences?.[player.position]?.[player.archetype] || 5;

  if (archetypePreference >= 8) {
    return 1.04;
  }

  if (archetypePreference <= 3) {
    return 0.98;
  }

  return 1;
}
