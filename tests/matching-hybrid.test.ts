import { expect, test } from "vitest";
import { allocate } from "../scripts/matching-research/allocator";
import { hybridBenchmark } from "../scripts/matching-research/benchmark-hybrid";
import {
  hybridForMembers,
  optimizeHybrid,
  weakerFit,
} from "../scripts/matching-research/hybrid";
import {
  asOf,
  fixture,
} from "../scripts/matching-research/preference-fixtures";
import { reciprocal } from "../scripts/matching-research/preferences";
import { n, pool } from "../scripts/matching-research/simulate";
import prior from "../resources/docs/matching-research/preference-results.json";
import results from "../resources/docs/matching-research/hybrid-results.json";

const limits = { maxDisplaced: 2, protectAfterHours: 336 };
const ab = { a: 0, b: 1 },
  ac = { a: 0, b: 2 },
  bc = { a: 1, b: 2 },
  bd = { a: 1, b: 3 },
  cd = { a: 2, b: 3 };
const triangle = [
  { ...ab, fit: 0.1 },
  { ...ac, fit: 0.8 },
  { ...bc, fit: 0.9 },
];

test("global fit beats a greedy pick even with no change of roster", () => {
  const graph = [
    { ...ab, fit: 1 },
    { ...cd, fit: 0 },
    { ...ac, fit: 0.8 },
    { ...bd, fit: 0.7 },
  ];
  expect(
    optimizeHybrid([600, 500, 400, 300], graph, 2, {
      ...limits,
      maxDisplaced: 0,
    }),
  ).toStrictEqual([ac, bd]);
});

test("the highest-fit edge cannot strand a pair and reduce the full maximum", () => {
  const graph = [
    { ...ab, fit: 1 },
    { ...ac, fit: 0.1 },
    { ...bd, fit: 0.2 },
  ];
  expect(optimizeHybrid([4, 3, 2, 1], graph, 1, limits)).toStrictEqual([ac]);
});

test("locking a leading group prevents a loss that deferral cannot undo", () => {
  // AC leaves B with no eligible partner, even though DE preserves capacity.
  const graph = [...triangle, { a: 3, b: 4, fit: 0.5 }];
  const waits = [5, 4, 3, 2, 1];
  expect(optimizeHybrid(waits, graph, 1, limits)).toStrictEqual([ac]);
  expect(
    optimizeHybrid(waits, graph, 1, { ...limits, protectFirst: 2 }),
  ).toStrictEqual([ab]);
});

test("partial evidence abstains, and expired or masked inputs restore the reference", () => {
  const { people, masked } = fixture(9);
  const edges = pool(9).fixed[0];
  const waits = people.map((_, i) => n - i);
  const baseline = allocate(n, edges, 5, "preserveWait").map(({ a, b }) => ({
    a,
    b,
  }));
  const partial = reciprocal(masked[0], masked[1], asOf);
  expect(partial.scored).toBe(true);
  expect(weakerFit(partial)).toBeNull();
  expect(hybridForMembers(masked, edges, 5, asOf, waits, limits)).toStrictEqual(
    baseline,
  );
  expect(
    hybridForMembers(people, edges, 5, asOf + 90 * 86400000, waits, limits),
  ).toStrictEqual(baseline);
  const full = reciprocal(people[0], people[1], asOf);
  expect(weakerFit(full)).toBe(
    Math.min(full.ab?.lower ?? -1, full.ba?.lower ?? -1),
  );
});

test("dense tied graphs respect the total budget and retain the earliest optimum", () => {
  const waits = Array.from({ length: n }, (_, i) => 100 - i);
  const complete = waits.flatMap((_, a) =>
    waits.flatMap((_, b) => (a < b ? [{ a, b }] : [])),
  );
  const solve = (key: "a" | "b") =>
    optimizeHybrid(
      waits,
      complete.map((e) => ({ ...e, fit: e[key] >= 10 ? 1 : 0.1 })),
      5,
      limits,
    );
  const prefix = [ab, cd, { a: 4, b: 5 }];
  expect(solve("a")).toStrictEqual([
    ...prefix,
    { a: 6, b: 7 },
    { a: 10, b: 11 },
  ]);
  expect(solve("b")).toStrictEqual([
    ...prefix,
    { a: 6, b: 10 },
    { a: 7, b: 11 },
  ]);
});

