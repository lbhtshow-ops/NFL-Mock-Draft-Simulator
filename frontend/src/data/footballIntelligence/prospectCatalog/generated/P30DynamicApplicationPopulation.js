// Generated activation boundary for qualified application-level prospects.
// This is deliberately not a canonical FID identity or composite-rank grant.
import qualifiedPopulation from "../../../../../data/p31g-qualified-application-population.json" with { type: "json" };

export const P30_DYNAMIC_APPLICATION_POPULATION = Object.freeze(
  qualifiedPopulation.rows.map((row) => Object.freeze({
    ...row,
    source: Object.freeze({
      sourceId: qualifiedPopulation.qualificationDecisionRef,
      publisher: "LBHT FIE governed qualification",
      sourceClassification: "QUALIFIED_APPLICATION_IDENTITY",
      sourceDate: "2026-11-28",
      draftYear: row.draftYear,
    }),
    verifiedAt: "2026-11-28T17:54:04.444Z",
  })),
);
export const P30_DYNAMIC_APPLICATION_POPULATION_VERSION = "P31G-DYNAMIC-POPULATION-2.0.0";
