import assert from "node:assert/strict";
import { expect, test } from "vitest";
import {
  adaptiveStaffing,
  reachesPriority,
  type Timing,
} from "../scripts/matching-research/adaptive";
import {
  replay,
  type Snapshot,
  type Staffing,
} from "../scripts/matching-research/dynamic";
import type { Schedule } from "../scripts/matching-research/dynamic-fixtures";

const ids = Array.from({ length: 10 }, (_, i) => i);
const pairs = Array.from({ length: 5 }, (_, i) => ({ a: 2 * i, b: 2 * i + 1 }));
function snapshot(week: number, demand: number, capacity = 3): Snapshot {
  return {
    week,
    ids,
    capacity,
    waits: ids.map(() => 503),
    deferred: [],
    edges: pairs.slice(0, demand),
    reference: pairs.slice(0, Math.min(capacity, demand)),
  };
}
const select = (s: Snapshot) => s.reference;
function review(s: Snapshot, priority = false, choose = select) {
  return {
    choose,
    people: s.ids.map(() => ({
      later: false,
      oneWindow: priority,
      readiness: 1,
    })),
    prior: s.ids.map(() => ({ misses: 0, outside: 0, noOption: 0 })),
  };
}

// Underfilled, exactly full, or a legal fourth pair. These are the only
// capacity cases for the bank. Reuse the same immutable graphs for all paths.
test("all eight-week demand paths conserve 24 slots without borrowing from a fillable week", () => {
  const weeks = Array.from({ length: 8 }, (_, t) =>
    [2, 3, 4].map((d) => snapshot(t, d)),
  );
  const priority = review(weeks[0][0], true);
  for (const timing of ["firstOpening", "access", "reserve"] as const) {
    for (let path = 0; path < 3 ** 8; path++) {
      const { staffing, log } = adaptiveStaffing(timing, () => priority);
      let code = path,
        saved = 0,
        balance = 0,
        slots = 0;
      for (const choices of weeks) {
        const s = choices[code % 3];
        code = Math.floor(code / 3);
        const change = staffing.adjust(s);
        if (change === -1) {
          assert(s.edges.length < 3);
          saved++;
        }
        if (change === 1) {
          assert(balance > 0);
          if (s.edges.length < 4) assert.equal(8 - s.week, balance);
          if (timing === "reserve" && s.week < 5) assert.equal(balance, 2);
        }
        balance -= change;
        slots += s.capacity + change;
        assert(saved <= 2 && balance >= 0 && balance <= 7 - s.week);
      }
      assert.equal(log.length, 8);
      assert.equal(slots, 24);
    }
  }
});

// Rotate partners each week. Declines allow members to return, but replay
// still excludes every previously offered pair.
function tape(demand: number[]): Schedule {
  const all = Array.from({ length: 16 }, (_, i) => i);
  return {
    arrival: all.map(() => 0),
    initialWaitHours: all.map(() => 0),
    weeks: demand.map((count, t) => ({
      reconfirmed: all,
      withdrawals: [],
      cancellations: [],
      edges: Array.from({ length: count }, (_, a) => ({
        a,
        b: 4 + ((a + t) % 12),
      })),
    })),
  };
}

function run(timing: Timing, demand: number[], priority: boolean) {
  const previews: number[] = [];
  const { staffing, log } = adaptiveStaffing(timing, (s) => {
    previews.push(s.week);
    return review(s, priority);
  });
  const decisions: Snapshot[] = [];
  const history = replay(
    tape(demand),
    staffing,
    (s) => {
      decisions.push(s);
      return s.reference;
    },
    () => "declined",
  );
  const capacity = decisions.map((s) => s.capacity);
  expect(history.rounds.map((r) => r.selected.length)).toEqual(
    demand.map((n, t) => Math.min(n, capacity[t])),
  );
  expect(history.rounds.every((r) => !r.displaced.length)).toBe(true);
  return { capacity, log, previews };
}

test("reserve keeps the final credit until week six and leaves the follow-up tail unchanged", () => {
  const result = run("reserve", [2, 1, 4, 4, 4, 4, 0, 0, 4, 1], true);
  expect(result.log).toEqual([
    "save",
    "save",
    "release",
    "reserved",
    "reserved",
    "release",
    "steady",
    "steady",
    "steady",
    "steady",
  ]);
  expect(result.capacity).toEqual([2, 2, 4, 3, 3, 4, 3, 3, 3, 3]);
  expect(result.previews).toEqual([2, 5]);
});

test("the bank counts disjoint legal pairs even when several edges compete for one member", () => {
  const intake = tape([2, 3, 4, 3, 3, 3, 3, 3]);
  intake.weeks[0].edges.push({ a: 0, b: 6 }, { a: 0, b: 7 });
  intake.weeks[1].edges.push({ a: 2, b: 11 });
  const { staffing, log } = adaptiveStaffing("firstOpening", review);
  const result = replay(intake, staffing, select, () => "declined");
  expect(log.slice(0, 3)).toEqual(["save", "steady", "release"]);
  expect(result.rounds.map((r) => r.selected.length)).toEqual([
    2, 3, 4, 3, 3, 3, 3, 3,
  ]);
});

test("without extra priority access holds credits, then releases even into empty weeks", () => {
  const demand = [2, 4, 3, 4, 1, 3, 0, 0, 4];
  const held = run("access", demand, false);
  expect(held.log).toEqual([
    "save",
    "hold",
    "steady",
    "hold",
    "save",
    "steady",
    "deadline",
    "deadline",
    "steady",
  ]);
  expect(held.capacity).toEqual([2, 3, 3, 3, 2, 3, 4, 4, 3]);
  expect(held.previews).toEqual([1, 3]);
  const first = run("firstOpening", demand, false);
  expect(first.previews).toEqual([]);
  expect(first.capacity).toEqual([2, 4, 3, 3, 2, 3, 3, 4, 3]);
  expect(run("access", [3, 3, 3, 3, 3, 3, 3, 0, 4], true).capacity).toEqual(
    Array(9).fill(3),
  );
});

