import { expect, test } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import type { Snapshot } from "../scripts/matching-research/dynamic";
import {
  individualGuard,
  type Rule,
} from "../scripts/matching-research/guarantee";
import { recoveryObligations } from "../scripts/matching-research/recovery-obligations";
import { reviewBudget } from "../scripts/matching-research/review-budget";
import { shiftExposure } from "../scripts/matching-research/shift-protection";

const edge = (a: number, b: number) => ({ a, b });
const ordinary = edge(0, 1),
  extra = edge(2, 3);
const ids = [2, 8, 12, 9, 6, 7, 4, 5];
function queue(
  week: number,
  people: number[],
  edges: Pair[],
  capacity = 1,
): Snapshot {
  return {
    week,
    ids: people,
    capacity,
    edges,
    deferred: [],
    waits: people.map((_, i) => 400 - i),
    reference: waitReference(people.length, edges, capacity).batch,
  };
}
const low = { lostMeeting: 0.01, lostOffer: 0.02, gainedMeeting: 0.1 };
const high = { ...low, lostMeeting: 0.07, lostOffer: 0.12 };

// Open real obligations from eligible misses. Only the three forecasts are
// synthetic inputs to the gate. Stable IDs move between local positions.
function setup(
  rule: Rule,
  claims: number[],
  { week = 3, opened = 1, arrival = 1, constrained = -1, risk = low } = {},
) {
  const facts = (id: number) => ({ arrival, oneWindow: id === constrained });
  const book = recoveryObligations(facts);
  for (let t = 0; t < week; t++) {
    book.begin(t, []);
    if (t !== opened) {
      book.commit(queue(t, [], []), []);
      continue;
    }
    const s = queue(
      t,
      [30, 31, ...claims],
      [ordinary, ...claims.map((_, i) => edge(0, i + 2))],
    );
    book.commit(s, s.reference);
    book.observe(t, 30, 31, "met");
  }
  book.begin(week, []);
  const budget = reviewBudget("adaptiveBudget", 0.05);
  let scores = 0;
  const guard = individualGuard(
    rule,
    book,
    budget,
    (decide) => (s, batch, pair, offered) => {
      scores++;
      const recipient = (i: number) => ({
        id: s.ids[i],
        ...facts(s.ids[i]),
        offered: offered[i],
      });
      return decide({
        week: s.week,
        risk,
        recipients: [recipient(pair.a), recipient(pair.b)],
        affected: shiftExposure(s, batch, pair).affected.map((i) => s.ids[i]),
      });
    },
  );
  function attempt(links: Pair[] = [], people = ids) {
    const s = queue(week, people, [ordinary, extra, ...links]);
    return guard.gate(
      s,
      [ordinary],
      extra,
      people.map(() => false),
    );
  }
  return { book, budget, ...guard, attempt, scores: () => scores };
}

test("edge and joint vetoes precede forecasts and leave the same week's risk budget available", () => {
  // Member 6 would lose an edge. Member 7 would have to share the
  // remaining partner 4 with newly exposed 6.
  const graph = [edge(2, 4), edge(4, 6), edge(5, 6)];
  for (const [id, reason] of [
    [6, "edge"],
    [7, "joint"],
  ] as const) {
    const g = setup("individual", [id]);
    const before = g.budget.summary();
    expect(g.attempt(graph)).toBe(false);
    expect(g.tally[reason]).toBe(1);
    expect(g.budget.summary()).toEqual(before);
    expect(g.scores()).toBe(0);
    expect(g.attempt()).toBe(true);
    expect(g.budget.summary()).toMatchObject({ seen: 1, first: 1 });
    expect(g.tally).toMatchObject({ previews: 2, certified: 1 });
  }
  const previous = setup("adaptiveBudget", [6]);
  expect(previous.attempt(graph)).toBe(true);
  expect(previous.tally.certified).toBe(0);
});

test("an isolated transfer can serve a due person above the ordinary threshold and closes only on commit", () => {
  for (const rule of ["adaptiveBudget", "keepOptions"] as const) {
    const control = setup(rule, [9], { risk: high });
    expect(control.attempt()).toBe(false);
    expect(control.budget.summary().threshold).toBe(1);
  }
  const g = setup("individual", [9], { risk: high });
  expect(g.attempt()).toBe(true);
  expect(g.tally).toMatchObject({
    dueAttempts: 1,
    dueServed: 1,
    dueBlocked: 0,
  });
  expect(g.redemptions).toEqual([{ id: 9, week: 3, exception: true }]);
  expect(g.budget.exceptions).toBe(1);
  expect(g.budget.summary()).toMatchObject({ meeting: 0.07, offer: 0.12 });
  expect(g.book.deadline(9)).toBe(3);
  const expanded = queue(3, ids, [ordinary, extra], 2);
  g.book.commit(expanded, expanded.reference, {
    week: 3,
    recipients: [12, 9],
    neighbors: [],
  });
  g.book.observe(3, 2, 8, "met");
  g.book.observe(3, 9, 12, "met");
  expect(g.book.report()).toMatchObject([
    { id: 9, status: "offered", closed: 3, shifted: true },
  ]);
  expect(g.book.deadline(9)).toBe(Infinity);
});