test("reject malformed limits, ages, grants' evaluation clock and graphs", () => {
  for (const change of [
    { maxDisplaced: -1 },
    { maxDisplaced: 11 },
    { maxDisplaced: 1.1 },
    { protectFirst: 4 },
    { protectFirst: -1 },
    { protectAfterHours: NaN },
    { protectAfterHours: -1 },
    { deferred: [-1] },
    { deferred: [3] },
    { deferred: [1, 1] },
  ]) {
    expect(() =>
      optimizeHybrid([2, 1, 0], triangle, 1, { ...limits, ...change }),
    ).toThrow("INVALID_LIMITS");
  }
  for (const waits of [
    [1, 2, 0],
    [1, 0, -1],
    [NaN, 0, 0],
    [3, 1.9, 0],
  ])
    expect(() => optimizeHybrid(waits, triangle, 1, limits)).toThrow(
      "INVALID_WAIT",
    );
  for (const fit of [NaN, Infinity, 1.1, -0.1])
    expect(() => optimizeHybrid([1, 0], [{ ...ab, fit }], 1, limits)).toThrow(
      "INVALID_FIT",
    );
  expect(() => optimizeHybrid([2, 1, 0], triangle, 6, limits)).toThrow(
    "CAPACITY",
  );
  expect(() => optimizeHybrid([1, 0], triangle, 1, limits)).toThrow(
    "INVALID_PAIR",
  );
  const [a, b] = fixture(0).people;
  expect(() => hybridForMembers([a, a], [ab], 1, asOf, [1, 0], limits)).toThrow(
    "DUPLICATE_MEMBER",
  );
  expect(() => hybridForMembers([a, b], [ab], 1, NaN, [1, 0], limits)).toThrow(
    "INVALID_TIME",
  );
  expect(() => hybridForMembers([a, b], [ab], 1, asOf, [1], limits)).toThrow(
    "INVALID_WAIT",
  );
  expect(optimizeHybrid([2, 1, 0], triangle, 0, limits)).toStrictEqual([]);
  expect(optimizeHybrid([], [], 5, limits)).toStrictEqual([]);
  expect(() => hybridBenchmark(1)).toThrow("NEED_MULTIPLE_POOLS");
});

test("the full replay reproduces all 18 previous variants and audits each new policy", () => {
  const actual = hybridBenchmark();
  expect(actual).toEqual(results);
  expect(actual.replication.firstPoolIndex).toBe(actual.runs);
  for (const sample of [...actual.scenarios, actual.replication]) {
    expect(sample.results).toHaveLength(26);
    expect(sample.hybridMinus).toHaveLength(25);
    const protectedAccess = sample.protectTenMinus.find(
      (r) => r.policy === "preserveWait",
    );
    expect(protectedAccess?.oldestTenInFirst.lower).toBe(0);
  }
  for (const [i, s] of actual.scenarios.entries()) {
    const before = prior.scenarios[i];
    expect(s.scenario).toBe(before.scenario);
    expect(s.initialOneOption).toBe(before.initialOneOption);
    expect(s.results.slice(0, before.results.length)).toMatchObject(
      before.results,
    );
    for (const audit of s.constraints) {
      expect(audit.maxMovedInAnyBatch).toBeLessThanOrEqual(audit.maxDisplaced);
      expect(audit.meanDisplacedStillWaitingAtEnd).toBeLessThanOrEqual(
        audit.meanDisplaced,
      );
    }
  }
}, 120000);
