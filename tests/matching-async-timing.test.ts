import assert from "node:assert/strict";
import { beforeAll, expect, test } from "vitest";
import {
  timingFixture,
  type Pace,
} from "../scripts/matching-research/async-timing";
import { draws, n } from "../scripts/matching-research/simulate";

const hour = 60;
const deadline = 48 * hour;
const cap = 300 * hour;
const paces = ["standard", "slow", "expired"] as const;

test("timing checks pool, pace, week and member bounds", () => {
  for (const i of [-1, 0.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])
    expect(() => timingFixture(i, "standard")).toThrow("INVALID_POOL_INDEX");
  expect(() => timingFixture(0, "late" as Pace)).toThrow("INVALID_PACE");
  const timing = timingFixture(0, "standard");
  for (const read of [timing.delay, timing.lapse]) {
    for (const w of [-1, 11, 0.5, Infinity, NaN])
      expect(() => read(w, 0)).toThrow("INVALID_WEEK");
    for (const id of [-1, n, 0.5, Infinity, NaN])
      expect(() => read(0, id)).toThrow("INVALID_MEMBER");
  }
});

test("skipping, repeating or reordering requests cannot resample outcomes", () => {
  for (const pace of paces) {
    const a = timingFixture(100, pace);
    const b = timingFixture(100, pace);
    const c = timingFixture(101, pace);
    const read = (fixture: typeof a, w: number, id: number) => [
      fixture.delay(w, id),
      fixture.lapse(w, id),
    ];
    const keys = [
      [0, 0],
      [0, n - 1],
      [8, 2],
      [10, n - 1],
    ];
    const expected = keys.map(([w, id]) => read(a, w, id));
    for (let w = 10; w >= 0; w--)
      for (let id = n - 1; id >= 0; id--) {
        b.lapse(w, id);
        b.delay(w, id);
      }
    expect(keys.map(([w, id]) => read(b, w, id))).toEqual(expected);
    expect(keys.map(([w, id]) => read(c, w, id))).not.toEqual(expected);
  }
});

// Independent diagnostic pools. Evaluate all potential responses, including
// members who would never be contacted, without conditioning on allocation.
type Row = Record<Pace, number> & {
  lapse: number;
  shared: boolean;
  weekdays: boolean;
  speed: number;
  id: number;
};
const rows: Row[] = [];
beforeAll(() => {
  for (let i = 901000; i < 901200; i++) {
    const [standard, slow, expired] = paces.map((p) => timingFixture(i, p));
    const traits = Array.from({ length: n }, (_, id) => {
      const person = draws(`shero-async-timing-v1/member/${id}`, i);
      return { id, weekdays: person(100) < 40, speed: person(100) };
    });
    for (let w = 0; w < 11; w++) {
      const shared = draws(`shero-async-timing-v1/shared/${w}`, i)(100) < 15;
      for (const person of traits) {
        const { id } = person;
        const lapse = standard.lapse(w, id);
        assert.equal(lapse, slow.lapse(w, id));
        assert.equal(lapse, expired.lapse(w, id));
        rows.push({
          ...person,
          shared,
          standard: standard.delay(w, id),
          slow: slow.delay(w, id),
          expired: expired.delay(w, id),
          lapse,
        });
      }
    }
  }
}, 20_000);

const share = (subset: Row[], predicate: (r: Row) => boolean) =>
  subset.filter(predicate).length / subset.length;

test("each delay respects the person's response hours and scenarios can only postpone replies", () => {
  for (const row of rows) {
    assert(row.standard <= row.slow && row.slow <= row.expired);
    assert(row.expired > deadline);
    for (const pace of paces) {
      const minutes = row[pace];
      assert(Number.isInteger(minutes) && minutes > 0 && minutes <= cap);
      if (minutes === cap) continue; // Right-censored long delay.
      const absolute = minutes + 9 * hour;
      const day = Math.floor(absolute / (24 * hour)) % 7;
      const clock = absolute % (24 * hour);
      if (row.weekdays) assert(day < 5);
      assert(clock >= 8 * hour && clock < (row.weekdays ? 18 : 22) * hour);
    }
  }
  expect(rows.some((r) => r.standard === cap)).toBe(true);
});

