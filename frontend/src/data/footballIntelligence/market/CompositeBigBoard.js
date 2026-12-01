// P28 Gate A — compact, browser-safe market board projection.
//
import { P28_MARKET_EXPANSION_OBSERVATIONS, P28_MARKET_EXPANSION_SOURCES, P28_MARKET_QUARANTINED_OBSERVATIONS } from "./P28MarketBoardExpansion.js";

// These are market observations, not LBHT grades. The Bleacher Report board is
// a direct cached publisher document. The Brugler list is an attributed
// secondary report of The Athletic's board and remains labelled as such.

export const P28_MARKET_BOARD_SOURCES = Object.freeze([
  Object.freeze({
    id: "br-scouting-department-2026-09-22",
    publisher: "Bleacher Report",
    analystGroup: "B/R NFL Scouting Department",
    publishedAt: "2026-09-22",
    freshnessDaysAtProjection: 65,
    acquiredAt: "2026-11-26T05:24:37.533Z",
    sourceClassification: "DIRECT_PUBLISHER_BIG_BOARD",
    href: "https://bleacherreport.com/articles/25501097-br-nfl-scouting-depts-updated-2027-nfl-draft-big-board",
    coverage: Object.freeze({ ranked: 50, truncated: false }),
  }),
  ...P28_MARKET_EXPANSION_SOURCES,
  Object.freeze({
    id: "brugler-via-br-2026-11-12",
    publisher: "Bleacher Report",
    attributedPublisher: "The Athletic",
    analystGroup: "Dane Brugler",
    publishedAt: "2026-11-12",
    freshnessDaysAtProjection: 14,
    acquiredAt: "2026-11-25T04:19:01.115Z",
    sourceClassification: "SECONDARY_ATTRIBUTED_BIG_BOARD_REPORT",
    href: "https://bleacherreport.com/articles/25532570-arch-manning-plummets-new-nfl-draft-2027-big-board-rankings-released-dane-brugler",
    coverage: Object.freeze({ ranked: 11, reportedBoardSize: 50, truncated: true }),
  }),
]);

const BR_BOARD = [
  "Jeremiah Smith", "Leonard Moore", "Colin Simmons", "Darian Mensah", "Dylan Stewart",
  "Jamari Johnson", "Cam Coleman", "Will Echoles", "Ashton Hampton", "Jordan Seaton",
  "Jadan Baugh", "David Stone", "Dante Moore", "Trinidad Chambliss", "Trey'Dez Green",
  "Yhonzae Pierre", "Arch Manning", "Ahmad Hardy", "Will Heldt", "Deuce Alexander",
  "Kewan Lacy", "Zabien Brown", "Anthonie Knapp", "Ellis Robinson IV", "Brauntae Johnson",
  "Nick Marsh", "Trevor Goosby", "Charlie Becker", "Kenyatta Jackson", "Ryan Coleman-Williams",
  "Trevor Lauck", "Boubacar Traore", "Chris Cole", "CJ Carr", "Jyaire Hill",
  "Jayden Maiava", "Kade Pieper", "A'Mauri Washington", "KJ Bolden", "Reed Harris",
  "Whit Weeks", "Peyton Bowen", "Hollywood Smothers", "Samson Okunlola", "Matayo Uiagalelei",
  "Ahmad Moten Sr.", "Drew Mestemaker", "Kyngstonn Viliamu-Asa", "Greg Johnson", "Kelley Jones",
];

const BRUGLER_REPORTED = [
  "Jeremiah Smith", "Drew Mestemaker", "Colin Simmons", "Leonard Moore", "Charlie Becker",
  "Xavier Gilliam", "Dylan Stewart", "Jordan Seaton", "Chris Cole", "CJ Carr",
];

export const P28_BASE_MARKET_OBSERVATIONS = Object.freeze([
  ...BR_BOARD.map((displayName, index) => Object.freeze({ sourceId: P28_MARKET_BOARD_SOURCES[0].id, displayName, rank: index + 1, position: null, school: null, identityStatus: "MARKET_IDENTITY_ONLY" })),
  ...BRUGLER_REPORTED.map((displayName, index) => Object.freeze({ sourceId: "brugler-via-br-2026-11-12", displayName, rank: index + 1, position: null, school: null, identityStatus: "MARKET_IDENTITY_ONLY" })),
  Object.freeze({ sourceId: "brugler-via-br-2026-11-12", displayName: "Arch Manning", rank: 25, position: "QB", school: "Texas", identityStatus: "MARKET_IDENTITY_ONLY" }),
]);

const normalizeName = value => String(value || "")
  .normalize("NFKD")
  .replace(/[’‘]/g, "'")
  .replace(/[^a-zA-Z0-9]+/g, " ")
  .trim()
  .toLowerCase();
const normalizePosition = value => {
  const position = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (["DL", "DL1T", "DL3T"].includes(position)) return "DT";
  if (["DE"].includes(position)) return "EDGE";
  if (["OG", "OC", "OL"].includes(position)) return "IOL";
  return position;
};
const collisionPosition = new Map([[normalizeName("Jamari Johnson"), "TE"]]);

