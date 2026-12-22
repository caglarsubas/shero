import { expect, test, vi } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import type { Snapshot } from "../scripts/matching-research/dynamic";
import { reviewRoster } from "../scripts/matching-research/review-roster";
import {
  reviewSafeguards,
  type ShiftGate,
} from "../scripts/matching-research/review-safeguards";
import {
  reviewTiming,
  type Credit,
} from "../scripts/matching-research/review-timing";

const edge = (a: number, b: number) => ({ a, b });
const ab = edge(0, 1),
  cd = edge(2, 3),
  ef = edge(4, 5);
const ac = edge(0, 2),
  bd = edge(1, 3),
  ae = edge(0, 4),
  cf = edge(2, 5);
const ag = edge(0, 6),
  cg = edge(2, 6),
  eg = edge(4, 6);
const ids = [7, 23, 1, 8, 32, 4, 12];
const noExits = Array<number>(40).fill(-1);
const credit = { balance: 1, expires: 3 };
const allow = () => true;
const priority = () => [4];
const unreachable = (): never => {
  throw new Error("unexpected preview");
};

// The wait reference uses AB, CD and then EF. Ordinary optimization prefers
// AC and BD. A larger unconstrained solve would break AC to give E to A.
function queue(
  week = 0,
  capacity = 2,
  edges = [ab, cd, ef, ac, bd, ae, cf],
): Snapshot {
  return {
    week,
    ids: [...ids],
    waits: ids.map((_, i) => 300 - i),
    edges,
    deferred: [],
    capacity,
    reference: waitReference(ids.length, edges, capacity).batch,
  };
}

const select = (s: Snapshot) => (s.capacity === 2 ? [ac, bd] : [ae, bd, cf]);
const expand = (s: Snapshot) => ({
  ...queue(s.week, s.capacity + 1, s.edges),
  deferred: [...s.deferred],
});

test("reservation keeps the actual ordinary pairs and scores exactly the reference tail once", () => {
  const base = queue(),
    larger = expand(base);
  const reserve = vi.fn((s: Snapshot, extra: Pair) => {
    expect(s).toEqual(base);
    expect(s.ids[extra.a]).toBe(32);
    // Mutations in preview code must not reach the gate or commit.
    extra.a = 0;
    s.ids.reverse();
    return true;
  });
  const gate = vi.fn<ShiftGate>(() => true);
  const guard = reviewSafeguards("protected", select, gate, priority, reserve);
  expect(guard.authorize(base, larger, credit)).toBe(true);
  expect(guard.releases).toEqual([]);
  expect(guard.choose(larger)).toEqual([ac, bd, ef]);
  expect(reserve).toHaveBeenCalledTimes(1);
  expect(gate).toHaveBeenCalledTimes(1);
  expect(gate).toHaveBeenCalledWith(
    base,
    [ac, bd],
    ef,
    ids.map(() => false),
    credit,
  );
  expect(guard.releases).toEqual([
    { week: 0, recipients: [32, 4], neighbors: [] },
  ]);
  // Resolve the actual tail by stable ID. The rejected proposal AE cannot
  // create a claim or close the pending extra review.
  guard.observe(0, 7, 32, "declined");
  expect(() => guard.summary(noExits)).toThrow("UNRESOLVED_REVIEW");
  guard.observe(0, 4, 32, "cancelled");
  expect(guard.summary(noExits)).toMatchObject({
    changedBatch: 0,
    releasedChangedBatch: 0,
    failedExtra: 1,
    claims: 2,
    unresolved: 2,
  });
});

test("default and declined reservations veto the changed batch before scoring", () => {
  const base = queue();
  for (const reserve of [undefined, () => false]) {
    const guard = reviewSafeguards(
      "protected",
      select,
      unreachable,
      priority,
      reserve,
    );
    expect(guard.authorize(base, expand(base), credit)).toBe(false);
    expect(guard.choose(base)).toEqual([ac, bd]);
    expect(guard.summary(noExits).changedBatch).toBe(1);
  }
  const simple = reviewSafeguards(
    "protected",
    (s) => s.reference,
    allow,
    priority,
    unreachable,
  );
  expect(simple.authorize(base, expand(base), credit)).toBe(true);
  expect(simple.choose(expand(base))).toEqual([ab, cd, ef]);
  simple.observe(0, 4, 32, "met");
});

test("a reservation needs both priority and a downstream gate", () => {
  expect(() =>
    reviewSafeguards("protected", select, allow, undefined, allow),
  ).toThrow("INVALID_RESERVATION");
  expect(() =>
    reviewSafeguards("protected", select, undefined, priority, allow),
  ).toThrow("INVALID_RESERVATION");
  expect(() =>
    reviewSafeguards(
      "protected",
      select,
      allow,
      priority,
      true as unknown as typeof allow,
    ),
  ).toThrow("INVALID_RESERVATION");
});

