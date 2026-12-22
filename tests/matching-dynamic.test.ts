import { expect, test } from "vitest";
import type { Pair } from "../scripts/matching-research/allocator";
import { replay, type Snapshot } from "../scripts/matching-research/dynamic";
import type { Schedule } from "../scripts/matching-research/dynamic-fixtures";

const pair = (a: number, b: number): Pair => ({ a, b });
const ab = pair(0, 1),
  ac = pair(0, 2),
  ad = pair(0, 3);
const bc = pair(1, 2),
  bd = pair(1, 3),
  cd = pair(2, 3);

function week(
  reconfirmed: number[],
  edges: Pair[],
  cancellations: number[] = [],
  withdrawals: number[] = [],
) {
  return { reconfirmed, edges, cancellations, withdrawals };
}

test("replay maps local indices to stable IDs, suppresses cancelled pairs and removes permanent exits", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0, 0, 1, 2],
    initialWaitHours: [4, 9, 12, 0, 0, 0],
    weeks: [
      week([0, 1, 2, 3], [ad, bc, pair(3, 4), pair(4, 5)], [2]),
      week([0, 1, 2, 3, 4], [ad, bc, pair(1, 4), pair(2, 4)], [3]),
      week([2, 3, 4, 5], [pair(1, 5), pair(4, 5)], [], [0, 1]),
    ],
  };
  const seen: Snapshot[] = [];
  const result = replay(tape, 2, (snapshot) => {
    seen.push(snapshot);
    return snapshot.reference;
  });
  expect(seen[0]).toMatchObject({
    ids: [2, 1, 0, 3],
    waits: [12, 9, 4, 0],
    edges: [ab, cd],
  });
  expect(result.rounds[0]).toMatchObject({
    selected: [ad, bc],
    cancelled: [bc],
  });
  expect(seen[1]).toMatchObject({
    ids: [2, 1, 4],
    waits: [180, 177, 0],
    edges: [ac, bc],
  });
  expect(result.rounds[1].selected).toEqual([pair(2, 4)]);
  expect(seen[2]).toMatchObject({ ids: [5], waits: [0], edges: [] });
  expect(result.first).toEqual([0, 0, 0, 0, 1, -1]);
  expect(result.completed).toEqual([0, -1, 1, 0, 1, -1]);
  // A withdrawal shock after leaving with a completed offer has no effect.
  expect(result.withdrawn).toEqual([-1, 2, -1, -1, -1, -1]);
});

test("deferral survives a missing renewal and a later cancellation until a different offer completes", () => {
  const de = pair(3, 4),
    bf = pair(1, 5);
  const tape: Schedule = {
    arrival: [0, 0, 0, 1, 2, 3],
    initialWaitHours: [10, 6, 3, 0, 0, 0],
    weeks: [
      week([0, 1, 2], [ab, ac]),
      week([3], [bd]),
      week([1, 3, 4], [bd, de], [3]),
      week([1, 3, 4, 5], [bd, bf, de]),
      week([1, 3, 4, 5], [bd, bf, de]),
    ],
  };
  const seen: Snapshot[] = [];
  const result = replay(tape, 1, (s) => {
    seen.push(s);
    return s.week === 0 ? [ac] : s.reference;
  });
  expect(result.rounds[0].displaced).toEqual([1]);
  expect(seen[1]).toMatchObject({ ids: [3], edges: [], deferred: [] });
  expect(seen[2]).toMatchObject({
    ids: [1, 3, 4],
    waits: [342, 168, 0],
    deferred: [0],
  });
  expect(result.rounds[2]).toMatchObject({ selected: [bd], cancelled: [bd] });
  expect(seen[3]).toMatchObject({
    ids: [1, 3, 4, 5],
    edges: [ad, bc],
    deferred: [0],
  });
  expect(result.rounds[3].selected).toEqual([bf]);
  expect(seen[4]).toMatchObject({ ids: [3, 4], deferred: [] });
  expect(result.first).toEqual([0, 2, 0, 2, 4, 3]);
  expect(result.completed).toEqual([0, 3, 0, 4, 4, 3]);
});

