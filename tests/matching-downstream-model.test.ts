import { expect, test } from "vitest";
import {
  downstreamScores,
  fitDownstream,
  type ShiftExample,
} from "../scripts/matching-research/downstream-model";
import {
  metrics,
  predictLogistic,
} from "../scripts/matching-research/multi-statistics";

function sample(
  x: number,
  lostMeeting: number,
  lostOffer: number,
  gainedMeeting: number,
): ShiftExample[] {
  return Array.from({ length: 20 }, (_, i) => ({
    features: [x],
    lostMeeting: i < lostMeeting,
    lostOffer: i < lostOffer,
    gainedMeeting: i < gainedMeeting,
  }));
}
const train = [...sample(0, 2, 10, 16), ...sample(1, 18, 16, 6)];
const calibrate = [...sample(0, 5, 14, 10), ...sample(1, 11, 6, 2)];

test("three independent heads recover supported calibration rates and flatten a reversed risk ordering", () => {
  const fit = fitDownstream(train, calibrate);
  const { heads } = fit.summary;
  expect(fit.summary).toMatchObject({
    trainingCount: 40,
    calibrationCount: 40,
    penalty: 4,
    featureCount: 1,
  });
  expect(heads.lostOffer).toMatchObject({
    trainingPositive: 26,
    trainingRate: 0.65,
    calibrationPositive: 20,
    calibrationRate: 0.5,
    fallback: null,
    platt: { slope: 0 },
  });
  expect(heads.lostMeeting.coefficients[1]).toBeGreaterThan(0);
  expect(heads.gainedMeeting.coefficients[1]).toBeLessThan(0);
  const low = fit.predict([0]),
    high = fit.predict([1]);
  expect(low.lostMeeting).toBeCloseTo(0.25, 10);
  expect(high.lostMeeting).toBeCloseTo(0.55, 10);
  expect(low.gainedMeeting).toBeCloseTo(0.5, 10);
  expect(high.gainedMeeting).toBeCloseTo(0.1, 10);
  expect(low.lostOffer).toBeCloseTo(0.5, 10);
  expect(high.lostOffer).toBeCloseTo(0.5, 10);
  expect(fitDownstream(train, calibrate).summary).toEqual(fit.summary);
  expect(JSON.parse(JSON.stringify(fit.summary))).toEqual(fit.summary);
});

test("the evaluation baseline uses only training rates and all three forecasts score the same held-out labels", () => {
  const fit = fitDownstream(train, calibrate);
  const original = structuredClone(fit.summary);
  const evaluate = [...sample(0, 1, 5, 6), ...sample(1, 3, 4, 1)];
  const scores = downstreamScores(fit, evaluate);
  for (const target of ["lostMeeting", "lostOffer", "gainedMeeting"] as const) {
    const h = fit.summary.heads[target];
    const expected = (f: (x: number[]) => number) =>
      metrics(
        evaluate.map((row) => ({
          label: row[target],
          score: f(row.features),
        })),
      );
    expect(scores[target].base).toEqual(expected(() => h.trainingRate));
    expect(scores[target].raw).toEqual(
      expected((x) => predictLogistic(h.coefficients, x)),
    );
    expect(scores[target].calibrated).toEqual(
      expected((x) => fit.predict(x)[target]),
    );
  }
  expect(scores.lostMeeting.base).toMatchObject({
    count: 40,
    positive: 4,
    observed: 0.1,
    predicted: 0.5,
    brier: 0.25,
  });
  expect(fit.summary).toEqual(original);
});

test("sparse training smooths either tail without disabling other targets", () => {
  const fit = fitDownstream(sample(0, 0, 20, 5), calibrate);
  const heads = fit.summary.heads;
  expect(heads.lostMeeting.fallback).toBe("sparseTraining");
  expect(heads.lostOffer.fallback).toBe("sparseTraining");
  expect(heads.gainedMeeting.fallback).toBeNull();
  expect(fit.predict([1]).lostMeeting).toBeCloseTo(0.5 / 21, 12);
  expect(fit.predict([1]).lostOffer).toBeCloseTo(20.5 / 21, 12);
  expect(fit.predict([0])).toEqual(fit.predict([1]));
  const rare = fitDownstream(sample(1, 4, 16, 5), []);
  expect(rare.predict([0]).lostMeeting).toBeCloseTo(4.5 / 21, 12);
  expect(rare.predict([0]).lostOffer).toBeCloseTo(16.5 / 21, 12);
});

test("sparse calibration leaves fitted weights and predictions intact even with no calibration rows", () => {
  const full = fitDownstream(train, calibrate);
  for (const rows of [[], sample(0, 0, 19, 4)]) {
    const fallback = fitDownstream(train, rows);
    for (const target of [
      "lostMeeting",
      "lostOffer",
      "gainedMeeting",
    ] as const) {
      const h = fallback.summary.heads[target];
      expect(h.coefficients).toEqual(full.summary.heads[target].coefficients);
      expect(h.fallback).toBe("sparseCalibration");
      expect(h.platt).toBeNull();
      if (!rows.length) expect(h.calibrationRate).toBeNull();
      expect(fallback.predict([1])[target]).toBe(
        predictLogistic(h.coefficients, [1]),
      );
    }
    const score = downstreamScores(fallback, calibrate);
    expect(score.lostOffer.raw).toEqual(score.lostOffer.calibrated);
  }
});

test("prediction uses no mutable examples and rejects malformed vectors or missing labels even under fallback", () => {
  const training = structuredClone(train);
  const calibration = structuredClone(calibrate);
  const fit = fitDownstream(training, calibration);
  const before = fit.predict([1]);
  expect(training).toEqual(train);
  expect(calibration).toEqual(calibrate);
  training[0].features[0] = Infinity;
  calibration.length = 0;
  expect(fit.predict([1])).toEqual(before);
  expect(() => fitDownstream([], calibrate)).toThrow("EMPTY_SAMPLE");
  expect(() => downstreamScores(fit, [])).toThrow("EMPTY_SAMPLE");
  for (const features of [[], [0, 1], [Infinity], [NaN], Array<number>(1)]) {
    const bad = { ...train[0], features };
    expect(() => fitDownstream([train[0], bad], [])).toThrow("INVALID_VECTOR");
    expect(() => fitDownstream([train[0]], [bad])).toThrow("INVALID_VECTOR");
    expect(() => downstreamScores(fit, [bad])).toThrow("INVALID_VECTOR");
    expect(() => fit.predict(features)).toThrow("INVALID_VECTOR");
  }
  for (const key of ["lostMeeting", "lostOffer", "gainedMeeting"] as const) {
    const bad = { ...train[0], [key]: 1 };
    expect(() => fitDownstream([bad], [])).toThrow("INVALID_LABEL");
    expect(() => fitDownstream([train[0]], [bad])).toThrow("INVALID_LABEL");
    expect(() => downstreamScores(fit, [bad])).toThrow("INVALID_LABEL");
  }
});
