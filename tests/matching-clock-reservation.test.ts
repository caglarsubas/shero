import { expect, test } from "vitest";
import type { Snapshot } from "../scripts/matching-research/dynamic";
import { individualGuard } from "../scripts/matching-research/guarantee";
import {
  recoveryObligations,
  type RecoveryClock,
} from "../scripts/matching-research/recovery-obligations";
import { reviewBudget } from "../scripts/matching-research/review-budget";
import {
  reviewReservation,
  type Reservation,
} from "../scripts/matching-research/review-reservation";
import { shiftExposure } from "../scripts/matching-research/shift-protection";

const edge = (a: number, b: number) => ({ a, b });
const ordinary = edge(0, 1),
  extra = edge(2, 3),
  pending = edge(4, 5);
function queue(
  week: number,
  ids: number[] = [],
  edges: Snapshot["edges"] = [],
): Snapshot {
  return {
    week,
    ids,
    edges,
    waits: ids.map((_, i) => 200 - i),
    deferred: [],
    capacity: 1,
    reference: edges.length ? [ordinary] : [],
  };
}
const member = 17;
const full = (week: number) =>
  queue(week, [6, 7, member, 3, 4, 5], [ordinary, extra, pending]);
const other = (week: number) =>
  queue(week, [6, 7, 4, 5, member, 3], [ordinary, extra, pending]);
const miss = (t: number) =>
  queue(t, [1, 2, member], [ordinary, edge(0, 2), edge(1, 2)]);
const facts = (oneWindow: boolean) => (id: number) => ({
  arrival: 1,
  oneWindow: oneWindow && id === member,
});
function start(clock: RecoveryClock, oneWindow = false) {
  const book = recoveryObligations(facts(oneWindow), clock);
  function skip(s: Snapshot) {
    book.begin(s.week, []);
    book.commit(s, s.reference);
    for (const { a, b } of s.reference)
      book.observe(s.week, s.ids[a], s.ids[b], "declined");
  }
  skip(queue(0));
  skip(miss(1));
  return { book, skip };
}

test("only eligible misses advance the opportunity clock, while calendar escalation continues through gaps", () => {
  const { book, skip } = start("eligible");
  skip(queue(2));
  skip(queue(3, [member]));
  book.begin(4, []);
  expect(book.active(member)).toMatchObject({
    opened: 1,
    due: 3,
    absent: 1,
    noEdge: 1,
    blocked: 0,
    escalated: true,
  });
  expect(book.deadline(member)).toBe(4); // final round inside day 28
  book.commit(queue(4), []);
  book.begin(5, []);
  expect(book.deadline(member)).toBe(6);
  expect(book.active(member)?.escalated).toBe(true);
  const snapshot = full(5);
  book.commit({ ...snapshot, capacity: 2, reference: [ordinary, extra] }, [
    ordinary,
    extra,
  ]);
  book.observe(5, 6, 7, "met");
  book.observe(5, member, 3, "cancelled");
  const rows = book.report().filter((r) => r.id === member);
  expect(rows).toMatchObject([
    { closed: 5, blocked: 0, escalated: true },
    { opened: 5, due: 7, reason: "cancelled", escalated: false, blocked: 0 },
  ]);
});
test("two incident edges count once even if a partner is taken, and previews do not change the ledger", () => {
  const { book, skip } = start("eligible");
  skip(miss(2));
  book.begin(3, []);
  const p = reviewReservation(book, "reserve");
  for (let i = 0; i < 3; i++) {
    expect(p.requests(full(3), 2)).toBe(true);
    expect(book.priority(full(3))).toEqual([2]);
  }
  expect(book.active(member)).toMatchObject({ blocked: 1, escalated: false });
  const copy = book.active(member);
  if (copy) copy.blocked = 0;
  expect(book.active(member)?.blocked).toBe(1);
  book.commit(queue(3), []);
  book.begin(4, [member]);
  expect(book.deadline(member)).toBe(Infinity);
  expect(book.active(member)).toBeUndefined();
  book.commit(queue(4), []);
  expect(book.report()[0]).toMatchObject({
    status: "withdrawn",
    escalated: true,
    closed: 4,
  });
});

test("a gap separates the two clocks, except for single-window early recovery and the day-28 safeguard", () => {
  for (const clock of ["calendar", "eligible"] as const) {
    for (const single of [true, false]) {
      const { book, skip } = start(clock, single);
      skip(queue(2));
      book.begin(3, []);
      const p = reviewReservation(book, "reserve");
      expect(p.requests(full(3), 2)).toBe(clock === "calendar" || single);
      expect(p.requests(full(3), 3)).toBe(false);
      expect(
        reviewReservation(book, "firstAvailable").requests(full(3), 2),
      ).toBe(true);
      book.commit(queue(3), []);
      book.begin(4, []);
      expect(p.requests(full(4), 2)).toBe(true);
      book.commit(queue(4), []);
      book.begin(5, []);
      expect(p.requests(full(5), 2)).toBe(false);
    }
  }
});

