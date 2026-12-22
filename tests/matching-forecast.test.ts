import assert from "node:assert/strict";
import { expect, test } from "vitest";
import type { Pair } from "../scripts/matching-research/allocator";
import type { Snapshot } from "../scripts/matching-research/dynamic";
import { forecast } from "../scripts/matching-research/forecast";
import type { Signal } from "../scripts/matching-research/uncertainty-fixtures";

const input: Signal[] = [
  { group: 0, constrained: false },
  { group: 0, constrained: true },
  { group: 7, constrained: false },
  { group: 7, constrained: true },
];

function snapshot(ids = [39, 0, 31, 7]): Snapshot {
  return {
    week: 3,
    ids,
    edges: ids.flatMap((_, a) =>
      ids.slice(a + 1).map((_, j) => ({ a, b: a + j + 1 })),
    ),
    capacity: 2,
    waits: ids.map(() => 0),
    reference: [],
    deferred: [],
  };
}

test("offer survival counts distinct group shocks once and excludes self-pairs", () => {
  const { survival, continuations } = forecast(snapshot(), input, 0);
  expect(continuations).toHaveLength(48);
  for (const [i, row] of survival.entries()) {
    expect(row[i]).toBe(0);
    for (const j of row.keys()) expect(row[j]).toBe(survival[j][i]);
  }
  expect(survival[0][1]).toBeCloseTo(0.95 * 0.82 * 0.95, 14);
  expect(survival[0][3]).toBeCloseTo(0.95 * 0.82 * 0.95 ** 2, 14);
  expect(survival[0][2]).toBeCloseTo(0.95 ** 4, 14);
  expect(survival[1][3]).toBeCloseTo(0.82 ** 2 * 0.95 ** 2, 14);
  expect(forecast(snapshot([]), [], 0, 2)).toEqual({
    survival: [],
    continuations: [[], []],
  });
});

test("draws are deterministic prefixes keyed by pool and week", () => {
  const s = snapshot();
  const original = structuredClone({ s, input });
  const a = forecast(s, input, 8);
  expect(forecast(s, input, 8)).toEqual(a);
  expect(forecast(s, input, 8, 9).continuations).toEqual(
    a.continuations.slice(0, 9),
  );
  expect(forecast(s, input, 9).continuations).not.toEqual(a.continuations);
  expect(forecast({ ...s, week: 4 }, input, 8).continuations).not.toEqual(
    a.continuations,
  );
  const records = a.continuations.flat();
  expect(new Set(records).size).toBe(records.length);
  expect({ s, input }).toEqual(original);
});

test("only current edges, participant IDs, week, capacity and the two signals enter", () => {
  function forbidden(): never {
    throw new Error("UNAUTHORIZED_INPUT");
  }
  const plain = {
    ...snapshot(),
    edges: [
      { a: 0, b: 2 },
      { a: 1, b: 3 },
    ],
  };
  const noisy = {
    ...plain,
    edges: plain.edges.map((e) =>
      Object.defineProperty({ ...e }, "fit", {
        get: forbidden,
        enumerable: true,
      }),
    ),
  };
  for (const key of [
    "waits",
    "deferred",
    "reference",
    "weeks",
    "cancellations",
  ])
    Object.defineProperty(noisy, key, { get: forbidden, enumerable: true });
  const signals = input.map((p) =>
    Object.defineProperty({ ...p }, "withdrawsNext", {
      get: forbidden,
      enumerable: true,
    }),
  );
  const result = forecast(noisy, signals, 0);
  expect(result).toEqual(forecast(plain, input, 0));
  expect(result.continuations.flat().length).toBeGreaterThan(0);
  for (const graph of result.continuations) {
    for (const e of graph) {
      assert(plain.edges.some(({ a, b }) => a === e.a && b === e.b));
      assert.deepEqual(Object.keys(e), ["a", "b"]);
    }
  }
});

