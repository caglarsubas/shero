import { expect, test } from "vitest";
import { type OfferResult, replay } from "../scripts/matching-research/dynamic";
import { recoveryObligations } from "../scripts/matching-research/recovery-obligations";
import { renewalImpact } from "../scripts/matching-research/renewal-impact";

type Step = "absent" | "noEdge" | "miss" | "exit" | OfferResult;

// Exercise real offers, failures, and claim reopenings for member zero.
// Give them a different possible partner in each round.
function run(steps: Step[], start = 0, oneWindow = true) {
  const arrival = [start, ...steps.map(() => 0)];
  const book = recoveryObligations((id) => ({
    arrival: arrival[id],
    oneWindow,
  }));
  const weeks = steps.map((step, t) => ({
    withdrawals: step === "exit" ? [0] : [],
    cancellations: [],
    reconfirmed: step === "absent" || step === "exit" ? [] : [0, t + 1],
    edges: step === "noEdge" ? [] : [{ a: 0, b: t + 1 }],
  }));
  const history = replay(
    { arrival, initialWaitHours: arrival.map(() => 0), weeks },
    1,
    (s) => {
      const pairs = steps[s.week] === "miss" ? [] : s.reference;
      book.commit(s, pairs);
      return pairs;
    },
    (week, a, b) => {
      const result = steps[week];
      if (
        result === "miss" ||
        result === "absent" ||
        result === "noEdge" ||
        result === "exit"
      )
        throw new Error("UNEXPECTED_OFFER");
      book.observe(week, a, b, result);
      return result;
    },
    book.begin,
  );
  return { history, rows: book.report().filter((r) => r.id === 0) };
}
const request = (week: number, opened = 0) => ({ id: 0, week, opened });
function compare(
  base: ReturnType<typeof run>,
  trial: ReturnType<typeof run>,
  contacts: ReturnType<typeof request>[] = [],
) {
  return renewalImpact(
    base.rows,
    trial.rows,
    base.history,
    trial.history,
    contacts,
  );
}

test("a repeated request can recover one blocked claim and one later single-window member", () => {
  const base = run(["absent", "miss", "absent", "noEdge", "absent"], 1);
  const trial = run(["absent", "miss", "absent", "met", "absent"], 1);
  const { all, later, both } = compare(base, trial, [
    request(2, 1),
    request(3, 1),
  ]);
  expect(all).toEqual(later);
  expect(all).toEqual(both);
  expect(all).toMatchObject({
    blocked: 1,
    baseOpen: 1,
    baseOverdueOpen: 1,
    overdueCommon: 1,
    overdueContacted: 1,
    overdueDelivered: 1,
    overdueMet: 1,
    baseEscalated: 1,
    people: 1,
    common: 1,
    trialOnTime: 1,
    earlier: 1,
    addedDelivery: 1,
    addedOnTime: 1,
    addedDelivery28: 1,
    gainedOffer28: 1,
    gainedMeeting28: 1,
    requests: 2,
    contacted: 1,
    contactedPeople: 1,
    contactedMet28: 1,
    contactedAddedDelivery: 1,
  });
});

test("a failed recovery can reopen a claim but only one later offer earns the meeting", () => {
  const base = run(["miss", "noEdge", "cancelled", "absent", "absent"]);
  const trial = run(["miss", "noEdge", "cancelled", "met", "absent"]);
  const { all, later } = compare(base, trial, [request(2), request(3, 2)]);
  expect(all).toMatchObject({
    blocked: 2,
    baseOverdueOpen: 1,
    overdueDelivered: 1,
    overdueMet: 1,
    common: 2,
    people: 1,
    baseDelivered28: 1,
    trialDelivered28: 2,
    addedDelivery: 1,
    addedOnTime: 1,
    addedDelivery28: 1,
    gainedOffer28: 0,
    gainedMeeting28: 1,
    trialMet28: 1,
    contacted: 2,
    contactedPeople: 1,
    contactedMet28: 1,
  });
  expect(later.people).toBe(0);
  const priorOnly = compare(base, base, [request(3, 2)]).all;
  expect(priorOnly).toMatchObject({
    contacted: 1,
    contactedDelivered: 0,
    contactedDelivered28: 0,
    trialOffered28: 1,
    trialMet28: 0,
  });
});

