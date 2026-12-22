import { expect, test } from "vitest";
import type { Pair } from "../scripts/matching-research/allocator";
import { replay, type Snapshot } from "../scripts/matching-research/dynamic";
import type { Schedule } from "../scripts/matching-research/dynamic-fixtures";

const pair = (a: number, b: number): Pair => ({ a, b });
const reference = (s: Snapshot) => s.reference;
const week = (
  reconfirmed: number[],
  edges: Pair[] = [],
  withdrawals: number[] = [],
  cancellations: number[] = [],
) => ({ reconfirmed, edges, withdrawals, cancellations });

test("renewal exposes one confirmed pair before staffing and keeps the absent person's other edges private", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0, 0, 0],
    initialWaitHours: [2, 10, 5, 24, 15],
    weeks: [
      week([0, 1, 2, 4], [pair(0, 3), pair(1, 2), pair(1, 3), pair(3, 4)]),
    ],
  };
  const original = structuredClone(tape);
  const calls: string[] = [];
  const renewed = {
    week: 0,
    ids: [3, 4, 1, 2, 0],
    waits: [24, 15, 10, 5, 2],
    edges: [pair(0, 4), pair(2, 3)],
    deferred: [],
  };
  const result = replay(
    tape,
    {
      base: 1,
      addSlot(s) {
        calls.push("staff");
        expect(s).toStrictEqual({
          ...renewed,
          capacity: 1,
          reference: [pair(0, 4)],
        });
        return true;
      },
    },
    (s) => {
      calls.push("select");
      expect(s).toStrictEqual({
        ...renewed,
        capacity: 2,
        reference: renewed.edges,
      });
      return s.reference;
    },
    (t, a, b) => {
      calls.push(`resolve ${t} ${a} ${b}`);
      return "met";
    },
    (t) => calls.push(`start ${t}`),
    (s, available) => {
      calls.push("confirm");
      expect(s).toStrictEqual({
        week: 0,
        ids: [4, 1, 2, 0],
        waits: [15, 10, 5, 2],
        edges: [pair(1, 2)],
        reference: [pair(1, 2)],
        capacity: 1,
        deferred: [],
      });
      expect(available(3, 0)).toBe(true);
      return pair(3, 0);
    },
  );
  expect(calls).toEqual([
    "start 0",
    "confirm",
    "staff",
    "select",
    "resolve 0 0 3",
    "resolve 0 1 2",
  ]);
  expect(result.completed).toEqual([0, 0, 0, 0, -1]);
  expect(result.rounds[0]).toMatchObject({
    displaced: [],
    remainingCapacityLoss: 0,
  });
  expect(tape).toEqual(original);
});

test("declining to confirm leaves every round unchanged and reveals no cancellation or future calendar", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0, 1],
    initialWaitHours: [0, 0, 0, 0],
    weeks: [week([0, 1], [pair(0, 1)]), week([0, 1, 2, 3], [pair(2, 3)])],
  };
  const changed = structuredClone(tape);
  changed.weeks[0] = week([0, 1], [pair(0, 1), pair(0, 2)], [], [0]);
  changed.weeks[1] = week([0, 1, 3], [pair(0, 3)], [2]);
  for (const schedule of [tape, changed]) {
    const original = structuredClone(schedule);
    const control = replay(schedule, 1, reference);
    const seen: number[] = [];
    const result = replay(
      schedule,
      1,
      reference,
      undefined,
      undefined,
      (s, available) => {
        seen.push(s.week);
        if (!s.week) {
          expect(s).toStrictEqual({
            week: 0,
            ids: [0, 1],
            waits: [0, 0],
            edges: [pair(0, 1)],
            reference: [pair(0, 1)],
            capacity: 1,
            deferred: [],
          });
          expect(available(0, 2)).toBe(true);
          expect(available(2, 3)).toBe(false);
        }
        s.ids.length = s.edges.length = s.reference.length = 0;
        s.deferred.push(1);
        s.capacity = 0;
        return undefined;
      },
    );
    expect(seen).toEqual([0, 1]);
    expect(result).toEqual(control);
    expect(schedule).toEqual(original);
  }
});

test("retained availability checks cannot reveal later exits, arrivals, meetings or failed offers", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0, 0, 0, 1],
    initialWaitHours: Array(6).fill(0),
    weeks: [
      week([0, 1, 2, 3, 4]),
      week([0, 1, 2, 3, 5], [], [4]),
      week([0, 1, 5]),
    ],
  };
  const views: (() => boolean[])[] = [];
  replay(
    tape,
    1,
    reference,
    (t) => (t ? "met" : "declined"),
    undefined,
    (s, available) => {
      views.push(() => [
        available(0, 1),
        available(2, 3),
        available(4, 0),
        available(5, 0),
      ]);
      if (s.week === 0) return pair(0, 1);
      if (s.week === 1) return pair(2, 3);
    },
  );
  expect(views.map((view) => view())).toEqual([
    [true, true, true, false],
    [false, true, false, true],
    [false, false, false, true],
  ]);
});

