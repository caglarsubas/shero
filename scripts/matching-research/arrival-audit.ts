import assert from "node:assert/strict";
import { verifyJoint } from "./joint-audit";
import { recoveryRounds } from "./recovery-obligations";
import { costs } from "./async-renewal";
import type { Coverage } from "./standby-schedule";
import { verifyMinimum, verifyReleases } from "./standby-audit";
import type { Mode } from "./arrival-reservations";
import {
  shifts,
  teamSize,
  type DeskTicket,
  type TeamWeek,
} from "./shared-types";

export type ScheduleEvidence = {
  mode: Mode;
  weeks: number;
  arrival?: (pool: number, id: number) => number;
  expired?: (t: DeskTicket, at?: number) => boolean;
  recovery?: Coverage;
  limited?: (pool: number, id: number) => boolean;
};

// Reconstruct the two admissions from the original rotating queue, independent
// of the scheduler's decisions and of any replies arriving after the sweep.
export function auditReservation(w: TeamWeek, proof: ScheduleEvidence) {
  const { week, available, reservation: log, shiftCaps } = w;
  assert(log && log.mode === proof.mode);
  const final = shifts[2].start;
  const turn = (t: DeskTicket) =>
    (t.pool + teamSize - (week % teamSize)) % teamSize;
  const older = (a: DeskTicket, b: DeskTicket) =>
    a.due - b.due || +b.oneWindow - +a.oneWindow;
  const queue = w.tickets
    .slice()
    .sort(
      (a, b) =>
        b.denials - a.denials ||
        +(b.arrival + 3 === week) - +(a.arrival + 3 === week) ||
        older(a, b) ||
        turn(a) - turn(b),
    );
  const size = costs.case + costs.perPrompt + costs.verify;
  let hold = available < size ? 0 : Math.min(size + costs.perPrompt, available);
  const ages = (t: DeskTicket) => {
    assert(
      t.partnerArrival !== undefined &&
        Number.isInteger(t.partnerArrival) &&
        t.partnerArrival >= 0 &&
        t.partnerArrival <= week,
    );
    assert.equal(t.due, t.opened + recoveryRounds);
    if (proof.arrival) {
      assert.equal(proof.arrival(t.pool, t.id), t.arrival);
      assert.equal(proof.arrival(t.pool, t.partner), t.partnerArrival);
    }
    return [t.arrival, t.partnerArrival]
      .filter((a) => a > 0)
      .map((a) => week - a);
  };
  const byAge = (a: DeskTicket, b: DeskTicket) =>
    older(a, b) || b.denials - a.denials;
  if (proof.recovery?.joint) return verifyJoint(w, proof, queue, byAge);
  assert.equal(w.joint, undefined);
  const priority = (a: DeskTicket, b: DeskTicket) =>
    +ages(b).includes(3) - +ages(a).includes(3) || byAge(a, b);
  const recent = queue
    .filter(
      (t) =>
        ages(t).some((a) => a <= 3) &&
        t.reserve <= hold &&
        t.setup <= shiftCaps[0],
    )
    .sort(priority);
  const { r: owner, t: guarantee } = proof.recovery?.minimum
    ? verifyMinimum(queue, w, proof, priority, recent)
    : { r: recent[0], t: undefined };
  if (!proof.recovery?.minimum) assert.equal(log.guaranteed, undefined);
  if (guarantee)
    hold =
      guarantee.reserve + (owner && owner !== guarantee ? owner.reserve : 0);
  assert.equal(log.held, hold);
  assert.equal(log.owner, owner?.pool ?? null);
  const dispatch = new Map<number, number>();
  let monday = 0,
    outside = available - hold;
  function opening(t: DeskTicket) {
    monday += t.setup;
    assert(monday <= shiftCaps[0]);
    dispatch.set(t.pool, monday);
  }
  if (owner) opening(owner);
  if (guarantee && owner !== guarantee) opening(guarantee);
  for (const t of queue) {
    if (
      !dispatch.has(t.pool) &&
      t.reserve <= outside &&
      monday + t.setup <= shiftCaps[0]
    ) {
      outside -= t.reserve;
      opening(t);
    }
  }
  let unused = guarantee ? 0 : hold - (owner?.reserve ?? 0);
  const overdue = () =>
    queue.filter((t) => t.due < week && !dispatch.has(t.pool)).sort(byAge);
  const early =
    proof.mode === "dynamic" && unused > 0
      ? overdue().find(
          (t) =>
            t.reserve <= outside + unused && monday + t.setup <= shiftCaps[0],
        )
      : undefined;
  assert.equal(log.opening, early?.pool ?? null);
  assert.equal(log.releasedEarly, early ? early.reserve - outside : 0);
  if (early) {
    opening(early);
    unused -= log.releasedEarly;
    outside = 0;
  }
  if (proof.recovery)
    return verifyReleases(w, proof, dispatch, overdue, monday);
  const terminal =
    owner &&
    (Number(owner.lapse) <= final ||
      owner.events.some(
        (e) => e.at !== null && e.at <= final && e.answer === "decline",
      ));
  const reclaimed =
    proof.mode !== "fixed" &&
    terminal &&
    !owner.parts.some((p) => p.start < final)
      ? costs.verify
      : 0;
  if (reclaimed) assert(owner && !owner.parts.length);
  assert.equal(log.reclaimed, reclaimed);
  unused += reclaimed;
  const expired: number[] = [];
  const late =
    proof.mode !== "fixed" && unused
      ? overdue().find((t) => {
          if (t.reserve <= outside || t.reserve > outside + unused)
            return false;
          if (proof.expired?.(t)) {
            expired.push(t.pool);
            return false;
          }
          return true;
        })
      : undefined;
  assert.deepEqual(log.expired, expired);
  assert.equal(log.closing, late?.pool ?? null);
  assert.equal(log.releasedLate, late ? late.reserve - outside : 0);
  assert(
    log.releasedEarly >= 0 &&
      log.releasedLate >= 0 &&
      log.releasedLate <= unused,
  );
  if (late) dispatch.set(late.pool, final + late.setup);
  return { dispatch, monday, tuesday: 0, closing: late?.setup ?? 0, reclaimed };
}
