// Generated activation boundary for qualified application-level prospects.
// This is deliberately not a canonical FID identity or composite-rank grant.
import qualifiedPopulation from "../../../../../data/p31g-qualified-application-population.json" with { type: "json" };
import beta09b3cExpansion from "../../../../../data/beta09b3c-qualified-application-expansion.json" with { type: "json" };

export const P30_DYNAMIC_APPLICATION_POPULATION = Object.freeze(
  [...qualifiedPopulation.rows, ...beta09b3cExpansion.rows].map((row) => Object.freeze({
    ...row,
    source: Object.freeze({
      sourceId: row.candidateRef?.startsWith("beta09b3c-")
        ? beta09b3cExpansion.qualificationDecisionRef
        : qualifiedPopulation.qualificationDecisionRef,
      publisher: "LBHT FIE governed qualification",
      sourceClassification: "QUALIFIED_APPLICATION_IDENTITY",
      sourceDate: row.candidateRef?.startsWith("beta09b3c-") ? "2026-12-02" : "2026-11-28",
      draftYear: row.draftYear,
    }),
    verifiedAt: row.candidateRef?.startsWith("beta09b3c-") ? "2026-12-02T00:00:00.000Z" : "2026-11-28T17:54:04.444Z",
  })),
);
export const P30_DYNAMIC_APPLICATION_POPULATION_VERSION = "BETA09B3C-DYNAMIC-POPULATION-3.0.0";
