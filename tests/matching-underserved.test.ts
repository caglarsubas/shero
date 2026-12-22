import { expect, test } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import { replay, type Snapshot } from "../scripts/matching-research/dynamic";
import {
  OpportunityHistory,
  type OpportunityRecord,
} from "../scripts/matching-research/underserved";

const ab = { a: 0, b: 1 },
  ac = { a: 0, b: 2 },
  bc = { a: 1, b: 2 },
  bd = { a: 1, b: 3 },
  cd = { a: 2, b: 3 };
const counts = (misses = 0, outside = 0, noOption = 0): OpportunityRecord => ({
  misses,
  outside,
  noOption,
});

function snapshot(
  week: number,
  ids: number[],
  edges: Pair[] = [],
  capacity = 1,
): Snapshot {
  return {
    week,
    ids,
    edges,
    capacity,
    waits: ids.map((_, i) => week * 168 + 40 - i),
    deferred: [],
    reference: waitReference(ids.length, edges, capacity).batch,
  };
}

test("outside counts misses beyond the coverage-preserving reference, even when its first pair changes", () => {
  const history = new OpportunityHistory();
  // AB would block both AC and BD. The reference therefore offers AC.
  const ids = [34, 9, 3, 39, 7];
  const s = snapshot(0, ids, [bd, ab, ac]);
  expect(s.reference).toEqual([ac]);
  history.record(s, [ab]);
  const next = snapshot(1, ids, [ab, ac, bd]);
  expect(history.prior(next)).toEqual([
    counts(),
    counts(),
    counts(1),
    counts(1, 1),
    counts(0, 0, 1),
  ]);
  // C's miss was on the reference. D's was outside it, both weeks.
  history.record(next, []);
  expect(history.prior(snapshot(2, ids))).toEqual([
    counts(1),
    counts(1, 1),
    counts(2),
    counts(2, 2),
    counts(0, 0, 2),
  ]);
});

test("readiness gaps freeze history and a later cancelled offer resets both members", () => {
  const history = new OpportunityHistory();
  const prior: OpportunityRecord[][] = [];
  const week = (
    reconfirmed: number[],
    edges: Pair[],
    cancellations: number[] = [],
  ) => ({ reconfirmed, edges, withdrawals: [], cancellations });
  const tape = {
    arrival: [0, 0, 0, 0],
    initialWaitHours: [30, 20, 10, 0],
    weeks: [
      week([0, 1, 2, 3], [ab, ac], [2]),
      week([2, 3], [ab, ac]),
      week([1, 2, 3], [bc, bd], [2]),
      week([0, 1, 2, 3], [bc, cd]),
      week([0, 1, 2, 3], []),
    ],
  };
  const { rounds } = replay(tape, 1, (s) => {
    prior.push(history.prior(s));
    const selected = s.week === 2 ? s.reference : [];
    if (s.week === 3) expect(s.edges).toEqual([cd]);
    history.record(s, selected);
    return selected;
  });
  expect(prior[1]).toEqual([counts(1, 1), counts(0, 0, 1)]);
  expect(prior[2]).toEqual([counts(1), counts(1, 1, 1), counts(0, 0, 2)]);
  expect(rounds[2].cancelled).toEqual([bc]);
  expect(prior[3]).toEqual([counts(1), counts(), counts(), counts(1, 1, 2)]);
  // The cancelled pair cannot be offered again. B has no legal edge.
  expect(prior[4]).toEqual([
    counts(1, 0, 1),
    counts(0, 0, 1),
    counts(1),
    counts(2, 1, 2),
  ]);
});

test("empty readiness, no legal edge and no capacity are distinct", () => {
  const history = new OpportunityHistory();
  const empty = snapshot(0, []);
  expect(history.prior(empty)).toEqual([]);
  history.record(empty, []);
  history.record(snapshot(1, [4, 0]), []);
  history.record(snapshot(2, []), []);
  const full = snapshot(3, [4, 0], [ab], 0);
  expect(history.prior(full)).toEqual([counts(0, 0, 1), counts(0, 0, 1)]);
  history.record(full, []);
  expect(history.prior(snapshot(4, [4, 0]))).toEqual([
    counts(1, 1, 1),
    counts(1, 1, 1),
  ]);
});

test("caller edits, graph ordering and other pools cannot alter past records", () => {
  const history = new OpportunityHistory();
  const s = structuredClone(snapshot(0, [9, 2, 6, 0], [cd, ab, ac], 2));
  s.reference.reverse();
  const before = structuredClone(s);
  const selected = [{ ...ab }];
  history.record(s, selected);
  expect(s).toEqual(before);
  s.ids.reverse();
  s.edges.length = 0;
  selected[0].b = 2;
  const next = snapshot(1, [2, 6, 0]);
  const records = history.prior(next);
  expect(records).toEqual([counts(), counts(1), counts(1)]);
  records[1].misses = 99;
  records.reverse();
  expect(history.prior({ ...next, edges: [bc], reference: [bc] })).toEqual([
    counts(),
    counts(1),
    counts(1),
  ]);
  expect(new OpportunityHistory().prior(before)).toEqual([
    counts(),
    counts(),
    counts(),
    counts(),
  ]);
});

test("records require consecutive weeks and valid stable IDs", () => {
  const history = new OpportunityHistory();
  const first = snapshot(0, [4, 6]);
  for (const week of [-1, 0.5, 1, NaN]) {
    expect(() => history.prior({ ...first, week })).toThrow("INVALID_WEEK");
    expect(() => history.record({ ...first, week }, [])).toThrow(
      "INVALID_WEEK",
    );
  }
  for (const ids of [
    [1, 1],
    [0, 40],
    [-1, 3],
    [3, 0.5],
  ]) {
    expect(() => history.prior({ ...first, ids })).toThrow("INVALID_SNAPSHOT");
    expect(() => history.record({ ...first, ids }, [])).toThrow(
      "INVALID_SNAPSHOT",
    );
  }
  history.record(first, []);
  expect(() => history.record(first, [])).toThrow("INVALID_WEEK");
  expect(() => history.prior(first)).toThrow("INVALID_WEEK");
  expect(history.prior(snapshot(1, [4]))).toEqual([counts(0, 0, 1)]);
});

test("invalid references, snapshots and choices leave the week available for a valid decision", () => {
  const history = new OpportunityHistory();
  const ids = [0, 2, 6, 8];
  const s = snapshot(0, ids, [ab, ac, bd]);
  const malformed: Partial<Snapshot>[] = [
    { reference: [ab] },
    { reference: [] },
    { reference: [ac, bd] },
    { waits: [] },
    { waits: [6, 9, 1, 0] },
    { waits: [9, 6, 1, -1] },
    { edges: [ab, ab] },
    { edges: [{ a: 2, b: 4 }] },
    { deferred: [1, 1] },
    { deferred: [4] },
    { capacity: 6 },
  ];
  for (const patch of malformed)
    expect(() => history.record({ ...s, ...patch }, [])).toThrow();
  expect(() => history.record(s, [ac, bd])).toThrow("INVALID_SELECTION");
  const two = snapshot(0, ids, s.edges, 2);
  for (const invalid of [[ab, ac], [ab, ab], [bc], [{ a: 1, b: 0 }]])
    expect(() => history.record(two, invalid)).toThrow();
  expect(history.prior(s)).toEqual(ids.map(() => counts()));
  history.record(s, [ac]);
  expect(history.prior(snapshot(1, ids))).toEqual([
    counts(),
    counts(1, 1),
    counts(),
    counts(1, 1),
  ]);
});
