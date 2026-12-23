import { expect, test } from "vitest";
import { allocate } from "../scripts/matching-research/arrival-reservations";
import { timingFixture } from "../scripts/matching-research/async-timing";
import { sum } from "../scripts/matching-research/simulate";
import { schedule } from "./matching-reservation-fixture";
const old = [{ opened: 0 }, { opened: 1 }];
const protectedPartner = { opened: 2, partnerArrival: 2 };
test("an affordable whole case is held for a timely later entrant on either side", () => {
  const trial = schedule("fixed", [...old, protectedPartner]);
  expect(trial.log).toMatchObject({
    held: 9,
    owner: 2,
    opening: null,
    closing: null,
  });
  expect(trial.ticket(2).sent).toBe(3);
  expect(trial.ticket(1).status).toBe("workload");
  expect(trial.audit()).toMatchObject({ minutes: 14, approved: 2 });
  const competing = schedule("fixed", [
    { opened: 1, partnerArrival: 4 },
    { opened: 3, arrival: 2 },
  ]);
  expect(competing.log.owner).toBe(1);
  expect(competing.audit().sent).toBe(2);
  expect(
    schedule("fixed", [{ opened: 2, partnerArrival: 1 }]).log.owner,
  ).toBeNull();
});
test("a fixed reservation stays idle, an opening release and a final release use distinct clocks", () => {
  const fixed = schedule("fixed", old),
    early = schedule("dynamic", old),
    late = schedule("final", old);
  expect(fixed.audit().minutes).toBe(7);
  expect(early.audit().minutes).toBe(14);
  expect(late.audit().minutes).toBe(14);
  expect(early.log).toMatchObject({
    opening: 1,
    releasedEarly: 3,
    closing: null,
  });
  expect(late.log).toMatchObject({
    closing: 1,
    releasedLate: 3,
    opening: null,
  });
  expect(early.ticket(1).sent).toBe(6);
  expect(late.ticket(1).sent).toBe(2823);
  expect(late.ticket(1).parts[0]).toMatchObject({
    start: 2833,
    finish: 2837,
    shift: 2,
  });
});
test("only already overdue cases can use the hold and limited schedules break deadline ties", () => {
  for (const mode of ["dynamic", "final"] as const) {
    const x = schedule(mode, [old[0], { opened: 3 }]);
    expect(x.ticket(1).status).toBe("workload");
    expect(x.audit().sent).toBe(1);
    const y = schedule(mode, [...old, { opened: 1, limited: true }]);
    expect(y.ticket(2).status).toBe("approved");
    expect(y.ticket(1).status).toBe("workload");
    expect(y.audit().approved).toBe(2);
  }
});
test("a decline at the sweep frees four minutes, pending and future replies cannot do so", () => {
  for (const [at, allowed] of [
    [2819, true],
    [2820, true],
    [2821, false],
    [2880, false],
  ] as const) {
    const x = schedule("dynamic", [
      ...old,
      { ...protectedPartner, at, deny: true },
    ]);
    expect(x.log.reclaimed).toBe(allowed ? 4 : 0);
    expect(x.ticket(1).sent).toBe(allowed ? 2823 : undefined);
    expect(x.audit().minutes).toBe(allowed ? 17 : 10);
  }
  const pending = schedule("dynamic", [
    ...old,
    { ...protectedPartner, silent: true },
  ]);
  expect(pending.log.reclaimed).toBe(0);
  expect(pending.audit().sent).toBe(2);
});
test("a lapsed window can release unspent time but never a completed review or setup", () => {
  const paid = schedule("dynamic", [
    ...old,
    { ...protectedPartner, lapse: 100 },
  ]);
  expect(paid.log.reclaimed).toBe(0);
  expect(paid.audit()).toMatchObject({ stale: 1, minutes: 14 });
  const expired = schedule("dynamic", [
    ...old,
    { ...protectedPartner, lapse: 100, at: 1500 },
  ]);
  expect(expired.log.reclaimed).toBe(4);
  expect(expired.audit().minutes).toBe(17);
  const skip = schedule("final", [
    old[0],
    { opened: 1, lapse: 2820 },
    { opened: 2 },
  ]);
  expect(skip.log.expired).toEqual([1]);
  expect(skip.contacts[1]).toHaveLength(0);
  expect(skip.log.closing).toBe(2);
  expect(skip.audit().sent).toBe(2);
});
test("a late dispatch buys no extra reply time and cannot overlap setup or the cutoff", () => {
  for (const [at, status] of [
    [2875, "approved"],
    [2876, "unreviewed"],
    [2880, "incomplete"],
  ] as const) {
    const x = schedule("final", [old[0], { opened: 1, at }]);
    expect(x.ticket(1).status).toBe(status);
    expect(x.audit().minutes).toBe(status === "approved" ? 14 : 10);
    expect(sum(x.week.minutes)).toBeLessThanOrEqual(20);
  }
});
test("independent reconstruction rejects altered funding, arrival, expiry and dispatch logs", () => {
  for (const change of [
    (t: ReturnType<typeof schedule>) => t.log.releasedLate++,
    (t: ReturnType<typeof schedule>) => t.log.held--,
    (t: ReturnType<typeof schedule>) => t.ticket(1).due--,
    (t: ReturnType<typeof schedule>) => t.log.expired.push(1),
    (t: ReturnType<typeof schedule>) => {
      t.ticket(1).sent = 2822;
    },
    (t: ReturnType<typeof schedule>) => {
      t.ticket(0).partnerArrival = 3;
    },
    (t: ReturnType<typeof schedule>) => {
      t.week.minutes[2]--;
    },
  ]) {
    const x = schedule("final", old);
    expect(x.audit().approved).toBe(2);
    change(x);
    expect(x.audit).toThrow();
  }
});
test("the last shift uses Wednesday response hours with the original two-week history boundary", () => {
  let censored = 0,
    fast = 0;
  for (let i = 0; i < 300; i++) {
    const timing = timingFixture(i, "slow");
    const sent = 2825,
      at = timing.delay(5, 1, sent) + sent;
    expect(at).toBeGreaterThan(sent);
    expect(at).toBeLessThanOrEqual(20160);
    if (at === 20160) censored++;
    else expect((at + 540) % 1440).toBeGreaterThanOrEqual(480);
    if (at < 2880) fast++;
  }
  expect(censored).toBeGreaterThan(0);
  expect(fast).toBeGreaterThan(0);
  for (const sent of [480, 2819, 2880])
    expect(() => timingFixture(4, "slow").delay(1, 1, sent)).toThrow();
});
test("the hold never borrows beyond a spendable balance", () => {
  const t = schedule("fixed", [protectedPartner]).ticket(0);
  for (const n of [0, 6, 7, 8, 9, 10, 40]) {
    const plan = allocate([t], n, 10, "fixed");
    expect(plan.log.held).toBe(n < 7 ? 0 : Math.min(n, 9));
    expect(plan.admitted.has(0)).toBe(n >= 7);
  }
  expect(() =>
    allocate([{ ...t, partnerArrival: 6 }], 7, 11, "dynamic"),
  ).toThrow();
  expect(() => allocate([t], -1, 11, "dynamic")).toThrow();
});
