import { expect, test } from "vitest";
import {
  budgetLimits,
  budgetRules,
  type BudgetRule,
  type Opening,
  reviewBudget,
} from "../scripts/matching-research/review-budget";

const recipient = (
  id: number,
  arrival: number,
  offered = true,
  oneWindow = false,
) => ({ id, arrival, offered, oneWindow });

function opening(
  week: number,
  lostMeeting = 0.02,
  lostOffer = 0.03,
  gainedMeeting = 0.2,
): Opening {
  return {
    week,
    risk: { lostMeeting, lostOffer, gainedMeeting },
    recipients: [
      recipient(2 * week, week - 1, false),
      recipient(2 * week + 1, week - 1),
    ],
    affected: [],
  };
}

const decideOnce = (o: Opening, rule: BudgetRule = "adaptiveBudget") =>
  reviewBudget(rule, 0.05).decide(o);

test("each veto leaves both risk balances untouched and both cumulative caps allow equality", () => {
  const gate = reviewBudget("adaptiveBudget", 0.05);
  expect(gate.decide(opening(3, 0.047))).toBe(false);
  expect(gate.summary()).toMatchObject({ threshold: 1, meeting: 0, offer: 0 });
  expect(gate.decide(opening(4, 0.035, 0.075))).toBe(true);
  expect(gate.decide(opening(5, 0.0501, 0.03))).toBe(false);
  expect(gate.decide(opening(6, 0.02, 0.0751))).toBe(false);
  expect(gate.summary()).toMatchObject({
    first: 1,
    second: 0,
    cumulative: 2,
    meeting: 0.035,
    offer: 0.075,
  });
  expect(gate.decide(opening(7, 0.05, 0.075))).toBe(true);
  expect(gate.summary()).toMatchObject({
    first: 1,
    second: 1,
    afterDeferral: 2,
    seen: 5,
    meeting: budgetLimits.meeting,
    offer: budgetLimits.offer,
  });
});

test("decimal rounding at the offer cap is clamped but real excess is refused", () => {
  const gate = reviewBudget("adaptiveBudget", 0.05);
  expect(gate.decide(opening(4, 0.02, 0.05))).toBe(true);
  expect(gate.decide(opening(5, 0.02, 0.1 + Number.EPSILON))).toBe(false);
  expect(gate.decide(opening(6, 0.02, 0.1))).toBe(true);
  expect(gate.summary()).toMatchObject({
    second: 1,
    cumulative: 1,
    offer: budgetLimits.offer,
  });
});

test("first-only and two-release rules stop at their caps even for a zero charge", () => {
  for (const rule of budgetRules) {
    const gate = reviewBudget(rule, 0.05);
    const twice = rule !== "adaptiveOnce";
    expect([4, 5, 6, 7].map((t) => gate.decide(opening(t, 0, 0)))).toEqual([
      true,
      twice,
      false,
      false,
    ]);
    expect(gate.summary()).toMatchObject({
      first: 1,
      second: Number(twice),
      limit: twice ? 2 : 3,
      seen: 4,
    });
  }
});

test("adaptive charges require a later entrant within their first four rounds", () => {
  const gate = reviewBudget("adaptiveBudget", 0.05);
  const initial = opening(1);
  expect(gate.decide(initial)).toBe(false);
  const expired = opening(5);
  expired.recipients = [
    recipient(0, 0, false, true),
    recipient(1, 1, false, true),
  ];
  expect(gate.decide(expired)).toBe(false);
  const deadline = opening(6);
  deadline.recipients = [recipient(2, 3), recipient(3, 0)];
  expect(gate.decide(deadline)).toBe(true);
  expect(gate.summary()).toMatchObject({
    noTarget: 2,
    first: 1,
    afterDeferral: 1,
  });
});

