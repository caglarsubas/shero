import { expect, test } from "vitest";
import {
  clockAudit,
  clockAuditor,
  commonClocks,
} from "../scripts/matching-research/clock-audit";
import type { Round, Snapshot } from "../scripts/matching-research/dynamic";
import { recoveryObligations } from "../scripts/matching-research/recovery-obligations";

const id = 37;
const pair = (x: number, y: number) => ({
  a: Math.min(x, y),
  b: Math.max(x, y),
});

type Step =
  | "absent"
  | "noEdge"
  | "blocked"
  | "withdrawn"
  | "offered"
  | "cancelled"
  | "shifted";

// Open an eligible miss in week zero. Rotate local indices. A blocked
// member has two possible partners, both used by the committed pair.
function story(...followUp: Step[]) {
  const book = recoveryObligations(() => ({ arrival: 0, oneWindow: true }));
  const decisions: Snapshot[] = [];
  const rounds: Pick<Round, "selected">[] = [];
  const steps: Step[] = ["blocked", ...followUp];
  for (const [week, step] of steps.entries()) {
    const a = week * 2,
      b = a + 1;
    const ids =
      step === "absent" || step === "withdrawn"
        ? [a, b]
        : week % 2
          ? [id, b, a]
          : [b, a, id];
    const serving =
      step === "offered" || step === "cancelled" || step === "shifted";
    const ordinary = pair(ids.indexOf(a), ids.indexOf(b));
    const edges = [ordinary];
    if (ids.includes(id) && step !== "noEdge")
      for (const j of [a, b]) edges.push(pair(ids.indexOf(id), ids.indexOf(j)));
    const s: Snapshot = {
      week,
      ids,
      edges,
      waits: ids.map(() => 0),
      reference: [ordinary],
      capacity: 1,
      deferred: [],
    };
    const selected = pair(a, serving ? id : b);
    const local = pair(ids.indexOf(selected.a), ids.indexOf(selected.b));
    decisions.push(s);
    rounds.push({ selected: [selected] });
    book.begin(week, step === "withdrawn" ? [id] : []);
    book.commit(
      s,
      [local],
      step === "shifted"
        ? { week, recipients: [a, id], neighbors: [] }
        : undefined,
    );
    book.observe(
      week,
      selected.a,
      selected.b,
      step === "cancelled" ? "cancelled" : "met",
    );
  }
  const rows = book.report().filter((r) => r.id === id);
  return {
    rows,
    decisions,
    rounds,
    audit: () => clockAudit(rows, decisions, rounds),
  };
}

test("the second eligible offer is timely, even when both calendar weeks lacked an eligible pair", () => {
  const log = story("absent", "noEdge", "blocked", "shifted");
  expect(log.audit()).toMatchObject({
    opened: 1,
    delivered: 1,
    shifted: 1,
    calendarLate: 1,
    calendarEscalated: 1,
    calendarEscalatedNoChance: 1,
    calendarEscalatedOneChance: 0,
    eligibleOnTime: 1,
    eligibleEscalated: 0,
    calendarLateButEligibleOnTime: 1,
    eligibleRounds: 2,
    elapsedToOffer: 4,
    absent: 1,
    noEdge: 1,
    blocked: 1,
  });
  expect(story("blocked", "offered").audit()).toMatchObject({
    calendarOnTime: 1,
    eligibleOnTime: 1,
    eligibleRounds: 2,
    calendarEscalated: 0,
  });
  expect(
    story("blocked", "absent", "blocked", "offered").audit(),
  ).toMatchObject({
    calendarLate: 1,
    calendarEscalatedOneChance: 1,
    eligibleLate: 1,
    eligibleRounds: 3,
    eligibleEscalated: 1,
    calendarLateButEligibleOnTime: 0,
  });
});

test("escalation survives a later exit and withdrawal on the deadline occurs before selection", () => {
  expect(story("blocked", "withdrawn").audit()).toMatchObject({
    withdrawn: 1,
    calendarEscalated: 0,
    eligibleEscalated: 0,
    eligibleRounds: 1,
    calendarPending: 0,
    eligiblePending: 0,
    absent: 0,
    delivered: 0,
  });
  expect(story("blocked", "blocked", "withdrawn").audit()).toMatchObject({
    withdrawn: 1,
    calendarEscalated: 1,
    calendarWithdrawnLate: 1,
    eligibleEscalated: 1,
    eligibleWithdrawnLate: 1,
    calendarOverdue: 0,
    eligibleOverdue: 0,
  });
  expect(story("noEdge", "absent", "withdrawn").audit()).toMatchObject({
    calendarEscalated: 1,
    calendarWithdrawnLate: 1,
    eligibleEscalated: 0,
    eligibleWithdrawnLate: 0,
    noChance: 0,
  });
});

