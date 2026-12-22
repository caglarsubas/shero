import { expect, test } from "vitest";
import type {
  Proposal,
  Reply,
  Request,
} from "../scripts/matching-research/renewal";
import { auditDesk } from "../scripts/matching-research/shared-audit";
import {
  sharedDesk,
  type Pending,
  type Forecaster,
} from "../scripts/matching-research/shared-desk";
import type { SharedRule } from "../scripts/matching-research/shared-types";

type Job = {
  pool: number;
  week: number;
  id?: number;
  coordinate?: boolean;
  at?: number;
  partnerAt?: number;
  decline?: boolean;
  silentPartner?: boolean;
  lapse?: number;
};
const zero = () => ({ offer: 0, meeting: 0, access: 0 });

// A controlled sender with exact event times. The audit sees only the
// completed team schedule and each pool's independently recorded contacts.
function ledger(
  policy: SharedRule,
  jobs: Job[],
  score: Forecaster = zero,
  short = -1,
) {
  const contacts: Request[][] = [[], [], [], []];
  const rosters = contacts.map((_, pool) =>
    Array.from({ length: 11 }, () => ({
      base: pool === short ? 2 : 3,
      movable: false,
      standby: false,
      available: false,
    })),
  );
  const get = (week: number, pool: number) =>
    jobs.find((j) => j.week === week && j.pool === pool);
  const clocks = contacts.map((_, pool) => ({
    delay(week: number, id: number, sent = 0) {
      const job = get(week, pool);
      const first = id === (job?.id ?? 2 * week);
      return ((first ? job?.at : job?.partnerAt) ?? 20) - sent;
    },
    lapse(week: number) {
      return get(week, pool)?.lapse ?? Infinity;
    },
  }));
  const desk = sharedDesk(policy, "normal", clocks, score);
  function prepare(week: number, pool: number): Pending | undefined {
    const job = get(week, pool);
    if (!job) return;
    const id = job.id ?? 2 * week,
      partner = id + 1;
    const proposal: Proposal = {
      id,
      partner,
      week,
      opened: week - 1,
      windows: 1,
      kind: job.coordinate ? "coordinate" : "renew",
      ...(job.coordinate && { mover: partner }),
    };
    return {
      proposal,
      arrival: week - 1,
      due: week + 1,
      oneWindow: pool === 0,
      dispatch() {
        const first: Reply = {
          id,
          role: job.coordinate ? "keep" : "renew",
          ...(job.decline
            ? { answer: "decline" }
            : { answer: "confirm", window: 1 }),
        };
        if (!job.coordinate) return [first];
        const second: Reply = {
          id: partner,
          role: "move",
          ...(job.silentPartner
            ? { answer: "silent" }
            : { answer: "confirm", window: 1 }),
        };
        return [first, second];
      },
      finish(result) {
        if (!result) return;
        const confirmed = result.replies.every((r) => r.answer === "confirm");
        contacts[pool].push({
          ...proposal,
          ...result,
          confirmed,
          full: false,
          original: [],
        });
        if (confirmed && !result.withheld) return { a: id, b: partner };
      },
    };
  }
  for (let t = 0; t < 11; t++)
    desk.schedule(
      t,
      rosters.map((r) => r[t]),
      contacts.map((_, pool) => prepare(t, pool)),
    );
  return {
    contacts,
    rosters,
    weeks: desk.weeks,
    audit: () => auditDesk(policy, desk.weeks, rosters, contacts, score),
  };
}

const mixed = () =>
  ledger(
    "priority",
    [
      { pool: 0, week: 1, coordinate: true, partnerAt: 500 },
      { pool: 1, week: 1, coordinate: true, silentPartner: true },
      { pool: 2, week: 1, lapse: 2880 },
      { pool: 3, week: 1, at: 2879 },
    ],
    zero,
    0,
  );

test("a split, an unfinished handoff, a lapse after review and an unreviewed reply reconcile in one week", () => {
  const { weeks, audit } = mixed();
  const before = structuredClone(weeks);
  expect(audit()).toMatchObject({
    proposed: 4,
    sent: 4,
    prompts: 6,
    coordSent: 2,
    coordApproved: 1,
    oneWindowSent: 1,
    oneWindowApproved: 1,
    reviewed: 2,
    approved: 1,
    incomplete: 1,
    stale: 1,
    unreviewed: 1,
    crossShift: 1,
    partial: 1,
    handoffMinutes: 1,
    minutes: 27,
    setupMinutes: 16,
    reviewMinutes: 11,
    borrowed: 3,
    peakWeekly: 27,
    peakRolling: 27,
  });
  expect(weeks).toEqual(before);
});

test("a complete coordinated review needs no handoff even when splitting is enabled", () => {
  for (const policy of ["together", "split"] as const) {
    const { audit } = ledger(policy, [{ week: 1, pool: 0, coordinate: true }]);
    expect(audit()).toMatchObject({
      approved: 1,
      coordApproved: 1,
      minutes: 9,
      handoffMinutes: 0,
      partial: 0,
    });
  }
});

test("single-shift admission reserves the whole review and shared weekly capacity expires after four rounds", () => {
  const jobs = Array.from({ length: 5 }, (_, i) =>
    [0, 1, 2, 3].map((pool) => ({ week: i + 1, pool })),
  );
  expect(ledger("singleShift", jobs[0]).audit()).toMatchObject({
    approved: 3,
    workloadBlocked: 1,
    minutes: 21,
  });
  const { audit, weeks } = ledger("unrestricted", jobs.flat());
  expect(audit()).toMatchObject({
    proposed: 20,
    approved: 13,
    workloadBlocked: 7,
    minutes: 91,
    peakWeekly: 28,
    peakRolling: 63,
  });
  expect(weeks.slice(1, 6).map((w) => w.available)).toEqual([40, 36, 8, 1, 29]);
  weeks[3].available++;
  expect(audit).toThrow();
});

