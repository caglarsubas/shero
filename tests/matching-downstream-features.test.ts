import { expect, test } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import {
  featureNames,
  shiftFeatures,
  type OpportunitySignal,
} from "../scripts/matching-research/downstream-features";
import type { Snapshot } from "../scripts/matching-research/dynamic";

const pair = (a: number, b: number) => ({ a, b });
const ordinary = [pair(0, 1)];
const extra = pair(2, 3);
const signals = (
  arrival: number,
  oneWindow = false,
  offered = false,
  readiness = 0.5,
): OpportunitySignal => ({ arrival, oneWindow, offered, readiness });
function snapshot(n: number, edges: Pair[], week = 5): Snapshot {
  return {
    week,
    capacity: 1,
    ids: Array.from({ length: n }, (_, i) => 39 - i),
    waits: Array.from({ length: n }, (_, i) => 1000 - i),
    deferred: [],
    edges,
    reference: waitReference(n, edges, 1).batch,
  };
}
function named(s: Snapshot, people: OpportunitySignal[]) {
  const v = shiftFeatures(s, ordinary, extra, people, 0.35);
  expect(v).toHaveLength(featureNames.length);
  expect(v.every((x) => x >= 0 && x <= 1)).toBe(true);
  return Object.fromEntries(featureNames.map((name, i) => [name, v[i]]));
}

test("the ordinary graph, proposed pair and residual queue each contribute at the correct stage", () => {
  const s = snapshot(10, [
    ...ordinary,
    extra,
    pair(1, 2),
    pair(1, 9),
    pair(2, 4),
    pair(3, 4),
    pair(3, 5),
    pair(4, 5),
    pair(5, 6),
    pair(7, 8),
  ]);
  const people = [
    signals(1, true),
    signals(2),
    signals(1, true, true, 0.25),
    signals(4, false, false, 0.75),
    signals(2, true),
    signals(0, false, true),
    signals(3),
    signals(4, true),
    signals(1, false, true),
    signals(5),
  ];
  const before = structuredClone({ s, people });
  // Two edges to member 4 count once. Member 9's only option, 1, is
  // already taken by an ordinary review. Member 8 is outside day 28.
  expect(named(s, people)).toEqual({
    meeting: 0.35,
    remainingIntake: 2 / 7,
    endpointInWindow: 1 / 2,
    endpointLater: 1 / 2,
    endpointOneWindow: 1 / 2,
    endpointUnoffered: 1 / 2,
    endpointReadiness: 0.5,
    endpointJointReadiness: 0.1875,
    endpointScarcity: (1 / 2 + 1 / 3) / 2,
    laterUnoffered: 4 / 8,
    laterDeadline: 2 / 4,
    laterOneWindow: 2 / 4,
    laterIsolated: 1 / 8,
    affectedNeighbors: 2 / 4,
    affectedLater: 1 / 4,
    affectedFragile: 1 / 4,
    residualCapacity: 2 / 4,
    competingClaims: 2 / 8,
  });
  expect({ s, people }).toEqual(before);
});

test("only the local queue and earlier offers matter, regardless of stable IDs, waits or partner ordering", () => {
  const s = snapshot(7, [...ordinary, extra, pair(2, 5), pair(4, 5)]);
  const people = [
    signals(0),
    signals(0),
    signals(2),
    signals(1, true, true),
    signals(2, true),
    signals(3),
    signals(4),
  ];
  const row = named(s, people);
  const reordered = {
    ...s,
    ids: s.ids.map((i) => 39 - i),
    waits: s.waits.map(() => 0),
    edges: [...s.edges].reverse(),
  };
  expect(named(reordered, people)).toEqual(row);
  const swapped = [...people];
  [swapped[2], swapped[3]] = [people[3], people[2]];
  expect(
    named(
      { ...s, edges: [...ordinary, extra, pair(3, 5), pair(4, 5)] },
      swapped,
    ),
  ).toEqual(row);
  const previous = [...people];
  previous[4] = { ...people[4], offered: true };
  expect(named(s, previous)).toMatchObject({
    laterUnoffered: 2 / 8,
    laterDeadline: 1 / 4,
    laterOneWindow: 0,
    competingClaims: 1 / 8,
  });
});

