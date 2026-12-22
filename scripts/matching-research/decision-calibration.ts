import { validateCalibrator, type Calibrator } from "./calibration";

type Counts = { offered: number; cancelled: number };
const epsilon = 1e-12;
const clip = (p: number) => Math.max(epsilon, Math.min(1 - epsilon, p));
const logit = (p: number) => Math.log(clip(p)) - Math.log(clip(1 - p));
function sigmoid(z: number) {
  const t = Math.exp(-Math.abs(z));
  return z < 0 ? t / (1 + t) : 1 / (1 + t);
}

function check(bins: readonly Counts[], scores: readonly number[]) {
  if (!Array.isArray(scores) || scores.length !== 6)
    throw new Error("INVALID_SCORES");
  for (const p of scores)
    if (!Number.isFinite(p) || p < 0 || p > 1)
      throw new Error("INVALID_SCORES");
  if (!Array.isArray(bins) || bins.length !== 6)
    throw new Error("INVALID_COUNTS");
  let offered = 0,
    cancelled = 0;
  for (const b of bins) {
    if (
      !b ||
      !Number.isSafeInteger(b.offered) ||
      !Number.isSafeInteger(b.cancelled) ||
      b.cancelled < 0 ||
      b.cancelled > b.offered
    )
      throw new Error("INVALID_COUNTS");
    offered += b.offered;
    cancelled += b.cancelled;
  }
  if (!Number.isSafeInteger(offered)) throw new Error("INVALID_COUNTS");
  if (!offered) throw new Error("NO_OFFERS");
  return { offered, cancelled };
}

// Train on observed offer counts. The calibrator's smoothed probabilities
// are never treated as labels, and an empty stratum supplies no evidence.
export function fitDecision(model: Calibrator, scores: readonly number[]) {
  validateCalibrator(model);
  const { offered, cancelled } = check(model.bins, scores);
  const logits = scores.map(logit);
  const rows = model.bins
    .map((b, i) => ({ ...b, x: logits[i] }))
    .filter((b) => b.offered > 0);
  const result = (slope: number, intercept: number) => ({
    slope,
    intercept,
    probabilities: logits.map((x) => sigmoid(slope * x + intercept)),
  });
  // A single outcome class has no finite maximum-likelihood intercept.
  // At +/-750 the sigmoid rounds to exactly one or zero in binary64.
  if (cancelled === 0 || cancelled === offered)
    return result(0, cancelled ? 750 : -750);

  const base = logit(cancelled / offered);
  const min = Math.min(...rows.map((r) => r.x));
  const max = Math.max(...rows.map((r) => r.x));
  // Positive association is necessary for a positive slope. Centering the
  // logits gives an exact zero here for identical observed scores.
  const association = rows.reduce(
    (sum, r) =>
      sum + (r.x - min) * (r.cancelled * offered - r.offered * cancelled),
    0,
  );
  if (association <= 0) return result(0, base);

  // For fixed slope the intercept matches the overall cancellation rate.
  // Profile out that intercept, then bisect the monotone derivative of the
  // convex log loss. Evaluate both tails to avoid subtracting 1 - sigmoid(z).
  function profile(slope: number) {
    function gradient(intercept: number, alongSlope: boolean) {
      let sum = 0;
      for (const r of rows) {
        const z = slope * r.x + intercept;
        const residual =
          (r.offered - r.cancelled) * sigmoid(z) - r.cancelled * sigmoid(-z);
        sum += residual * (alongSlope ? r.x - min : 1);
      }
      return sum;
    }
    let lo = base - slope * max,
      hi = base - slope * min;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (gradient(mid, false) < 0) lo = mid;
      else hi = mid;
    }
    const intercept = (lo + hi) / 2;
    return { intercept, derivative: gradient(intercept, true) };
  }
  let low = 0,
    high = 20;
  const bound = profile(high);
  if (bound.derivative <= 0) return result(high, bound.intercept);
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (profile(mid).derivative < 0) low = mid;
    else high = mid;
  }
  const slope = (low + high) / 2;
  return result(slope, profile(slope).intercept);
}

// Independent held-out counts. These are per-offer binary losses, with
// clipping confined to log likelihoods, as in CalibrationMetrics.
export function scoreDecision(
  observed: readonly Counts[],
  scores: readonly number[],
) {
  const { offered, cancelled } = check(observed, scores);
  let predicted = 0,
    brier = 0,
    logLoss = 0,
    gap = 0;
  for (const [i, row] of observed.entries()) {
    const p = scores[i],
      k = row.cancelled,
      kept = row.offered - k;
    predicted += row.offered * p;
    brier += k * (1 - p) ** 2 + kept * p ** 2;
    logLoss -= k * Math.log(clip(p)) + kept * Math.log(clip(1 - p));
    gap += Math.abs(row.offered * p - k);
  }
  const average = (total: number) => Number((total / offered).toFixed(6));
  return {
    predicted: average(predicted),
    observed: average(cancelled),
    brier: average(brier),
    logLoss: average(logLoss),
    calibrationGap: average(gap),
  };
}
