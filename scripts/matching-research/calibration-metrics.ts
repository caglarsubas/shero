const models = ["calibrated", "prior", "flat"] as const;
type Model = (typeof models)[number];
const epsilon = 1e-12;
const sums = () => ({ calibrated: 0, prior: 0, flat: 0 });
const tally = () => ({ count: 0, cancelled: 0, ...sums() });
type Tally = ReturnType<typeof tally>;

function average(total: number, count: number) {
  return count ? Number((total / count).toFixed(6)) : null;
}

function rates(t: Tally) {
  return {
    count: t.count,
    cancelled: t.cancelled,
    observed: average(t.cancelled, t.count),
    calibrated: average(t.calibrated, t.count),
    prior: average(t.prior, t.count),
    flat: average(t.flat, t.count),
  };
}

// Call once per held-out offer with three cancellation probabilities issued
// before seeing its outcome. No member history or individual rows are retained.
export class CalibrationMetrics {
  #all = tally();
  #strata = Array.from({ length: 6 }, tally);
  #constrained = tally();
  #flexible = tally();
  #brier = sums();
  #logLoss = sums();

  add(
    bin: number,
    constrainedCount: number,
    cancelled: boolean,
    calibrated: number,
    prior: number,
    flat: number,
  ) {
    if (!Number.isInteger(bin) || bin < 0 || bin >= this.#strata.length)
      throw new Error("INVALID_RISK_BIN");
    if (
      !Number.isInteger(constrainedCount) ||
      constrainedCount < 0 ||
      constrainedCount > 2
    )
      throw new Error("INVALID_CONSTRAINED_COUNT");
    if (typeof cancelled !== "boolean") throw new Error("INVALID_OUTCOME");
    const probabilities = { calibrated, prior, flat };
    for (const model of models) {
      const p = probabilities[model];
      if (!Number.isFinite(p) || p < 0 || p > 1)
        throw new Error("INVALID_PROBABILITY");
    }

    const y = Number(cancelled);
    function accumulate(t: Tally, weight: number) {
      t.count += weight;
      t.cancelled += weight * y;
      for (const model of models) t[model] += weight * probabilities[model];
    }
    accumulate(this.#all, 1);
    accumulate(this.#strata[bin], 1);
    // Both people experience the same cancellation. This says nothing about
    // which person cancelled. Repeat offers contribute repeat exposures.
    accumulate(this.#constrained, constrainedCount);
    accumulate(this.#flexible, 2 - constrainedCount);
    for (const model of models) {
      const p = probabilities[model];
      this.#brier[model] += (p - y) ** 2;
      const likelihood = cancelled ? p : 1 - p;
      this.#logLoss[model] -= Math.log(
        Math.max(epsilon, Math.min(1 - epsilon, likelihood)),
      );
    }
  }

  summary() {
    const { count: offers, cancelled } = this.#all;
    const score = (model: Model) => {
      // n_b * |mean(p_b) - mean(y_b)| = |sum(p_b) - sum(y_b)|.
      // Empty strata have zero weight, and no rate is rounded before pooling.
      const gap = this.#strata.reduce(
        (total, t) => total + Math.abs(t[model] - t.cancelled),
        0,
      );
      return {
        predicted: average(this.#all[model], offers),
        brier: average(this.#brier[model], offers),
        logLoss: average(this.#logLoss[model], offers),
        calibrationGap: average(gap, offers),
      };
    };
    return {
      offers,
      cancelled,
      observed: average(cancelled, offers),
      calibrated: score("calibrated"),
      prior: score("prior"),
      flat: score("flat"),
      strata: this.#strata.map((t, riskBin) => ({ riskBin, ...rates(t) })),
      endpoints: {
        constrained: rates(this.#constrained),
        flexible: rates(this.#flexible),
      },
    };
  }
}