test("only the live claimant can use the exception, including the accelerated day-28 deadline", () => {
  const final = setup("individual", [12], { opened: 3, week: 4, risk: high });
  expect(final.book.deadline(12)).toBe(4);
  expect(final.attempt()).toBe(true);
  expect(final.redemptions).toEqual([{ id: 12, week: 4, exception: true }]);
  for (const g of [
    setup("individual", [12], { week: 2, risk: high }), // not yet due
    setup("individual", [12], { opened: 3, week: 5, risk: high }), // day 28 passed
    setup("individual", [12], { arrival: 0, risk: high }), // initial cohort
    setup("individual", [2], { risk: high }), // ordinary recipient, not local index 2
    setup("individual", [6], { risk: high }), // unrelated, still waiting
  ]) {
    expect(g.attempt()).toBe(false);
    expect(g.tally.dueAttempts).toBe(0);
    expect(g.redemptions).toEqual([]);
    expect(g.budget.exceptions).toBe(0);
  }
  const onTime = setup("individual", [12]);
  expect(onTime.attempt()).toBe(true);
  expect(onTime.redemptions).toEqual([{ id: 12, week: 3, exception: false }]);
});

test("a stale week or substituted claimant from the scorer cannot redeem another pair's credit", () => {
  for (const [week, id] of [
    [2, 12],
    [3, 6],
    [3, 12],
  ]) {
    const { book, budget } = setup("individual", [6]);
    const recipient = (id: number) => ({
      id,
      arrival: 1,
      oneWindow: false,
      offered: false,
    });
    const guard = individualGuard(
      "individual",
      book,
      budget,
      (decide) => () =>
        decide({
          week,
          risk: high,
          recipients: [recipient(id), recipient(9)],
          affected: [],
        }),
    );
    const s = queue(3, ids, [ordinary, extra, edge(2, 5), edge(5, 6)]);
    expect(() =>
      guard.gate(
        s,
        [ordinary],
        extra,
        ids.map(() => false),
      ),
    ).toThrow("RECOVERY_PREVIEW_MISMATCH");
    expect(budget.summary().seen).toBe(0);
    expect(guard.redemptions).toEqual([]);
  }
});

test("the due exception cannot exceed either cumulative limit or spend a third credit", () => {
  for (const risk of [
    { ...high, lostMeeting: 0.08 },
    { ...high, lostOffer: 0.14 },
  ]) {
    const g = setup("individual", [12], { risk });
    expect(
      g.budget.decide({
        week: 2,
        risk: low,
        recipients: [
          { id: 21, arrival: 1, oneWindow: false, offered: false },
          { id: 22, arrival: 1, oneWindow: false, offered: false },
        ],
        affected: [],
      }),
    ).toBe(true);
    expect(g.attempt()).toBe(false);
    expect(g.budget.summary()).toMatchObject({
      first: 1,
      second: 0,
      cumulative: 1,
      meeting: 0.01,
      offer: 0.02,
    });
    expect(g.budget.exceptions).toBe(0);
    expect(g.tally).toMatchObject({
      dueAttempts: 1,
      dueBlocked: 1,
      dueServed: 0,
    });
    expect(g.redemptions).toEqual([]);
    expect(g.book.deadline(12)).toBe(3);
  }
  const g = setup("individual", [12], { week: 4 });
  for (const week of [2, 3]) {
    expect(
      g.budget.decide({
        week,
        risk: low,
        recipients: [
          { id: week + 20, arrival: 1, oneWindow: false, offered: false },
          { id: week + 30, arrival: 1, oneWindow: false, offered: false },
        ],
        affected: [],
      }),
    ).toBe(true);
  }
  expect(g.attempt()).toBe(false);
  expect(g.budget.summary().limit).toBe(1);
  expect(g.tally.dueBlocked).toBe(1);
});

test("reservation bypasses ordinary service and absent options, then respects the first competing due claim", () => {
  // 2 receives ordinary service. The only edge for 6 uses an ordinary
  // recipient. Claim 7 wins the remaining tie over 12 by schedule need.
  const g = setup("reserveDue", [2, 6, 12, 7], { constrained: 7 });
  expect(g.attempt([edge(0, 4), edge(5, 6)])).toBe(false);
  expect(g.tally.reserved).toBe(1);
  expect(g.scores()).toBe(0);
  expect(g.budget.summary().seen).toBe(0);
  expect(g.attempt([edge(0, 4)])).toBe(true);
  expect(g.redemptions).toEqual([{ id: 12, week: 3, exception: false }]);
});

test("isolation, robust continuation and ordinary individual protection differ on the same proposal", () => {
  const fragile = [edge(2, 4), edge(4, 5)];
  const robust = [...fragile, edge(4, 6), edge(4, 7)];
  const isolated = setup("noExposure", [12]);
  expect(isolated.attempt(robust)).toBe(false);
  expect(isolated.tally.isolated).toBe(1);
  expect(isolated.budget.summary().seen).toBe(0);
  const strict = setup("robustRecovery", [12]);
  expect(strict.attempt(fragile)).toBe(false);
  expect(strict.tally.withdrawals).toBe(1);
  expect(strict.attempt(robust)).toBe(true);
  expect(strict.tally).toMatchObject({
    certified: 1,
    protectedPeople: 1,
    dueAttempts: 0,
  });
  const normal = setup("individual", [12]);
  expect(normal.attempt(fragile)).toBe(true);
  const costly = setup("individual", [12], { risk: high });
  expect(costly.attempt(fragile)).toBe(false);
  expect(costly.budget.summary().threshold).toBe(1);
  expect(costly.tally.dueAttempts).toBe(0);
});
