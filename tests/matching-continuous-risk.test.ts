import { expect, test } from "vitest";
import data from "../resources/docs/matching-research/continuous-risk.json";
import {
  type Checkpoint,
  featureNames,
} from "../scripts/matching-research/continuous-history";
import { trajectoryHeads } from "../scripts/matching-research/continuous-impact";
import {
  panels,
  panelShard,
} from "../scripts/matching-research/continuous-panels";
import {
  evaluatePaths,
  forecastPath,
  loadPaths,
  pathGate,
  type Paths,
} from "../scripts/matching-research/continuous-risk";
import {
  splits,
  streamSamples,
} from "../scripts/matching-research/continuous-samples";
import {
  matchWork,
  minutes,
  permutation,
} from "../scripts/matching-research/continuous-workload";
import { draws, sum } from "../scripts/matching-research/simulate";

function checkpoint(week: number, prior: number): Checkpoint {
  const features = Array(featureNames.length).fill(0);
  features.splice(
    0,
    4,
    week / 52,
    0.5,
    Math.min(1, prior / 4),
    Number(prior > 0),
  );
  return { features, prior, week, exposed: [], doubles: [], fragile: [] };
}
test("an intervention history can cross the old endpoint and the last week never gets a free pass", () => {
  const heads = loadPaths(),
    step = checkpoint(25, 4);
  const scores = forecastPath(heads, 26, step);
  for (const k of trajectoryHeads) {
    expect(scores[k]).toBeGreaterThan(0);
    expect(scores[k]).toBeLessThan(1);
    heads[k].short = 1;
  }
  heads.repeat.short = scores.repeat / 2;
  expect(pathGate(heads, 26, "full")(step)).toBe(false);
  expect(pathGate(heads, 26, "noRepeat")(step)).toBe(true);
  heads.access.short = 0;
  expect(pathGate(heads, 26, "noRepeat")(step)).toBe(false);
  expect(() => pathGate(heads, 11, "full")).toThrow("UNSUPPORTED_DURATION");
  expect(() => forecastPath(heads, 26, checkpoint(26, 1))).toThrow(
    "INVALID_PATH_STATE",
  );
  expect(() => forecastPath(heads, 26, checkpoint(3, 3))).toThrow(
    "INVALID_PATH_STATE",
  );
  step.features[8] = Number.NaN;
  expect(() => forecastPath(heads, 26, step)).toThrow("INVALID_PATH_STATE");
});
test("evaluate each approval ordinal once per eligible path against its whole-trajectory event", () => {
  const d = { activeWeeks: 26, busy: false, pressure: false };
  const paths: Paths = [
    {
      ...d,
      index: 0,
      steps: [],
      loss: { offer: 0, meeting: 0, access: 0, repeat: 0 },
    },
    {
      ...d,
      index: 1,
      steps: [checkpoint(2, 0)],
      loss: { offer: 0, meeting: 0, access: 0, repeat: 0 },
    },
    {
      ...d,
      index: 2,
      steps: [checkpoint(2, 0), checkpoint(12, 1), checkpoint(20, 2)],
      loss: { offer: 1, meeting: 0, access: 1, repeat: 1 },
    },
  ];
  const scored = evaluatePaths(paths, loadPaths());
  expect(scored.approvals).toBe(4);
  expect(scored.first?.repeat.trajectory).toMatchObject({
    count: 2,
    positive: 1,
    observed: 0.5,
  });
  expect(scored.second?.repeat.trajectory).toMatchObject({
    count: 1,
    positive: 1,
    observed: 1,
  });
  expect(scored.second?.repeat.previous).toBeNull();
  expect(evaluatePaths(paths.slice(0, 1), loadPaths()).first).toBeNull();
});
test("training, calibration, validation and every decision cohort use distinct whole reviewer teams", () => {
  const seen = new Set<number>();
  for (const { first, pools } of [
    ...Object.values(splits),
    ...Object.values(panels),
  ]) {
    expect([first % 4, pools % 4]).toEqual([0, 0]);
    for (let index = first; index < first + pools; index += 4) {
      if (seen.has(index)) throw new Error("REUSED_TEAM");
      seen.add(index);
    }
  }
  expect(() => streamSamples(splits.calibrate.first - 4, 8)).toThrow(
    "INVALID_SAMPLE",
  );
  expect(() => streamSamples(panels.standard.first, 4)).toThrow(
    "INVALID_SAMPLE",
  );
  expect(() => panelShard("annual", panels.annual.first, 2)).toThrow(
    "INVALID_PANEL_SHARD",
  );
  expect(() => panelShard("busy", panels.standard.first, 4)).toThrow(
    "INVALID_PANEL_SHARD",
  );
  expect(data.splits).toEqual(splits);
  for (const ordinal of ["first", "second"] as const) {
    const r = data.validate[ordinal];
    expect(r.access.trajectory.brier).toBeLessThan(r.access.previous.brier);
    expect(r.repeat.trajectory.brier).toBeLessThan(r.repeat.flat.brier);
    expect(r.repeat.trajectory.count).toEqual(
      data.byDuration.reduce(
        (v, x) => v + x[ordinal].repeat.trajectory.count,
        0,
      ),
    );
  }
});