test("confirmation requires two isolated people and at least one active member, even beyond a full reference", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0, 0, 0, 0, 0],
    initialWaitHours: Array(7).fill(0),
    weeks: [week([0, 1, 2, 3, 4], [pair(0, 1), pair(2, 3)])],
  };
  for (const proposal of [pair(0, 4), pair(4, 2), pair(3, 5), pair(5, 6)]) {
    expect(() =>
      replay(tape, 1, reference, undefined, undefined, (s) => {
        // Editing the proposal view cannot manufacture isolation or readiness.
        s.edges.length = 0;
        s.ids.push(5);
        return proposal;
      }),
    ).toThrow("INVALID_RENEWAL");
  }
});

test("future arrivals, withdrawals, completed members and invalid IDs cannot re-enter through a window", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0, 0, 1, 2],
    initialWaitHours: Array(6).fill(0),
    weeks: [week([0, 1], [pair(0, 1)]), week([3, 4], [], [2]), week([5])],
  };
  for (const id of [-1, 0, 1, 2, 3, 5, 6, 2.5, NaN]) {
    expect(() =>
      replay(tape, 1, reference, undefined, undefined, (s, available) => {
        if (s.week !== 1) return;
        expect(available(3, 4)).toBe(true);
        expect(available(id, 3)).toBe(false);
        return pair(3, id);
      }),
    ).toThrow("INVALID_RENEWAL");
  }
});

test.each(["declined", "cancelled", "noShow"] as const)(
  "a %s offer excludes just that pair from both ordinary and confirmed opportunities",
  (failure) => {
    const tape: Schedule = {
      arrival: [0, 0, 0],
      initialWaitHours: [0, 0, 0],
      weeks: [week([0]), week([0, 1, 2], [pair(0, 1)])],
    };
    const run = (retry: Pair) =>
      replay(
        tape,
        1,
        reference,
        (t) => (t ? "met" : failure),
        undefined,
        (s, available) => {
          if (!s.week) return pair(0, 1);
          expect(s.edges).toEqual([]);
          expect(available(1, 0)).toBe(false);
          expect(available(1, 2)).toBe(true);
          return retry;
        },
      );
    expect(() => run(pair(1, 0))).toThrow("INVALID_RENEWAL");
    const result = run(pair(1, 2));
    expect(result.first).toEqual([0, 0, 1]);
    expect(result.completed).toEqual([-1, 1, 1]);
  },
);

test("a displaced member retains priority on return and can coordinate with a new arrival in the final round", () => {
  const tape: Schedule = {
    arrival: [0, 0, 0, 1],
    initialWaitHours: [3, 2, 1, 0],
    weeks: [week([0, 1, 2], [pair(0, 1), pair(0, 2)]), week([3])],
  };
  const result = replay(
    tape,
    1,
    (s) => {
      if (!s.week) return [pair(0, 2)];
      expect(s.ids).toEqual([1, 3]);
      expect(s.waits).toEqual([170, 0]);
      expect(s.deferred).toEqual([0]);
      return s.reference;
    },
    undefined,
    undefined,
    (s) => {
      if (!s.week) return;
      expect(s.ids).toEqual([3]);
      expect(s.deferred).toEqual([]);
      return pair(1, 3);
    },
  );
  expect(result.rounds[0].displaced).toEqual([1]);
  expect(result.rounds[1].selected).toEqual([pair(1, 3)]);
  expect(result.completed).toEqual([0, 1, 0, 1]);
});

test("the confirmed edge expires after one round without creating capacity or future readiness", () => {
  const tape: Schedule = {
    arrival: [0, 0],
    initialWaitHours: [0, 0],
    weeks: [week([0]), week([0], [pair(0, 1)]), week([0, 1])],
  };
  const result = replay(
    tape,
    0,
    (s) => {
      expect(s.ids).toEqual(s.week === 1 ? [0] : [0, 1]);
      expect(s.edges).toEqual(s.week ? [] : [pair(0, 1)]);
      expect(s.capacity).toBe(0);
      return s.reference;
    },
    undefined,
    undefined,
    (s) => (s.week ? undefined : pair(0, 1)),
  );
  expect(result.first).toEqual([-1, -1]);
});
