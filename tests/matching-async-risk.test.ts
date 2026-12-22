import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  emptyRisk,
  fitRisk,
  loadRisk,
  riskCohorts,
  riskFile,
} from "../scripts/matching-research/async-risk";
import {
  lossLabels,
  sampleRisk,
} from "../scripts/matching-research/benchmark-async-risk";
import { renewalPanels } from "../scripts/matching-research/benchmark-renewal";
import { replay, type OfferResult } from "../scripts/matching-research/dynamic";

test("training and validation are pool-disjoint and end before the next comparison", () => {
  const { training, validation } = riskCohorts;
  const last = renewalPanels.followUp;
  expect(training.first).toBe(last.first + last.pools);
  expect(validation.first).toBe(training.first + training.pools);
  expect(validation.first + validation.pools).toBe(100000);
  for (const [first, n] of [
    [93999, 2],
    [98499, 2],
    [99999, 2],
    [100000, 1],
    [94000, 0],
  ]) {
    expect(() => sampleRisk(first, n)).toThrow("INVALID_COHORT");
  }
});

function pairHistory(
  arrival: number[],
  week: number,
  result: OfferResult = "met",
) {
  const weeks = Array.from({ length: 6 }, (_, t) => ({
    withdrawals: [],
    cancellations: [],
    reconfirmed: t === week ? [0, 1] : [],
    edges: t === week ? [{ a: 0, b: 1 }] : [],
  }));
  return replay(
    { arrival, initialWaitHours: arrival.map(() => 0), weeks },
    1,
    (s) => s.reference,
    () => result,
  );
}
test("labels count binary losses through each person's fourth round and protect either access group", () => {
  const arrival = [0, 0, 1];
  const base = pairHistory(arrival, 1);
  const missed = pairHistory(arrival, 4);
  // Another later, single-window member did not lose an outcome.
  expect(lossLabels(arrival, [false, false, true], base, missed)).toEqual({
    offer: 1,
    meeting: 1,
    access: 0,
  });
  expect(lossLabels(arrival, [true, false, false], base, missed)).toEqual({
    offer: 1,
    meeting: 1,
    access: 1,
  });
  const failed = pairHistory(arrival, 2, "cancelled");
  expect(lossLabels(arrival, [true, true, false], base, failed)).toEqual({
    offer: 0,
    meeting: 1,
    access: 1,
  });
  expect(lossLabels(arrival, [true, true, false], failed, missed)).toEqual({
    offer: 1,
    meeting: 0,
    access: 1,
  });
  const later = [1, 1, 0],
    flexible = [false, false, false];
  expect(lossLabels(later, flexible, base, missed)).toEqual({
    offer: 0,
    meeting: 0,
    access: 0,
  });
  expect(lossLabels(later, flexible, base, pairHistory(later, 5))).toEqual({
    offer: 1,
    meeting: 1,
    access: 1,
  });
});

test("pooled rates use training activations alone and terminal harm must be zero", () => {
  const training = emptyRisk(),
    validation = emptyRisk();
  for (const row of training)
    Object.assign(row, { activations: 2, proposals: 5 });
  training[2].offer = 1;
  validation[3] = {
    activations: 3,
    proposals: 4,
    offer: 1,
    meeting: 2,
    access: 3,
  };
  const fitted = fitRisk(training, validation);
  expect(fitted.bins[0].score).toEqual({
    offer: 1.5 / 9,
    meeting: 0.5 / 9,
    access: 0.5 / 9,
  });
  expect(fitted.validation.observed.offer).toBe(1 / 3);
  expect(fitted.validation.brier.offer).toBeCloseTo(
    ((1 - 1.5 / 9) ** 2 + 2 * (1.5 / 9) ** 2) / 3,
  );
  validation[3].offer = 3;
  expect(fitRisk(training, validation).bins.map((b) => b.score)).toEqual(
    fitted.bins.map((b) => b.score),
  );
  validation[10] = {
    activations: 1,
    proposals: 1,
    offer: 1,
    meeting: 0,
    access: 0,
  };
  expect(() => fitRisk(training, validation)).toThrow();
  validation[10].offer = 0;
  training[10].meeting = 1;
  expect(() => fitRisk(training, validation)).toThrow();
});

test("the stored table reconciles both samples and returns independent week-only predictions", () => {
  const data: ReturnType<typeof fitRisk> = JSON.parse(
    readFileSync(riskFile, "utf8"),
  );
  const predict = loadRisk();
  const training = emptyRisk(),
    validation = emptyRisk();
  for (const b of data.bins) {
    expect(b.training.activations).toBeGreaterThan(0);
    expect(b.validation.activations).toBeGreaterThan(0);
    training[b.first] = b.training;
    validation[b.first] = b.validation;
    for (let t = b.first; t <= b.last; t++) expect(predict(t)).toEqual(b.score);
  }
  expect(fitRisk(training, validation)).toEqual(data);
  expect(predict(10)).toEqual({ offer: 0, meeting: 0, access: 0 });
  const score = predict(3);
  score.access = 1;
  expect(predict(3)).toEqual(data.bins[0].score);
  for (const t of [-1, 0.1, 11, NaN, Infinity])
    expect(() => predict(t)).toThrow("INVALID_WEEK");
});

test("real probes preserve all previous rounds and add exactly one pair in the target round", () => {
  const rows = sampleRisk(riskCohorts.training.first, 12);
  expect(rows[0]).toEqual(emptyRisk()[0]);
  expect(rows.some((r) => r.activations > 0)).toBe(true);
  for (const r of rows) {
    expect(r.proposals).toBeLessThanOrEqual(12);
    expect(r.activations).toBeLessThanOrEqual(r.proposals);
    expect(r.access).toBeLessThanOrEqual(r.offer + r.meeting);
  }
  expect(rows[10]).toMatchObject({ offer: 0, meeting: 0, access: 0 });
}, 60000);