function allTotals(row: number[]) {
  let sums = [0];
  for (const cost of row) sums = [...sums, ...sums.map((x) => x + cost)];
  return new Set(sums);
}
test("the exact workload matcher finds the common maximum even with negative incremental pair minutes", () => {
  const rng = draws("continuous-work-test", 12);
  for (let t = 0; t < 90; t++) {
    const costs = Array.from({ length: 4 }, () =>
      Array.from({ length: 6 }, () => rng(25) - 8),
    );
    const sets = costs.map(allTotals);
    const upper = Math.min(...costs.map(sum));
    const optimum = Math.max(
      0,
      ...[...sets[0]].filter((x) => x <= upper && sets.every((s) => s.has(x))),
    );
    const order = [1, 4, 2, 5, 3, 0];
    if (!optimum) {
      expect(() => matchWork(costs, order)).toThrow("NO_COMMON_WORK");
      continue;
    }
    const r = matchWork(costs, order);
    expect(r.target).toBe(optimum);
    for (const [i, take] of r.selected.entries())
      expect(sum(costs[i].filter((_, j) => take[j]))).toBe(optimum);
  }
  expect(minutes({ pairReviews: 3, minutes: 7 }, "combined")).toBe(52);
  expect(minutes({ pairReviews: 3, minutes: 7 }, "outreach")).toBe(7);
});
test("cost ties follow the pre-drawn team order, with no artificial paid time", () => {
  const costs = [
    [3, 3, 3],
    [1, 2, 0],
  ];
  expect(matchWork(costs, [0, 1, 2]).selected[0]).toEqual([true, false, false]);
  expect(matchWork(costs, [2, 1, 0]).selected[0]).toEqual([false, false, true]);
  expect(() => matchWork(costs, [0, 1, 1])).toThrow("INVALID_COSTS");
  expect(() => matchWork([[1.2], [1]], [0])).toThrow("INVALID_COSTS");
  expect(() => matchWork([[2], [3]], [0])).toThrow("NO_COMMON_WORK");
  expect(permutation(1, 9)).toEqual(permutation(1, 9));
  expect(permutation(1, 9)).not.toEqual(permutation(1, 8));
});

test("the secondary repeat threshold is confined to the independent 26-week pressure check", () => {
  const heads = loadPaths(),
    step = checkpoint(12, 1);
  expect(heads.repeat.pressureShort).toBeLessThan(heads.repeat.short);
  const pressure = pathGate(heads, 26, "pressure");
  expect(() => pressure(step)).toThrow("INVALID_PRESSURE_DESIGN");
  step.features[featureNames.indexOf("pressure")] = 1;
  expect(pressure(step)).toBe(
    Object.entries(forecastPath(heads, 26, step)).every(([key, p]) => {
      if (key === "repeat") return p <= Number(heads.repeat.pressureShort);
      return p <= heads[key as keyof typeof heads].short;
    }),
  );
});
