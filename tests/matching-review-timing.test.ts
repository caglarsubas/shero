import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { replay, type Snapshot } from "../scripts/matching-research/dynamic";
import { reviewRoster } from "../scripts/matching-research/review-roster";
import { reviewSafeguards } from "../scripts/matching-research/review-safeguards";
import { reviewTiming } from "../scripts/matching-research/review-timing";

const ids = Array.from({ length: 10 }, (_, i) => i);
const pairs = Array.from({ length: 5 }, (_, i) => ({ a: i * 2, b: i * 2 + 1 }));
const open = (weeks = 8) => reviewRoster(0, weeks, "open");
const allow = () => true;
function snapshot(week: number, demand: number, capacity = 3): Snapshot {
  return {
    week,
    ids: [...ids],
    capacity,
    waits: ids.map(() => week * 168),
    deferred: [],
    edges: pairs.slice(0, demand),
    reference: pairs.slice(0, Math.min(capacity, demand)),
  };
}

test("all eight-week demand paths obey both notice periods and the lifetime budget", () => {
  const weeks = open().map((_, t) => [2, 3, 4].map((n) => snapshot(t, n)));
  for (const notice of [1, 2] as const) {
    for (let path = 0; path < 3 ** 8; path++) {
      const { staffing, log } = reviewTiming(open(), allow, notice);
      let earned = 0,
        used = 0,
        expired = 0,
        code = path;
      const pending: number[] = [];
      for (const [t, choices] of weeks.entries()) {
        const s = choices[code % 3];
        code = Math.floor(code / 3);
        const change = staffing.adjust(s);
        const demand = s.edges.length;
        const save = demand === 2 && earned < 2 && t <= 7 - notice;
        const release =
          demand === 4 && pending.length > 0 && pending[0] + notice <= t;
        assert.equal(change, Number(release) - Number(save));
        assert.equal(log[t].saved, Number(save));
        assert.equal(log[t].released, Number(release));
        if (save) {
          pending.push(t);
          earned++;
        }
        if (release) {
          assert(t - pending[0] <= 3);
          pending.shift();
          used++;
        }
        const due = pending.filter((x) => Math.min(x + 3, 7) === t).length;
        pending.splice(0, due);
        expired += due;
        assert.equal(log[t].expired, due);
        assert.equal(log[t].balance, pending.length);
        assert.equal(earned, used + expired + log[t].balance);
      }
      assert(earned <= 2);
      assert.equal(earned, used + expired);
    }
  }
}, 30000);

test("first eligible expansion spends the oldest credit and preserves the younger one's final week", () => {
  const { staffing, log } = reviewTiming(open(), allow);
  const changes = [2, 1, 5, 3, 4, 1, 1, 5].map((d, t) =>
    staffing.adjust(snapshot(t, d)),
  );
  expect(changes).toEqual([-1, -1, 1, 0, 1, 0, 0, 0]);
  expect(log.map((e) => e.balance)).toEqual([1, 2, 1, 1, 0, 0, 0, 0]);
  expect(log.every((e) => e.expired === 0)).toBe(true);
  expect(log[7].unusedDemand).toBe(1);
});

test("notice, missing approvals and day-of absences keep the controller from calling authorize", () => {
  const roster = open();
  roster[2].standby = roster[2].available = false;
  roster[3].available = false;
  const { staffing, log } = reviewTiming(
    roster,
    () => {
      throw new Error("unavailable");
    },
    2,
  );
  const changes = [2, 4, 4, 4, 4].map((d, t) =>
    staffing.adjust(snapshot(t, d)),
  );
  expect(changes).toEqual([-1, 0, 0, 0, 0]);
  expect(log[1]).toMatchObject({ noticeWait: 1, balance: 1 });
  expect(log[2]).toMatchObject({ noStandby: 1, absentStandby: 0, balance: 1 });
  expect(log[3]).toMatchObject({ absentStandby: 1, expired: 1, balance: 0 });
  expect(log[4].unusedDemand).toBe(1);
});

