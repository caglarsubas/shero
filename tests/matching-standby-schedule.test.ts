import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { schedule } from "./matching-reservation-fixture";
import { allocate } from "../scripts/matching-research/arrival-reservations";
import { timingFixture } from "../scripts/matching-research/async-timing";
import { draws } from "../scripts/matching-research/simulate";

const plan = { firstSweep: 1, minimum: true } as const;
const recent = { opened: 2, partnerArrival: 2, partnerLimited: true };
const overdue = { opened: 0 };
const jobs = [overdue, { opened: 1 }, recent];

test("a team can cover both minimums with one case and must cover both when separately feasible", () => {
  const shared = schedule("dynamic", jobs, plan);
  expect(shared.log).toMatchObject({ owner: 2, guaranteed: 2, held: 7 });
  expect(shared.audit().approved).toBe(2);
  const x = shared.ticket(2);
  const other = { ...shared.ticket(0), partnerLimited: true };
  const later = { ...x, partnerLimited: false };
  for (const cost of [0, 6, 7, 9, 13, 14, 15, 16, 20]) {
    const separate = allocate([later, other], cost, 11, "dynamic", true);
    expect(separate.admitted.has(0)).toBe(cost >= 7);
    expect(separate.admitted.has(2)).toBe(cost >= 14);
    const both = allocate(
      [later, { ...x, pool: 1, partnerArrival: 4 }, other],
      cost,
      11,
      "dynamic",
      true,
    );
    if (cost >= 7) expect(both.log.owner).not.toBeNull();
    if (cost >= 7 && cost < 14)
      expect(both.log).toMatchObject({ owner: 1, guaranteed: 1 });
  }
  expect(() =>
    allocate([{ ...x, partnerLimited: undefined }], 20, 11, "dynamic", true),
  ).toThrow();
});
test("exhaustive small queues preserve both access commitments whenever a feasible plan exists", () => {
  const base = schedule("dynamic", jobs, plan).ticket(2);
  const rand = draws("minimum-test", 22);
  for (let i = 0; i < 1000; i++) {
    const balance = rand(41),
      room = rand(15);
    const queue = Array.from({ length: 4 }, (_, pool) => {
      const setup = rand(2) ? 5 : 3;
      return {
        ...base,
        pool,
        setup,
        reserve: setup + 4,
        partnerLimited: !!rand(2),
        oneWindow: !!rand(2),
        partnerArrival: rand(6),
      };
    });
    const { admitted } = allocate(queue, balance, room, "dynamic", true);
    const possible = Array.from({ length: 16 }, (_, mask) =>
      queue.filter((t) => mask & (1 << t.pool)),
    ).filter(
      (rows) =>
        rows.reduce((s, t) => s + t.setup, 0) <= room &&
        rows.reduce((s, t) => s + t.reserve, 0) <= balance,
    );
    const chosen = queue.filter((t) => admitted.has(t.pool));
    assert(
      possible.some(
        (rows) =>
          rows.length === chosen.length &&
          rows.every((t) => chosen.includes(t)),
      ),
    );
    const value = (rows: typeof queue) =>
      2 * Number(rows.some((t) => t.oneWindow || t.partnerLimited)) +
      Number(rows.some((t) => t.partnerArrival >= 2));
    assert.equal(value(chosen), Math.max(...possible.map(value)));
  }
});
test("the Tuesday clock uses actual response hours with no new deadline", () => {
  let late = 0,
    early = 0;
  for (let i = 0; i < 500; i++) {
    const timing = timingFixture(i, "standard"),
      sent = 1445;
    const weekdays = draws("shero-async-timing-v1/member/1", i)(100) < 40;
    const at = timing.delay(5, 1, sent) + sent;
    assert(at > sent && at <= 20160);
    if (at < 2880) early++;
    else late++;
    if (at - sent === 18000) continue;
    const local = at + 540;
    assert(local % 1440 >= 480 && local % 1440 < (weekdays ? 1080 : 1320));
    if (weekdays) assert(Math.floor(local / 1440) % 7 < 5);
    const monday = timing.delay(5, 1, 5) + 5;
    if (monday < 480) assert.equal(at, monday + 1440);
  }
  expect(early).toBeGreaterThan(0);
  expect(late).toBeGreaterThan(0);
  for (const sent of [1439, 1920])
    expect(() => timingFixture(0, "standard").delay(5, 1, sent)).toThrow();
});
test("only visible declines release verification and the last shift can still recover a later decline", () => {
  for (const [at, sent] of [
    [1439, 1443],
    [1440, 1443],
    [1441, 2823],
    [2821, undefined],
  ] as const) {
    const t = schedule(
      "dynamic",
      [overdue, { opened: 1 }, { ...recent, at, deny: true }],
      plan,
    );
    expect(t.ticket(1).sent).toBe(sent);
    expect(t.audit().minutes).toBe(sent ? 17 : 10);
  }
  const pending = schedule(
    "dynamic",
    [overdue, { opened: 1 }, { ...recent, silent: true }],
    plan,
  );
  expect(pending.audit().sent).toBe(2);
  const control = schedule(
    "dynamic",
    [overdue, { opened: 1 }, { ...recent, at: 100, deny: true }],
    { firstSweep: 2, minimum: true },
  );
  expect(control.ticket(1).sent).toBe(2823);
  expect(control.audit().minutes).toBe(17);
});
test("no refunds for completed work, no expired or due-this-week standby, no overlapping setup", () => {
  const paid = schedule(
    "dynamic",
    [overdue, { opened: 1 }, { ...recent, lapse: 500 }],
    plan,
  );
  expect(paid.audit()).toMatchObject({ sent: 2, stale: 1 });
  const x = schedule(
    "dynamic",
    [
      { opened: 0, at: 1440 },
      { opened: 1, lapse: 1440 },
      { ...recent, lapse: 1400, at: 1500 },
      { opened: 2 },
    ],
    plan,
  );
  expect(x.week.releases?.[0]).toMatchObject({
    assigned: 3,
    expired: [1],
    reclaimed: [2],
  });
  expect(x.ticket(0).parts[0].start).toBe(1443);
  expect(x.audit().minutes).toBe(17);
  const due = schedule(
    "dynamic",
    [overdue, { opened: 3 }, { ...recent, deny: true }],
    plan,
  );
  expect(due.ticket(1).sent).toBeUndefined();
  expect(due.audit().sent).toBe(2);
});
test("a Wednesday fallback can reuse a failed Tuesday review exactly once", () => {
  const x = schedule(
    "dynamic",
    [
      { ...overdue, deny: true },
      { opened: 1, deny: true },
      recent,
      { opened: 2 },
    ],
    plan,
  );
  expect(x.week.releases).toEqual([
    { shift: 1, free: 10, assigned: 1, expired: [], reclaimed: [0] },
    { shift: 2, free: 7, assigned: 3, expired: [], reclaimed: [1] },
  ]);
  expect(x.audit()).toMatchObject({ sent: 4, minutes: 20, approved: 2 });
});
test("the audit rejects a shifted dispatch, duplicated refund, wrong endpoint or missing access hold", () => {
  for (const k of [0, 1, 2, 3, 4]) {
    const x = schedule(
      "dynamic",
      [overdue, { opened: 1 }, { ...recent, deny: true }],
      plan,
    );
    assert(x.week.releases);
    expect(x.audit().minutes).toBe(17);
    if (k === 0) x.ticket(1).sent = 1442;
    if (k === 1) x.week.releases[1].reclaimed.push(2);
    if (k === 2) x.ticket(2).partnerLimited = false;
    if (k === 3) x.log.guaranteed = null;
    if (k === 4) x.week.releases[0].free++;
    expect(x.audit).toThrow();
  }
});