test("removing members, whole groups and edges or permuting wait order preserves shocks", () => {
  const s = snapshot([32, 17, 5, 0, 39, 14]);
  const signals = [
    { group: 1, constrained: true },
    ...input,
    { group: 3, constrained: false },
  ];
  const full = forecast(s, signals, 9);
  const order = [4, 1, 3, 2];
  const subset = snapshot(order.map((i) => s.ids[i]));
  subset.edges = subset.edges.slice(1).reverse();
  const projected = forecast(
    subset,
    order.map((i) => signals[i]),
    9,
  );
  const key = (a: number, b: number) => 40 * Math.min(a, b) + Math.max(a, b);
  const mapper =
    (p: Snapshot) =>
    ({ a, b }: Pair) =>
      key(p.ids[a], p.ids[b]);
  const keep = new Set(subset.edges.map(mapper(subset)));
  for (const [i, old] of order.entries())
    expect(projected.survival[i]).toEqual(
      order.map((j) => full.survival[old][j]),
    );
  for (const [d, graph] of projected.continuations.entries())
    assert.deepEqual(
      graph.map(mapper(subset)).sort(),
      full.continuations[d]
        .map(mapper(s))
        .filter((k) => keep.has(k))
        .sort(),
    );
});

test("empirical edge and joint survival match the independent person and shared group model", () => {
  const count = 8192;
  const graphs = forecast(snapshot(), input, 11, count).continuations;
  const bit = (a: number, b: number) => 1 << (4 * a + b);
  const masks = graphs.map((graph) =>
    graph.reduce((m, e) => m | bit(e.a, e.b), 0),
  );
  const free = 0.94 * 0.98 * 0.75;
  const constrained = 0.8 * 0.98 * 0.75;
  const shared = 0.97 * 0.88;
  function check(mask: number, expected: number) {
    const observed = masks.filter((m) => (m & mask) === mask).length / count;
    expect(Math.abs(observed - expected)).toBeLessThan(0.02);
  }
  check(bit(0, 1), free * constrained * shared);
  check(bit(0, 2), free ** 2 * shared ** 2);
  check(bit(1, 3), constrained ** 2 * shared ** 2);
  check(bit(0, 1) | bit(0, 2), free ** 2 * constrained * shared ** 2);
  check(bit(0, 2) | bit(1, 3), free ** 2 * constrained ** 2 * shared ** 2);
  // Two surviving edges in a triangle imply the third survives too.
  for (const mask of masks)
    if (mask & bit(0, 1) && mask & bit(0, 2)) assert(mask & bit(1, 2));
});

test("reject invalid pool, draw count, week, graph, member IDs and signals", () => {
  const s = snapshot();
  for (const v of [NaN, Infinity, 0.5, -1, 2 ** 53]) {
    expect(() => forecast(s, input, v)).toThrow("INVALID_POOL_INDEX");
    expect(() => forecast(s, input, 0, v)).toThrow("INVALID_DRAW_COUNT");
    expect(() => forecast({ ...s, week: v }, input, 0)).toThrow(
      "INVALID_SNAPSHOT",
    );
  }
  for (const count of [0, 100_001])
    expect(() => forecast(s, input, 0, count)).toThrow("INVALID_DRAW_COUNT");
  for (const id of [-1, 40, 31, 0.5, NaN])
    expect(() => forecast(snapshot([id, 0, 31, 7]), input, 0)).toThrow(
      "INVALID_SNAPSHOT",
    );
  for (const group of [-1, 8, 0.5, NaN])
    expect(() =>
      forecast(s, [{ group, constrained: false }, ...input.slice(1)], 0),
    ).toThrow("INVALID_SIGNALS");
  expect(() => forecast(s, input.slice(1), 0)).toThrow("INVALID_SIGNALS");
  const malformed = structuredClone(input);
  Reflect.deleteProperty(malformed[1], "constrained");
  expect(() => forecast(s, malformed, 0)).toThrow("INVALID_SIGNALS");
  for (const e of [{ a: 1, b: 1 }, { a: 2, b: 0 }, { a: 1, b: 4 }, s.edges[0]])
    expect(() => forecast({ ...s, edges: [...s.edges, e] }, input, 0)).toThrow(
      "INVALID_PAIR",
    );
  expect(() => forecast({ ...s, capacity: 6 }, input, 0)).toThrow("CAPACITY");
});
