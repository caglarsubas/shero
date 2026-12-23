import assert from "node:assert/strict";
import type { ScheduleEvidence } from "./arrival-audit";
import type { DeskTicket, TeamWeek } from "./shared-types";
import { shifts } from "./shared-types";
import { costs } from "./async-renewal";
import { sum } from "./simulate";

// Enumerate all ways to satisfy both floors, including a shared case.
// Check the winners against the recorded roster, not the scheduler's flags.
export function verifyMinimum(
  queue: DeskTicket[],
  w: TeamWeek,
  proof: ScheduleEvidence,
  priority: (a: DeskTicket, b: DeskTicket) => number,
  recent: DeskTicket[],
) {
  const cases = queue
    .filter((t) => {
      assert(proof.limited && typeof t.partnerLimited === "boolean");
      assert.equal(proof.limited(t.pool, t.id), t.oneWindow);
      assert.equal(proof.limited(t.pool, t.partner), t.partnerLimited);
      return (
        (t.oneWindow || t.partnerLimited) &&
        t.reserve <= w.available &&
        t.setup <= w.shiftCaps[0]
      );
    })
    .sort(priority);
  const options = recent.flatMap((r) =>
    cases
      .filter(
        (t) =>
          t === r ||
          (r.reserve + t.reserve <= w.available &&
            r.setup + t.setup <= w.shiftCaps[0]),
      )
      .map((t) => ({ r, t })),
  );
  const r = cases.length ? options.at(0)?.r : recent.at(0);
  const t = cases.length
    ? ((options.find((v) => v.r === r && v.t === r) ?? options.at(0))?.t ??
      cases[0])
    : undefined;
  assert.equal(w.reservation?.guaranteed, t?.pool ?? null);
  return { r, t };
}

export function verifyReleases(
  w: TeamWeek,
  proof: ScheduleEvidence,
  dispatch: Map<number, number>,
  overdue: () => DeskTicket[],
  monday: number,
) {
  const { releases, reservation } = w;
  const { recovery, expired } = proof;
  assert(releases && recovery && reservation && expired);
  assert.equal(reservation.closing, null);
  assert.equal(
    reservation.reclaimed +
      reservation.releasedLate +
      reservation.expired.length,
    0,
  );
  assert.deepEqual(
    releases.map((r) => r.shift),
    recovery.firstSweep === 1 ? [1, 2] : [2],
  );
  const charged = new Set<number>();
  const setups = [monday, 0, 0];
  let free =
    w.available -
    sum(w.tickets.filter((t) => dispatch.has(t.pool)).map((t) => t.reserve));
  for (const row of releases) {
    const { shift } = row;
    const at = shifts[shift].start;
    const refunds = w.tickets.filter((t) => {
      if (
        !dispatch.has(t.pool) ||
        charged.has(t.pool) ||
        t.parts.some((p) => p.start < at)
      )
        return false;
      return (
        Number(t.lapse) <= at ||
        t.events.some(
          (e) => e.answer === "decline" && e.at !== null && e.at <= at,
        )
      );
    });
    for (const t of refunds) {
      assert.equal(t.parts.length, 0);
      charged.add(t.pool);
      free += costs.verify;
    }
    assert.deepEqual(
      row.reclaimed,
      refunds.map((t) => t.pool),
    );
    assert.equal(row.free, free);
    const room =
      sum(w.shiftCaps.slice(0, shift + 1)) - sum(w.minutes.slice(0, shift));
    const skipped: number[] = [];
    let next: DeskTicket | undefined;
    for (const t of overdue()) {
      if (t.reserve > free || t.setup > room) continue;
      if (expired(t, at)) skipped.push(t.pool);
      else {
        next = t;
        break;
      }
    }
    assert.deepEqual(row.expired, skipped);
    assert.equal(row.assigned, next?.pool ?? null);
    if (next) {
      free -= next.reserve;
      setups[shift] = next.setup;
      dispatch.set(next.pool, at + next.setup);
    }
  }
  assert(free >= 0);
  return {
    dispatch,
    monday,
    tuesday: setups[1],
    closing: setups[2],
    reclaimed: charged.size * costs.verify,
  };
}