test("separate calendar censoring from unresolved claims with zero, one or two eligible chances", () => {
  expect(story().audit()).toMatchObject({
    unresolved: 1,
    noChance: 1,
    eligiblePending: 1,
    calendarPending: 1,
    calendarOverdue: 0,
    eligibleRounds: 0,
  });
  expect(story("absent", "noEdge").audit()).toMatchObject({
    noChance: 1,
    oneChance: 0,
    calendarOverdue: 1,
    calendarEscalated: 1,
    eligiblePending: 1,
    eligibleOverdue: 0,
  });
  expect(story("absent", "blocked").audit()).toMatchObject({
    noChance: 0,
    oneChance: 1,
    calendarOverdue: 1,
    eligiblePending: 1,
    eligibleOverdue: 0,
  });
  expect(story("blocked", "blocked").audit()).toMatchObject({
    noChance: 0,
    oneChance: 0,
    calendarOverdue: 1,
    eligiblePending: 0,
    eligibleOverdue: 1,
    eligibleEscalated: 1,
  });
});

test("a cancelled offer closes the original claim and starts a new independent clock", () => {
  const { rows, decisions, rounds } = story(
    "cancelled",
    "absent",
    "noEdge",
    "offered",
  );
  const measure = clockAuditor(decisions, rounds);
  expect(measure(rows)).toMatchObject({
    opened: 2,
    delivered: 2,
    calendarOnTime: 1,
    calendarLate: 1,
    eligibleOnTime: 2,
    eligibleRounds: 2,
    elapsedToOffer: 4,
  });
  expect(measure(rows.slice(1))).toMatchObject({
    opened: 1,
    calendarLate: 1,
    eligibleRounds: 1,
  });
  expect(Object.values(measure([])).every((n) => n === 0)).toBe(true);
});

test("a different queue can change eligible timeliness without changing the delivery date", () => {
  const first = story("blocked", "blocked", "offered");
  const second = story("absent", "blocked", "offered");
  expect(commonClocks(first.rows, second.rows)).toMatchObject({
    common: 1,
    earlier: 0,
    later: 0,
    addedEligibleOnTime: 1,
    eligibleGainWithoutEarlierOffer: 1,
    addedCalendarOnTime: 0,
  });
  expect(commonClocks(second.rows, first.rows)).toMatchObject({
    missedEligibleOnTime: 1,
    eligibleLossWithoutLaterOffer: 1,
  });
  const early = story("blocked", "offered");
  expect(commonClocks(first.rows, early.rows)).toMatchObject({
    earlier: 1,
    addedCalendarOnTime: 1,
    addedEligibleOnTime: 1,
    eligibleGainWithoutEarlierOffer: 0,
  });
  expect(commonClocks(early.rows, second.rows)).toMatchObject({
    later: 1,
    missedCalendarOnTime: 1,
    missedEligibleOnTime: 0,
  });
});

test("only identical member, event week and cause count in both delivery comparisons", () => {
  const a = story("withdrawn").rows;
  const b = story("cancelled", "offered").rows;
  expect(commonClocks(a, b)).toMatchObject({
    common: 1,
    addedDelivery: 1,
    addedCalendarOnTime: 1,
    addedEligibleOnTime: 1,
  });
  expect(commonClocks(b, a)).toMatchObject({
    common: 1,
    missedDelivery: 1,
    missedCalendarOnTime: 1,
    missedEligibleOnTime: 1,
  });
  expect(
    commonClocks(a, [
      { ...b[0], id: 8 },
      { ...b[0], reason: "displaced" },
      { ...b[1], reason: "miss" },
    ]).common,
  ).toBe(0);
  expect(() => commonClocks(a, [...b, b[0]])).toThrow();
});

test("the audit rejects a changed deadline, fabricated chance, erased escalation, or offer credited to the wrong ID", () => {
  for (const edit of [
    { due: 4 },
    { blocked: 2, noEdge: 0 },
    { escalated: false },
    { closed: 2 },
    { opened: 1 },
  ]) {
    const t = story("blocked", "noEdge", "offered");
    Object.assign(t.rows[0], edit);
    expect(t.audit).toThrow();
  }
  const t = story("blocked", "offered");
  t.rounds[2].selected = [pair(4, 5)];
  expect(t.audit).toThrow();
  const prior = story("blocked", "offered");
  prior.rounds[1].selected = [pair(2, id)];
  expect(prior.audit).toThrow();
  const invalid = story("noEdge");
  invalid.rounds[1].selected = [pair(2, id)];
  expect(invalid.audit).toThrow();
});

test("a repeated miss cannot create two claims on the same subsequent offer", () => {
  const { rows, decisions, rounds } = story("blocked", "offered");
  const repeated = { ...rows[0], opened: 1, due: 3, blocked: 0 };
  const check = clockAuditor(decisions, rounds);
  expect(() => check([...rows, repeated])).toThrow();
  expect(() => check([repeated, ...rows])).toThrow();
});