const observations = new Map();
const addBoard = (names, sourceId) => names.forEach((name, index) => {
  const nameKey = normalizeName(name);
  const key = collisionPosition.has(nameKey) ? `${nameKey}|${collisionPosition.get(nameKey)}` : nameKey;
  const list = observations.get(key) || [];
  list.push(Object.freeze({ sourceId, rank: index + 1 }));
  observations.set(key, list);
});
addBoard(BR_BOARD, P28_MARKET_BOARD_SOURCES[0].id);
const bruglerSourceId = "brugler-via-br-2026-11-12";
addBoard(BRUGLER_REPORTED, bruglerSourceId);
// P30: retain qualified market observations even while identity/eligibility is
// unresolved. They remain non-draftable until the population pipeline admits
// the prospect, but automatically rank the prospect once that identity arrives.
for (const observation of [...P28_MARKET_EXPANSION_OBSERVATIONS, ...P28_MARKET_QUARANTINED_OBSERVATIONS]) {
  const unresolved = observation.identityStatus === "UNRESOLVED_EXTERNAL_IDENTITY";
  const key = unresolved
    ? `${normalizeName(observation.displayName)}|${normalizePosition(observation.position)}`
    : observation.identityKey || normalizeName(observation.displayName);
  const list = observations.get(key) || [];
  list.push(Object.freeze({ sourceId: observation.sourceId, rank: observation.rank }));
  observations.set(key, list);
}
// The secondary report explicitly identifies Manning as No. 25.
observations.set(normalizeName("Arch Manning"), Object.freeze([
  ...(observations.get(normalizeName("Arch Manning")) || []),
  Object.freeze({ sourceId: bruglerSourceId, rank: 25 }),
]));

const median = ranks => {
  const sorted = [...ranks].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export function resolveCompositeMarketProfile(player) {
  const name = player?.name || player?.displayName;
  const nameKey = normalizeName(name);
  const positionKey = normalizePosition(player?.position);
  const sourceRanks = observations.get(`${nameKey}|${positionKey}`) || observations.get(nameKey) || [];
  if (!sourceRanks.length) {
    const legacyRank = Number(player?.rank || player?.rankings?.overall);
    return Object.freeze({
      status: "LEGACY_INVENTORY_ONLY",
      compositeRank: null,
      marketRange: null,
      sourceRanks: Object.freeze([]),
      independentGroupCount: 0,
      legacyRank: Number.isFinite(legacyRank) ? legacyRank : null,
      stockMovement: "UNAVAILABLE",
      eligibilityStatus: player?.eligibilityStatus || player?.draftEligibility || "NOT_ESTABLISHED_BY_MARKET_SOURCE",
    });
  }

  const ranks = sourceRanks.map(item => item.rank);
  const independentGroupCount = new Set(sourceRanks.map(item => {
    const source = P28_MARKET_BOARD_SOURCES.find(candidate => candidate.id === item.sourceId);
    return source?.analystGroup;
  }).filter(Boolean)).size;
  const compositeRank = median(ranks);
  const best = Math.min(...ranks);
  const worst = Math.max(...ranks);
  const isArchManning = normalizeName(name) === normalizeName("Arch Manning");
  return Object.freeze({
    status: independentGroupCount >= 2 ? "CORROBORATED_MARKET_COMPOSITE" : "SINGLE_SOURCE_MARKET_SIGNAL",
    compositeRank,
    marketRange: Object.freeze({ best, worst, spread: worst - best }),
    sourceRanks: Object.freeze(sourceRanks),
    independentGroupCount,
    legacyRank: Number.isFinite(Number(player?.rank)) ? Number(player.rank) : null,
    stockMovement: isArchManning
      ? Object.freeze({ direction: "FALLING", previousRank: 3, currentRank: 25, basis: "DANE_BRUGLER_PRESEASON_TO_2026_11_12_REPORTED" })
      : "UNAVAILABLE",
    eligibilityStatus: player?.eligibilityStatus || player?.draftEligibility || "NOT_ESTABLISHED_BY_MARKET_SOURCE",
  });
}

export function compareByMarketBoard(left, right) {
  const a = resolveCompositeMarketProfile(left);
  const b = resolveCompositeMarketProfile(right);
  const order = { CORROBORATED_MARKET_COMPOSITE: 0, SINGLE_SOURCE_MARKET_SIGNAL: 1, LEGACY_INVENTORY_ONLY: 2 };
  return (order[a.status] - order[b.status])
    || ((a.compositeRank ?? a.legacyRank ?? 9999) - (b.compositeRank ?? b.legacyRank ?? 9999));
}

export function marketRankLabel(profile) {
  if (profile?.status === "CORROBORATED_MARKET_COMPOSITE") return String(profile.compositeRank).replace(".5", "½");
  if (profile?.status === "SINGLE_SOURCE_MARKET_SIGNAL") return `S${profile.compositeRank}`;
  return profile?.legacyRank ? `L${profile.legacyRank}` : "—";
}