test("only a real extra disjoint pair reaches the independent ordinary and expanded previews", () => {
  const roster = open();
  roster[3] = { base: 2, movable: false, standby: true, available: true };
  const calls: number[] = [];
  const { staffing, log } = reviewTiming(roster, (ordinary, expanded) => {
    calls.push(ordinary.week);
    expect(expanded.capacity).toBe(ordinary.capacity + 1);
    expect(expanded.reference).toEqual(pairs.slice(0, expanded.capacity));
    expect(ordinary.reference).toEqual(pairs.slice(0, ordinary.capacity));
    ordinary.edges.length = 0;
    expect(expanded.edges).toHaveLength(expanded.capacity);
    expanded.ids.length = 0;
    expect(ordinary.ids).toEqual(ids);
    return ordinary.week === 3;
  });
  const idle = snapshot(0, 2);
  idle.edges.push({ a: 0, b: 4 }, { a: 0, b: 6 });
  expect(staffing.adjust(idle)).toBe(-1);
  const contested = snapshot(1, 3);
  contested.edges.push({ a: 0, b: 6 });
  expect(staffing.adjust(contested)).toBe(0);
  expect(staffing.adjust(snapshot(2, 4))).toBe(0);
  expect(log[2]).toMatchObject({ vetoed: 1, balance: 1 });
  const s = snapshot(3, 3, 2);
  expect(staffing.adjust(s)).toBe(1);
  expect(s).toEqual(snapshot(3, 3, 2));
  expect(calls).toEqual([2, 3]);
  expect(log[3]).toMatchObject({ released: 1, expired: 0, balance: 0 });
});

test("expiry may coincide with earning or releasing another credit, including double expiry", () => {
  const a = reviewTiming(open(), allow);
  for (const [t, d] of [2, 3, 3, 2, 4].entries())
    a.staffing.adjust(snapshot(t, d));
  expect(a.log[3]).toMatchObject({ expired: 1, saved: 1, balance: 1 });
  expect(a.log[4]).toMatchObject({ released: 1, balance: 0 });
  for (const permit of [true, false]) {
    const b = reviewTiming(open(), () => permit);
    for (const [t, d] of [3, 3, 3, 3, 3, 2, 2, 4].entries())
      b.staffing.adjust(snapshot(t, d));
    expect(b.log[7]).toMatchObject({
      expired: permit ? 1 : 2,
      released: Number(permit),
      vetoed: Number(!permit),
      balance: 0,
    });
  }
});

test("variable staffing integrates with replay and never touches follow-up capacity", () => {
  const roster = open(11);
  roster[0].movable = false;
  roster[1].base = 2;
  roster[3].base = 2;
  roster[8].base = 2;
  const demand = [1, 0, 2, 3, 3, 3, 3, 3, 0, 4, 4];
  const { staffing, log } = reviewTiming(roster, allow);
  const people = Array.from({ length: 16 }, (_, i) => i);
  const schedule = {
    arrival: people.map(() => 0),
    initialWaitHours: people.map(() => 0),
    weeks: demand.map((n, t) => ({
      withdrawals: [],
      cancellations: [],
      reconfirmed: people,
      edges: Array.from({ length: n }, (_, a) => ({
        a,
        b: 4 + ((t + a) % 12),
      })),
    })),
  };
  const capacities: number[] = [];
  const history = replay(
    schedule,
    staffing,
    (s) => {
      capacities.push(s.capacity);
      return s.reference;
    },
    () => "declined",
  );
  expect(staffing.base).toEqual(roster.map((w) => w.base));
  expect(capacities).toEqual([3, 2, 2, 3, 3, 3, 3, 3, 2, 3, 3]);
  expect(history.rounds.map((r) => r.selected.length)).toEqual(
    demand.map((n, t) => Math.min(capacities[t], n)),
  );
  expect(log[0].immovable).toBe(1);
  expect(log[1].immovable).toBe(1);
  expect(log.slice(8)).toHaveLength(3);
  for (const entry of log.slice(8))
    expect(Object.values(entry).every((x) => x === 0)).toBe(true);
});

