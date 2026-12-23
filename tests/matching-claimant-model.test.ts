import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import {
  fitHazards,
  summarize,
} from "../scripts/matching-research/benchmark-claimant-fit";
import {
  chances,
  file,
  horizons,
  loadModel,
  served,
  validateModel,
  type Model,
} from "../scripts/matching-research/claimant-model";
import {
  delay,
  featureNames,
  original,
  partition,
  randomized,
  settings,
  stages,
  type Example,
} from "../scripts/matching-research/claimant-sample";
import { panels } from "../scripts/matching-research/claimant-panels";
import { panels as previous } from "../scripts/matching-research/joint-panels";
import type { Obligation } from "../scripts/matching-research/recovery-obligations";

const claim: Obligation = {
  id: 3,
  opened: 4,
  arrival: 0,
  oneWindow: false,
  reason: "miss",
  status: "open",
  due: 6,
  absent: 0,
  noEdge: 1,
  blocked: 0,
  escalated: false,
};
test("only an offer on this exact claim can cause recovery", () => {
  const other = {
    ...claim,
    opened: 7,
    due: 9,
    status: "offered" as const,
    closed: 8,
  };
  expect(original([other, claim], 3, 4, "miss")).toBe(claim);
  expect(() => original([other, claim], 3, 4, "cancelled")).toThrow(
    "CLAIM_MISMATCH",
  );
  expect(() => original([other, claim], 5, 4)).toThrow();
  expect(() => original([claim, claim], 3, 4)).toThrow();
  expect(delay(claim, 6)).toBeNull();
  expect(delay({ ...claim, status: "withdrawn", closed: 7 }, 6)).toBeNull();
  expect(delay({ ...claim, status: "offered", closed: 7 }, 6)).toBe(1);
  expect(() => delay({ ...claim, status: "offered" }, 6)).toThrow();
  expect(() => delay(other, 9)).toThrow();
  expect(() => delay(other, 7)).toThrow();
  for (const d of [null, 0, 1, 2, 3, 4, 19]) {
    expect(horizons.map((k) => served(d, k))).toEqual([
      d === 0,
      d === 0 || d === 1,
      d !== null && d <= 3,
      d !== null,
    ]);
  }
  expect(() => served(-1, "now")).toThrow();
});
test("discrete conditional forecasts accumulate without double counting prior offers", () => {
  const x = Array(featureNames.length).fill(0);
  const model = loadModel();
  for (const h of horizons)
    model[h] = { weights: [0, ...x], platt: { slope: 1, intercept: 0 } };
  expect(chances(model, x)).toEqual({
    now: 0.5,
    next: 0.75,
    four: 0.875,
    end: 0.9375,
  });
  expect(() => chances(model, [1])).toThrow();
  expect(() =>
    chances(
      model,
      x.map(() => NaN),
    ),
  ).toThrow();
  model.next.weights[2] = Infinity;
  expect(() => validateModel(model)).toThrow();
  model.next.weights[2] = 0;
  model.end.platt.slope = -1;
  expect(() => validateModel(model)).toThrow();
});
test("a fitted hazard sees only unserved claims and treats withdrawals as non-recoveries", () => {
  const x = Array(featureNames.length).fill(0);
  const examples: Example[] = [0, 1, 2, 3, 4, null, null, null].map(
    (delay) => ({ delay, x, alternate: false, replaceable: false }),
  );
  const m = fitHazards(examples, examples);
  const raw = chances(m, x, false),
    calibrated = chances(m, x);
  for (const [i, k] of horizons.entries()) {
    expect(raw[k]).toBeCloseTo([1 / 8, 2 / 8, 4 / 8, 5 / 8][i], 12);
    expect(calibrated[k]).toBeCloseTo(raw[k], 12);
  }
});
test("model stages, complete test teams and both experiments are disjoint", () => {
  let end = Math.max(...Object.values(previous).map((r) => r.first + r.pools));
  for (const stage of ["train", "calibrate", "validate"] as const) {
    const { first, size } = stages[stage];
    expect(first).toBeGreaterThanOrEqual(end);
    expect(size % 4).toBe(0);
    settings.forEach((s, i) => {
      expect(partition(stage, first + size * i)).toBe(s);
      expect(partition(stage, first + size * (i + 1) - 4)).toBe(s);
    });
    end = first + size * settings.length;
    for (const i of [first - 4, first + 1, end])
      expect(() => partition(stage, i)).toThrow();
  }
  for (const p of Object.values(panels).sort((a, b) => a.first - b.first)) {
    expect(p.first).toBeGreaterThanOrEqual(end);
    expect(p.pools % 128).toBe(0);
    end = p.first + p.pools;
  }
  expect(() => summarize({ train: [], calibrate: [], validate: [] })).toThrow();
});
test("training randomization preserves protected identities and uses only funded cases", () => {
  const w = { week: 8, weekly: 24, available: 7, denials: [0, 0, 0, 0] };
  const a = { id: 0, arrival: 0, oneWindow: false };
  const m = {
    pool: 0,
    kind: "renew" as const,
    opened: 5,
    claim: a,
    partners: [
      { ...a, id: 1, rank: 5 },
      { ...a, id: 2, rank: 4 },
    ],
  };
  const choices = new Set<number>();
  for (let i = 0; i < 256; i += 4) {
    const t = randomized(i, w, [m]);
    expect(t.before).toEqual([{ pool: 0, index: 0 }]);
    choices.add(t.funded[0].index);
    for (const protectedOwner of [{ oneWindow: true }, { arrival: 5 }]) {
      const keep = {
        ...m,
        partners: [{ ...m.partners[0], ...protectedOwner }, m.partners[1]],
      };
      expect(randomized(i, w, [keep]).funded).toEqual(t.before);
    }
    expect(randomized(i, { ...w, available: 6 }, [m]).funded).toHaveLength(0);
  }
  expect([...choices].sort()).toEqual([0, 1]);
});
test("saved model reconciles the independent validation groups and beats a constant on eligible alternatives", () => {
  const report = JSON.parse(readFileSync(file, "utf8")) as ReturnType<
    typeof summarize
  >;
  const m: Model = loadModel();
  expect(m).toEqual(report.model);
  const c = report.counts.validate;
  for (const [i, k] of horizons.entries()) {
    const v = report.validation[k];
    expect(v.all.calibrated.count).toBe(c.reviews);
    expect(v.all.calibrated.positive).toBe(c.offers[i]);
    expect(v.alternates.calibrated.count).toBe(c.alternates);
    for (const key of ["count", "positive"] as const) {
      expect(
        v.alternateLimited.calibrated[key] +
          v.alternateFlexible.calibrated[key],
      ).toBe(v.alternates.calibrated[key]);
    }
    expect(v.replaceable.calibrated.count).toBe(c.replaceable);
    expect(
      v.alternates.calibrated.positive + v.original.calibrated.positive,
    ).toBe(v.replaceable.calibrated.positive);
    for (const g of [v.all, v.replaceable, v.alternates]) {
      expect(g.calibrated.brier).toBeLessThan(g.constant.brier);
      expect(g.calibrated.observed).toBeCloseTo(
        g.calibrated.positive / g.calibrated.count,
        5,
      );
    }
  }
});
