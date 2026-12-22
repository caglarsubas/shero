import { expect, test } from "vitest";
import { CalibrationMetrics } from "../scripts/matching-research/calibration-metrics";

const empty = {
  count: 0,
  cancelled: 0,
  observed: null,
  calibrated: null,
  prior: null,
  flat: null,
};

test("empty strata stay visible with unknown rates", () => {
  const result = new CalibrationMetrics().summary();
  expect(result).toMatchObject({
    offers: 0,
    cancelled: 0,
    observed: null,
    endpoints: { constrained: empty, flexible: empty },
  });
  for (const model of [result.calibrated, result.prior, result.flat])
    expect(model).toEqual({
      predicted: null,
      brier: null,
      logLoss: null,
      calibrationGap: null,
    });
  expect(result.strata).toEqual(
    Array.from({ length: 6 }, (_, riskBin) => ({ riskBin, ...empty })),
  );
});

test("score each offer once and weight absolute gaps by stratum size", () => {
  const stream = new CalibrationMetrics();
  stream.add(0, 0, false, 0.1, 0.2, 0.25);
  stream.add(2, 1, true, 0.8, 0.4, 0.25);
  stream.add(2, 1, false, 0.6, 0.2, 0.25);
  stream.add(5, 2, true, 0.9, 0.8, 0.25);
  const result = stream.summary();
  const loss = (probability: number) =>
    Number((-Math.log(probability) / 4).toFixed(6));
  expect(result).toMatchObject({
    offers: 4,
    cancelled: 2,
    observed: 0.5,
    calibrated: {
      predicted: 0.6,
      brier: 0.105,
      logLoss: loss(0.9 * 0.8 * 0.4 * 0.9),
      calibrationGap: 0.15,
    },
    prior: {
      predicted: 0.4,
      brier: 0.12,
      logLoss: loss(0.8 * 0.4 * 0.8 * 0.8),
      calibrationGap: 0.2,
    },
    flat: {
      predicted: 0.25,
      brier: 0.3125,
      logLoss: loss(0.75 * 0.25 * 0.75 * 0.25),
      calibrationGap: 0.375,
    },
  });
  expect(result.strata.map((s) => s.count)).toEqual([1, 0, 2, 0, 0, 1]);
  expect(result.strata[2]).toEqual({
    riskBin: 2,
    count: 2,
    cancelled: 1,
    observed: 0.5,
    calibrated: 0.7,
    prior: 0.3,
    flat: 0.25,
  });
  expect(result.endpoints).toEqual({
    constrained: {
      count: 4,
      cancelled: 3,
      observed: 0.75,
      calibrated: 0.8,
      prior: 0.55,
      flat: 0.25,
    },
    flexible: {
      count: 4,
      cancelled: 1,
      observed: 0.25,
      calibrated: 0.4,
      prior: 0.25,
      flat: 0.25,
    },
  });
});

test("only natural log loss clips extreme forecasts, including both wrong certainties", () => {
  const stream = new CalibrationMetrics();
  stream.add(0, 0, false, 0, 1, 0.5);
  stream.add(1, 0, true, 1, 0, 0.5);
  const s = stream.summary();
  expect(s.calibrated).toEqual({
    predicted: 0.5,
    brier: 0,
    logLoss: 0,
    calibrationGap: 0,
  });
  expect(s.prior).toEqual({
    predicted: 0.5,
    brier: 1,
    logLoss: 27.631021,
    calibrationGap: 1,
  });
  expect(s.flat.logLoss).toBe(Number(Math.LN2.toFixed(6)));
  expect(s.endpoints.constrained).toEqual(empty);
  expect(s.endpoints.flexible.count).toBe(4);
});

test("summaries leave the stream intact and only round after aggregation", () => {
  const stream = new CalibrationMetrics();
  stream.add(0, 0, false, 0.12345649, 0, 0);
  const first = stream.summary();
  first.strata[0].cancelled = 100;
  stream.add(0, 0, false, 0.12345649, 0, 0);
  stream.add(1, 0, false, 0.12345749, 0, 0);
  const current = stream.summary();
  expect(first.offers).toBe(1);
  expect(current.strata[0].cancelled).toBe(0);
  expect(current.strata[0].calibrated).toBe(0.123456);
  expect(current.calibrated.predicted).toBe(0.123457);
  expect(current.calibrated.calibrationGap).toBe(0.123457);
  expect(stream.summary()).toEqual(current);
});

test("reject malformed offers without partially updating any totals", () => {
  const stream = new CalibrationMetrics();
  stream.add(1, 0, false, 1, 1, 1);
  const before = stream.summary();
  for (const bin of [-1, 0.5, 6, NaN, Infinity])
    expect(() => stream.add(bin, 0, false, 0, 0, 0)).toThrow(
      "INVALID_RISK_BIN",
    );
  for (const count of [-1, 0.5, 3, NaN, Infinity])
    expect(() => stream.add(0, count, false, 0, 0, 0)).toThrow(
      "INVALID_CONSTRAINED_COUNT",
    );
  for (const label of [null, undefined, 0, 1, "false"])
    expect(() =>
      Reflect.apply(stream.add, stream, [0, 0, label, 0, 0, 0]),
    ).toThrow("INVALID_OUTCOME");
  for (const p of [NaN, Infinity, -0.01, 1.01]) {
    expect(() => stream.add(0, 0, true, p, 0, 0)).toThrow(
      "INVALID_PROBABILITY",
    );
    expect(() => stream.add(0, 0, true, 0, p, 0)).toThrow(
      "INVALID_PROBABILITY",
    );
    expect(() => stream.add(0, 0, true, 0, 0, p)).toThrow(
      "INVALID_PROBABILITY",
    );
  }
  expect(stream.summary()).toEqual(before);
});
