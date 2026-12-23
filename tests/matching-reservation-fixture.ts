import assert from "node:assert/strict";
import type { Coverage } from "../scripts/matching-research/standby-schedule";
import {
  sweep,
  type Mode,
} from "../scripts/matching-research/arrival-reservations";
import { auditDesk } from "../scripts/matching-research/shared-audit";
import {
  sharedDesk,
  type Pending,
} from "../scripts/matching-research/shared-desk";

import type { Request, Proposal } from "../scripts/matching-research/renewal";

type Job = {
  arrival?: number;
  partnerArrival?: number;
  opened: number;
  at?: number;
  deny?: boolean;
  silent?: boolean;
  lapse?: number;
  limited?: boolean;
  partnerLimited?: boolean;
};
const zero = () => ({ access: 0, meeting: 0, offer: 0 });
// Six rounds, all four pools on short staffing. Week 5 offers 20 minutes.
// Two full renewals fit. A third needs an observed release.
export function schedule(mode: Mode, jobs: Job[], recovery?: Coverage) {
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
      recovery,
      limited: (pool: number, id: number) =>
        !!(id ? jobs[pool].partnerLimited : jobs[pool].limited),
      weeks: 6,
      arrival: (i: number, id: number) =>
        (id ? jobs[i].partnerArrival : jobs[i].arrival) ?? 0,
      expired: (t: { pool: number }, at: number = sweep) =>
        clocks[t.pool].lapse() <= at,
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
      partnerLimited: !!job.partnerLimited,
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