test("same-day, overnight, multi-day and week-plus replies reproduce the illustrative timing sweep", () => {
  expect(rows).toHaveLength(88_000);
  const profile = (pace: Pace) => {
    const times = rows.map((r) => r[pace]).sort((a, b) => a - b);
    return {
      medianMinutes: times[times.length / 2],
      // Shares per thousand of potential replies.
      cumulative: [8, 24, 48, 168].map((h) =>
        Math.round(1000 * share(rows, (r) => r[pace] <= h * hour)),
      ),
    };
  };
  expect(profile("standard")).toEqual({
    medianMinutes: 281,
    cumulative: [613, 699, 824, 954],
  });
  expect(profile("slow")).toEqual({
    medianMinutes: 1419,
    cumulative: [415, 507, 655, 851],
  });
  expect(
    share(rows, (r) => r.standard >= 23 * hour && r.standard < 24 * hour),
  ).toBeGreaterThan(0.01);
});

test("the same pool-week shock delays replies and raises extra-window lapse risk", () => {
  const shared = rows.filter((r) => r.shared);
  const ordinary = rows.filter((r) => !r.shared);
  const early = (r: Row) => r.standard <= deadline;
  expect(share(ordinary, early) - share(shared, early)).toBeGreaterThan(0.1);
  const lapsed = (r: Row) => r.lapse !== Infinity;
  expect(share(shared, lapsed)).toBeCloseTo(0.12, 1);
  expect(share(ordinary, lapsed)).toBeCloseTo(0.025, 2);
  expect(share(rows, lapsed)).toBeCloseTo(0.03925, 2);
  const finite = rows.filter(lapsed);
  for (const { lapse } of finite)
    assert(Number.isInteger(lapse) && lapse > 0 && lapse < deadline);
  expect(share(finite, (r) => r.lapse <= 24 * hour)).toBeCloseTo(0.5, 1);
});

test("persistent habits affect timing without systematically penalizing later intake IDs", () => {
  const prompt = (r: Row) => r.standard <= 8 * hour;
  const fast = rows.filter((r) => r.speed < 25);
  const slow = rows.filter((r) => r.speed >= 75);
  expect(share(fast, prompt) - share(slow, prompt)).toBeGreaterThan(0.15);
  const opening = rows.filter((r) => r.id < 12);
  const later = rows.filter((r) => r.id >= 12);
  for (const flag of [
    prompt,
    (r: Row) => r.slow <= deadline,
    (r: Row) => r.lapse < Infinity,
  ])
    expect(Math.abs(share(opening, flag) - share(later, flag))).toBeLessThan(
      0.02,
    );
});

test("setup time can push a response into the next active period", () => {
  let pushed = 0;
  for (let index = 902000; index < 902015; index++) {
    const timing = timingFixture(index, "standard");
    for (let week = 0; week < 11; week++)
      for (let id = 0; id < n; id++) {
        const weekdays =
          draws(`shero-async-timing-v1/member/${id}`, index)(100) < 40;
        const after = timing.delay(week, id, 5);
        if (after === cap) continue;
        const at = after + 5 + 9 * hour;
        const day = Math.floor(at / (24 * hour)) % 7;
        if (weekdays) assert(day < 5);
        assert(
          at % (24 * hour) >= 8 * hour &&
            at % (24 * hour) < (weekdays ? 18 : 22) * hour,
        );
        if (after > timing.delay(week, id)) pushed++;
      }
  }
  expect(pushed).toBeGreaterThan(0);
  expect(() => timingFixture(42, "standard").delay(0, 0, -1)).toThrow(
    "INVALID_DISPATCH_TIME",
  );
});
