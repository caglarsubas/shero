import assert from "node:assert/strict";
import { expect, test } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import type { Snapshot } from "../scripts/matching-research/dynamic";
import { shiftExposure } from "../scripts/matching-research/shift-protection";

const pair = (a: number, b: number) => ({ a, b });
const ab = pair(0, 1),
  cd = pair(2, 3),
  ce = pair(2, 4),
  df = pair(3, 5);
const eg = pair(4, 6),
  fg = pair(5, 6);
function snapshot(n: number, edges: Pair[], capacity = 1): Snapshot {
  return {
    week: 2,
    capacity,
    edges,
    deferred: [],
    ids: Array.from({ length: n }, (_, i) => 39 - i),
    waits: Array.from({ length: n }, (_, i) => 400 - i),
    reference: waitReference(n, edges, capacity).batch,
  };
}

test("a shared last partner can break joint access without stranding either member", () => {
  // E and F can meet C and D simultaneously. After CD, both need G.
  const s = snapshot(7, [fg, df, ab, ce, cd, eg]);
  const before = structuredClone(s);
  expect(shiftExposure(s, [ab], cd)).toEqual({
    affected: [4, 5],
    stranded: [],
    jointLoss: [5],
    capacityLoss: 0,
  });
  expect(s).toEqual(before);
  // Adding GH makes a third continuation possible before CD, but still
  // only one pair remains possible after CD.
  const bigger = snapshot(8, [...s.edges, pair(6, 7)]);
  expect(shiftExposure(bigger, [ab], cd)).toEqual({
    affected: [4, 5],
    stranded: [],
    jointLoss: [5],
    capacityLoss: 1,
  });
});

test("joint loss excludes people already left out of the wait-prioritized continuation", () => {
  const s = snapshot(7, [pair(2, 6), pair(2, 5), ce, cd, ab]);
  expect(shiftExposure(s, [ab], cd)).toEqual({
    affected: [4, 5, 6],
    stranded: [4, 5, 6],
    jointLoss: [4],
    capacityLoss: 0,
  });
});

test("remove the actual ordinary batch before counting affected people and remaining choices", () => {
  const ac = pair(0, 2),
    bd = pair(1, 3);
  const s = snapshot(40, [
    ab,
    cd,
    ac,
    bd,
    pair(1, 39),
    pair(3, 39),
    pair(2, 39),
    pair(2, 32),
  ]);
  expect(s.reference).toEqual([ab]);
  // The alternative ordinary offer AC has already removed C. Its edge
  // to 32 cannot be lost again, and it cannot provide a backup for 39.
  expect(shiftExposure(s, [ac], bd)).toEqual({
    affected: [39],
    stranded: [39],
    jointLoss: [39],
    capacityLoss: 0,
  });
  expect(shiftExposure(snapshot(4, [ab, cd]), [ab], cd)).toEqual({
    affected: [],
    stranded: [],
    jointLoss: [],
    capacityLoss: 0,
  });
});

test("the ordinary and additional offers must be legal, disjoint and correctly sized", () => {
  const s = snapshot(7, [ab, cd, ce, df, eg, fg], 2);
  expect(() => shiftExposure(s, [ab], cd)).toThrow("INVALID_SELECTION");
  expect(() => shiftExposure(s, [ab, ab], cd)).toThrow("INVALID_SELECTION");
  expect(() => shiftExposure(s, [ab, cd], ce)).toThrow("INVALID_SELECTION");
  expect(() => shiftExposure(s, [cd, ce], ab)).toThrow("INVALID_SELECTION");
  expect(() => shiftExposure(s, [ab, pair(2, 5)], eg)).toThrow(
    "INVALID_SELECTION",
  );
  for (const extra of [pair(4, 5), pair(6, 4), pair(5, 7), pair(4, 4)])
    expect(() => shiftExposure(s, [ab, cd], extra)).toThrow(
      "INVALID_SELECTION",
    );
  expect(() => shiftExposure({ ...s, reference: [] }, [ab, cd], eg)).toThrow(
    "INVALID_SELECTION",
  );
  expect(() =>
    shiftExposure({ ...s, edges: [...s.edges, ab] }, [ab, cd], eg),
  ).toThrow("INVALID_PAIR");
});

// Independent tiny-graph oracle. Enumerate disjoint subsets and break ties
// among maxima by reading the priority coverage bits from left to right.
function bestRoster(edges: Pair[], priority: number[]) {
  let size = -1,
    bits = 0,
    best = -1;
  function visit(start: number, used: number, count: number) {
    const rank = priority.reduce((r, i) => 2 * r + ((used >> i) & 1), 0);
    if (count > size || (count === size && rank > best)) {
      size = count;
      bits = used;
      best = rank;
    }
    for (let i = start; i < edges.length; i++) {
      const { a, b } = edges[i];
      const ends = (1 << a) | (1 << b);
      if (!(used & ends)) visit(i + 1, used | ends, count + 1);
    }
  }
  visit(0, 0, 0);
  return { size, covers: (i: number) => Boolean(bits & (1 << i)) };
}

test("every extra edge on all five-vertex residual graphs agrees with exhaustive enumeration", () => {
  const vertices = [2, 3, 4, 5, 6];
  const all = vertices.flatMap((a, i) =>
    vertices.slice(i + 1).map((b) => pair(a, b)),
  );
  let checks = 0;
  for (let mask = 0; mask < 1 << all.length; mask++) {
    const before = all.filter((_, i) => mask & (1 << i));
    const s = snapshot(7, [ab, ...before]);
    for (const extra of before) {
      const free = vertices.filter((v) => v !== extra.a && v !== extra.b);
      const after = before.filter(
        (e) => free.includes(e.a) && free.includes(e.b),
      );
      const degree = (graph: Pair[], i: number) =>
        graph.filter((e) => e.a === i || e.b === i).length;
      const affected = free.filter((i) => degree(after, i) < degree(before, i));
      const original = bestRoster(before, affected);
      const required = affected.filter(original.covers);
      const remaining = bestRoster(after, required);
      assert.deepEqual(shiftExposure(s, [ab], extra), {
        affected,
        stranded: affected.filter((i) => !degree(after, i)),
        jointLoss: required.filter((i) => !remaining.covers(i)),
        capacityLoss: original.size - 1 - remaining.size,
      });
      checks++;
    }
  }
  expect(checks).toBe(5120);
});