test("a truthy non-boolean reservation cannot authorize, score or consume the week", () => {
  const base = queue();
  const guard = reviewSafeguards(
    "protected",
    select,
    unreachable,
    priority,
    () => 1 as unknown as boolean,
  );
  expect(() => guard.authorize(base, expand(base), credit)).toThrow(
    "INVALID_RESERVATION",
  );
  expect(guard.choose(base)).toEqual([ac, bd]);
  expect(guard.releases).toEqual([]);
});

test("neither an outsider in either roster nor a changed reference prefix may be rescued", () => {
  const base = queue();
  base.edges.push(ag, cg);
  for (const variant of ["ordinary", "expanded", "prefix"]) {
    const larger = expand(base);
    if (variant === "prefix") larger.reference = [ac, bd, ef];
    const guard = reviewSafeguards(
      "protected",
      (s) => {
        if (variant === "ordinary" && s.capacity === 2) return [ag, bd];
        if (variant === "expanded" && s.capacity === 3) return [ae, bd, cg];
        return select(s);
      },
      unreachable,
      priority,
      unreachable,
    );
    expect(guard.authorize(base, larger, credit)).toBe(false);
    expect(guard.summary(noExits).changedBatch).toBe(1);
  }
});

test("an earlier deferral or stranded neighbor still blocks the reserved review", () => {
  for (const cause of ["earlierClaims", "stranded"] as const) {
    const base = queue();
    if (cause === "earlierClaims") base.deferred = [6];
    else base.edges.push(eg);
    const reserve = vi.fn(allow);
    const guard = reviewSafeguards(
      "protected",
      select,
      unreachable,
      priority,
      reserve,
    );
    expect(guard.authorize(base, expand(base), credit)).toBe(false);
    expect(reserve).toHaveBeenCalledTimes(1);
    expect(guard.choose(base)).toEqual([ac, bd]);
    expect(guard.releases).toEqual([]);
    expect(guard.summary(noExits)[cause]).toBe(1);
  }
});

test.each([2, 3])(
  "replaying a changed capacity-%i plan invalidates the reservation",
  (capacity) => {
    const base = queue(),
      larger = expand(base);
    let changed = false;
    const guard = reviewSafeguards(
      "protected",
      (s) => (changed && s.capacity === capacity ? s.reference : select(s)),
      allow,
      priority,
      allow,
    );
    expect(guard.authorize(base, larger, credit)).toBe(true);
    changed = true;
    expect(() => guard.choose(larger)).toThrow("PREVIEW_MISMATCH");
    expect(guard.releases).toEqual([]);
    changed = false;
    expect(guard.choose(larger)).toEqual([ac, bd, ef]);
    guard.observe(0, 4, 32, "met");
  },
);

test("a veto keeps a reserved credit only until expiry and the next opening sees the younger balance", () => {
  const roster = reviewRoster(0, 5, "open");
  for (const row of roster.slice(2)) row.base = 2;
  const seen: (Credit | undefined)[] = [];
  const guard = reviewSafeguards(
    "protected",
    (s) => (s.edges.length ? select(s) : []),
    (s, _batch, _extra, offered, c) => {
      seen.push(c);
      expect(offered).toEqual(ids.map((_, i) => s.week > 2 && i < 4));
      return s.week === 4;
    },
    priority,
    allow,
  );
  const { staffing, log } = reviewTiming(roster, guard.authorize);
  for (const week of [0, 1]) {
    expect(staffing.adjust(queue(week, 3, []))).toBe(-1);
    expect(guard.choose(queue(week, 2, []))).toEqual([]);
  }
  for (const week of [2, 3, 4]) {
    const base = queue(week);
    const delta = staffing.adjust(base);
    expect(delta).toBe(Number(week === 4));
    expect(guard.choose(delta ? expand(base) : base)).toEqual(
      week === 4 ? [ac, bd, ef] : [ac, bd],
    );
  }
  guard.observe(4, 4, 32, "met");
  expect(guard.gateVetoes).toBe(2);
  expect(guard.releases.map((r) => r.week)).toEqual([4]);
  expect(seen).toEqual([
    { balance: 2, expires: 3 },
    { balance: 2, expires: 3 },
    { balance: 1, expires: 4 },
  ]);
  expect(log[3]).toMatchObject({ vetoed: 1, expired: 1, balance: 1 });
  expect(log[4]).toMatchObject({ released: 1, expired: 0, balance: 0 });
});

test("the last intake week caps expiry even for a recent credit", () => {
  const roster = reviewRoster(0, 8, "open");
  roster[6].base = roster[7].base = 2;
  roster[6].available = false;
  const weeks: number[] = [];
  const { staffing, log } = reviewTiming(roster, (s, _expanded, c) => {
    weeks.push(s.week);
    expect(c).toEqual({ balance: 1, expires: 7 });
    return false;
  });
  for (let week = 0; week < 8; week++) {
    const edges = [ab, cd, ef];
    if (week === 5) edges.pop();
    expect(staffing.adjust(queue(week, roster[week].base, edges))).toBe(
      week === 5 ? -1 : 0,
    );
  }
  expect(weeks).toEqual([7]);
  expect(log[6]).toMatchObject({ absentStandby: 1, balance: 1 });
  expect(log[7]).toMatchObject({ vetoed: 1, expired: 1, balance: 0 });
});
