// src/engines/shared/getCanonicalPlayerId.js

function validPlayerId(value) {
  return value !== null && value !== undefined &&
    (typeof value !== "string" || value.trim() !== "") &&
    (typeof value !== "number" || Number.isFinite(value));
}

export function getCanonicalPlayerId(player = {}) {
  const candidates = [
    player?.canonicalIdentifier,
    player?.canonicalId,
    player?.playerId,
    player?.prospectId,
    player?.id,
    player?.record?.playerId,
  ];
  return candidates.find(validPlayerId) ?? null;
}

export default getCanonicalPlayerId;