import { expect, test } from "vitest";
import {
  fitCalibrator,
  type Calibrator,
} from "../scripts/matching-research/calibration";
import {
  fitDecision,
  scoreDecision,
} from "../scripts/matching-research/decision-calibration";

function training(rows: [number, number][]): Calibrator {
  const offered = rows.reduce((n, r) => n + r[0], 0);
  const cancelled = rows.reduce((n, r) => n + r[1], 0);
  const bins = Array.from({ length: 6 }, (_, i) => {
    const [n, k] = rows[i] ?? [0, 0];
    const probability = n ? (k + 1) / (n + 2) : (cancelled + 1) / (offered + 2);
    return { offered: n, cancelled: k, probability };
  });
  return { firstPool: 1000, runs: Math.max(1, Math.ceil(offered / 40)), bins };
}

const scores = [0.2, 0.25, 1 / 3, 0.5, 2 / 3, 0.75];

test("grouped Platt fitting recovers a known positive slope and nonzero intercept", () => {
  // Each stratum's empirical odds equal twice the squared input odds.
  const model = training([
    [9, 1],
    [11, 2],
    [3, 1],
    [3, 2],
    [9, 8],
    [19, 18],
  ]);
  const before = structuredClone({ model, scores });
  const fit = fitDecision(model, scores);
  expect(fit.slope).toBeCloseTo(2, 10);
  expect(fit.intercept).toBeCloseTo(Math.log(2), 10);
  for (const [i, b] of model.bins.entries())
    expect(fit.probabilities[i]).toBeCloseTo(b.cancelled / b.offered, 12);
  expect(fitDecision(model, scores)).toEqual(fit);
  expect({ model, scores }).toEqual(before);
});

test("constant and reversed scores fit the observed offer-weighted marginal", () => {
  const model = training([
    [15, 0],
    [5, 1],
    [5, 2],
    [5, 3],
    [5, 4],
    [5, 5],
  ]);
  for (const raw of [
    scores.toReversed(),
    Array(6).fill(0),
    Array(6).fill(1),
    Array(6).fill(0.8),
  ]) {
    const fit = fitDecision(model, raw);
    expect(fit.slope).toBe(0);
    expect(fit.intercept).toBeCloseTo(Math.log(15 / 25), 12);
    for (const p of fit.probabilities) expect(p).toBeCloseTo(15 / 40, 12);
  }
  // Distinct scores in unobserved strata cannot establish a slope.
  const sparse = fitDecision(training([[5, 1]]), scores);
  expect(sparse.slope).toBe(0);
  for (const p of sparse.probabilities) expect(p).toBeCloseTo(0.2, 12);
});

test("a fitted scale preserves order and matches the training rate on noisy observed offers", () => {
  const model = fitCalibrator(1000, 20);
  const raw = [0.15, 0.12, 0.35, 0.28, 0.49, 0.44];
  const fit = fitDecision(model, raw);
  expect(fit.slope).toBeGreaterThan(0);
  expect(fit.slope).toBeLessThan(20);
  let residual = 0;
  for (const [i, b] of model.bins.entries()) {
    residual += b.offered * fit.probabilities[i] - b.cancelled;
    for (const [j, p] of raw.entries())
      if (raw[i] < p)
        expect(fit.probabilities[i]).toBeLessThan(fit.probabilities[j]);
  }
  expect(residual).toBeCloseTo(0, 10);
  expect(
    scoreDecision(model.bins, fit.probabilities).logLoss,
  ).toBeLessThanOrEqual(scoreDecision(model.bins, raw).logLoss);
});

test("perfect separation and single-class samples produce finite bounded fits", () => {
  const raw = [0, 1, Number.MIN_VALUE, 1 - Number.EPSILON, 0.5, 0.25];
  const fit = fitDecision(
    training([
      [10, 0],
      [10, 10],
    ]),
    raw,
  );
  expect(fit.slope).toBe(20);
  expect(fit.intercept).toBeCloseTo(0, 10);
  expect(fit.probabilities[0]).toBeCloseTo(0, 12);
  expect(fit.probabilities[1]).toBeCloseTo(1, 12);
  expect(fit.probabilities.every(Number.isFinite)).toBe(true);
  for (const y of [0, 1]) {
    const constant = fitDecision(
      training([
        [15, 15 * y],
        [1, y],
      ]),
      raw,
    );
    expect(constant.slope).toBe(0);
    expect(Number.isFinite(constant.intercept)).toBe(true);
    expect(constant.probabilities).toEqual(Array(6).fill(y));
  }
});

test("held-out binary losses weight offers and preserve gaps even when the total rate matches", () => {
  const observed = training([
    [1, 1],
    [3, 0],
  ]).bins;
  expect(scoreDecision(observed, [0.25, 0.25, 0, 1, 0, 1])).toEqual({
    predicted: 0.25,
    observed: 0.25,
    brier: 0.1875,
    logLoss: 0.562335,
    calibrationGap: 0.375,
  });
  expect(scoreDecision(observed, [0, 1, 0, 0, 0, 0])).toEqual({
    predicted: 0.75,
    observed: 0.25,
    brier: 1,
    logLoss: 27.631021,
    calibrationGap: 1,
  });
});

test("invalid inputs fail before training or scoring", () => {
  const model = training([[4, 1]]);
  for (const raw of [
    scores.slice(1),
    [...scores, 0],
    Array<number>(6),
    ...[NaN, Infinity, -0.01, 1.01].map((p) => [...scores.slice(1), p]),
  ]) {
    expect(() => fitDecision(model, raw)).toThrow("INVALID_SCORES");
    expect(() => scoreDecision(model.bins, raw)).toThrow("INVALID_SCORES");
  }
  const empty = training([]);
  expect(() => fitDecision(empty, scores)).toThrow("NO_OFFERS");
  expect(() => scoreDecision(empty.bins, scores)).toThrow("NO_OFFERS");
  expect(() => scoreDecision(model.bins.slice(1), scores)).toThrow(
    "INVALID_COUNTS",
  );
  for (const [offered, cancelled] of [
    [4, 5],
    [-1, 0],
    [1, -1],
    [3, 0.1],
    [1.5, 1],
    [NaN, 1],
    [Number.MAX_SAFE_INTEGER, 1],
  ])
    expect(() =>
      scoreDecision(
        [...model.bins.slice(0, 5), { offered, cancelled }],
        scores,
      ),
    ).toThrow("INVALID_COUNTS");
  expect(() => fitDecision({ ...model, firstPool: 0 }, scores)).toThrow(
    "INVALID_TRAINING_RANGE",
  );
  model.bins[0].probability = 0;
  expect(() => fitDecision(model, scores)).toThrow("INVALID_CALIBRATOR");
});
