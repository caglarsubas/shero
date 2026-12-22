import { test, expect } from "vitest";
import { byWait, type Pair } from "../scripts/matching-research/allocator";
import { projectForecast } from "../scripts/matching-research/benchmark-uncertainty";
import {
  dynamicMatching,
  type Snapshot,
} from "../scripts/matching-research/dynamic";
import { forecast } from "../scripts/matching-research/forecast";
import {
  asOf,
  fixture,
} from "../scripts/matching-research/preference-fixtures";
import {
  signals,
  uncertainSchedule,
} from "../scripts/matching-research/uncertainty-fixtures";
import {
  uncertaintyMatching,
  optimizeUncertain,
  type UncertaintyOptions,
} from "../scripts/matching-research/uncertainty";

const ab = { a: 0, b: 1 },
  ac = { a: 0, b: 2 },
  bc = { a: 1, b: 2 },
  bd = { a: 1, b: 3 };
const waits = [6, 5, 4, 3, 2, 1];
const graph = waits.flatMap((_, a) =>
  waits.flatMap((_, b) =>
    a < b ? [{ a, b, fit: a ? 0 : b === 1 ? 0.95 : b === 2 ? 0.6 : 0 }] : [],
  ),
);
const matrix: number[][] = waits.map((_, i) =>
  waits.map((_, j) => (i === j ? 0 : 0.01)),
);
matrix[0][1] = matrix[1][0] = 0.65;
matrix[0][2] = matrix[2][0] = 0.9;
function plan(
  options: UncertaintyOptions = {},
  continuations: Pair[][] = [[bd]],
  survival = matrix,
) {
  return optimizeUncertain(
    waits,
    graph,
    1,
    [],
    { survival, continuations },
    options,
  );
}

test("expected access and fit change selection without overriding two-exit or wait protection", () => {
  expect(plan()).toStrictEqual([ac]);
  expect(plan({ objective: "fit" })).toStrictEqual([ab]);
  expect(plan({ objective: "expectedFit" })).toStrictEqual([ab]);
  expect(plan({ withdrawalLimit: 3 })).toStrictEqual([ab]);
  expect(plan({ protectFirst: 2 })).toStrictEqual([ab]);
  expect(
    optimizeUncertain(waits, graph, 1, [1], {
      survival: matrix,
      continuations: [[bd]],
    }),
  ).toStrictEqual([ab]);
  // Having just two remaining partners is enough for one withdrawal.
  const reduced = graph.filter((e) => e.a !== 1 || e.b !== 5);
  const choose = (withdrawalLimit: number) =>
    optimizeUncertain(
      waits,
      reduced,
      1,
      [],
      { survival: matrix, continuations: [[bd]] },
      { withdrawalLimit },
    );
  expect(choose(1)).toStrictEqual([ac]);
  expect(choose(2)).toStrictEqual([ab]);
});

test("missing readiness and occupied partners count as failures even if forecasts have edges", () => {
  expect(plan({}, [[bc]])).toStrictEqual([ab]);
  expect(plan({}, [[bd], [], [], []])).toStrictEqual([ac]);
  expect(plan({}, [[bd], [], [], [], []])).toStrictEqual([ab]);
  const seven = Array.from({ length: 100 }, (_, i) => (i < 7 ? [bd] : []));
  expect(plan({ minContinuationShare: 0.07 }, seven)).toStrictEqual([ac]);
  expect(plan({ minContinuationShare: 0.07001 }, seven)).toStrictEqual([ab]);
});

test("forecast caches match fresh local draws for a reordered queue after exclusions", () => {
  const index = 31;
  const context = signals(index);
  const ids = context.map((_, i) => i);
  const week = 2;
  const edges = uncertainSchedule(index, "correlated").weeks[week].edges;
  const s: Snapshot = {
    ids,
    edges,
    week,
    capacity: 5,
    waits: ids.map(() => 4),
    deferred: [],
    reference: [],
  };
  const full = forecast(s, context, index);
  const visible = ids.filter((i) => i % 3 !== 0).reverse();
  const allowed = edges
    .flatMap(({ a, b }, k) => {
      const i = visible.indexOf(a),
        j = visible.indexOf(b);
      return i >= 0 && j >= 0 && k % 4 ? [{ a: j, b: i }] : [];
    })
    .sort(byWait);
  const subset = {
    ...s,
    ids: visible,
    waits: visible.map(() => 4),
    edges: allowed,
  };
  const prediction = projectForecast(full, subset);
  expect(prediction).toEqual(
    forecast(
      subset,
      visible.map((i) => context[i]),
      index,
    ),
  );
  const { masked, people } = fixture(index);
  const compare = (members: typeof masked) => {
    const active = visible.map((i) => members[i]);
    const base = dynamicMatching(subset, active, asOf);
    expect(
      uncertaintyMatching(subset, active, asOf, prediction, {
        withdrawalLimit: 0,
        minContinuationShare: 0,
        objective: "fit",
      }),
    ).toEqual(base);
    return { active, base };
  };
  compare(people);
  const { active, base } = compare(masked);
  expect(uncertaintyMatching(subset, active, asOf, prediction)).toEqual(base);
  expect(
    uncertaintyMatching(
      subset,
      visible.map((i) => people[i]),
      asOf + 90 * 86400000,
      prediction,
    ),
  ).toEqual(base);
});

test("invalid probabilities, forecasts and resilience settings cannot bypass screening", () => {
  for (const value of [NaN, Infinity, -1, 1.2, 0.01]) {
    const broken = structuredClone(matrix);
    broken[0][1] = value;
    expect(() => plan({}, [[bd]], broken)).toThrow("INVALID_PROBABILITY");
  }
  expect(() => plan({}, [], [])).toThrow("INVALID_FORECAST");
  expect(() => plan({}, [])).toThrow("INVALID_SCENARIOS");
  expect(() => plan({ withdrawalLimit: 4 })).toThrow("INVALID_LIMITS");
  expect(() => plan({ withdrawalLimit: -1 })).toThrow("INVALID_LIMITS");
  expect(() => plan({ minContinuationShare: NaN })).toThrow("INVALID_OPTIONS");
  expect(() => plan({ minContinuationShare: 1.1 })).toThrow("INVALID_OPTIONS");
  expect(() =>
    optimizeUncertain(waits, [graph[0]], 1, [], {
      survival: matrix,
      continuations: [[bd]],
    }),
  ).toThrow("INVALID_SCENARIOS");
});
