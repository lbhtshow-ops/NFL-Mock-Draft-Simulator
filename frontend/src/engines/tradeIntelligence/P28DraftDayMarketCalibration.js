const bands = [{"band":"01-05","sample":3,"medianPremium":16.95,"lowerQuartile":9.79,"upperQuartile":19.55},{"band":"06-10","sample":10,"medianPremium":3.13,"lowerQuartile":0.03,"upperQuartile":9.34},{"band":"11-20","sample":9,"medianPremium":4.01,"lowerQuartile":0.74,"upperQuartile":32.39},{"band":"21-32","sample":23,"medianPremium":1.73,"lowerQuartile":-1.45,"upperQuartile":5.52},{"band":"33-64","sample":61,"medianPremium":0.95,"lowerQuartile":-2.59,"upperQuartile":2.69},{"band":"65-100","sample":51,"medianPremium":-2.87,"lowerQuartile":-8.1,"upperQuartile":1.82},{"band":"101+","sample":109,"medianPremium":1.47,"lowerQuartile":-7.1,"upperQuartile":9.9}];

export const P28_MARKET_CALIBRATION_VERSION =
  "P28-DRAFT-DAY-MARKET-RUNTIME-V1";

const clamp = (value, min, max) =>
  Math.max(min, Math.min(max, value));

export function resolveDraftDayMarket(position) {
  if (!Number.isInteger(position) || position <= 0) {
    return {
      band: null,
      sample: 0,
      adjustment: 0,
      authority: "NEUTRAL_FALLBACK"
    };
  }

  const band =
    position <= 5 ? "01-05" :
    position <= 10 ? "06-10" :
    position <= 20 ? "11-20" :
    position <= 32 ? "21-32" :
    position <= 64 ? "33-64" :
    position <= 100 ? "65-100" : "101+";

  const evidence = bands.find(entry => entry.band === band);

  if (!evidence || evidence.sample < 10) {
    return {
      band,
      sample: evidence?.sample || 0,
      adjustment: 0,
      authority: "INSUFFICIENT_SAMPLE"
    };
  }

  // Shrink observed premiums toward the existing market
  // chart. Completed trades are not acceptance thresholds.

  const weight = evidence.sample / (evidence.sample + 20);

  const adjustment = clamp(
    evidence.medianPremium * weight,
    -3,
    3
  );

  return {
    band,
    sample: evidence.sample,
    observedMedianPremium: evidence.medianPremium,
    lowerQuartile: evidence.lowerQuartile,
    upperQuartile: evidence.upperQuartile,
    adjustment,
    authority: "PROVISIONAL_HISTORICAL_MARKET"
  };
}

export function resolveMarketTradeThreshold({
  userMovesUp,
  cpuMovesUp,
  userBestPick,
  cpuBestPick
}) {
  if (!userMovesUp && !cpuMovesUp) {
    return {
      ...resolveDraftDayMarket(null),
      cpuThresholdAdjustment: 0
    };
  }

  const target = userMovesUp ? cpuBestPick : userBestPick;
  const market = resolveDraftDayMarket(target);

  // Convert the observed buyer premium into the
  // evaluator's CPU-side value-edge convention.

  const premium = market.adjustment;

  const cpuThresholdAdjustment = userMovesUp
    ? premium
    : -100 * premium / (100 + premium);

  return {
    ...market,
    cpuThresholdAdjustment
  };
}