test("priority needs a genuinely new place for a repeat miss, single window or at-risk later arrival", () => {
  const base = snapshot(2, 5),
    expanded = snapshot(2, 5, 4);
  const state = review(base);
  const reaches = () => reachesPriority(base, expanded, state);
  state.people[0].oneWindow = true; // Already offered both times.
  state.people[6].readiness = 0.1;
  state.prior[6].misses = 1;
  expect(reaches()).toBe(false);
  state.prior[6].misses = 2;
  expect(reaches()).toBe(true);
  state.prior[6].misses = 0;
  state.people[6].oneWindow = true;
  expect(reaches()).toBe(true);
  state.people[6] = { later: true, oneWindow: false, readiness: 0.5 };
  expect(reaches()).toBe(false);
  state.people[6].readiness = 0.499;
  expect(reaches()).toBe(true);
  state.people[6].readiness = 1;
  base.waits.fill(504);
  expanded.waits.fill(504);
  expect(reaches()).toBe(true);
});

test("a newly reached priority member cannot cost another priority member their place", () => {
  const base = snapshot(2, 5),
    expanded = snapshot(2, 5, 4);
  const state = review(base, false, (s) =>
    s.capacity === 4 ? pairs.slice(1) : s.reference,
  );
  state.people[6].oneWindow = true;
  const reaches = () => reachesPriority(base, expanded, state);
  expect(reaches()).toBe(true);
  state.people[0].later = true;
  expect(reaches()).toBe(false);
  state.people[0].later = false;
  state.people[0].oneWindow = true;
  expect(reaches()).toBe(false);
  state.people[0].oneWindow = false;
  state.prior[0].misses = 2;
  expect(reaches()).toBe(false);
});

test("priority previews reject invalid pressure, missing places, reused endpoints and forbidden edges", () => {
  const base = snapshot(2, 5),
    expanded = snapshot(2, 5, 4);
  expanded.edges.push({ a: 5, b: 6 });
  const state = review(base);
  for (const misses of [-1, 0.5, Infinity, NaN]) {
    state.prior[1].misses = misses;
    expect(() => reachesPriority(base, expanded, state)).toThrow(
      "INVALID_PRESSURE",
    );
  }
  state.prior[1].misses = 1;
  for (const p of [-1, 1.1, NaN]) {
    state.people[1].readiness = p;
    expect(() => reachesPriority(base, expanded, state)).toThrow(
      "INVALID_PRESSURE",
    );
  }
  for (const batch of [
    base.reference,
    [...base.reference, { a: 5, b: 6 }],
    [...base.reference, { a: 6, b: 9 }],
  ]) {
    const malformed = review(base, true, (s) =>
      s.capacity === 4 ? batch : s.reference,
    );
    expect(() => reachesPriority(base, expanded, malformed)).toThrow(
      "INVALID_SELECTION",
    );
  }
  const fabricated = review(base, true, (s) => {
    if (s.capacity === 3) return s.reference;
    const illegal = { a: 6, b: 9 };
    s.edges.push(illegal);
    return [...base.reference, illegal];
  });
  expect(() => reachesPriority(base, expanded, fabricated)).toThrow(
    "INVALID_SELECTION",
  );
  expect(expanded.edges).not.toContainEqual({ a: 6, b: 9 });
});

test("adjustment callbacks cannot mutate the graph or earn a credit by erasing a fillable place", () => {
  const full = tape([4]);
  const result = replay(
    full,
    {
      base: 3,
      adjust(s) {
        expect(s.reference).toHaveLength(3);
        s.reference.length = 0;
        s.edges.length = 0;
        s.ids.reverse();
        return 1;
      },
    },
    select,
  );
  expect(result.rounds[0].selected).toEqual(full.weeks[0].edges);
  expect(() =>
    replay(
      full,
      {
        base: 3,
        adjust(s) {
          s.reference.pop();
          return -1;
        },
      },
      select,
    ),
  ).toThrow("INVALID_STAFFING");
});

test("replay rejects malformed adjustments and adaptive timing requires sequential weeks", () => {
  const input = tape([2]);
  for (const change of [-2, 2, 0.5, NaN, true, false, null, undefined, "1"]) {
    const staffing = { base: 3, adjust: () => change } as Staffing;
    expect(() => replay(input, staffing, select)).toThrow("INVALID_STAFFING");
  }
  for (const base of [0, 5])
    expect(() => replay(input, { base, adjust: () => 0 }, select)).toThrow(
      "INVALID_STAFFING",
    );
  expect(() =>
    replay(input, { base: 3, adjust: null } as unknown as Staffing, select),
  ).toThrow("INVALID_STAFFING");
  expect(() => adaptiveStaffing("unknown" as Timing, review)).toThrow(
    "INVALID_TIMING",
  );
  const { staffing } = adaptiveStaffing("access", review);
  expect(() => staffing.adjust(snapshot(1, 2))).toThrow("INVALID_WEEK");
  expect(() => staffing.adjust(snapshot(0, 2, 4))).toThrow("INVALID_WEEK");
  staffing.adjust(snapshot(0, 2));
  expect(() => staffing.adjust(snapshot(0, 2))).toThrow("INVALID_WEEK");
});
