import assert from "node:assert/strict";
import { expect, test } from "vitest";
import type { Pair } from "../scripts/matching-research/allocator";
import {
  coversTogether,
  prioritizedMaximum,
  survivesWithdrawal,
  survivesWithdrawals,
} from "../scripts/matching-research/opportunity";

const pair = (a: number, b: number) => ({ a, b });

test("two displaced people can each have an option but share the last partner", () => {
  const graph = [pair(0, 1), pair(0, 2), pair(3, 4)];
  expect(coversTogether(5, graph, [1])).toBe(true);
  expect(coversTogether(5, graph, [2])).toBe(true);
  expect(coversTogether(5, graph, [1, 2])).toBe(false);
  expect(prioritizedMaximum(5, graph, [2, 1])).toEqual([
    pair(0, 2),
    pair(3, 4),
  ]);
  expect(prioritizedMaximum(5, graph, [1, 2])).toEqual([
    pair(0, 1),
    pair(3, 4),
  ]);
});

test("wait order prioritizes people even when an earlier edge is possible", () => {
  const graph = [pair(0, 2), pair(0, 3), pair(1, 2), pair(3, 4)];
  expect(prioritizedMaximum(5, graph, [])).toEqual([pair(0, 3), pair(1, 2)]);
  expect(prioritizedMaximum(5, graph, [4, 1])).toEqual([
    pair(1, 2),
    pair(3, 4),
  ]);
  expect(coversTogether(0, [], [])).toBe(true);
  expect(coversTogether(40, [pair(0, 39)], [32])).toBe(false);
  expect(coversTogether(40, [pair(0, 39)], [39, 0])).toBe(true);
});

test("invalid graphs and priority lists fail even for empty requirements or no edges", () => {
  for (const check of [
    coversTogether,
    prioritizedMaximum,
    survivesWithdrawal,
  ]) {
    for (const n of [-1, 2.5, 41])
      expect(() => check(n, [], [])).toThrow("POOL_SIZE");
    for (const graph of [
      [pair(0, 0)],
      [pair(2, 1)],
      [pair(0, 3)],
      [pair(0, 1), pair(0, 1)],
    ])
      expect(() => check(3, graph, [])).toThrow("INVALID_PAIR");
    for (const priority of [[-1], [0.5], [NaN], [3], [2, 2]])
      expect(() => check(3, [], priority)).toThrow("INVALID_PRIORITY");
  }
  for (const limit of [-1, 0.5, NaN, Infinity, 4])
    expect(() => survivesWithdrawals(0, [], [], limit)).toThrow(
      "INVALID_WITHDRAWAL_LIMIT",
    );
});

test("two or three exits can exhaust shared options despite individual backups", () => {
  for (const limit of [2, 3]) {
    const neighbors = Array.from({ length: limit + 1 }, (_, i) => i + 2);
    const shared = neighbors.flatMap((id) => [pair(0, id), pair(1, id)]);
    const n = limit + 4;
    for (const id of [0, 1])
      expect(survivesWithdrawals(n, shared, [id], limit)).toBe(true);
    expect(survivesWithdrawals(n, shared, [0, 1], limit)).toBe(false);
    expect(
      survivesWithdrawals(n, [...shared, pair(0, n - 1)], [0, 1], limit),
    ).toBe(true);
  }
});

test("a group can need more alternatives than every two-person subset", () => {
  const graph = [0, 1, 2].flatMap((id) => [3, 4, 5, 6].map((b) => pair(id, b)));
  for (const two of [
    [0, 1],
    [0, 2],
    [1, 2],
  ])
    expect(survivesWithdrawals(7, graph, two, 2)).toBe(true);
  expect(survivesWithdrawals(7, graph, [0, 1, 2], 2)).toBe(false);
  // Even if the first two choices disappear, a new matching can use 0–7.
  expect(survivesWithdrawals(8, [...graph, pair(0, 7)], [0, 1, 2], 2)).toBe(
    true,
  );
});

test("required people can withdraw too and the residual maximum can shrink", () => {
  const edge = pair(0, 1);
  const fragile = [edge, pair(0, 2), pair(1, 3)];
  // 0 and 1 can stay together through any withdrawals of outsiders. Losing
  // 1 and 2 leaves 0 isolated even though losing either alone is harmless.
  expect(survivesWithdrawal(4, fragile, [0, 1])).toBe(true);
  expect(survivesWithdrawals(4, fragile, [0, 1], 2)).toBe(false);
  const robust = [...fragile, pair(0, 3), pair(1, 2)];
  expect(survivesWithdrawals(4, robust, [0, 1], 2)).toBe(true);
  expect(survivesWithdrawals(0, [], [], 3)).toBe(true);
});

