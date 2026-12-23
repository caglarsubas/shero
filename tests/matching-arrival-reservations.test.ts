import assert from "node:assert/strict";
import { expect, test } from "vitest";
import {
  allocate,
  sweep,
  type Mode,
} from "../scripts/matching-research/arrival-reservations";
import { auditDesk } from "../scripts/matching-research/shared-audit";
import {
  sharedDesk,
  type Pending,
} from "../scripts/matching-research/shared-desk";
import { timingFixture } from "../scripts/matching-research/async-timing";
import type { Request, Proposal } from "../scripts/matching-research/renewal";
import { sum } from "../scripts/matching-research/simulate";

type Job = {
  arrival?: number;
  partnerArrival?: number;
  opened: number;
  at?: number;
  deny?: boolean;
  silent?: boolean;
  lapse?: number;
  limited?: boolean;
};
const zero = () => ({ access: 0, meeting: 0, offer: 0 });
// Six rounds, all four pools on short staffing. Week 5 offers 20 minutes.
// Two full renewals fit. A third needs an observed release.
function schedule(mode: Mode, jobs: Job[]) {
  const contacts: Request[][] = [[], [], [], []];
  const rosters = contacts.map(() =>
    Array.from({ length: 6 }, () => ({
      base: 2,
      movable: false,
      standby: false,
      available: false,
    })),
  );
  const clocks = contacts.map((_, i) => ({
    delay(_w: number, _id: number, sent = 0) {
      return (jobs[i].at ?? sent + 10) - sent;
    },
    lapse() {
      return jobs[i]?.lapse ?? Infinity;
    },
  }));
  const stream = {
    adaptive: true,
    weeks: 6,
    sizes: [8, 8, 8, 8],
    reservation: {
      mode,
      weeks: 6,
      arrival: (i: number, id: number) =>
        (id ? jobs[i].partnerArrival : jobs[i].arrival) ?? 0,
      expired: (t: { pool: number }) => clocks[t.pool].lapse() <= sweep,
    },
  };
  const desk = sharedDesk("together", "busy", clocks, zero, stream);
  function pending(pool: number): Pending | undefined {
    const job = jobs[pool];
    if (!job) return;
    const proposal: Proposal = {
      id: 0,
      partner: 1,
      week: 5,
      opened: job.opened,
      kind: "renew",
      windows: 1,
    };
    return {
      proposal,
      arrival: job.arrival ?? 0,
      partnerArrival: job.partnerArrival ?? 0,
      oneWindow: !!job.limited,
      due: job.opened + 2,
      dispatch() {
        return [
          {
            id: 0,
            role: "renew",
            ...(job.deny
              ? { answer: "decline" }
              : job.silent
                ? { answer: "silent" }
                : { answer: "confirm", window: 1 }),
          },
        ];
      },
      finish(result) {
        if (!result) return;
        const confirmed = result.replies[0].answer === "confirm";
        contacts[pool].push({
          ...proposal,
          ...result,
          confirmed,
          original: [],
          full: false,
        });
        if (confirmed && !result.withheld) return { a: 0, b: 1 };
      },
    };
  }
  for (let t = 0; t < 6; t++)
    desk.schedule(
      t,
      rosters.map((r) => r[t]),
      contacts.map((_, i) => (t === 5 ? pending(i) : undefined)),
    );
  const audit = () =>
    auditDesk("together", desk.weeks, rosters, contacts, zero, stream);
  const week = desk.weeks[5];
  assert(week.reservation);
  return {
    week,
    log: week.reservation,
    audit,
    contacts,
    ticket: (pool: number) => {
      const t = week.tickets.find((t) => t.pool === pool);
      assert(t);
      return t;
    },
  };
}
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
