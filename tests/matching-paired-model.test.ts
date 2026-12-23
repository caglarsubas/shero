import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { summarize as summarizeFit } from "../scripts/matching-research/benchmark-paired-fit";
import {
  loadModel as loadPrior,
  horizons,
} from "../scripts/matching-research/claimant-model";
import { panels as priorPanels } from "../scripts/matching-research/claimant-panels";
import {
  featureNames,
  settings,
  type Stage,
} from "../scripts/matching-research/claimant-sample";
import {
  label,
  offset,
  evaluateEffects,
} from "../scripts/matching-research/paired-fit";
import {
  file,
  loadModel,
  input,
  effect,
  predict,
  validate,
  cells,
  design,
  direction,
  features,
  type Input,
} from "../scripts/matching-research/paired-model";
import { panels } from "../scripts/matching-research/paired-panels";
import {
  collect,
  partition,
  stages,
} from "../scripts/matching-research/paired-sample";
const prior = loadPrior(),
  model = loadModel();
const report: ReturnType<typeof summarizeFit> = JSON.parse(
  readFileSync(file, "utf8"),
);
function pair(single: boolean, limited: boolean) {
  const a = featureNames.map((k) => Number(k === "claimLimited" && single));
  const b = a.slice();
  b[featureNames.indexOf("partnerLimited")] = Number(limited);
  b[featureNames.indexOf("partnerDegree")] = 0.5;
  return { base: { rank: 10, x: a }, other: { rank: 9.99, x: b } };
}
test("the label concerns the same offer deadline, including ties, withdrawals and reversals", () => {
  for (const [a, b, y] of [
    [0, 2, [-1, -1, 0, 0]],
    [4, 3, [0, 0, 1, 0]],
    [null, 1, [0, 1, 1, 1]],
    [null, null, [0, 0, 0, 0]],
    [7, null, [0, 0, 0, -1]],
  ] as const) {
    const labels = (before: number | null, after: number | null) =>
      horizons.map((h) => label({ before, after }, h));
    expect(labels(a, b)).toEqual(y);
    expect(labels(b, a)).toEqual(y.map((n) => (n === 0 ? 0 : -n)));
  }
  expect(() => label({ before: -1, after: 0 }, "end")).toThrow();
  expect(effect(0.5, 0.75)).toEqual({
    gain: 0.375,
    loss: 0.125,
    tie: 0.5,
    difference: 0.25,
  });
  for (const v of [-1e-6, 1.001, NaN, Infinity]) {
    expect(() => effect(v, 0.5)).toThrow();
    expect(() => effect(0.5, v)).toThrow();
  }
});
test("a time-stamped pair excludes outcome labels, preserves context and uses signed partner features", () => {
  const c = pair(true, false),
    a = input(c, prior);
  const extra = { ...c, before: 0, after: null, team: 1 };
  expect(input(extra, prior)).toEqual(a);
  expect(a.x[features.indexOf("difference.partnerDegree")]).toBe(0.5);
  expect(direction(a, "end").at(-1)).toBe(10 * a.marginal.end);
  c.other.x[featureNames.indexOf("minutes")] = 0.1;
  expect(() => input(c, prior)).toThrow("INVALID_PAIRED_INPUT");
  for (const [k, value] of [
    ["partnerLimited", 1],
    ["partnerAge", NaN],
    ["partnerAge", -1],
  ] as const) {
    const malformed = pair(true, false);
    malformed.base.x[featureNames.indexOf(k)] = value;
    expect(() => input(malformed, prior)).toThrow();
  }
  expect(() => predict(model, { ...a, x: a.x.slice(1) })).toThrow();
  expect(() =>
    predict(model, { ...a, cell: "other" } as unknown as Input),
  ).toThrow();
});
test("schedule-specific calibration has an independent effect and missing cells inherit their parent", () => {
  expect(offset([])).toEqual({ n: 0, positive: 0, shift: 0 });
  const up = offset([{ label: true, p: 0.5 }]).shift;
  expect(up).toBeGreaterThan(0);
  expect(up).toBeCloseTo(-offset([{ label: false, p: 0.5 }]).shift, 10);
  const changed = structuredClone(model);
  changed.win.offsets.single.shift += 0.25;
  for (const [i, c] of cells.entries()) {
    const a = input(pair(i >= 2, !!(i % 2)), prior);
    expect(a.cell).toBe(c);
    expect(predict(model, a, false)).toEqual(predict(changed, a, false));
    const separate = predict(model, a);
    for (const h of horizons) {
      const p = separate[h];
      expect(p.gain + p.loss + p.tie).toBeCloseTo(1, 12);
      expect(p.difference).toBeCloseTo(p.gain - p.loss, 12);
      if (i >= 2)
        expect(predict(changed, a)[h].difference).toBeGreaterThan(p.difference);
      else expect(predict(changed, a)[h]).toEqual(p);
    }
  }
  changed.win.offsets.singleSingle.n++;
  expect(() => validate(changed)).toThrow();
  const corrupt = structuredClone(model);
  corrupt.change.four.weights[1] = NaN;
  expect(() => validate(corrupt)).toThrow();
});
test("training, calibration, untouched validation and all six comparison samples are disjoint", () => {
  let until = Math.max(
    ...Object.values(priorPanels).map((d) => d.first + d.pools),
  );
  for (const k of Object.keys(stages) as Stage[]) {
    const d = stages[k];
    expect(d.first).toBeGreaterThanOrEqual(until);
    until = d.first + d.size * settings.length;
    expect(report.counts[k].pools).toBe(until - d.first);
    expect(report.counts[k].teams * 4).toBe(report.counts[k].pools);
    for (const [i, s] of settings.entries())
      expect(partition(k, d.first + i * d.size)).toBe(s);
    expect(() => partition(k, until)).toThrow();
    expect(() => collect(k, d.first + 1, 4)).toThrow();
    expect(() => collect(k, d.first, 2)).toThrow();
  }
  for (const d of Object.values(panels)) {
    expect(d.first).toBeGreaterThanOrEqual(until);
    until = d.first + d.pools;
  }
  expect(() =>
    summarizeFit({ train: [], calibrate: [], validate: [] }),
  ).toThrow();
});
test("the paired generator replays a single claim against two eligible alternatives on the same team", () => {
  const [b] = collect("train", 460008, 4);
  expect(b.claims).toBe(1);
  expect(b.examples.map((r) => [r.before, r.after])).toEqual([
    [0, null],
    [0, null],
  ]);
  expect(b.examples[0].base).toEqual(b.examples[1].base);
  expect(b.examples[0].other).not.toEqual(b.examples[1].other);
  expect(collect("train", 460008, 4)).toEqual([b]);
  const validation = evaluateEffects(
    model,
    b.examples.map((r) => ({
      ...input(r, prior),
      team: b.first,
      before: r.before,
      after: r.after,
    })),
  );
  expect(validation.all.four).toMatchObject({
    n: 2,
    teams: 1,
    losses: 2,
    separate: { se: null },
    zero: { mse: 1 },
  });
}, 180000);
test("the published validation scores reconcile by schedule, team and decision clock", () => {
  expect(report.design).toEqual(design);
  expect(report.model).toEqual(model);
  const v = report.validation;
  for (const h of horizons) {
    const s = v.all[h],
      one = v.single[h],
      flex = v.flex[h];
    assert(s && one && flex);
    expect(s.n).toBe(report.counts.validate.pairs);
    expect(s.n).toBe(one.n + flex.n);
    expect(one.n).toBe(report.counts.validate.singleClaim);
    expect(s.n).toBe(cells.reduce((n, c) => n + (v[c][h]?.n ?? 0), 0));
    expect(s.zero.mse).toBeCloseTo((s.gains + s.losses) / s.n, 5);
    expect(s.observed).toBeCloseTo((s.gains - s.losses) / s.n, 5);
    expect(s.separate.predicted).toBeCloseTo(
      s.separate.gain - s.separate.loss,
      5,
    );
    expect(s.mseChange.vsMarginal.average).toBeCloseTo(
      s.separate.mse - s.marginal.mse,
      5,
    );
    expect(s.mseChange.vsMarginal.se).toBeGreaterThan(0);
  }
  expect(v.admitted.four).toMatchObject({ n: 565, gains: 24, losses: 36 });
  expect(v.singleAdmitted.four).toEqual(v.admitted.four);
  expect(v.pooledAdmitted.four).toBeNull();
});
