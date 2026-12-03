// BETA-09B3E governed offensive-line position designations (application level).
//
// Owner requirement (2026-12-03): use OT for tackles, OG for guards and C for centers wherever
// evidence supports it; support evidence-based secondary positions without duplicating records.
//
// This overlay sits beside P27GovernedPositionResolutions in the FIE application catalog. It does
// not rewrite canonical identities or official school taxonomy: the verified school label (for
// example "OL" on an official roster) is preserved as `schoolPosition` provenance, and the
// application database is not changed here (primary corrections are also listed in the separately
// authorized data-correction package, BETA09B3E_OL_DATA_CORRECTIONS).
//
// Evidence: dated position-specific boards captured 2026-12-02 in
// frontend/data/research-beta09b3c/positional/ol_sources.json (NFL Draft Buzz OT/OG/C boards,
// Ourlads 2027 previews, A to Z Sports OT/IOL, PFF early rankings, ClutchPoints, Yardbarker,
// Game Haus) and official athletics pages. Rules: a primary designation changes only with a strict
// majority of dated sources (or unanimous sources for a generic school label); a secondary
// position needs at least one source dated on or after 2026-07-01. A legitimate tackle is never
// reclassified on a split.
const SOURCES = Object.freeze({
  "ndb-ot": "NFL Draft Buzz 2027 OT rankings (updated 2026-11-18)",
  "ndb-og": "NFL Draft Buzz 2027 OG rankings (updated 2026-11-03)",
  "ndb-c": "NFL Draft Buzz 2027 C rankings (updated 2026-11-03)",
  "ourlads-ot": "Ourlads 2027 OT preview (2026-10-08)",
  "ourlads-og": "Ourlads 2027 OG preview (2026-10-08)",
  "ourlads-c": "Ourlads 2027 C preview (2026-10-08)",
  "atoz-ot": "A to Z Sports 2027 OT rankings (2026-07-27)",
  "atoz-iol": "A to Z Sports 2027 IOL rankings (2026-07-31)",
  "pff-ot": "PFF early 2027 OT rankings (2026-04-28)",
  "pff-iol": "PFF early 2027 IOL rankings (2026-04-28)",
  "yb-ot": "Yardbarker 2027 OT top 10 (2026-05-10)",
  "gamehaus-ot": "The Game Haus 2027 OT watchlist (2026-05-08)",
  "clutch-ol": "ClutchPoints 2027 OL top 10 (2026-08-29)",
});

const D = (ref, name, { position = null, secondaryPositions = [], basis, evidence }) => Object.freeze({
  applicationProspectRef: ref,
  displayName: name,
  position,
  secondaryPositions: Object.freeze(secondaryPositions),
  basis,
  evidence: Object.freeze(evidence.map((item) => Object.freeze({ ...item, source: SOURCES[item.sourceId] || item.source || item.sourceId }))),
});

export const PROSPECT_POSITION_DESIGNATIONS_VERSION = "BETA09B3E-OL-DESIGNATIONS-1.0.0";