test("the fourth round still counts, the fifth falls outside the window and the last intake has no remaining share", () => {
  const s = snapshot(8, [...ordinary, extra], 7);
  const people = [
    signals(0),
    signals(0),
    signals(4),
    signals(3),
    signals(4),
    signals(3),
    signals(5),
    signals(6),
  ];
  expect(named(s, people)).toMatchObject({
    remainingIntake: 0,
    endpointInWindow: 1 / 2,
    endpointLater: 1 / 2,
    endpointScarcity: 1,
    laterUnoffered: 3 / 8,
    laterDeadline: 2 / 4,
    laterIsolated: 3 / 8,
    residualCapacity: 0,
  });
  expect(
    named(
      snapshot(4, [...ordinary, extra], 0),
      Array.from({ length: 4 }, () => signals(0)),
    ),
  ).toMatchObject({
    remainingIntake: 1,
    endpointInWindow: 1,
    endpointLater: 0,
    laterUnoffered: 0,
  });
});

test("large queues saturate the pressure features and multiple edges to a neighbor do not count as multiple people", () => {
  const edges = Array.from({ length: 40 }, (_, a) =>
    Array.from({ length: 39 - a }, (_, i) => pair(a, a + 1 + i)),
  ).flat();
  const s = snapshot(40, edges);
  const people = Array.from({ length: 40 }, (_, i) =>
    signals(2, true, i >= 20),
  );
  expect(named(s, people)).toMatchObject({
    laterUnoffered: 1,
    laterDeadline: 1,
    laterOneWindow: 1,
    laterIsolated: 0,
    affectedNeighbors: 1,
    affectedLater: 1,
    affectedFragile: 0,
    residualCapacity: 1,
    competingClaims: 1,
    endpointScarcity: 1 / 37,
  });
});

test("the model never receives a shift blocked by ordinary protections", () => {
  const people = Array.from({ length: 7 }, () => signals(0));
  const s = snapshot(7, [...ordinary, extra, pair(4, 5)]);
  for (const p of [pair(0, 1), pair(0, 6), pair(3, 2), pair(4, 7)])
    expect(() => shiftFeatures(s, ordinary, p, people, 0.1)).toThrow(
      "INVALID_SELECTION",
    );
  expect(() => shiftFeatures(s, [], extra, people, 0.1)).toThrow(
    "INVALID_SELECTION",
  );
  expect(() => shiftFeatures(s, [pair(4, 5)], extra, people, 0.1)).toThrow(
    "UNPROTECTED_SHIFT",
  );
  expect(() => named({ ...s, deferred: [4] }, people)).toThrow(
    "UNPROTECTED_SHIFT",
  );
  for (const residual of [
    [pair(2, 4)],
    [pair(2, 4), pair(3, 5)],
    [pair(2, 4), pair(3, 5), pair(4, 6), pair(5, 6)],
  ])
    expect(() =>
      named(snapshot(7, [...ordinary, extra, ...residual]), people),
    ).toThrow("UNPROTECTED_SHIFT");
});

test("future arrivals, invalid probabilities and incomplete snapshots fail before prediction", () => {
  const s = snapshot(4, [...ordinary, extra]);
  const people = Array.from({ length: 4 }, () => signals(0));
  for (const week of [-1, 1.5, 8])
    expect(() => named({ ...s, week }, people)).toThrow("INVALID_WEEK");
  for (const p of [NaN, Infinity, -0.1, 1.01]) {
    expect(() => shiftFeatures(s, ordinary, extra, people, p)).toThrow(
      "INVALID_SIGNALS",
    );
    expect(() =>
      named(s, [signals(0, false, false, p), ...people.slice(1)]),
    ).toThrow("INVALID_SIGNALS");
  }
  for (const arrival of [-1, 0.5, 6])
    expect(() => named(s, [signals(arrival), ...people.slice(1)])).toThrow(
      "INVALID_SIGNALS",
    );
  for (const invalid of [
    people.slice(1),
    Array<OpportunitySignal>(4),
    [...people, signals(0)],
    [{ ...people[0], offered: 1 }, ...people.slice(1)],
    [{ ...people[0], oneWindow: "no" }, ...people.slice(1)],
  ]) {
    expect(() => named(s, invalid as OpportunitySignal[])).toThrow(
      "INVALID_SIGNALS",
    );
  }
});