test("the local policy prohibits borrowing both weekly and rolling minutes from idle pools", () => {
  const jobs = Array.from({ length: 6 }, (_, i) => ({
    pool: 0,
    week: i + 1,
    coordinate: i === 0,
  }));
  const local = ledger("local", jobs, zero, 0);
  expect(local.audit()).toMatchObject({
    approved: 3,
    workloadBlocked: 3,
    minutes: 21,
    borrowed: 0,
  });
  expect(local.weeks.slice(1, 7).map((w) => w.tickets[0].status)).toEqual([
    "workload",
    "approved",
    "approved",
    "workload",
    "workload",
    "approved",
  ]);
  expect(ledger("priority", jobs, zero, 0).audit()).toMatchObject({
    approved: 6,
    workloadBlocked: 0,
    minutes: 44,
    borrowed: 2,
  });
  local.weeks[2].tickets[0].denials = 0;
  expect(local.audit).toThrow();
});

test("a final-shift verification must finish before the deadline", () => {
  const { audit, weeks } = ledger("together", [{ pool: 0, week: 1, at: 2000 }]);
  expect(audit().approved).toBe(1);
  const part = weeks[1].tickets[0].parts[0];
  Object.assign(part, { start: 2875, finish: 2879 });
  expect(audit().approved).toBe(1);
  Object.assign(part, { start: 2876, finish: 2880 });
  expect(audit).toThrow();
});

test("only approvals advance the local risk history, including repeat approvals exactly on the cap", () => {
  const score: Forecaster = (_, prior) => ({
    offer: prior ? 0.05 : 0.07,
    meeting: 0.04,
    access: prior ? 0.05 : 0.1,
  });
  const { audit, weeks } = ledger(
    "priority",
    [
      { week: 1, pool: 0, lapse: 900 },
      { week: 2, pool: 0 },
      { week: 3, pool: 0 },
      { week: 3, pool: 1 },
      { week: 4, pool: 0 },
    ],
    score,
  );
  expect(audit()).toMatchObject({
    proposed: 5,
    sent: 4,
    approved: 3,
    repeat: 1,
    stale: 1,
    riskBlocked: 1,
    maxOffer: 0.12,
    maxMeeting: 0.08,
    maxAccess: 0.15,
  });
  weeks[4].tickets[0].prior = 1;
  expect(audit).toThrow();
});

test("late declines are hidden at cutoff and prevent a repeat even after the contact gap", () => {
  const late = { week: 1, id: 2, pool: 0, decline: true, at: 11000 };
  const { audit, contacts } = ledger("priority", [
    late,
    { ...late, pool: 1, at: 2880 },
  ]);
  expect(audit()).toMatchObject({
    late: 2,
    lateDecline: 2,
    afterWeek: 1,
    incomplete: 2,
    approved: 0,
  });
  contacts[0][0].replies[0].answer = "decline";
  expect(audit).toThrow();
  expect(
    ledger("priority", [late, { week: 3, id: 2, pool: 0 }]).audit,
  ).toThrow();
  const differentPool = ledger("priority", [late, { week: 3, id: 2, pool: 1 }]);
  expect(differentPool.audit().approved).toBe(1);
});

test("a forged log cannot overlap work, preview a reply or ignore a visible decline or lapse", () => {
  const changes: ((x: ReturnType<typeof mixed>) => void)[] = [
    ({ weeks }) => {
      weeks[1].tickets[0].events[0].at = 451;
    },
    ({ weeks }) => {
      weeks[1].tickets[0].lapse = 450;
    },
    ({ weeks, contacts }) => {
      weeks[1].tickets[1].events[1] = { id: 3, answer: "decline", at: 452 };
      contacts[1][0].replies[1].answer = "decline";
    },
    ({ weeks }) => {
      Object.assign(weeks[1].tickets[1].parts[0], { start: 451, finish: 453 });
    },
    ({ weeks }) => {
      weeks[1].tickets[0].parts[1].ids = [2];
    },
    ({ weeks }) => {
      weeks[1].tickets[0].parts[1].finish--;
    },
    ({ weeks }) => {
      weeks[1].tickets[0].sent = 6;
    },
    ({ weeks }) => {
      weeks[1].minutes[1]--;
    },
    ({ weeks }) => {
      weeks[1].tickets[2].status = "approved";
    },
    ({ weeks }) => {
      weeks[1].tickets[0].reserve--;
    },
    ({ weeks }) => {
      weeks[1].tickets[0].risk.offer = 0.5;
    },
    ({ weeks }) => {
      weeks[1].tickets[0].pool = 4;
    },
    ({ weeks }) => {
      weeks[1].shiftCaps[0]++;
    },
    ({ weeks }) => {
      weeks[1].week = 2;
    },
    ({ weeks }) => {
      weeks.pop();
    },
    ({ contacts }) => {
      contacts[0][0].replies[0].window = 2;
    },
    ({ contacts }) => {
      contacts[0][0].replies[1].role = "keep";
    },
    ({ contacts }) => {
      contacts[1].push(contacts[1][0]);
    },
    ({ contacts }) => {
      contacts[2][0].withheld = undefined;
    },
    ({ rosters }) => {
      rosters[0][1].base = 3;
    },
  ];
  for (const change of changes) {
    const x = mixed();
    change(x);
    expect(x.audit, String(change)).toThrow();
  }
});