test("early weeks, affected neighbors and expired partners tighten the first allowance", () => {
  const normal = opening(4, 0.05);
  const affected = { ...normal, affected: [22] };
  const expired = opening(4, 0.05);
  expired.recipients[1].arrival = 0;
  expect(decideOnce(normal)).toBe(true);
  expect(decideOnce(opening(3, 0.05))).toBe(false);
  expect(decideOnce(affected)).toBe(false);
  expect(decideOnce(expired)).toBe(false);
  for (const o of [opening(3), affected, expired]) {
    o.risk.lostMeeting = 0.044;
    expect(decideOnce(o)).toBe(true);
    o.risk.lostOffer = 0.091;
    expect(decideOnce(o)).toBe(false);
  }
});

test("adaptive allowance responds to predicted gains, constrained schedules and the policy scale", () => {
  expect(decideOnce(opening(4, 0.06, 0.03, 0))).toBe(false);
  expect(decideOnce(opening(4, 0.06))).toBe(true);
  expect(decideOnce(opening(4, 0.07), "cautiousBudget")).toBe(false);
  expect(decideOnce(opening(4, 0.07))).toBe(true);
  expect(decideOnce(opening(4, 0.08))).toBe(false);
  expect(decideOnce(opening(4, 0.08), "higherBudget")).toBe(true);
  const constrained = opening(4, 0.08);
  constrained.recipients[1].oneWindow = true;
  expect(decideOnce(constrained)).toBe(true);
  // Extra allowance still cannot exceed the hard pool caps.
  expect(decideOnce(opening(4, 0.086, 0, 1))).toBe(false);
  expect(decideOnce(opening(4, 0, 0.151, 1))).toBe(false);
});

test("a second approval can serve a first offer or a constrained later entrant, without affecting a neighbor", () => {
  for (const target of ["unserved", "constrained"]) {
    const gate = reviewBudget("adaptiveBudget", 0.05);
    expect(gate.decide(opening(4))).toBe(true);
    const noNeed = opening(5);
    noNeed.recipients[0] = recipient(22, 0, false, true);
    expect(gate.decide(noNeed)).toBe(false);
    const exposed = opening(6);
    exposed.affected = [18];
    expect(gate.decide(exposed)).toBe(false);
    expect(gate.summary()).toMatchObject({
      reserve: 2,
      meeting: 0.02,
      offer: 0.03,
    });
    const last = opening(7);
    if (target === "constrained")
      last.recipients[0] = recipient(14, 6, true, true);
    expect(gate.decide(last)).toBe(true);
    expect(gate.summary()).toMatchObject({
      second: 1,
      secondReturning: 0,
      secondUnserved: Number(target === "unserved"),
      secondConstrained: Number(target === "constrained"),
    });
  }
});

test("stable IDs preserve a deferred person's claim and give returning recipients or neighbors headroom", () => {
  for (const source of ["deferred", "recipient", "neighbor", "none"]) {
    const gate = reviewBudget("adaptiveBudget", 0.05);
    if (source === "deferred") {
      const deferred = opening(3, 0.1);
      deferred.recipients[0] = recipient(20, 3);
      expect(gate.decide(deferred)).toBe(false);
    }
    const first = opening(4, 0.005);
    if (source === "recipient") first.recipients[0] = recipient(20, 3);
    if (source === "neighbor") first.affected = [20];
    expect(gate.decide(first)).toBe(true);
    const second = opening(6, 0.079);
    second.recipients[0] = recipient(20, 3);
    const eligible = source !== "none";
    expect(gate.decide(second)).toBe(eligible);
    expect(gate.summary()).toMatchObject({
      secondReturning: Number(eligible),
      secondUnserved: 0,
      secondConstrained: 0,
      reserve: Number(!eligible),
    });
  }
});