export const PROSPECT_POSITION_DESIGNATIONS = Object.freeze({
  // Generic school label "OL" resolved by unanimous tackle evidence.
  "app-prospect:2027:pj-williams": D("app-prospect:2027:pj-williams", "PJ Williams", { position: "OT", basis: "SCHOOL_OL_RESOLVED_UNANIMOUS", evidence: [{ sourceId: "ndb-ot", listed: "OT 9" }, { sourceId: "ourlads-ot", listed: "OT 10" }, { sourceId: "atoz-ot", listed: "OT 6" }] }),
  "app-prospect:2027:melvin-siani": D("app-prospect:2027:melvin-siani", "Melvin Siani", { position: "OT", basis: "SCHOOL_OL_RESOLVED_UNANIMOUS", evidence: [{ sourceId: "ndb-ot", listed: "OT 12" }, { sourceId: "atoz-ot", listed: "OT 5" }, { source: "Texas Athletics game notes", listed: "RT and LT starts" }] }),
  // Split sources: the recorded tackle designation is kept; guard is a secondary position.
  "app-prospect:2027:anthonie-knapp": D("app-prospect:2027:anthonie-knapp", "Anthonie Knapp", { position: "OT", secondaryPositions: ["OG"], basis: "SCHOOL_OL_RESOLVED_RECORDED_TACKLE_KEPT_ON_SPLIT", evidence: [{ sourceId: "ourlads-ot", listed: "OT 14" }, { sourceId: "gamehaus-ot", listed: "OT" }, { sourceId: "ndb-og", listed: "OG 2" }, { sourceId: "atoz-iol", listed: "IOL 4 (moving to LG)" }] }),
  // Guard recorded as a tackle: both dated position boards list him at guard; official bio notes RG starts.
  "app-prospect:2027:brandon-baker": D("app-prospect:2027:brandon-baker", "Brandon Baker", { position: "OG", basis: "MAJORITY_GUARD_EVIDENCE", evidence: [{ sourceId: "ndb-og", listed: "OG 6" }, { sourceId: "ourlads-og", listed: "OG 4" }, { sourceId: "atoz-iol", listed: "IOL 7 (tackle moving to RG)" }, { source: "Texas Athletics official bio", listed: "2026 right-guard starts" }] }),
  // Generic interior label resolved: every source lists him at center.
  "app-prospect:2027:iapani-laloulu": D("app-prospect:2027:iapani-laloulu", "Iapani Laloulu", { position: "C", basis: "GENERIC_IOL_RESOLVED_UNANIMOUS", evidence: [{ sourceId: "ndb-c", listed: "C 2" }, { sourceId: "ourlads-c", listed: "C 1" }, { sourceId: "pff-iol", listed: "IOL 2" }, { sourceId: "atoz-iol", listed: "IOL 13" }] }),
  // Tackle recorded as interior: five of six sources list him at tackle; interior kept as secondary.
  "app-prospect:2027:austin-siereveld": D("app-prospect:2027:austin-siereveld", "Austin Siereveld", { position: "OT", secondaryPositions: ["IOL"], basis: "MAJORITY_TACKLE_EVIDENCE", evidence: [{ sourceId: "ndb-ot", listed: "OT 6" }, { sourceId: "pff-ot", listed: "OT 5" }, { sourceId: "ourlads-ot", listed: "OT 7" }, { sourceId: "yb-ot", listed: "OT 5" }, { sourceId: "gamehaus-ot", listed: "OT" }, { sourceId: "atoz-iol", listed: "IOL 6 (tackle moving to guard)" }] }),
  // Secondary positions only (recorded designation unchanged).
  "app-prospect:2027:carter-smith": D("app-prospect:2027:carter-smith", "Carter Smith", { secondaryPositions: ["IOL"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "atoz-iol", listed: "IOL 3 (projects inside, especially center)" }] }),
  "app-prospect:2027:cayden-green": D("app-prospect:2027:cayden-green", "Cayden Green", { secondaryPositions: ["IOL"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "atoz-iol", listed: "IOL 9 (guard and tackle experience)" }] }),
  "app-prospect:2027:mckale-boley": D("app-prospect:2027:mckale-boley", "McKale Boley", { secondaryPositions: ["OG"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "ourlads-og", listed: "OG 7" }] }),
  "app-prospect:2027:anthony-donkoh": D("app-prospect:2027:anthony-donkoh", "Anthony Donkoh", { secondaryPositions: ["OG"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "ourlads-og", listed: "OG 9" }] }),
  "app-prospect:2027:wilkin-formby": D("app-prospect:2027:wilkin-formby", "Wilkin Formby", { secondaryPositions: ["OG"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "ndb-og", listed: "OG 8" }] }),
  "app-prospect:2027:samson-okunlola": D("app-prospect:2027:samson-okunlola", "Samson Okunlola", { secondaryPositions: ["OT"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "ndb-ot", listed: "OT 14" }] }),
  "app-prospect:2027:joe-brunner": D("app-prospect:2027:joe-brunner", "Joe Brunner", { secondaryPositions: ["OT"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "ourlads-ot", listed: "OT 24" }] }),
  "app-prospect:2027:greg-johnson": D("app-prospect:2027:greg-johnson", "Greg Johnson", { secondaryPositions: ["C"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "ndb-c", listed: "C 1" }, { sourceId: "atoz-iol", listed: "IOL 2 (C/G)" }] }),
  "app-prospect:2027:justin-evans": D("app-prospect:2027:justin-evans", "Justin Evans", { secondaryPositions: ["OG"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "ourlads-og", listed: "OG 15" }] }),
  "app-prospect:2027:coen-echols": D("app-prospect:2027:coen-echols", "Coen Echols", { secondaryPositions: ["C"], basis: "SECONDARY_FROM_CURRENT_SOURCE", evidence: [{ sourceId: "ndb-c", listed: "C 11" }] }),
});

export function getProspectPositionDesignation(prospect) {
  const ref = prospect?.application_prospect_ref || prospect?.applicationProspectRef || null;
  return ref ? PROSPECT_POSITION_DESIGNATIONS[ref] || null : null;
}

// Applies the governed designation to a runtime prospect. The recorded/official label is kept as
// provenance; the record is never duplicated.
export function applyProspectPositionDesignation(prospect) {
  const designation = getProspectPositionDesignation(prospect);
  if (!designation || !prospect) return prospect;
  const position = designation.position || prospect.position;
  return {
    ...prospect,
    position,
    recordedPosition: prospect.recordedPosition || prospect.position,
    secondaryPositions: [...new Set([...(prospect.secondaryPositions || []), ...designation.secondaryPositions])].filter((value) => value !== position),
    positionDesignation: Object.freeze({ version: PROSPECT_POSITION_DESIGNATIONS_VERSION, basis: designation.basis, evidence: designation.evidence }),
  };
}