test("the controller never consults future mobility, approvals or attendance", () => {
  const roster = open();
  for (const name of ["movable", "standby", "available"])
    Object.defineProperty(roster[2], name, {
      get() {
        throw new Error("future information");
      },
    });
  const { staffing } = reviewTiming(roster, allow);
  expect(staffing.adjust(snapshot(0, 2))).toBe(-1);
  expect(staffing.adjust(snapshot(1, 4))).toBe(1);
});

test("bad inputs fail before recording a decision or spending a credit", () => {
  expect(() => reviewTiming([], allow)).toThrow("INVALID_ROSTER");
  expect(() => reviewTiming([{ ...open()[0], base: 4 }], allow)).toThrow(
    "INVALID_ROSTER",
  );
  expect(() => reviewTiming(open(), allow, 0 as 1)).toThrow("INVALID_NOTICE");
  const { staffing, log } = reviewTiming(open(), () => 1 as unknown as boolean);
  expect(() => staffing.adjust(snapshot(1, 2))).toThrow("INVALID_WEEK");
  expect(() => staffing.adjust(snapshot(0, 2, 2))).toThrow("INVALID_WEEK");
  expect(() => staffing.adjust({ ...snapshot(0, 3), reference: [] })).toThrow(
    "INVALID_REFERENCE",
  );
  expect(staffing.adjust(snapshot(0, 2))).toBe(-1);
  expect(() => staffing.adjust(snapshot(1, 4))).toThrow(
    "INVALID_AUTHORIZATION",
  );
  expect(log).toHaveLength(1);
  expect(log[0].balance).toBe(1);
  expect(staffing.adjust(snapshot(1, 3))).toBe(0);
  expect(log[1].balance).toBe(1);
});

test("a vetoed first opening preserves the review for a safe week and a later offer settles only its own claim", () => {
  const people = Array.from({ length: 13 }, (_, id) => id);
  const roster = open();
  for (const row of roster.slice(1)) row.movable = false;
  const demand: number[][][] = [
    [
      [0, 1],
      [2, 3],
    ],
    // Either fourth pair would consume the other's last option.
    [
      [4, 5],
      [6, 7],
      [8, 9],
      [10, 11],
      [10, 12],
    ],
    // The offer to 5 and 7 leaves 8 able to meet 10.
    [
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [5, 8],
      [8, 10],
    ],
    [[8, 10]],
  ];
  const tape = {
    arrival: people.map(() => 0),
    initialWaitHours: people.map(() => 0),
    weeks: roster.map((_, t) => ({
      withdrawals: t === 4 ? [7] : [],
      cancellations: [],
      reconfirmed: t < 3 ? people : t === 3 ? [8, 10] : [5],
      edges: (demand[t] ?? []).map(([a, b]) => ({ a, b })),
    })),
  };
  const priorities: number[][] = [];
  const guard = reviewSafeguards("protected", (s) => {
    if (s.week === 3) priorities.push(s.deferred.map((i) => s.ids[i]));
    return s.reference;
  });
  const { staffing, log } = reviewTiming(roster, guard.authorize);
  const history = replay(tape, staffing, guard.choose, (t, a, b) => {
    const outcome = t === 3 ? "met" : "declined";
    guard.observe(t, a, b, outcome);
    return outcome;
  });
  // Actual priority allocation, then the same snapshot without recovery for comparison.
  expect(priorities).toEqual([[8], []]);
  expect(log.map((e) => e.balance)).toEqual([1, 1, 0, 0, 0, 0, 0, 0]);
  expect(history.rounds.map((r) => r.selected.length)).toEqual([
    2, 3, 4, 1, 0, 0, 0, 0,
  ]);
  expect(guard.releases).toEqual([
    { week: 2, recipients: [5, 7], neighbors: [8] },
  ]);
  expect(guard.summary(history.withdrawn)).toMatchObject({
    stranded: 1,
    failedExtra: 1,
    claims: 3,
    reoffered: 1,
    exited: 1,
    unresolved: 1,
  });
});
