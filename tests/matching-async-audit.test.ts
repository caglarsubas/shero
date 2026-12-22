import { expect, test } from "vitest";
import { asyncAudit } from "../scripts/matching-research/async-audit";
import {
  asyncService,
  type AsyncRule,
  type Cutoff,
  type Load,
} from "../scripts/matching-research/async-renewal";
import type { LossScore } from "../scripts/matching-research/async-risk";
import type {
  Proposal,
  Reply,
  Request,
} from "../scripts/matching-research/renewal";
import { reviewRoster } from "../scripts/matching-research/review-roster";

const yes = { answer: "confirm", at: 15 } as const;
const zero = () => ({ offer: 0, meeting: 0, access: 0 });
type Event = { answer: Reply["answer"]; at: number };
function fixture(
  policy: AsyncRule,
  score: (week: number) => LossScore = zero,
  load: Load = "normal",
  cutoff: Cutoff = 2880,
) {
  const roster = reviewRoster(0, 11, "open");
  const contacts: Request[] = [];
  const delays = new Map<number, number>();
  let expiry = Infinity;
  const service = asyncService(
    policy,
    roster,
    {
      delay: (_, id) => Number(delays.get(id)),
      lapse: () => expiry,
    },
    score,
    load,
    cutoff,
  );
  const audit = () =>
    asyncAudit(service, policy, roster, load, cutoff, contacts, score);
  function issue(
    week: number,
    events: Event[] = [yes],
    expires = Infinity,
    id = 2 * week,
  ) {
    const coordinate = events.length === 2;
    const proposal: Proposal = {
      id,
      partner: id + 1,
      week,
      opened: week - 1,
      windows: 1,
      ...(coordinate
        ? { kind: "coordinate", mover: id + 1 }
        : { kind: "renew" }),
    };
    expiry = expires;
    const response = service.deliver(proposal, () =>
      events.map(({ answer, at }, i): Reply => {
        delays.set(id + i, at - (coordinate ? 5 : 3));
        return {
          id: id + i,
          role: coordinate ? (i ? "move" : "keep") : "renew",
          answer,
          ...(answer === "confirm" && { window: 1 }),
        };
      }),
    );
    if (response)
      contacts.push({
        ...proposal,
        ...response,
        confirmed: response.replies.every((r) => r.answer === "confirm"),
        full: false,
        original: [],
      });
  }
  return { issue, audit, contacts, service, roster };
}

test("legacy requests do not record asynchronous events or query forecasts", () => {
  const { issue, contacts, roster } = fixture("delayOnly");
  issue(1);
  const counts = asyncAudit(
    undefined,
    undefined,
    roster,
    "normal",
    2880,
    contacts,
    () => {
      throw new Error("UNEXPECTED_FORECAST");
    },
  );
  expect(Object.values(counts).every((x) => x === 0)).toBe(true);
});

test("cutoff silence hides delayed replies while a late decline takes effect at arrival", () => {
  const { issue, audit, contacts, service } = fixture("delayOnly");
  issue(1, [{ ...yes, at: 480 }]);
  issue(2, [
    { ...yes, at: 2880 },
    { answer: "decline", at: 10081 },
  ]);
  issue(3, [
    { answer: "silent", at: 0 },
    { answer: "decline", at: 10 },
  ]);
  issue(4, [yes], 2880);
  issue(5, [{ ...yes, at: 2876 }]);
  expect(audit()).toMatchObject({
    proposed: 5,
    sent: 5,
    prompts: 7,
    timely: 4,
    timelyYes: 3,
    timelyDecline: 1,
    silent: 1,
    late: 2,
    lateYes: 1,
    lateDecline: 1,
    afterWeek: 1,
    reviewed: 2,
    approved: 1,
    stale: 1,
    closed: 1,
    incomplete: 2,
    minutes: 7 + 5 + 5 + 7 + 3,
    totalDelay:
      480 - 3 + (2880 - 5) + (10081 - 5) + (10 - 5) + (15 - 3) + (2876 - 3),
    totalWaitToReview: 1444 - 480 + 4,
  });
  expect(service.stopped(3, 5)).toBe(false);
  expect(service.stopped(4, 5)).toBe(true);
  contacts[1].replies[1].answer = "decline";
  expect(audit).toThrow();
  contacts[1].replies[1].answer = "silent";
  issue(6, [yes], Infinity, 5);
  expect(audit).toThrow();
});

