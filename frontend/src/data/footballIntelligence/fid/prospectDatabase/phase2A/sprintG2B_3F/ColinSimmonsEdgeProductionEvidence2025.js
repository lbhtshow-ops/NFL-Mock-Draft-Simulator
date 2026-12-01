export const COLIN_SIMMONS_EDGE_PRODUCTION_EVIDENCE_VERSION =
  "FID-G2B-3F-COLIN-SIMMONS-EDGE-PRODUCTION-EVIDENCE-1.0.0";

export const COLIN_SIMMONS_EDGE_PRODUCTION_EVIDENCE_2025 = Object.freeze({
  contract: "GovernedFidSupplementalProspectProductionEvidence",
  version: COLIN_SIMMONS_EDGE_PRODUCTION_EVIDENCE_VERSION,
  candidateRef: "intake-candidate:2027:colin-simmons",
  prospectName: "Colin Simmons",
  position: "EDGE",
  season: 2025,
  competitionLevel: "FBS",
  statistics: Object.freeze({
    games: 13,
    sacks: 12,
    tacklesForLoss: 15.5,
  }),
  sourceRefs: Object.freeze([
    "https://cfbstats.com/2025/leader/national/player/split01/category20/sort01.html",
    "https://cfbstats.com/2025/leader/national/player/split01/category21/sort01.html",
  ]),
  evidenceRefs: Object.freeze([
    "evidence:2027:g2b3f:colin-simmons:2025-sacks",
    "evidence:2027:g2b3f:colin-simmons:2025-tackles-for-loss",
  ]),
  provenance: Object.freeze({
    publisher: "cfbstats.com",
    accessDate: "2026-09-13",
    sourceClassification: "PUBLIC_STATISTICAL_REFERENCE",
    reviewStatus: "ACCEPTED_BOUNDED_FACTUAL",
    supportedClaims: Object.freeze([
      "2025 games played",
      "2025 sacks",
      "2025 tackles for loss",
    ]),
  }),
  limitations: Object.freeze([
    "This supplemental record adds only explicitly published factual production totals.",
    "It does not authorize a trait, athletic, Football IQ, or pass-rush technique grade.",
    "Pressure and snap-level disruption data remain unavailable in this evidence record.",
  ]),
});

export default COLIN_SIMMONS_EDGE_PRODUCTION_EVIDENCE_2025;
