import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { seed } from "./simulate";

export type LossScore = { offer: number; meeting: number; access: number };
export const riskCohorts = {
  training: { first: 94000, pools: 4500 },
  validation: { first: 98500, pools: 1500 },
} as const;
// Pool the two earlier intake periods. Keep the final intake (week 7)
// separate from each follow-up, where less downstream time remains.
export const riskBins = [
  [0, 3],
  [4, 6],
  [7, 7],
  [8, 8],
  [9, 9],
  [10, 10],
] as const;
export const riskFile = new URL(
  "../../resources/docs/matching-research/async-risk.json",
  import.meta.url,
);
export type LossCounts = LossScore & { activations: number; proposals: number };
const heads = ["offer", "meeting", "access"] as const;
export function emptyRisk() {
  return Array.from({ length: 11 }, () => ({
    activations: 0,
    proposals: 0,
    offer: 0,
    meeting: 0,
    access: 0,
  }));
}
function total(rows: LossCounts[]) {
  const counts = {
    activations: 0,
    proposals: 0,
    offer: 0,
    meeting: 0,
    access: 0,
  };
  for (const row of rows) {
    for (const field of ["activations", "proposals", ...heads] as const) {
      assert(Number.isSafeInteger(row[field]) && row[field] >= 0);
      counts[field] += row[field];
    }
    assert(row.activations <= row.proposals);
    assert(row.offer <= row.activations && row.meeting <= row.activations);
    assert(row.access <= Math.min(row.activations, row.offer + row.meeting));
  }
  return counts;
}
function byHead(f: (h: keyof LossScore) => number): LossScore {
  return { offer: f("offer"), meeting: f("meeting"), access: f("access") };
}

// Jeffreys posterior means for three marginal binary outcomes.
// At the last review no later offer can be lost, and every existing
// offer and its realized outcome must survive in the current review.
function probabilities(first: number, train: LossCounts) {
  assert(train.activations > 0);
  if (first === 10) assert(!(train.offer || train.meeting || train.access));
  return byHead((h) =>
    first === 10 ? 0 : (train[h] + 0.5) / (train.activations + 1),
  );
}

export function fitRisk(training: LossCounts[], validation: LossCounts[]) {
  assert(training.length === 11 && validation.length === 11);
  const bins = riskBins.map(([first, last]) => {
    const train = total(training.slice(first, last + 1)),
      test = total(validation.slice(first, last + 1));
    if (first === 10) assert(!(test.offer || test.meeting));
    const score = probabilities(first, train);
    return { first, last, training: train, validation: test, score };
  });
  const summary = (split: "training" | "validation") => {
    const outcomes = total(bins.map((b) => b[split]));
    const n = outcomes.activations;
    assert(n > 0);
    const predicted = byHead(
      (h) =>
        bins.reduce((s, b) => s + b[split].activations * b.score[h], 0) / n,
    );
    const observed = byHead((h) => outcomes[h] / n);
    const brier = byHead(
      (h) =>
        bins.reduce((sum, b) => {
          const p = b.score[h],
            hits = b[split][h];
          return (
            sum + hits * (1 - p) ** 2 + (b[split].activations - hits) * p ** 2
          );
        }, 0) / n,
    );
    return { ...outcomes, predicted, observed, brier };
  };
  return {
    version: 1,
    synthetic: true,
    seed,
    cohorts: riskCohorts,
    conditions: "standard",
    regime: "correlated",
    baseline: "firstDispatch",
    rule: "protectCredit",
    training: summary("training"),
    validation: summary("validation"),
    bins,
  };
}

// Read lazily so the generator can run without an existing fitted table.
// The validation outcomes are never used to choose or update a score.
export function loadRisk() {
  const data: ReturnType<typeof fitRisk> = JSON.parse(
    readFileSync(riskFile, "utf8"),
  );
  assert.equal(data.version, 1);
  assert.equal(data.synthetic, true);
  assert.equal(data.seed, seed);
  assert.deepEqual(data.cohorts, riskCohorts);
  assert.equal(data.baseline, "firstDispatch");
  assert.equal(data.rule, "protectCredit");
  assert.equal(data.conditions, "standard");
  assert.equal(data.regime, "correlated");
  assert.deepEqual(
    data.bins.map((b) => [b.first, b.last]),
    riskBins,
  );
  for (const bin of data.bins)
    assert.deepEqual(
      bin.score,
      probabilities(bin.first, total([bin.training])),
    );
  return (week: number): LossScore => {
    if (!Number.isInteger(week) || week < 0 || week > 10)
      throw new Error("INVALID_WEEK");
    const bin = data.bins.find((b) => week <= b.last);
    assert(bin);
    return { ...bin.score };
  };
}
