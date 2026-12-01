export const defaultTeamAIProfile = {
  teamBuildingStyle: "balanced",
  competitiveWindow: "middle",
  aggression: 5,
  bpaPreference: 6,
  needPreference: 6,
  tradeUpWillingness: 5,
  tradeDownWillingness: 5,
  premiumPickProtection: 6,
  futurePickValue: 5,

  positionalPriorities: {
    // Neutral fallback only. Premium positional value, derived roster needs and
    // evidence-backed team preferences are applied by their own engines. A
    // blanket premium-position boost here double-counted those signals for the
    // 29 clubs without an explicit transitional profile.
    QB: 5,
    RB: 5,
    WR: 5,
    TE: 5,
    OT: 5,
    IOL: 5,
    DE: 5,
    DT: 5,
    LB: 5,
    CB: 5,
    S: 5,
  },

  earlyRoundAvoid: [],
  draftNotes: [],
};

export const teamAIProfiles = {
  Ravens: {
    ...defaultTeamAIProfile,
    teamBuildingStyle: "best-player-available",
    competitiveWindow: "contender",
    aggression: 6,
    bpaPreference: 9,
    needPreference: 6,
    tradeDownWillingness: 8,
    premiumPickProtection: 7,
    positionalPriorities: {
      ...defaultTeamAIProfile.positionalPriorities,
      DE: 9,
      CB: 9,
      OT: 8,
      WR: 7,
      IOL: 7,
    },
    draftNotes: [
      "Values best player available.",
      "Comfortable trading back.",
      "Prioritizes premium positions and roster depth."
    ],
  },

  Rams: {
    ...defaultTeamAIProfile,
    teamBuildingStyle: "aggressive",
    competitiveWindow: "contender",
    aggression: 8,
    bpaPreference: 7,
    needPreference: 7,
    tradeUpWillingness: 8,
    tradeDownWillingness: 4,
    premiumPickProtection: 5,
    futurePickValue: 3,
    positionalPriorities: {
      ...defaultTeamAIProfile.positionalPriorities,
      QB: 8,
      WR: 8,
      DE: 8,
      OT: 7,
      CB: 7,
    },
    draftNotes: [
      "More willing to move aggressively.",
      "Values immediate impact.",
      "Less protective of future picks."
    ],
  },

  Steelers: {
    ...defaultTeamAIProfile,
    teamBuildingStyle: "physical-conservative",
    competitiveWindow: "middle",
    aggression: 4,
    bpaPreference: 7,
    needPreference: 7,
    tradeUpWillingness: 4,
    tradeDownWillingness: 5,
    premiumPickProtection: 9,
    positionalPriorities: {
      ...defaultTeamAIProfile.positionalPriorities,
      OT: 9,
      IOL: 8,
      CB: 8,
      DE: 8,
      WR: 7,
    },
    draftNotes: [
      "Protective of premium picks.",
      "Leans toward physical roster building.",
      "Less likely to make aggressive trades."
    ],
  },
};

const teamAIProfileKeysByAbbreviation = {
  BAL: "Ravens",
  LAR: "Rams",
  PIT: "Steelers",
};

export const getTeamAIProfile = (team) => {
  const abbreviation = String(team?.abbreviation || "")
    .trim()
    .toUpperCase();

  const profileKey =
    teamAIProfileKeysByAbbreviation[abbreviation] ||
    team?.name;

  return teamAIProfiles[profileKey] || defaultTeamAIProfile;
};
