/**
 * MDS Trade Intelligence Engine — RC1 extraction boundary.
 *
 * Ownership: Mock Draft Simulator.
 * RC1 intentionally preserves the legacy Trade AI v1 market-value behavior.
 * Future Trade Intelligence sprints may add team context, leverage, scarcity,
 * organizational philosophy, and FIE context behind this MDS-owned boundary.
 */

export const MDS_TRADE_INTELLIGENCE_VERSION = "MDS-TRADE-INTELLIGENCE-V1-RC1";

export function getMDSTradePickValue(pick, tradeValueChart) {
  if (!pick?.draft_pick) return 0;

  if (pick.isFuturePick) {
    const futurePickValues = {
      1: 40, 2: 72, 3: 112, 4: 152, 5: 190, 6: 225, 7: 255,
    };
    const discountedPickNumber = futurePickValues[pick.draft_pick.round];
    return tradeValueChart?.[2025]?.[discountedPickNumber] || 0;
  }

  return tradeValueChart?.[2025]?.[pick.draft_pick.pick_number] || 0;
}

export function evaluateMDSTrade(userPicks = [], cpuPicks = [], tradeValueChart = {}) {
  const sumValues = (picks) =>
    picks.reduce((sum, pick) => sum + getMDSTradePickValue(pick, tradeValueChart), 0);

  const userGivesValue = sumValues(userPicks);
  const cpuGivesValue = sumValues(cpuPicks);

  const userBestPick = Math.min(
    ...userPicks.filter((pick) => !pick.isFuturePick).map((pick) => pick.draft_pick.pick_number)
  );
  const cpuBestPick = Math.min(
    ...cpuPicks.filter((pick) => !pick.isFuturePick).map((pick) => pick.draft_pick.pick_number)
  );

  const userMovesUp = Number.isFinite(userBestPick) && Number.isFinite(cpuBestPick) && cpuBestPick < userBestPick;
  const cpuMovesUp = Number.isFinite(userBestPick) && Number.isFinite(cpuBestPick) && userBestPick < cpuBestPick;
  const difference = Math.abs(userGivesValue - cpuGivesValue);
  const largerTotal = Math.max(userGivesValue, cpuGivesValue);
  const percentDifference = largerTotal === 0 ? 100 : (difference / largerTotal) * 100;

  let verdict = "Rejected";
  let acceptedByCpu = false;

  if (userMovesUp && userGivesValue <= cpuGivesValue) {
    verdict = "Rejected";
  } else if (userMovesUp && userGivesValue > cpuGivesValue) {
    const overpayPercent = ((userGivesValue - cpuGivesValue) / cpuGivesValue) * 100;
    if (overpayPercent >= 4) { verdict = "CPU Favored"; acceptedByCpu = true; }
    else { verdict = "User Favored"; }
  } else if (cpuMovesUp && cpuGivesValue <= userGivesValue) {
    verdict = "Rejected";
  } else if (cpuMovesUp && cpuGivesValue > userGivesValue) {
    verdict = "CPU Favored"; acceptedByCpu = true;
  } else if (percentDifference <= 5) {
    verdict = "Fair"; acceptedByCpu = true;
  } else if (userGivesValue > cpuGivesValue) {
    verdict = "CPU Favored"; acceptedByCpu = true;
  } else if (cpuGivesValue > userGivesValue && percentDifference <= 7) {
    verdict = "Acceptable"; acceptedByCpu = true;
  }

  return {
    team1Total: userGivesValue, team2Total: cpuGivesValue, userGivesValue, cpuGivesValue,
    userBestPick, cpuBestPick, userMovesUp, cpuMovesUp, difference, percentDifference, verdict, acceptedByCpu,
  };
}