test("hold only one live credit, once, when a separate ready pair is isolated after ordinary service", () => {
  const { book } = start("eligible", true);
  book.begin(2, []);
  const p = reviewReservation(book, "reserve"),
    s = other(2);
  const credit = { balance: 1, expires: 4 };
  expect(p.hold(s, [ordinary], extra)).toBe(false);
  expect(p.hold(s, [ordinary], extra, { ...credit, balance: 2 })).toBe(false);
  expect(p.hold(s, [ordinary], extra, { ...credit, expires: 2 })).toBe(false);
  expect(p.hold(full(2), [ordinary], extra, credit)).toBe(false);
  expect(
    p.hold(
      { ...s, edges: [ordinary, extra, edge(0, 4)] },
      [ordinary],
      extra,
      credit,
    ),
  ).toBe(false);
  expect(
    p.hold(
      { ...s, edges: [...s.edges, edge(3, 5)] },
      [ordinary],
      extra,
      credit,
    ),
  ).toBe(false);
  expect(
    reviewReservation(book, "dispatch").hold(s, [ordinary], extra, credit),
  ).toBe(false);
  expect(p.holds).toHaveLength(0);
  expect(p.hold(s, [ordinary], extra, credit)).toBe(true);
  expect(p.holds).toEqual([{ id: member, opened: 1, week: 2, expires: 4 }]);
  expect(p.hold(s, [ordinary], extra, credit)).toBe(false);
});

function attempt(
  mode: Reservation,
  oneWindow: boolean,
  cost: number,
  s = full(2),
) {
  const { book } = start("eligible", oneWindow);
  const reservation = reviewReservation(book, mode);
  book.begin(2, []);
  const budget = reviewBudget("adaptiveBudget", 0.05);
  const controller = individualGuard(
    "individual",
    book,
    budget,
    (decide) => (snapshot, batch, pair, offered) => {
      const recipient = (i: number) => ({
        id: s.ids[i],
        ...facts(oneWindow)(s.ids[i]),
        offered: offered[i],
      });
      return decide({
        week: snapshot.week,
        recipients: [recipient(pair.a), recipient(pair.b)],
        risk: { lostMeeting: cost, lostOffer: 0.12, gainedMeeting: 0.04 },
        affected: shiftExposure(snapshot, batch, pair).affected.map(
          (i) => snapshot.ids[i],
        ),
      });
    },
    reservation,
  );
  const allowed = controller.gate(
    s,
    [ordinary],
    extra,
    s.ids.map(() => false),
    { balance: 1, expires: 4 },
  );
  return { allowed, controller, budget, book };
}
test("an isolated reservation can spend remaining risk only for the named recipient", () => {
  const r = attempt("reserve", true, 0.07);
  expect(r.allowed).toBe(true);
  expect(r.controller.redemptions).toEqual([
    { id: member, week: 2, exception: true },
  ]);
  expect(r.book.active(member)?.status).toBe("open");
  expect(r.budget.summary()).toMatchObject({
    first: 1,
    meeting: 0.07,
    offer: 0.12,
  });
  expect(attempt("reserve", false, 0.07).allowed).toBe(false);
  expect(attempt("firstAvailable", false, 0.07).allowed).toBe(true);
  const high = attempt("reserve", true, 0.09);
  expect(high.allowed).toBe(false);
  expect(high.budget.summary()).toMatchObject({
    cumulative: 1,
    meeting: 0,
    offer: 0,
  });
  const different = attempt("reserve", true, 0.07, other(2));
  expect(different.allowed).toBe(false);
  expect(different.controller.tally.reserved).toBe(1);
  expect(different.budget.summary().seen).toBe(0);
  const exposed = full(2);
  exposed.edges.push(edge(3, 4));
  expect(attempt("reserve", true, 0.07, exposed).allowed).toBe(false);
});

test("invalid policy inputs fail closed", () => {
  expect(() =>
    recoveryObligations(facts(true), "typo" as RecoveryClock),
  ).toThrow("INVALID_RECOVERY_CLOCK");
  const { book } = start("eligible");
  expect(() => reviewReservation(book, "typo" as Reservation)).toThrow(
    "INVALID_RESERVATION",
  );
  expect(() => book.active(member)).toThrow("INVALID_WEEK");
});

test("first dispatch changes the early request without withholding unrelated credits", () => {
  const active = attempt("firstDispatch", false, 0.07);
  expect(active.allowed).toBe(true);
  expect(active.controller.redemptions).toEqual([
    { week: 2, id: member, exception: true },
  ]);
  expect(attempt("firstDispatch", false, 0.09).allowed).toBe(false);
  const original = attempt("firstAvailable", false, 0.07, other(2));
  const dispatch = attempt("firstDispatch", false, 0.07, other(2));
  expect(original.controller.tally.reserved).toBe(1);
  expect(dispatch.controller.tally.reserved).toBe(0);
  expect(dispatch.budget.summary()).toMatchObject({ seen: 1, threshold: 1 });
  expect(dispatch.controller.redemptions).toEqual([]);
});
