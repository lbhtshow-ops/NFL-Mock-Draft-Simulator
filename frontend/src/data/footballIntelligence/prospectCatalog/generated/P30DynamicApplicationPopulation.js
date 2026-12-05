// Generated activation boundary for qualified application-level prospects.
// This is deliberately not a canonical FID identity or composite-rank grant.
import qualifiedPopulation from "../../../../../data/p31g-qualified-application-population.json" with { type: "json" };
import beta09b3cExpansion from "../../../../../data/beta09b3c-qualified-application-expansion.json" with { type: "json" };
// BETA-13 Gate 5 (owner-authorized 2026-12-05): four official-roster-verified additions.
import beta13Gate5Additions from "../../../../../data/beta13-gate5-inventory-additions.json" with { type: "json" };

const sourceFor = (row) => {
  if (row.candidateRef?.startsWith("beta13g5-")) return { sourceId: beta13Gate5Additions.qualificationDecisionRef, sourceDate: "2026-12-05", verifiedAt: "2026-12-05T00:00:00.000Z" };
  if (row.candidateRef?.startsWith("beta09b3c-")) return { sourceId: beta09b3cExpansion.qualificationDecisionRef, sourceDate: "2026-12-02", verifiedAt: "2026-12-02T00:00:00.000Z" };
  return { sourceId: qualifiedPopulation.qualificationDecisionRef, sourceDate: "2026-11-28", verifiedAt: "2026-11-28T17:54:04.444Z" };
};

export const P30_DYNAMIC_APPLICATION_POPULATION = Object.freeze(
  [...qualifiedPopulation.rows, ...beta09b3cExpansion.rows, ...beta13Gate5Additions.rows].map((row) => {
    const source = sourceFor(row);
    return Object.freeze({
      ...row,
      source: Object.freeze({
        sourceId: source.sourceId,
        publisher: "LBHT FIE governed qualification",
        sourceClassification: "QUALIFIED_APPLICATION_IDENTITY",
        sourceDate: source.sourceDate,
        draftYear: row.draftYear,
      }),
      verifiedAt: source.verifiedAt,
    });
  }),
);
export const P30_DYNAMIC_APPLICATION_POPULATION_VERSION = "BETA13-GATE5-DYNAMIC-POPULATION-3.1.0";