test("selectors see only today's graph and cannot use mutations to add a forbidden edge", () => {
  const baseline: Schedule = {
    arrival: [0, 0, 0, 1],
    initialWaitHours: [0, 0, 0, 0],
    weeks: [week([2, 0, 1], [ab, ac, ad]), week([0, 1, 2, 3], [bc])],
  };
  const changed = structuredClone(baseline);
  changed.weeks[0].cancellations = [0, 1];
  changed.weeks[1] = week([0, 2, 3], [ab, ac, cd], [], [1]);
  for (const tape of [baseline, changed]) {
    const original = structuredClone(tape);
    const result = replay(tape, 1, (s) => {
      if (s.week) return [];
      expect(s).toStrictEqual({
        week: 0,
        ids: [0, 1, 2],
        waits: [0, 0, 0],
        capacity: 1,
        edges: [ab, ac],
        deferred: [],
        reference: [ab],
      });
      s.ids.reverse();
      s.reference.length = 0;
      return [ab];
    });
    expect(tape).toEqual(original);
    expect(result.rounds[0].selected).toEqual([ab]);
    expect(result.rounds[0].cancelled).toEqual(tape === changed ? [ab] : []);
  }
  expect(() =>
    replay(baseline, 1, (s) => {
      s.edges.push(bc);
      return [bc];
    }),
  ).toThrow();
});

test("an empty selection defers the full matching prefix, including reindexed waiters", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0, 0],
    initialWaitHours: [4, 3, 2, 1],
    weeks: [week([0, 1, 2, 3], [ab, ac, bd]), week([1, 2, 3], [], [], [0])],
  };
  const result = replay(tape, 1, (s) => {
    if (!s.week) expect(s.reference).toEqual([ac]);
    else expect(s.deferred).toEqual([1]);
    return [];
  });
  expect(result.rounds[0].displaced).toEqual([0, 2]);
  expect(result.rounds[1].pendingWithoutEdge).toEqual([2]);
  expect(result.first).toEqual([-1, -1, -1, -1]);
});

test("simultaneous opportunities can disappear even when no one loses their last edge", () => {
  const ef = pair(4, 5);
  const tape: Schedule = {
    arrival: Array(7).fill(0),
    initialWaitHours: Array(7).fill(0),
    weeks: [
      week([0, 1, 2, 3, 4, 5, 6], [ab, cd, ac, ef, pair(1, 6), pair(3, 6)]),
    ],
  };
  const result = replay(tape, 2, () => [ac, ef]);
  expect(result.rounds[0]).toMatchObject({
    displaced: [1, 3],
    stranded: [],
    jointlyMissed: [3],
    remainingCapacityLoss: 0,
  });
});

test("invalid choices cannot reuse people, exceed capacity or bypass the current graph", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0, 0],
    initialWaitHours: [0, 0, 0, 0],
    weeks: [week([0, 1, 2, 3], [ab, ac, cd])],
  };
  for (const selection of [
    [ab, ac],
    [ab, ab],
    [bc],
    [pair(0, 4)],
    [pair(1, 0)],
  ])
    expect(() => replay(tape, 2, () => selection)).toThrow();
  expect(() => replay(tape, 1, () => [ab, cd])).toThrow();
  expect(() => replay(tape, 0, () => [ab])).toThrow();
  expect(replay(tape, 2, () => [ab]).rounds[0].selected).toEqual([ab]);
});

test("weekly renewals must be explicit and cannot resurrect a withdrawal", () => {
  const tape: Schedule = {
    arrival: [0, 0, 1],
    initialWaitHours: [4, 1, 0],
    weeks: [
      week([0, 1], [ab]),
      week([1, 2], [ab, bc], [], [0]),
      week([], [ab]),
    ],
  };
  for (const [index, invalid] of [
    [0, week([0, 2], [ab])],
    [0, week([1, 1], [ab])],
    [1, week([0, 1], [ab], [], [0])],
    [1, week([1, 2], [bc], [0], [0])],
    [2, week([0], [ab])],
  ] as const) {
    const input = structuredClone(tape);
    input.weeks[index] = invalid;
    expect(() => replay(input, 1, () => [])).toThrow();
  }
  const missing = structuredClone(tape);
  Reflect.deleteProperty(missing.weeks[0], "reconfirmed");
  expect(() => replay(missing, 1, () => [])).toThrow();
});
