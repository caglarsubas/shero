import { expect, test } from "vitest";
import type { Calibrator } from "../scripts/matching-research/calibration";
import {
  optimizeHybrid,
  type AccessGuard,
} from "../scripts/matching-research/hybrid";
import {
  optimizeProtected,
  type ProtectedOptions,
} from "../scripts/matching-research/protected";
import { pool } from "../scripts/matching-research/simulate";
import {
  signals,
  uncertainSchedule,
} from "../scripts/matching-research/uncertainty-fixtures";
import { schedule } from "../scripts/matching-research/dynamic-fixtures";

const data: Calibrator = {
  firstPool: 1000,
  runs: 30,
  bins: [20, 10, 30, 25, 50, 45].map((p) => ({
    offered: 98,
    cancelled: p - 1,
    probability: p / 100,
  })),
};
const ab = { a: 0, b: 1 },
  cd = { a: 2, b: 3 },
  ac = { a: 0, b: 2 },
  bd = { a: 1, b: 3 };
const waits = [30, 20, 10, 0];
const scores = [
  { ...ab, fit: 0 },
  { ...cd, fit: 0 },
  { ...ac, fit: 1 },
  { ...bd, fit: 1 },
];
const mixed = waits.map((_, group) => ({
  group,
  constrained: group % 2 === 0,
}));

test("keeping the same people can still reduce their access through a riskier partner", () => {
  const plan = (options: ProtectedOptions) =>
    optimizeProtected(waits, scores, 2, [], mixed, data, options);
  expect(plan({ access: "none" })).toStrictEqual([ac, bd]);
  expect(plan({ access: "people" })).toStrictEqual([ac, bd]);
  expect(plan({ access: "group" })).toStrictEqual([ab, cd]);
  expect(plan({})).toStrictEqual([ab, cd]);
  expect(plan({ ranking: "fit" })).toStrictEqual([ab, cd]);
});

test("calibration can reverse a fit-only choice, but cannot move an incomplete reference edge", () => {
  const people = waits.map((_, i) => ({ group: i % 2, constrained: false }));
  const edges = scores.map((e, i) => ({ ...e, fit: i < 2 ? 0.51 : 0.5 }));
  expect(optimizeProtected(waits, edges, 2, [], people, data)).toStrictEqual([
    ac,
    bd,
  ]);
  expect(
    optimizeProtected(waits, edges, 2, [], people, data, { ranking: "fit" }),
  ).toStrictEqual([ab, cd]);
  expect(
    optimizeProtected(
      waits,
      [{ ...ab, fit: null }, ...edges.slice(1)],
      2,
      [],
      people,
      data,
    ),
  ).toStrictEqual([ab, cd]);
});

test("invalid access rules, missing signals, or malformed models never switch off protection", () => {
  const plan = (options: ProtectedOptions) =>
    optimizeProtected(waits, scores, 2, [], mixed, data, options);
  expect(() =>
    plan({ access: "ignore" } as unknown as ProtectedOptions),
  ).toThrow("INVALID_OPTIONS");
  expect(() => plan({ ranking: "bad" } as unknown as ProtectedOptions)).toThrow(
    "INVALID_OPTIONS",
  );
  expect(() =>
    optimizeProtected(waits, scores, 2, [], mixed.slice(1), data),
  ).toThrow("INVALID_SIGNALS");
  expect(() =>
    optimizeProtected(waits, scores, 2, [], mixed, { ...data, bins: [] }),
  ).toThrow("INVALID_CALIBRATOR");
  const check = (accessGuard: AccessGuard) =>
    optimizeHybrid(waits, scores, 2, {
      maxDisplaced: 2,
      protectAfterHours: 336,
      accessGuard,
    });
  const guard: AccessGuard = {
    mode: "individual",
    constrained: mixed.map((p) => p.constrained),
    survival: waits.map(() => waits.map(() => 0.5)),
  };
  for (const invalid of [
    { constrained: [true] },
    { constrained: Array<boolean>(4) },
    { survival: [] },
    { survival: [[0], ...guard.survival.slice(1)] },
  ])
    expect(() => check({ ...guard, ...invalid })).toThrow(
      "INVALID_ACCESS_GUARD",
    );
  for (const p of [-1, 0.4, 1.1, NaN]) {
    const survival = guard.survival.map((row) => [...row]);
    survival[1][0] = p;
    expect(() => check({ ...guard, survival })).toThrow("INVALID_PROBABILITY");
  }
});

test("the aligned schedule changes only the number of available windows", () => {
  const mask = signals(1500).map((p) => p.constrained);
  const one = pool(
    1500,
    8,
    mask.map(() => true),
  );
  const both = pool(
    1500,
    8,
    mask.map(() => false),
  );
  const aligned = pool(1500, 8, mask);
  const edges = (rows: (typeof one.changing)[number]) =>
    new Set(rows.map((e) => 40 * e.a + e.b));
  let extra = 0;
  for (let t = 0; t < 8; t++) {
    const first = edges(one.changing[t]),
      all = edges(both.changing[t]),
      actual = edges(aligned.changing[t]);
    for (const k of first) expect(actual.has(k)).toBe(true);
    for (const k of actual) expect(all.has(k)).toBe(true);
    for (const { a, b } of both.changing[t]) {
      if (mask[a] && mask[b])
        expect(actual.has(40 * a + b)).toBe(first.has(40 * a + b));
      if (!mask[a] && !mask[b]) expect(actual.has(40 * a + b)).toBe(true);
    }
    extra += actual.size - first.size;
  }
  expect(extra).toBeGreaterThan(0);
  expect(() => pool(1500, 8, [true])).toThrow("INVALID_WINDOWS");
  const old = uncertainSchedule(1500, "correlated");
  const current = uncertainSchedule(1500, "correlated", true);
  const before = schedule(1500, "arrivals", mask);
  for (const [t, { edges, ...events }] of current.weeks.entries()) {
    const { edges: _, ...previous } = old.weeks[t];
    expect(events).toEqual(previous);
    expect(before.weeks[t].edges).toEqual(expect.arrayContaining(edges));
  }
});
