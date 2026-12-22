import { expect, test } from "vitest";
import {
  cancellationProbability,
  fitCalibrator,
  riskBin,
  validateCalibrator,
  type Calibrator,
} from "../scripts/matching-research/calibration";
import { replay } from "../scripts/matching-research/dynamic";
import {
  signals,
  uncertainSchedule,
  type Signal,
} from "../scripts/matching-research/uncertainty-fixtures";

const cases: [Signal, Signal][] = Array.from({ length: 6 }, (_, bin) => [
  { group: 7, constrained: bin >= 2 },
  { group: bin % 2 ? 7 : 0, constrained: bin >= 4 },
]);

test("six symmetric bins depend only on constraint count and shared group", () => {
  for (const [i, [a, b]] of cases.entries()) {
    expect(riskBin(a, b)).toBe(i);
    expect(riskBin(b, a)).toBe(i);
    expect(riskBin({ ...a, group: 1 }, { ...b, group: i % 2 ? 1 : 2 })).toBe(i);
  }
});

test("the pilot fit uses only the reserved training pools and survives a JSON round trip", () => {
  const model: Calibrator = JSON.parse(
    JSON.stringify(fitCalibrator(1000, 400)),
  );
  validateCalibrator(model);
  expect([model.firstPool, model.runs]).toEqual([1000, 400]);
  expect(model.bins.map((bin) => [bin.offered, bin.cancelled])).toEqual([
    [1914, 290],
    [285, 35],
    [3694, 1083],
    [500, 157],
    [1288, 590],
    [199, 74],
  ]);
  for (const [i, [a, b]] of cases.entries()) {
    const { offered, cancelled } = model.bins[i];
    const expected = (cancelled + 1) / (offered + 2);
    expect(cancellationProbability(model, a, b)).toBe(expected);
    expect(cancellationProbability(model, b, a)).toBe(expected);
  }
});

test("only offers actually made by the wait reference supply labels, once per pair", () => {
  const bins = cases.map(() => ({ offered: 0, cancelled: 0 }));
  let bothCancelled = 0;
  for (let index = 1390; index < 1400; index++) {
    const people = signals(index);
    const tape = uncertainSchedule(index, "correlated", true);
    const { rounds } = replay(tape, 5, (s) => s.reference);
    for (const [week, round] of rounds.entries()) {
      const shocks = tape.weeks[week].cancellations;
      for (const { a, b } of round.selected) {
        const bin = bins[riskBin(people[a], people[b])];
        bin.offered++;
        if (shocks.includes(a) && shocks.includes(b)) bothCancelled++;
        if (shocks.includes(a) || shocks.includes(b)) bin.cancelled++;
      }
    }
  }
  expect(bothCancelled).toBeGreaterThan(0);
  const model = fitCalibrator(1390, 10);
  expect(model).toEqual(fitCalibrator(1390, 10));
  expect(
    model.bins.map(({ offered, cancelled }) => ({ offered, cancelled })),
  ).toEqual(bins);
});

test("unseen bins use smoothed pooled offers and empty samples use the prior", () => {
  const model = fitCalibrator(1000, 1);
  // Pool 1000 had seven cancellations in fifteen offers, none in bin five.
  expect(model.bins[5]).toEqual({
    offered: 0,
    cancelled: 0,
    probability: 8 / 17,
  });
  expect(cancellationProbability(model, ...cases[5])).toBe(8 / 17);
  const empty = {
    ...model,
    bins: cases.map(() => ({ offered: 0, cancelled: 0, probability: 0.5 })),
  };
  expect(cancellationProbability(empty, ...cases[5])).toBe(0.5);
});

test("training rejects holdout access, out-of-range runs and invalid indices", () => {
  for (const [firstPool, runs] of [
    [0, 1],
    [999, 2],
    [1399, 2],
    [1400, 1],
    [2000, 1],
    [3999, 2],
    [7999, 2],
    [8000, 1],
    [1000, 0],
    [1001, -1],
    [1000.5, 1],
    [1000, 1.5],
    [NaN, 1],
    [1000, Infinity],
  ])
    expect(() => fitCalibrator(firstPool, runs)).toThrow(
      "INVALID_TRAINING_RANGE",
    );
});

test("inference rejects malformed signals, counts and inconsistent probabilities", () => {
  const model = fitCalibrator(1000, 1);
  const [a, b] = cases[0];
  expect(() => validateCalibrator({ ...model, firstPool: 0 })).toThrow(
    "INVALID_TRAINING_RANGE",
  );
  for (const invalid of [
    { ...a, group: -1 },
    { ...a, group: 8 },
    { ...a, group: 0.5 },
    { group: 0, constrained: 1 } as unknown as Signal,
  ]) {
    expect(() => riskBin(invalid, b)).toThrow("INVALID_SIGNALS");
    expect(() => cancellationProbability(model, a, invalid)).toThrow(
      "INVALID_SIGNALS",
    );
  }
  const predict = (bins: Calibrator["bins"]) =>
    cancellationProbability({ ...model, bins }, a, b);
  expect(() => predict(model.bins.slice(1))).toThrow("INVALID_CALIBRATOR");
  for (const change of [
    { cancelled: -1 },
    { cancelled: 4 },
    { offered: 0.5 },
    { offered: 41 },
    { probability: NaN },
    { probability: 0.99 },
  ])
    expect(() =>
      predict([{ ...model.bins[0], ...change }, ...model.bins.slice(1)]),
    ).toThrow("INVALID_CALIBRATOR");
});
