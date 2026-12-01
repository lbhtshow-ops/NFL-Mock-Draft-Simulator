import runtimeIndex from "../data/runtime/P28RuntimePlayerPerformanceIndex.json" with { type: "json" };

function normalizeName(name = "") {
  return name.toLowerCase().replaceAll(".", "").replaceAll("'", "").replaceAll("-", " ").replace(/\s+/g, " ").trim();
}

export const playerPerformanceIndex = runtimeIndex;

function profile(lookup, key) {
  if (!key) return null;
  const index = runtimeIndex.lookups?.[lookup]?.[key];
  return Number.isInteger(index) ? runtimeIndex.profiles?.[index] || null : null;
}

export function getPlayerPerformanceProfile(player = {}) {
  const historicalProfile = player?.historicalEvaluationEvidence?.performanceProfile ?? null;
  if (historicalProfile) return { ...historicalProfile, matchedBy: "historicalPregameEvidence" };

  const playerId = player?.playerId || player?.identity?.playerId || player?.id || null;
  const playerName = player?.identity?.playerName || player?.name || null;
  const normalizedName = normalizeName(playerName);
  const team = player?.identity?.team || player?.team || null;
  const matches = [
    ["playerId", playerId, "playerId"],
    ["teamName", `${team}-${playerName}`, "teamName"],
    ["teamNormalizedName", `${team}-${normalizedName}`, "teamNormalizedName"],
    ["normalizedName", normalizedName, "normalizedName"],
  ];
  for (const [lookup, key, matchedBy] of matches) {
    const result = profile(lookup, key);
    if (result) return { ...result, matchedBy };
  }
  return null;
}

export default { playerPerformanceIndex, getPlayerPerformanceProfile };
