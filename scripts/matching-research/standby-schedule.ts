import type { Method } from "./joint-allocation";
import { released } from "./arrival-reservations";
import { shifts, type DeskTicket } from "./shared-types";
import { individualNames, type DecisionState } from "./counterfactual-state";
import { sum } from "./simulate";

export type Coverage = { firstSweep: 1 | 2; minimum: boolean; joint?: Method };
export type Release = {
  shift: 1 | 2;
  reclaimed: number[];
  free: number;
  expired: number[];
  assigned: number | null;
};

// Preserve the last potential compatible partner of every unserved
// single-window bystander. Both proposed endpoints could leave the
// market. These links imply neither current readiness nor future dates.
export function lastOptions(s: DecisionState) {
  const only = individualNames.indexOf("onlyLink"),
    ordinary = individualNames.indexOf("onReference");
  return s.members
    .filter(
      (m) =>
        m.limited && !m.endpoint && !m.features[ordinary] && m.features[only],
    )
    .map((m) => m.id);
}

// Rebuild commitments from prior sends. Count setup and completed work
// permanently. Only a visible terminal event frees an unspent review.
// A previous sweep may have consumed that money, including on a new case.
export function release(
  tickets: readonly DeskTicket[],
  available: number,
  shift: 1 | 2,
  room: number,
  previous: readonly Release[],
  expired: (t: DeskTicket, at: number) => boolean,
) {
  const at = shifts[shift].start;
  const prior = new Set(previous.flatMap((p) => p.reclaimed));
  const sent = tickets.filter((t) => t.sent !== undefined);
  const reclaimed = sent
    .filter((t) => !prior.has(t.pool) && released(t, at) > 0)
    .map((t) => t.pool);
  const free = available - sum(sent.map((t) => t.reserve - released(t, at)));
  if (free < 0 || room < 0 || previous.some((p) => p.shift >= shift))
    throw new Error("INVALID_SWEEP");
  const log: Release = { shift, reclaimed, free, expired: [], assigned: null };
  const queue = tickets
    .filter(
      (t) =>
        t.sent === undefined &&
        t.status === "workload" &&
        t.week > t.due &&
        t.reserve <= free &&
        t.setup <= room,
    )
    .sort(
      (a, b) =>
        a.due - b.due ||
        Number(b.oneWindow) - Number(a.oneWindow) ||
        b.denials - a.denials,
    );
  for (const t of queue) {
    if (expired(t, at)) {
      log.expired.push(t.pool);
      continue;
    }
    log.assigned = t.pool;
    return { log, next: t };
  }
  return { log };
}