// Independently enumerate all disjoint subsets. For these tiny graphs each
// maximum's covered people fit in a bit mask, regardless of pairing.
function maximumRosters(edges: Pair[]) {
  let best = -1;
  const rosters = new Set<number>();
  function visit(start: number, used: number, count: number) {
    if (count > best) {
      rosters.clear();
      best = count;
    }
    if (count === best) rosters.add(used);
    for (let i = start; i < edges.length; i++) {
      const { a, b } = edges[i];
      const bits = (1 << a) | (1 << b);
      if (!(used & bits)) visit(i + 1, used | bits, count + 1);
    }
  }
  visit(0, 0, 0);
  return [...rosters];
}

// Delete every subset of up to three vertices, enumerate fresh maxima, and
// keep every possible roster. No current matching or partner guides deletion.
function departures(n: number, graph: Pair[]) {
  const cases = [];
  for (let removed = 0; removed < 1 << n; removed++) {
    const count = removed.toString(2).replaceAll("0", "").length;
    if (count > 3) continue;
    const edges = graph.filter(
      ({ a, b }) => !(removed & ((1 << a) | (1 << b))),
    );
    cases.push({ removed, count, rosters: maximumRosters(edges) });
  }
  return cases;
}

function checkWithdrawals(
  n: number,
  graph: Pair[],
  required: number[],
  cases: ReturnType<typeof departures>,
  label: string,
) {
  const mask = required.reduce((bits, id) => bits | (1 << id), 0);
  for (const limit of [0, 1, 2, 3]) {
    const expected = cases.every(({ removed, count, rosters }) => {
      const survivors = mask & ~removed;
      return (
        count > limit || rosters.some((r) => (r & survivors) === survivors)
      );
    });
    assert.equal(
      survivesWithdrawals(n, graph, required, limit),
      expected,
      `${label}, limit ${limit}`,
    );
    if (limit === 1)
      assert.equal(survivesWithdrawal(n, graph, required), expected, label);
  }
}

test("all five-person graphs and all required subsets agree with the exhaustive oracle", () => {
  const ids = [0, 1, 2, 3, 4];
  const all = ids.flatMap((a) => ids.slice(a + 1).map((b) => pair(a, b)));
  for (let graph = 0; graph < 1 << all.length; graph++) {
    const edges = all.filter((_, i) => graph & (1 << i)).reverse();
    const rosters = maximumRosters(edges);
    const cases = departures(ids.length, edges);
    for (let mask = 0; mask < 1 << ids.length; mask++) {
      const priority = ids.filter((id) => mask & (1 << id)).reverse();
      const order = [...priority, ...ids.filter((id) => !(mask & (1 << id)))];
      const rank = (covered: number) =>
        order.reduce((value, id) => 2 * value + ((covered >> id) & 1), 0);
      const label = `graph ${graph}, required ${mask}`;
      checkWithdrawals(ids.length, edges, priority, cases, label);
      assert.equal(
        coversTogether(5, edges, priority),
        rosters.some((r) => (r & mask) === mask),
        label,
      );
      const selected = prioritizedMaximum(5, edges, priority);
      let used = 0,
        previous = -1;
      for (const { a, b } of selected) {
        assert(a > previous && a < b, label);
        assert(
          edges.some((e) => e.a === a && e.b === b),
          label,
        );
        const bits = (1 << a) | (1 << b);
        assert.equal(used & bits, 0, label);
        previous = a;
        used |= bits;
      }
      assert.equal(rank(used), Math.max(...rosters.map(rank)), label);
    }
  }
});

test("simultaneous departures and rewiring agree on mixed nine-person graphs", () => {
  let seed = 5913;
  function draw() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  for (let trial = 0; trial < 60; trial++) {
    const graph: Pair[] = [];
    const density = 0.25 + (trial % 5) * 0.15;
    for (let a = 0; a < 9; a++)
      for (let b = a + 1; b < 9; b++)
        if (draw() < density) graph.push(pair(a, b));
    const cases = departures(9, graph);
    for (const group of [
      [7, 2, 5],
      [8, 3, 1, 2, 0],
      [0, 2, 3, 4, 6, 7, 8],
    ]) {
      checkWithdrawals(
        9,
        graph,
        group,
        cases,
        `trial ${trial}, required ${group}`,
      );
    }
  }
});