test("reserved workload spans empty weeks and frees minutes exactly four weeks later", () => {
  const { issue, audit, roster, service } = fixture("reserved");
  roster[6].base = 2;
  issue(1, [yes, yes]);
  issue(2);
  issue(4);
  issue(5, [yes, yes]);
  issue(6, [yes, yes]);
  expect(audit()).toMatchObject({
    proposed: 5,
    workloadBlocked: 2,
    sent: 3,
    prompts: 5,
    approved: 3,
    minutes: 25,
    maxWeekly: 9,
    maxRolling: 16,
  });
  expect(service.tickets.map((t) => t.budget)).toEqual([10, 7, 0, 9, 7]);
  service.tickets[2].budget = 10;
  expect(audit).toThrow();
});

test("a busy reviewer can send without time to verify, and a shorter cutoff can preclude review", () => {
  const { issue, audit, contacts } = fixture("bestEffort", zero, "busy", 1440);
  issue(1, [yes, yes]);
  issue(2, [{ ...yes, at: 477 }]);
  expect(audit()).toMatchObject({
    sent: 2,
    reviewed: 0,
    minutes: 8,
    unreviewed: 1,
    closed: 1,
  });
  expect(contacts.map((c) => c.withheld)).toEqual(["unreviewed", "closed"]);
  delete contacts[0].withheld;
  expect(audit).toThrow();
});

test.each(["offer", "meeting", "access"] as const)(
  "the %s cap charges only approvals, clamps roundoff, and prevents another prompt",
  (head) => {
    const cap = { offer: 0.05, meeting: 0.04, access: 0.06 }[head];
    const { issue, audit, service, contacts } = fixture(
      "conservativeCap",
      () => ({
        ...zero(),
        [head]: cap / 2 + 2e-13,
      }),
    );
    issue(1, [yes], 20);
    issue(2);
    issue(5);
    issue(6);
    expect(audit()).toMatchObject({
      sent: 3,
      approved: 2,
      reviewed: 3,
      stale: 1,
      riskBlocked: 1,
      minutes: 21,
    });
    expect(service.report().spent).toEqual({ ...zero(), [head]: cap });
    expect(service.tickets[3].events).toEqual([]);
    contacts.push({ ...contacts[2], week: 6, id: 12, partner: 13 });
    expect(audit).toThrow();
  },
);

test("terminal-only blocks zero-score earlier weeks without claiming a contact", () => {
  const { issue, audit, service } = fixture("terminalOnly");
  issue(9);
  issue(10);
  expect(audit()).toMatchObject({
    proposed: 2,
    riskBlocked: 1,
    approved: 1,
    minutes: 7,
  });
  service.tickets[0].events.push({ id: 18, at: null, answer: "silent" });
  expect(audit).toThrow();
});

test("altered contact, reply, outcome, review, workload and risk records fail the join", () => {
  for (const corrupt of [
    ({ contacts }) => contacts.pop(),
    ({ contacts }) => contacts[0].partner++,
    ({ contacts }) => (contacts[0].replies[0].window = 2),
    ({ contacts }) => (contacts[0].confirmed = false),
    ({ service }) => service.tickets[0].events[0].id++,
    ({ service }) => (service.tickets[0].events[0].at = 2),
    ({ service }) => (service.tickets[0].reviewed = 20),
    ({ service }) => (service.tickets[0].expires = 2880),
    ({ service }) => service.tickets[0].minutes++,
    ({ service }) => (service.tickets[0].risk.access = 0.1),
    ({ service }) =>
      (service.report = () => ({ minutes: Array(11).fill(7), spent: zero() })),
  ] satisfies ((f: ReturnType<typeof fixture>) => void)[]) {
    const trial = fixture("balancedCap");
    trial.issue(1);
    expect(trial.audit().approved).toBe(1);
    corrupt(trial);
    expect(trial.audit).toThrow();
  }
});
