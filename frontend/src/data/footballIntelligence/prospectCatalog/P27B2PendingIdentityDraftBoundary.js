/*
 * P27-B2 runtime protection for five issued but unauthorized
 * canonical identities.
 *
 * Does not grant mapping, activation, PE, or draft eligibility.
 * Does not change the existing eligibility policy for other players.
 */

export const P27B2_PENDING_IDENTITIES = Object.freeze([
  ["prospect:IEXLNkxigeVrfDkoFA5Tmg", "app-prospect:2027:keon-sabb"],
  ["prospect:QW_VoKSllDeBM0Ue_05qIQ", "app-prospect:2027:koi-perich"],
  ["prospect:j9Xhb7lQr_DBhK0wlndMPQ", "app-prospect:2027:yhonzae-pierre"],
  ["prospect:zAJM4OYddOqmj3RXwk_Y0w", "app-prospect:2027:corey-myrick"],
  ["prospect:d7afwODz6QvA0qmMe6APEg", "app-prospect:2027:t-j-moore"]
]);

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