test("budget-only control shares charges and repeated loss screening tests each review separately", () => {
  for (const rule of ["sharedOnly", "repeatLoss"] as const) {
    const gate = reviewBudget(rule, 0.05);
    // Initial cohort and exposed neighbors are allowed in both controls.
    expect(gate.decide(opening(1, 0.05, 0.1, 0))).toBe(true);
    expect(gate.decide(opening(2, 0.051, 0, 1))).toBe(false);
    expect(gate.decide(opening(3, 0, 0.101, 1))).toBe(false);
    const second = opening(4, 0.05, 0.1, 0);
    second.affected = [21];
    second.recipients[0].offered = true;
    const repeat = rule === "repeatLoss";
    expect(gate.decide(second)).toBe(repeat);
    expect(gate.summary()).toMatchObject({
      threshold: 2,
      cumulative: Number(!repeat),
      reserve: 0,
      noTarget: 0,
      meeting: repeat ? 0.1 : 0.05,
      offer: repeat ? 0.2 : 0.1,
    });
  }
});

test("invalid rules, forecasts and openings fail before consuming the week", () => {
  expect(() => reviewBudget("bad" as BudgetRule, 0.05)).toThrow(
    "INVALID_BUDGET",
  );
  const gate = reviewBudget("adaptiveBudget", 0.05);
  const original = gate.summary();
  const o = opening(4);
  const [a, b] = o.recipients;
  for (const value of [NaN, Infinity, -0.1, 1.1]) {
    expect(() => reviewBudget("adaptiveBudget", value)).toThrow(
      "INVALID_BUDGET",
    );
    for (const name of ["lostOffer", "lostMeeting", "gainedMeeting"])
      expect(() =>
        gate.decide({ ...o, risk: { ...o.risk, [name]: value } }),
      ).toThrow("INVALID_FORECAST");
  }
  for (const recipients of [
    [],
    [a],
    [a, b, a],
    [a, a],
    Array(2),
    [a, { ...b, id: -1 }],
    [a, { ...b, id: 1.2 }],
    [a, { ...b, arrival: 5 }],
    [a, { ...b, arrival: -1 }],
    [a, { ...b, offered: 0 }],
    [a, { ...b, oneWindow: 1 }],
  ])
    expect(() => gate.decide({ ...o, recipients } as Opening)).toThrow(
      "INVALID_OPENING",
    );
  for (const affected of [[a.id], [25, 25], [-1], [NaN], Array<number>(1)])
    expect(() => gate.decide({ ...o, affected })).toThrow("INVALID_OPENING");
  expect(gate.summary()).toEqual(original);
  expect(gate.decide(o)).toBe(true);
});

test("a valid veto consumes its week and mutable caller state cannot edit the ledger", () => {
  const gate = reviewBudget("adaptiveBudget", 0.05);
  const o = opening(4, 0.12);
  const before = structuredClone(o);
  expect(gate.decide(o)).toBe(false);
  expect(o).toEqual(before);
  for (const week of [-1, 2, 4, 4.5, 8, NaN, Infinity])
    expect(() => gate.decide(opening(week))).toThrow("INVALID_WEEK");
  o.recipients[0].id = 11;
  o.risk.lostMeeting = 0;
  const snapshot = gate.summary();
  snapshot.meeting = 1;
  snapshot.threshold = 7;
  expect(gate.decide(opening(5))).toBe(true);
  expect(gate.summary()).toMatchObject({
    seen: 2,
    first: 1,
    returning: 0,
    threshold: 1,
    meeting: 0.02,
  });
});

test("follow-up variants retain the loss-only first decision and restrict later spending", () => {
  for (const rule of ["anchoredBudget", "reservedBudget"] as const) {
    const gate = reviewBudget(rule, 0.05);
    expect(() => reviewBudget(rule, 0.2)).toThrow("INVALID_BUDGET");
    expect(gate.decide(opening(1, 0.051))).toBe(false);
    const first = opening(2, 0.03, 0.07);
    first.recipients.forEach((p) => {
      p.arrival = 0;
    });
    first.affected = [28];
    expect(gate.decide(first)).toBe(true);
    const second = opening(5, 0.019, 0.03);
    second.affected = [29];
    expect(gate.decide(second)).toBe(false);
    expect(gate.decide(opening(6, 0.03, 0.04))).toBe(rule === "anchoredBudget");
    expect(gate.decide(opening(7, 0.02, 0.03))).toBe(rule === "reservedBudget");
    expect(gate.summary().second).toBe(1);
  }
});
