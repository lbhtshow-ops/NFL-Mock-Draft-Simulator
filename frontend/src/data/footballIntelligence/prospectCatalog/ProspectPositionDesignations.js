// BETA-09B3E governed offensive-line position designations (application level), extended in BETA-13
// Gate 5 (owner-authorized 2026-12-05) to the defensive front under the same rules: generic DL -> DT
// on a strict majority of deduplicated dated publishers (each publisher counted once, by its latest
// observation; evidence in frontend/data/research-beta09b3c/positional/dl_sources.json and the dated
// boards under frontend/data/research-beta09b3c/boards), and DE/EDGE/DT secondary positions with at
// least one publisher dated on or after 2026-07-01. Secondary positions affect Big Board filters only;
// CPU valuation and team need read the primary position. Team fit gives a generic 'DL' a uniform
// roster-derived need and 'DT' the team-specific need path, so a primary DL -> DT change affects CPU
// drafting (validated: closer to market consensus, see the V49 defensive position report).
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

const D = (ref, name, { position = null, secondaryPositions = [], basis, evidence, confidence = null, support = null }) => Object.freeze({
  applicationProspectRef: ref,
  displayName: name,
  position,
  secondaryPositions: Object.freeze(secondaryPositions),
  basis,
  ...(confidence ? { confidence } : {}),
  ...(support ? { support } : {}),
  evidence: Object.freeze(evidence.map((item) => Object.freeze({ ...item, source: SOURCES[item.sourceId] || item.source || item.sourceId }))),
});

