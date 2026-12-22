import { expect, test } from "vitest";
import {
  applyPlatt,
  fitLogistic,
  fitPlatt,
  metrics,
  predictLogistic,
  type Observation,
} from "../scripts/matching-research/multi-statistics";

function sample(features: number[], count: number, positive: number) {
  return Array.from({ length: count }, (_, i) => ({
    features: [...features],
    label: i < positive,
  }));
}

function outcomes(score: number, count: number, positive: number) {
  return Array.from({ length: count }, (_, i) => ({
    score,
    label: i < positive,
  }));
}

test("an analytic separated example recovers the intercept and ridge coefficient", () => {
  const rows = [...sample([0], 4, 0), ...sample([1], 4, 4)];
  const original = structuredClone(rows);
  // At predictions 1/4 and 3/4 the intercept gradient is zero. The slope
  // gradient is -1, exactly offset by the ridge derivative at 2 log(3).
  const weight = 2 * Math.log(3);
  const beta = fitLogistic(rows, 1 / weight);
  expect(beta[0]).toBeCloseTo(-Math.log(3), 9);
  expect(beta[1]).toBeCloseTo(weight, 9);
  expect(predictLogistic(beta, [0])).toBeCloseTo(0.25, 10);
  expect(predictLogistic(beta, [1])).toBeCloseTo(0.75, 10);
  expect(fitLogistic(rows, 100)[1]).toBeLessThan(beta[1]);
  expect(rows).toEqual(original);
});

test("grouped fitting preserves mixed labels and solves the original row equations under collinearity", () => {
  const rows = [
    ...sample([1, 1, 0.5], 31, 3),
    ...sample([1, 1, 1], 17, 10),
    ...sample([0, 0, 0.5], 47, 20),
    ...sample([0, 0, 1], 5, 5),
  ];
  const beta = fitLogistic(rows);
  expect(beta[1]).toBeCloseTo(beta[2], 10);
  const gradient = beta.map((value, i) => (i ? value : 0));
  for (const { features, label } of rows) {
    const residual = predictLogistic(beta, features) - Number(label);
    for (const [i, x] of [1, ...features].entries())
      gradient[i] += x * residual;
  }
  for (const v of gradient) expect(v).toBeCloseTo(0, 7);
  const reversed = fitLogistic(rows.toReversed());
  for (const [i, v] of beta.entries()) expect(reversed[i]).toBeCloseTo(v, 9);
});

test("intercept-only, rare and saturated outcomes retain the observed marginal", () => {
  const intercept = fitLogistic(sample([], 7, 2));
  expect(predictLogistic(intercept, [])).toBeCloseTo(2 / 7, 12);
  const common = { features: [0, 0], label: false };
  const rare = { features: [1, 0], label: true };
  const beta = fitLogistic([...Array<Observation>(99_999).fill(common), rare]);
  expect(
    99_999 * predictLogistic(beta, common.features) +
      predictLogistic(beta, rare.features),
  ).toBeCloseTo(1, 8);
  for (const y of [0, 1]) {
    const constant = fitLogistic(sample([1], 3, 3 * y));
    expect(constant.every(Number.isFinite)).toBe(true);
    expect(predictLogistic(constant, [0])).toBe(y);
    const fit = fitPlatt(outcomes(0.2, 3, 3 * y));
    expect(applyPlatt(fit, 0.9)).toBe(y);
  }
  expect(predictLogistic([0, 1000], [1])).toBe(1);
  expect(predictLogistic([0, -1000], [1])).toBe(0);
});

test("monotone Platt fitting recovers known odds from arbitrary score frequencies", () => {
  const rows = [
    ...outcomes(0.2, 9, 1),
    ...outcomes(0.5, 3, 2),
    ...outcomes(0.75, 19, 18),
  ];
  const fit = fitPlatt(rows);
  expect(fit.slope).toBeCloseTo(2, 9);
  expect(fit.intercept).toBeCloseTo(Math.log(2), 9);
  expect(applyPlatt(fit, 0.25)).toBeCloseTo(2 / 11, 10);
  const scored = rows.map((r) => ({ ...r, score: applyPlatt(fit, r.score) }));
  expect(metrics(scored).calibrationGap).toBe(0);
});

test("constant or reversed rankings become flat and perfect separation stays bounded", () => {
  for (const rows of [
    outcomes(1, 5, 2),
    [...outcomes(0.1, 2, 2), ...outcomes(0.9, 3, 0)],
  ]) {
    const fit = fitPlatt(rows);
    expect(fit.slope).toBe(0);
    expect(applyPlatt(fit, 0)).toBeCloseTo(0.4, 12);
    expect(applyPlatt(fit, 1)).toBeCloseTo(0.4, 12);
  }
  const fit = fitPlatt([...outcomes(0, 1, 0), ...outcomes(1, 1, 1)]);
  expect(fit.slope).toBe(20);
  expect(fit.intercept).toBeCloseTo(0, 10);
  expect(applyPlatt(fit, 0)).toBeCloseTo(0, 12);
  expect(applyPlatt(fit, 1)).toBeCloseTo(1, 12);
  const tied = fitPlatt([...outcomes(0, 9, 0), ...outcomes(1, 142, 108)]);
  expect(tied.slope).toBe(20);
  expect(applyPlatt(tied, 1)).toBeCloseTo(108 / 142, 11);
});

test("metrics pool signed residuals within ten fixed bins and include 1 in the last bin", () => {
  // The nonempty bins have residual sums -0.91, +0.10 and +0.90.
  expect(
    metrics([
      { score: 0, label: false },
      { score: 0.09, label: true },
      { score: 0.1, label: false },
      { score: 0.9, label: true },
      { score: 1, label: false },
    ]),
  ).toEqual({
    count: 5,
    positive: 2,
    predicted: 0.418,
    observed: 0.4,
    brier: 0.36962,
    logLoss: 6.049938,
    calibrationGap: 0.382,
  });
});

test("validation rejects missing observations, invalid vectors, penalties, labels and scores", () => {
  expect(() => fitLogistic([])).toThrow();
  expect(() =>
    fitLogistic([...sample([1], 1, 1), ...sample([], 1, 0)]),
  ).toThrow();
  for (const x of [[Infinity], [NaN], Array<number>(1)]) {
    expect(() => fitLogistic([{ features: x, label: false }])).toThrow();
    expect(() => predictLogistic([0, 1], x)).toThrow();
    expect(() => predictLogistic(x, [])).toThrow();
  }
  for (const penalty of [0, -1, NaN, Infinity])
    expect(() => fitLogistic(sample([], 2, 1), penalty)).toThrow();
  expect(() => predictLogistic([1], [1])).toThrow();
  const label = 1 as unknown as boolean;
  expect(() => fitLogistic([{ features: [], label }])).toThrow();
  for (const evaluate of [fitPlatt, metrics]) {
    expect(() => evaluate([])).toThrow();
    expect(() => evaluate([{ score: 0, label }])).toThrow();
    for (const p of [-0.1, 1.1, NaN, Infinity])
      expect(() => evaluate(outcomes(p, 1, 0))).toThrow();
  }
  for (const [slope, intercept, score] of [
    [-1, 0, 0],
    [0, NaN, 0],
    [Infinity, 0, 1],
    [0, 1, -1],
  ])
    expect(() => applyPlatt({ slope, intercept }, score)).toThrow();
});