test("an overdue recovery earns no meeting credit from a later reopened claim", () => {
  const base = run(["miss", "absent", "noEdge", "absent"]);
  const trial = run(["miss", "absent", "cancelled", "met"]);
  expect(compare(base, trial).all).toMatchObject({
    baseOverdueOpen: 1,
    overdueDelivered: 1,
    overdueMet: 0,
    trialMet28: 1,
  });
});

test("a disappearance, a different cause or a different opening week cannot count as claim recovery", () => {
  const base = run(["cancelled", "noEdge", "absent", "absent"]);
  for (const trial of [
    run(["met", "absent", "absent", "absent"]),
    run(["noShow", "absent", "met", "absent"]),
    run(["absent", "cancelled", "met", "absent"]),
  ]) {
    const contacts = trial.rows.map(({ opened }) => request(2, opened));
    expect(compare(base, trial, contacts).all).toMatchObject({
      blocked: 1,
      people: 1,
      unmatched: 1,
      common: 0,
      contacted: 0,
      addedDelivery: 0,
      earlier: 0,
      trialDelivered: 0,
      gainedMeeting28: 1,
    });
  }
});

test("uncalled and withdrawn members stay in the cohort and losses remain visible", () => {
  const base = run(["miss", "absent", "met", "absent"]);
  const trial = run(["miss", "absent", "noEdge", "exit"]);
  expect(compare(base, trial).all).toMatchObject({
    common: 1,
    contacted: 0,
    baseOnTime: 1,
    trialWithdrawn: 1,
    trialEscalated: 1,
    lostOffer28: 1,
    lostMeeting28: 1,
    later: 1,
    missedOnTime: 1,
    missedDelivery: 1,
    missedDelivery28: 1,
  });
  expect(compare(trial, base).all).toMatchObject({
    baseWithdrawn: 1,
    addedDelivery: 1,
  });
});

test("28 days uses arrival, independent of the claim deadline or eligibility count", () => {
  const base = run(
    ["absent", "miss", "absent", "noEdge", "miss", "met"],
    1,
    false,
  );
  const trial = run(
    ["absent", "miss", "noEdge", "miss", "met", "absent"],
    1,
    false,
  );
  const { all, later, both } = compare(base, trial);
  expect(later).toEqual(all);
  expect(both.blocked).toBe(0);
  expect(all).toMatchObject({
    earlier: 1,
    baseEscalated: 1,
    trialEscalated: 1,
    addedDelivery: 0,
    addedOnTime: 0,
    addedDelivery28: 1,
    gainedOffer28: 1,
    gainedMeeting28: 1,
  });
  const unchanged = run(
    ["absent", "miss", "miss", "miss", "miss", "met"],
    1,
    false,
  );
  expect(compare(base, unchanged).all).toMatchObject({
    common: 1,
    earlier: 0,
    addedOnTime: 0,
    addedDelivery: 0,
  });
  // Capacity misses alone never enter the availability-blocked cohort.
  expect(compare(unchanged, base).all.blocked).toBe(0);
});

test("stale requests, duplicated contacts and inconsistent ledgers fail closed", () => {
  const base = run(["miss", "absent", "met", "absent"]);
  const exit = run(["miss", "noEdge", "exit", "absent"]);
  for (const contacts of [
    [request(0)],
    [request(3)],
    [request(1), request(1)],
    [request(2, 1)],
  ]) {
    expect(() => compare(base, base, contacts)).toThrow();
  }
  expect(() => compare(base, exit, [request(2)])).toThrow();
  expect(() =>
    compare(base, { ...base, rows: [...base.rows, ...base.rows] }),
  ).toThrow();
  expect(() => compare(base, { ...base, history: exit.history })).toThrow();
});
