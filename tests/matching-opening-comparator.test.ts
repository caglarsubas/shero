import { expect, test } from "vitest";
import {
  adaptiveStaffing,
  type Timing,
} from "../scripts/matching-research/adaptive";
import { replay, type Snapshot } from "../scripts/matching-research/dynamic";
import type { Schedule } from "../scripts/matching-research/dynamic-fixtures";

function tape(demand: number[]): Schedule {
  // Each week's disjoint pairs are new. Declines keep all members in the queue.
  const ids = Array.from({ length: 15 }, (_, i) => i);
  return {
    arrival: ids.map(() => 0),
    initialWaitHours: ids.map(() => 0),
    weeks: demand.map((n, t) => ({
      edges: Array.from({ length: n }, (_, a) => ({
        a,
        b: 4 + ((a + t) % 11),
      })),
      reconfirmed: ids,
      withdrawals: [],
      cancellations: [],
    })),
  };
}

function run(
  timing: Timing,
  demand: number[],
  base?: number | readonly number[],
) {
  const previews: number[][] = [];
  const { staffing, log } = adaptiveStaffing(
    timing,
    (s) => ({
      prior: s.ids.map(() => ({ misses: 0, outside: 0, noOption: 0 })),
      people: s.ids.map(() => ({
        later: false,
        oneWindow: true,
        readiness: 1,
      })),
      choose: (view) => {
        previews.push([view.week, view.capacity, view.reference.length]);
        return view.reference;
      },
    }),
    base,
  );
  const slots: number[] = [];
  const history = replay(
    tape(demand),
    staffing,
    (s) => {
      slots.push(s.capacity);
      return s.reference;
    },
    () => "declined",
  );
  expect(history.rounds.map((r) => r.selected.length)).toEqual(
    demand.map((count, t) => Math.min(count, slots[t])),
  );
  return { slots, log, previews };
}

test("ordinary absences constrain donations and permit both sizes of opening", () => {
  const plan = [2, 3, 2, 2, 3, 3, 3, 2, 2, 3, 2] as const;
  const demand = [0, 2, 2, 3, 2, 4, 4, 4, 4, 0, 4];
  const first = run("firstOpening", demand, plan);
  expect(first.slots).toEqual([2, 2, 2, 3, 2, 4, 3, 2, 2, 3, 2]);
  expect(first.previews).toEqual([]);
  expect(first.log.slice(0, 6)).toEqual([
    "steady",
    "save",
    "steady",
    "release",
    "save",
    "release",
  ]);
  const access = run("access", demand, plan);
  expect(access.slots).toEqual(first.slots);
  expect(access.previews).toEqual([
    [3, 2, 2],
    [3, 3, 3],
    [5, 3, 3],
    [5, 4, 4],
  ]);
});

test("reserve holds the last credit for a later two-slot opening", () => {
  const plan = [3, 2, 2, 2, 2, 2, 2, 2];
  const result = run("reserve", [2, 3, 3, 3, 3, 3, 3, 3], plan);
  expect(result.log).toEqual([
    "save",
    "reserved",
    "reserved",
    "reserved",
    "reserved",
    "release",
    "steady",
    "steady",
  ]);
  expect(result.slots).toEqual([2, 2, 2, 2, 2, 3, 2, 2]);
  expect(result.previews).toEqual([
    [5, 2, 2],
    [5, 3, 3],
  ]);
});

test("deadlines restore credits without demand and never spend follow-up slots", () => {
  const plan = [3, 3, 2, 2, 2, 2, 2, 2, 3, 2, 3];
  const result = run("reserve", Array(11).fill(0), plan);
  expect(result.slots).toEqual([2, 2, 2, 2, 2, 2, 3, 3, 3, 2, 3]);
  expect(result.log.slice(6)).toEqual([
    "deadline",
    "deadline",
    "steady",
    "steady",
    "steady",
  ]);
  expect(result.previews).toEqual([]);
});

test("a constant plan preserves the original comparator and a two-slot plan never donates", () => {
  const demand = [0, 2, 4, 3, 4, 4, 1, 4, 0, 3, 2];
  for (const timing of ["firstOpening", "access", "reserve"] as const) {
    const original = run(timing, demand);
    expect(run(timing, demand, 3)).toEqual(original);
    expect(run(timing, demand, Array(11).fill(3))).toEqual(original);
    expect(run(timing, demand, 2).slots).toEqual(Array(11).fill(2));
  }
});

test("reject malformed plans and any snapshot that disagrees with the original weekly plan", () => {
  const unused = () => {
    throw new Error("unexpected review");
  };
  for (const base of [
    1,
    4,
    NaN,
    2.5,
    [],
    Array<number>(8),
    [2, 3, 2, 3, 2, 3, 2, 4],
  ])
    expect(() => adaptiveStaffing("firstOpening", unused, base)).toThrow(
      "INVALID_STAFFING",
    );
  const plan = [2, 3, 3, 3, 3, 3, 3, 3];
  const { staffing } = adaptiveStaffing("firstOpening", unused, plan);
  plan[0] = 3;
  const empty: Snapshot = {
    week: 0,
    capacity: 3,
    ids: [],
    waits: [],
    edges: [],
    deferred: [],
    reference: [],
  };
  expect(() => staffing.adjust(empty)).toThrow("INVALID_WEEK");
  expect(staffing.adjust({ ...empty, capacity: 2 })).toBe(0);
  expect(() => staffing.adjust({ ...empty, week: 1, capacity: 2 })).toThrow(
    "INVALID_WEEK",
  );
  expect(staffing.adjust({ ...empty, week: 1 })).toBe(-1);
});
