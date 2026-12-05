/*
 * P27-B2 runtime protection for the five issued canonical identities.
 *
 * BETA-13 Gate 5 (owner authorization 2026-12-05): each issued mapping was reviewed against
 * official roster evidence, eligibility, collisions and duplicates and authorized for the
 * runtime (LBHT_MDS_P27B2_IDENTITY_RESOLUTION_20261205.md). An issued identity without an
 * authorization record stays blocked (fail closed).
 *
 * Does not change canonical FID issuance or the existing eligibility policy for other players.
 */

// Issued canonical identifier -> application reference (P27B_B2_RC4 issuance reconciliation).
export const P27B2_ISSUED_IDENTITIES = Object.freeze([
  ["prospect:IEXLNkxigeVrfDkoFA5Tmg", "app-prospect:2027:keon-sabb"],
  ["prospect:QW_VoKSllDeBM0Ue_05qIQ", "app-prospect:2027:koi-perich"],
  ["prospect:j9Xhb7lQr_DBhK0wlndMPQ", "app-prospect:2027:yhonzae-pierre"],
  ["prospect:zAJM4OYddOqmj3RXwk_Y0w", "app-prospect:2027:corey-myrick"],
  ["prospect:d7afwODz6QvA0qmMe6APEg", "app-prospect:2027:t-j-moore"]
]);

const A = (canonicalId, ref, displayName, position, program, eligibility, evidenceUrl) => Object.freeze({
  canonicalProspectId: canonicalId,
  applicationProspectRef: ref,
  displayName,
  position,
  program,
  eligibility,
  evidenceUrl,
  decision: "AUTHORIZED_FOR_RUNTIME",
  authorizedBy: "OWNER",
  authorizationRef: "LBHT_MDS_GATE5_V49_OWNER_AUTHORIZATION_20261205",
  authorizedAt: "2026-12-05",
});

export const P27B2_IDENTITY_AUTHORIZATIONS = Object.freeze({
  "app-prospect:2027:yhonzae-pierre": A("prospect:j9Xhb7lQr_DBhK0wlndMPQ", "app-prospect:2027:yhonzae-pierre", "Yhonzae Pierre", "EDGE", "Alabama", "Senior in 2026; first college season 2023", "https://rolltide.com/sports/football/roster/yhonzae-pierre/17470"),
  "app-prospect:2027:keon-sabb": A("prospect:IEXLNkxigeVrfDkoFA5Tmg", "app-prospect:2027:keon-sabb", "Keon Sabb", "S", "Alabama", "Fifth (final) college season in 2026; previously Michigan", "https://rolltide.com/sports/football/roster/keon-sabb/17478"),
  "app-prospect:2027:koi-perich": A("prospect:QW_VoKSllDeBM0Ue_05qIQ", "app-prospect:2027:koi-perich", "Koi Perich", "DB", "Oregon", "Junior in 2026 (Minnesota 2024-25); three seasons removed from high school", "https://goducks.com/sports/football/roster/koi-perich/18350"),
  "app-prospect:2027:t-j-moore": A("prospect:d7afwODz6QvA0qmMe6APEg", "app-prospect:2027:t-j-moore", "T.J. Moore", "WR", "Clemson", "Junior in 2026 (Tampa Catholic HS)", "https://clemsontigers.com/sports/football/roster"),
  "app-prospect:2027:corey-myrick": A("prospect:zAJM4OYddOqmj3RXwk_Y0w", "app-prospect:2027:corey-myrick", "Corey Myrick", "S", "Clemson", "Junior in 2026 (Marshall 2024, Southern Miss 2025)", "https://clemsontigers.com/sports/football/roster/player/corey-myrick"),
});

// Issued identities without an authorization record (empty after Gate 5).
export const P27B2_PENDING_IDENTITIES = Object.freeze(
  P27B2_ISSUED_IDENTITIES.filter(([, ref]) => !P27B2_IDENTITY_AUTHORIZATIONS[ref])
);

const blocked = new Set(P27B2_PENDING_IDENTITIES.flat());

const fields = [
  "canonicalProspectId",
  "canonical_prospect_id",
  "applicationProspectRef",
  "application_prospect_ref",
  "canonicalId",
  "canonical_id"
];

export function isP27B2PendingIdentity(player) {
  if (!player || typeof player !== "object") return false;

  const records = [
    player,
    player.identity,
    player.canonicalIdentity,
    player.prospectIdentity,
    player.canonical
  ];

  return records.some(
    record => record && typeof record === "object" &&
      fields.some(field =>
        typeof record[field] === "string" &&
        blocked.has(record[field])
      )
  );
}

export function filterP27B2PendingIdentities(players) {
  if (!Array.isArray(players)) return [];
  return players.filter(player => !isP27B2PendingIdentity(player));
}

export function validateP27B2RuntimeSelection(player, availablePlayers) {
  if (!player || player.id == null) {
    return { allowed: false, reason: "INVALID_PLAYER" };
  }

  if (isP27B2PendingIdentity(player)) {
    return { allowed: false, reason: "PENDING_MAPPING_AUTHORIZATION" };
  }

  if (!Array.isArray(availablePlayers)) {
    return { allowed: false, reason: "POOL_UNAVAILABLE" };
  }

  const match = availablePlayers.find(
    candidate =>
      candidate?.id != null &&
      String(candidate.id) === String(player.id)
  );

  if (!match) {
    return { allowed: false, reason: "NOT_IN_AVAILABLE_POOL" };
  }

  if (isP27B2PendingIdentity(match)) {
    return { allowed: false, reason: "PENDING_MAPPING_AUTHORIZATION" };
  }

  return { allowed: true, reason: "EXISTING_POOL_POLICY" };
}
