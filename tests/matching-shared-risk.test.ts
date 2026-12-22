import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { loadRisk, riskBins } from "../scripts/matching-research/async-risk";
import { asyncPanels } from "../scripts/matching-research/benchmark-async";
import { sampleSharedRisk } from "../scripts/matching-research/benchmark-shared-risk";
import {
  evaluateSharedRisk,
  fitSharedBins,
  loadSharedRisk,
  sharedCohorts,
  sharedRiskFile,
  type RiskPath,
  type sharedRiskReport,
} from "../scripts/matching-research/shared-risk";

const none = { offer: 0, meeting: 0, access: 0 };
const lost = { offer: 1, meeting: 0, access: 1 };
const restored: RiskPath = {
  pool: 110000,
  proposals: 4,
  steps: [
    { week: 2, ...lost },
    { week: 3, ...none },
    { week: 9, ...none },
  ],
  loss: none,
};

test("the new training cohort ends before paired forced and ordinary validation", () => {
  const { training, validation, transfer } = sharedCohorts;
  const previous = asyncPanels.pressure;
  expect(training.first).toBeGreaterThanOrEqual(
    previous.first + previous.pools,
  );
  expect(training.first + training.pools).toBe(validation.first);
  expect(validation.first + validation.pools).toBe(126000);
  expect(transfer).toEqual({ ...validation, forced: false });
  expect(() => sampleSharedRisk("training", 121999, 2)).toThrow(
    "INVALID_COHORT",
  );
  expect(() => sampleSharedRisk("validation", 121999, 2)).toThrow(
    "INVALID_COHORT",
  );
  expect(() => sampleSharedRisk("transfer", 125999, 2)).toThrow(
    "INVALID_COHORT",
  );
  expect(() => sampleSharedRisk("training", 110000, 0)).toThrow(
    "INVALID_COHORT",
  );
});

test("a sparse initial or repeat stratum shrinks toward the frozen single-activation estimate", () => {
  const prior = loadRisk();
  const bins = fitSharedBins([restored]);
  const early = bins[0];
  expect(early.initial.training).toEqual({ n: 1, ...lost });
  expect(early.repeated.training).toEqual({ n: 1, ...none });
  expect(early.initial.score.offer).toBeCloseTo((1 + 64 * prior(2).offer) / 65);
  expect(early.repeated.score.offer).toBeCloseTo((64 * prior(2).offer) / 65);
  expect(bins[1].repeated.score).toEqual(prior(4));
  expect(bins.at(-1)?.repeated.score).toEqual(none);
});

test("losses can reverse between interventions and path scoring uses the whole pool once", () => {
  const bins = fitSharedBins([restored]);
  const saved = structuredClone(bins);
  const sample = evaluateSharedRisk(bins, [
    restored,
    { pool: 110001, proposals: 1, steps: [], loss: none },
  ]);
  expect(sample.activations.initial.events).toEqual({ n: 1, ...lost });
  expect(sample.activations.repeated.events).toEqual({ n: 2, ...none });
  expect(sample.trajectories.all.events).toEqual({ n: 2, ...none });
  const multiple = sample.trajectories.multiple;
  expect(multiple.events).toEqual({ n: 1, ...none });
  const expected =
    bins[0].initial.score.access +
    bins[0].repeated.score.access +
    bins[4].repeated.score.access;
  expect(multiple.recalibrated.predicted.access).toBeCloseTo(expected);
  expect(multiple.recalibrated.signedError.access).toBeCloseTo(expected);
  expect(multiple.recalibrated.brier.access).toBeCloseTo(expected ** 2);
  expect(sample.trajectories.all.recalibrated.predicted.access).toBeCloseTo(
    expected / 2,
  );
  expect(bins).toEqual(saved);
});

test("terminal harm, duplicated approvals, and losses with no contributing intervention are rejected", () => {
  for (const steps of [
    [{ week: 10, ...lost }],
    [
      { week: 3, ...none },
      { week: 3, ...lost },
    ],
    [
      { week: 5, ...lost },
      { week: 2, ...none },
    ],
    [{ week: 4, ...none, access: 1 }],
    [],
  ]) {
    expect(() => fitSharedBins([{ ...restored, steps, loss: lost }])).toThrow();
  }
});

test("stored counts, signed errors and Brier scores reconcile across strata and cohorts", () => {
  const report: ReturnType<typeof sharedRiskReport> = JSON.parse(
    readFileSync(sharedRiskFile, "utf8"),
  );
  const estimate = loadSharedRisk();
  expect(report.bins.map((b) => [b.first, b.last])).toEqual(riskBins);
  for (const split of ["training", "validation", "transfer"] as const) {
    const { activations, trajectories, pools } = report[split];
    expect(trajectories.all.events.n).toBe(pools);
    expect(trajectories.active.events.n).toBe(activations.initial.events.n);
    expect(trajectories.multiple.events.n).toBeLessThanOrEqual(
      activations.repeated.events.n,
    );
    for (const group of ["initial", "repeated"] as const) {
      const metrics = activations[group];
      const n = metrics.events.n;
      expect(n).toBe(
        report.bins.reduce((sum, b) => sum + b[group][split].n, 0),
      );
      for (const k of ["offer", "meeting", "access"] as const) {
        for (const model of ["old", "recalibrated"] as const) {
          let events = 0,
            expected = 0,
            squared = 0;
          for (const b of report.bins) {
            const score = model === "old" ? b.old : b[group].score;
            const r = b[group][split];
            events += r[k];
            expected += r.n * score[k];
            squared +=
              r[k] * (1 - score[k]) ** 2 + (r.n - r[k]) * score[k] ** 2;
          }
          expect(metrics.events[k]).toBe(events);
          expect(metrics[model].signedError[k]).toBeCloseTo(
            (expected - events) / n,
            10,
          );
          expect(metrics[model].brier[k]).toBeCloseTo(squared / n, 10);
        }
      }
    }
  }
  for (const b of report.bins) {
    for (let t = b.first; t <= b.last; t++) {
      expect(estimate(t, 0)).toEqual(b.initial.score);
      expect(estimate(t, 1)).toEqual(b.repeated.score);
      expect(estimate(t, 2)).toEqual(b.repeated.score);
    }
  }
  expect(estimate(10, 0)).toEqual(none);
  expect(estimate(10, 4)).toEqual(none);
  const output = estimate(4, 1);
  output.offer = 1;
  expect(estimate(4, 1)).toEqual(report.bins[1].repeated.score);
  for (const invalid of [-1, 0.5, NaN, Infinity]) {
    expect(() => estimate(3, invalid)).toThrow("INVALID_APPROVAL_COUNT");
    expect(() => estimate(invalid, 0)).toThrow("INVALID_WEEK");
  }
  expect(() => estimate(11, 0)).toThrow("INVALID_WEEK");
});

test("a continuing planner replays three successive interventions against their own prior histories", () => {
  const [path] = sampleSharedRisk("training", 110013, 1);
  expect(path.proposals).toBe(6);
  expect(path.steps).toHaveLength(3);
  const weeks = path.steps.map((s) => s.week);
  expect(weeks).toEqual([...new Set(weeks)].sort((a, b) => a - b));
  expect(path.loss).toEqual(none);
}, 90000);
