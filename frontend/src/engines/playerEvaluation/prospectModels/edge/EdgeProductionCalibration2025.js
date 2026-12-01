export const EDGE_PRODUCTION_CALIBRATION_VERSION =
  "EDGE-PRODUCTION-CALIBRATION-2025-FBS-EXPLICIT-EDGE-DISRUPTION-1.0.0";

export const EDGE_PRODUCTION_CALIBRATION_SOURCE = Object.freeze({
  publisher: "cfbstats.com",
  season: 2025,
  competitionLevel: "FBS",
  sacksUrl: "https://cfbstats.com/2025/leader/national/player/split01/category20/sort01.html",
  tacklesForLossUrl: "https://cfbstats.com/2025/leader/national/player/split01/category21/sort01.html",
  accessDate: "2026-09-13",
  selection:
    "Bounded explicit edge-aligned 2025 FBS disruption cohort using source positions DE, OLB, EDG, or BAN with both sacks/game and tackles-for-loss/game visible in the national leader tables.",
  limitations: Object.freeze([
    "This is a bounded productive-edge reference cohort, not the full population of FBS edge defenders.",
    "Source position labels are retained only when explicitly edge-aligned (DE, OLB, EDG, BAN); ambiguous DL/LB rows are excluded.",
    "The reference cohort is provisional and is not calibrated to NFL outcomes.",
    "Pressures and snap-level efficiency are not available for the full cohort and therefore are not included in V1.",
  ]),
});

export const EDGE_PRODUCTION_REFERENCE_COHORT = Object.freeze([
  Object.freeze({ name: "Nadame Tucker", sourcePosition: "DE", games: 13, sacks: 14.5, sacksPerGame: 1.12, tacklesForLoss: 21.0, tacklesForLossPerGame: 1.62 }),
  Object.freeze({ name: "David Bailey", sourcePosition: "OLB", games: 14, sacks: 14.5, sacksPerGame: 1.04, tacklesForLoss: 19.5, tacklesForLossPerGame: 1.39 }),
  Object.freeze({ name: "Isaiah Smith", sourcePosition: "DE", games: 13, sacks: 8.5, sacksPerGame: 0.65, tacklesForLoss: 18.0, tacklesForLossPerGame: 1.39 }),
  Object.freeze({ name: "John Henry Daley", sourcePosition: "DE", games: 11, sacks: 11.5, sacksPerGame: 1.05, tacklesForLoss: 17.5, tacklesForLossPerGame: 1.59 }),
  Object.freeze({ name: "Nathan Voorhis", sourcePosition: "DE", games: 12, sacks: 12.0, sacksPerGame: 1.00, tacklesForLoss: 17.0, tacklesForLossPerGame: 1.42 }),
  Object.freeze({ name: "Zion Young", sourcePosition: "DE", games: 13, sacks: 6.5, sacksPerGame: 0.50, tacklesForLoss: 16.5, tacklesForLossPerGame: 1.27 }),
  Object.freeze({ name: "Caden Curry", sourcePosition: "DE", games: 14, sacks: 11.0, sacksPerGame: 0.79, tacklesForLoss: 16.5, tacklesForLossPerGame: 1.18 }),
  Object.freeze({ name: "Teitum Tuioti", sourcePosition: "OLB", games: 15, sacks: 9.5, sacksPerGame: 0.63, tacklesForLoss: 16.0, tacklesForLossPerGame: 1.07 }),
  Object.freeze({ name: "Will Heldt", sourcePosition: "DE", games: 13, sacks: 7.5, sacksPerGame: 0.58, tacklesForLoss: 15.5, tacklesForLossPerGame: 1.19 }),
  Object.freeze({ name: "Colin Simmons", sourcePosition: "EDG", games: 13, sacks: 12.0, sacksPerGame: 0.92, tacklesForLoss: 15.5, tacklesForLossPerGame: 1.19 }),
  Object.freeze({ name: "Keyshawn James-Newby", sourcePosition: "DE", games: 13, sacks: 9.0, sacksPerGame: 0.69, tacklesForLoss: 15.0, tacklesForLossPerGame: 1.15 }),
  Object.freeze({ name: "Cashius Howell", sourcePosition: "DE", games: 13, sacks: 11.5, sacksPerGame: 0.89, tacklesForLoss: 14.0, tacklesForLossPerGame: 1.08 }),
  Object.freeze({ name: "Donnie Smith", sourcePosition: "BAN", games: 14, sacks: 11.0, sacksPerGame: 0.79, tacklesForLoss: 13.5, tacklesForLossPerGame: 0.96 }),
  Object.freeze({ name: "Demarcus Hendricks", sourcePosition: "DE", games: 13, sacks: 8.5, sacksPerGame: 0.65, tacklesForLoss: 13.5, tacklesForLossPerGame: 1.04 }),
  Object.freeze({ name: "Gabe Jacas", sourcePosition: "OLB", games: 12, sacks: 11.0, sacksPerGame: 0.92, tacklesForLoss: 13.5, tacklesForLossPerGame: 1.13 }),
]);

export default Object.freeze({
  EDGE_PRODUCTION_CALIBRATION_VERSION,
  EDGE_PRODUCTION_CALIBRATION_SOURCE,
  EDGE_PRODUCTION_REFERENCE_COHORT,
});