export const PROSPECT_POSITION_DESIGNATIONS_VERSION = "BETA13-GATE5-FRONT7-DESIGNATIONS-1.1.0";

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
  // BETA-13 Gate 5 (owner-authorized 2026-12-05): generic school DL -> DT where a strict majority of
  // publishers (each counted once, latest dated observation) list an interior role (CPU impact validated in V49).
  "app-prospect:2027:xavier-gilliam": D("app-prospect:2027:xavier-gilliam", "Xavier Gilliam", { position: "DT", basis: "MAJORITY_INTERIOR_EVIDENCE_DEDUPLICATED", confidence: "HIGH", support: "8 of 13 publishers", evidence: [{ source: "A to Z Sports (2026-11-25)", listed: "DT" }, { source: "DraftTek (2026-11-25)", listed: "DL3T" }, { source: "ESPN (2026-11-27)", listed: "DT" }, { source: "FOX Sports (2026-10-30)", listed: "DT" }, { source: "NFL.com (2026-10-15)", listed: "DT" }, { source: "Pro Football Network (2026-12-02)", listed: "DT" }, { source: "Sports Illustrated (2026-12-01)", listed: "DT" }, { source: "Yahoo Sports (2026-12-02)", listed: "DT" }] }),
  "app-prospect:2027:david-stone": D("app-prospect:2027:david-stone", "David Stone", { position: "DT", basis: "MAJORITY_INTERIOR_EVIDENCE_DEDUPLICATED", confidence: "HIGH", support: "8 of 13 publishers", evidence: [{ source: "A to Z Sports (2026-11-25)", listed: "DT" }, { source: "DraftTek (2026-11-25)", listed: "DL3T" }, { source: "ESPN (2026-11-11)", listed: "DT" }, { source: "NFL.com (2026-10-15)", listed: "DT" }, { source: "NFL Draft Buzz (2026-12-02)", listed: "DT" }, { source: "PFF (2026-04-28)", listed: "DI/IDL" }, { source: "Pro Football Network (2026-12-02)", listed: "DT" }, { source: "Sports Illustrated (2026-11-03)", listed: "DT" }] }),
  "app-prospect:2027:a-j-holmes-jr": D("app-prospect:2027:a-j-holmes-jr", "A.J. Holmes Jr.", { position: "DT", basis: "MAJORITY_INTERIOR_EVIDENCE_DEDUPLICATED", confidence: "HIGH", support: "7 of 10 publishers", evidence: [{ source: "A to Z Sports (2026-11-25)", listed: "DT" }, { source: "CBS Sports (2026-10-14)", listed: "DT" }, { source: "DraftTek (2026-11-25)", listed: "DL3T" }, { source: "ESPN (2026-11-27)", listed: "DT" }, { source: "PFF (2026-04-28)", listed: "DI/IDL" }, { source: "Pro Football Network (2026-12-01)", listed: "DT" }, { source: "Sports Illustrated (2026-12-01)", listed: "DT" }] }),
  "app-prospect:2027:ahmad-moten-sr": D("app-prospect:2027:ahmad-moten-sr", "Ahmad Moten Sr.", { position: "DT", basis: "MAJORITY_INTERIOR_EVIDENCE_DEDUPLICATED", confidence: "HIGH", support: "7 of 10 publishers", evidence: [{ source: "A to Z Sports (2026-11-25)", listed: "DT" }, { source: "CBS Sports (2026-10-14)", listed: "DT" }, { source: "DraftTek (2026-11-25)", listed: "DL3T" }, { source: "PFF (2026-04-28)", listed: "DI/IDL" }, { source: "Pro Football Network (2026-12-01)", listed: "DT" }, { source: "Sports Illustrated (2026-11-03)", listed: "DT" }, { source: "Yahoo Sports (2026-04-29)", listed: "DT" }] }),
  "app-prospect:2027:tavion-gadson": D("app-prospect:2027:tavion-gadson", "Tavion Gadson", { position: "DT", basis: "MAJORITY_INTERIOR_EVIDENCE_DEDUPLICATED", confidence: "MEDIUM-HIGH", support: "6 of 8 publishers", evidence: [{ source: "A to Z Sports (2026-07-21)", listed: "DT" }, { source: "CBS Sports (2026-10-14)", listed: "DT" }, { source: "DraftTek (2026-11-25)", listed: "DL3T" }, { source: "PFF (2026-04-28)", listed: "DI" }, { source: "Pro Football Network (2026-12-01)", listed: "DT" }, { source: "Sports Illustrated (2026-11-03)", listed: "DT" }] }),
  "app-prospect:2027:james-smith": D("app-prospect:2027:james-smith", "James Smith", { position: "DT", basis: "MAJORITY_INTERIOR_EVIDENCE_DEDUPLICATED", confidence: "MEDIUM", support: "3 of 4 publishers", evidence: [{ source: "A to Z Sports (2026-07-21)", listed: "DT" }, { source: "DraftTek (2026-11-25)", listed: "DL3T" }, { source: "Pro Football Network (2026-11-21)", listed: "DT" }] }),
  "app-prospect:2027:mateen-ibirogba": D("app-prospect:2027:mateen-ibirogba", "Mateen Ibirogba", { position: "DT", basis: "MAJORITY_INTERIOR_EVIDENCE_DEDUPLICATED", confidence: "MEDIUM", support: "3 of 5 publishers", evidence: [{ source: "A to Z Sports (2026-07-21)", listed: "DT" }, { source: "DraftTek (2026-11-25)", listed: "DL3T" }, { source: "Pro Football Network (2026-11-21)", listed: "DT" }] }),
  // BETA-13 Gate 5: defensive secondary positions (recorded primary unchanged; Big Board filters only).
  "app-prospect:2027:emmanuel-oyebadejo": D("app-prospect:2027:emmanuel-oyebadejo", "Emmanuel Oyebadejo", { secondaryPositions: ["DT"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM", evidence: [{ source: "Pro Football Network (2026-12-01)", listed: "DT/EDGE" }] }),
  "app-prospect:2027:kam-franklin": D("app-prospect:2027:kam-franklin", "Kam Franklin", { secondaryPositions: ["EDGE"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM-LOW", evidence: [{ source: "DraftTek (2026-11-25)", listed: "EDGE" }] }),
  "app-prospect:2027:jide-abasiri": D("app-prospect:2027:jide-abasiri", "Jide Abasiri", { secondaryPositions: ["DE"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM", evidence: [{ source: "DraftTek (2026-11-25)", listed: "DL5T" }] }),
  "app-prospect:2027:will-heldt": D("app-prospect:2027:will-heldt", "Will Heldt", { secondaryPositions: ["DE"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM", evidence: [{ source: "FOX Sports (2026-10-30)", listed: "DE" }, { source: "NFL Draft Buzz (2026-12-02)", listed: "DE" }] }),
  "app-prospect:2027:matayo-uiagalelei": D("app-prospect:2027:matayo-uiagalelei", "Matayo Uiagalelei", { secondaryPositions: ["DE"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM", evidence: [{ source: "FOX Sports (2026-10-30)", listed: "DE" }, { source: "NFL Draft Buzz (2026-12-02)", listed: "DE" }] }),
  "app-prospect:2027:john-henry-daley": D("app-prospect:2027:john-henry-daley", "John Henry Daley", { secondaryPositions: ["DE"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM", evidence: [{ source: "NFL Draft Buzz (2026-12-02)", listed: "DE" }] }),
  "app-prospect:2027:kelby-collins": D("app-prospect:2027:kelby-collins", "Kelby Collins", { secondaryPositions: ["DE"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM", evidence: [{ source: "DraftTek (2026-11-25)", listed: "DL5T" }, { source: "NFL Draft Buzz (2026-11-08)", listed: "DE" }] }),
  "app-prospect:2027:anthony-smith": D("app-prospect:2027:anthony-smith", "Anthony Smith", { secondaryPositions: ["DE"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM-LOW", evidence: [{ source: "NFL Draft Buzz (2026-11-08)", listed: "DE/ED" }] }),
  "app-prospect:2027:devan-thompkins": D("app-prospect:2027:devan-thompkins", "Devan Thompkins", { secondaryPositions: ["DE"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM", evidence: [{ source: "FOX Sports (2026-10-30)", listed: "DE" }, { source: "NFL Draft Buzz (2026-12-02)", listed: "DE" }] }),
  "app-prospect:2027:suntarine-perkins": D("app-prospect:2027:suntarine-perkins", "Suntarine Perkins", { secondaryPositions: ["EDGE"], basis: "SECONDARY_FROM_CURRENT_SOURCE", confidence: "MEDIUM", evidence: [{ source: "DraftTek (2026-11-25)", listed: "OLB" }, { source: "NFL Draft Buzz (2026-11-08)", listed: "LB/ED" }, { source: "Tankathon (2026-11-28)", listed: "LB/EDGE" }] }),
});

// BETA-13 Gate 5: proposals reviewed and NOT applied (kept for future scheme-aware evaluation or
// further evidence). Nothing in the runtime reads this table.
export const HELD_PROSPECT_POSITION_DESIGNATIONS = Object.freeze({
  "app-prospect:2027:francis-brewu": Object.freeze({ displayName: "Francis Brewu", proposed: "DL -> DE (5-technique)", decision: "OWNER_HOLD_2026-12-05", reason: "Engines collapse DE into EDGE for valuation and team fit; a 5-technique end could wrongly satisfy a pass-rush EDGE need. Kept for future scheme-aware evaluation.", deduplicatedEvidence: "interior 4 of 7 publishers; 5-technique/DE 1", evidence: Object.freeze([{ source: "A to Z Sports (2026-07-21)", listed: "DT" }, { source: "CBS Sports (2026-10-14)", listed: "DT" }, { source: "PFF (2026-04-28)", listed: "DI" }, { source: "Pro Football Network (2026-11-21)", listed: "DT" }, { source: "DraftTek (2026-11-25)", listed: "DL5T" }]) }),
  "app-prospect:2027:mateen-ibirogba": Object.freeze({ displayName: "Mateen Ibirogba", proposed: "secondary EDGE", decision: "HELD_INSUFFICIENT_EVIDENCE", reason: "no dated (on or after 2026-07-01) publisher lists an EDGE role; only NFL Draft Buzz lists DE" }),
  "app-prospect:2027:sammy-omosigho": Object.freeze({ displayName: "Sammy Omosigho", proposed: "secondary EDGE", decision: "HELD_INSUFFICIENT_EVIDENCE", reason: "all six dated publishers and the official UCLA roster list LB; no edge designation found" }),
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
