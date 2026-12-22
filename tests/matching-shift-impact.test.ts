import { expect, test } from "vitest";
import { traceImpact } from "../scripts/matching-research/benchmark-staffing";
import { type OfferResult, replay } from "../scripts/matching-research/dynamic";
import { shiftImpact } from "../scripts/matching-research/shift-impact";

type Offer = [number, number, OfferResult?];

// Each test week has only the specified disjoint pairs. Let replay do the
// reindexing and exclusion of members who met or withdrew in previous weeks.
function history(
  arrival: number[],
  weeks: number,
  plan: Record<number, Offer[]> = {},
  exits: Record<number, number> = {},
) {
  const tape = {
    arrival,
    initialWaitHours: arrival.map((_, id) => 5 * id),
    weeks: Array.from({ length: weeks }, (_, week) => ({
      reconfirmed: arrival.flatMap((start, id) =>
        start <= week && (exits[id] ?? Infinity) > week ? [id] : [],
      ),
      edges: (plan[week] ?? []).map(([a, b]) => ({ a, b })),
      withdrawals: arrival.flatMap((_, id) => (exits[id] === week ? [id] : [])),
      cancellations: [],
    })),
  };
  return replay(
    tape,
    5,
    (s) => s.reference,
    (week, a, b) =>
      plan[week].find(([i, j]) => a === i && b === j)?.[2] ?? "met",
  );
}

test("each endpoint has its own day-28 cutoff and belongs to every applicable group", () => {
  const arrival = [0, 2, 5, 5, 0, 4];
  const one = [true, true, false, true, false, false];
  const baseline = history(arrival, 9, { 3: [[0, 1]], 7: [[4, 5]] });
  const trial = history(arrival, 9, { 4: [[0, 1]], 8: [[2, 3]] });
  const unchanged = structuredClone({ arrival, one, baseline, trial });
  const impact = shiftImpact(arrival, one, baseline, trial);
  // Moving AB to week four costs A a timely offer but merely delays B.
  // The lost week-seven EF offer was inside F's window and outside E's.
  expect(impact.all).toEqual({
    entrants: 6,
    offered28: 3,
    met28: 3,
    gainedOffer: 2,
    lostOffer: 2,
    gainedMeeting: 2,
    lostMeeting: 2,
    delayedOffer: 1,
    recoveredOffer: 1,
    recoveredMeeting: 1,
    missingOfferWeeks: 4,
    missingPeople: 4,
    restoredPeople: 2,
  });
  expect(impact.later).toMatchObject({
    entrants: 4,
    met28: 3,
    lostOffer: 1,
    delayedOffer: 1,
    recoveredMeeting: 0,
    missingPeople: 2,
    restoredPeople: 1,
  });
  expect(impact.oneWindow).toMatchObject({
    entrants: 3,
    met28: 2,
    lostMeeting: 1,
    gainedMeeting: 1,
    recoveredMeeting: 1,
    missingPeople: 2,
    restoredPeople: 2,
  });
  expect(impact.both).toMatchObject({
    entrants: 2,
    offered28: 2,
    lostMeeting: 0,
    gainedMeeting: 1,
    delayedOffer: 1,
  });
  expect(impact.finalIntake).toMatchObject({
    entrants: 2,
    offered28: 2,
    met28: 2,
    gainedOffer: 2,
    gainedMeeting: 2,
    lostOffer: 0,
  });
  expect({ arrival, one, baseline, trial }).toEqual(unchanged);
  const reverse = shiftImpact(arrival, one, trial, baseline);
  for (const group of Object.keys(impact) as (keyof typeof impact)[]) {
    const a = impact[group],
      b = reverse[group];
    expect(a.gainedOffer).toBe(b.lostOffer);
    expect(a.lostMeeting).toBe(b.gainedMeeting);
    expect(a.offered28 - b.offered28).toBe(a.gainedOffer - a.lostOffer);
    expect(a.met28 - b.met28).toBe(a.gainedMeeting - a.lostMeeting);
  }
});

test("multiple omissions count person-weeks, with one recovery per person", () => {
  const arrival = [0, 0, 0, 0, 0, 0];
  const baseline = history(arrival, 6, {
    0: [[0, 1, "declined"]],
    1: [[0, 2, "cancelled"]],
    2: [[0, 3, "noShow"]],
    3: [[0, 4]],
    5: [[1, 5]],
  });
  const trial = history(arrival, 6, {
    0: [[0, 5, "declined"]],
    1: [[1, 4]],
    4: [[0, 2, "cancelled"]],
    5: [[0, 3]],
  });
  const impact = shiftImpact(
    arrival,
    arrival.map((_, i) => i === 0),
    baseline,
    trial,
  );
  // A switched partners in week zero and then missed weeks 1, 2 and 3.
  // Two later offers restore A once. The meeting only happens in week 5.
  expect(impact.oneWindow).toEqual({
    entrants: 1,
    offered28: 1,
    met28: 0,
    gainedOffer: 0,
    lostOffer: 0,
    gainedMeeting: 0,
    lostMeeting: 1,
    delayedOffer: 0,
    recoveredOffer: 0,
    recoveredMeeting: 1,
    missingOfferWeeks: 3,
    missingPeople: 1,
    restoredPeople: 1,
  });
  // B and E met earlier, so the later omissions affect F and A alone.
  // F's failed offer in week zero cannot restore an omission in week five.
  expect(impact.all).toEqual({
    entrants: 6,
    offered28: 4,
    met28: 2,
    gainedOffer: 1,
    lostOffer: 2,
    gainedMeeting: 1,
    lostMeeting: 1,
    delayedOffer: 1,
    recoveredOffer: 2,
    recoveredMeeting: 1,
    missingOfferWeeks: 7,
    missingPeople: 5,
    restoredPeople: 4,
  });
  for (const empty of [impact.later, impact.both, impact.finalIntake])
    expect(Object.values(empty).every((n) => n === 0)).toBe(true);
});

test("a failed reoffer between two missing weeks still restores the first omission", () => {
  const arrival = [0, 0, 0, 0];
  const baseline = history(arrival, 4, {
    0: [[0, 1, "cancelled"]],
    2: [[0, 2]],
  });
  const trial = history(arrival, 4, { 1: [[0, 3, "noShow"]] });
  const { oneWindow } = shiftImpact(
    arrival,
    [true, false, false, false],
    baseline,
    trial,
  );
  expect(oneWindow).toMatchObject({
    delayedOffer: 1,
    lostMeeting: 1,
    recoveredMeeting: 0,
    missingOfferWeeks: 2,
    missingPeople: 1,
    restoredPeople: 1,
  });
});

test("withdrawn and never-offered people remain in the denominator", () => {
  const arrival = [0, 0, 0, 0];
  const exits = { 1: 1, 3: 3 };
  const baseline = history(arrival, 4, { 0: [[0, 1]] }, exits);
  const trial = history(arrival, 4, { 0: [[0, 2, "cancelled"]] }, exits);
  const one = [false, true, false, true];
  const impact = shiftImpact(arrival, one, baseline, trial);
  expect(impact.oneWindow).toMatchObject({
    entrants: 2,
    offered28: 0,
    met28: 0,
    lostOffer: 1,
    lostMeeting: 1,
    recoveredOffer: 0,
    recoveredMeeting: 0,
    missingPeople: 1,
    restoredPeople: 0,
  });
  const same = shiftImpact(arrival, one, trial, trial);
  expect(same.all).toMatchObject({
    entrants: 4,
    offered28: 2,
    met28: 0,
    missingOfferWeeks: 0,
    missingPeople: 0,
    restoredPeople: 0,
  });
});

test("reject unequal horizons, censored entrants and malformed cohort vectors", () => {
  const start = [0, 1],
    one = [true, false];
  const full = history(start, 5);
  expect(() => shiftImpact(start, one, full, history(start, 6))).toThrow(
    "INVALID_HORIZON",
  );
  const short = history(start, 4, { 1: [[0, 1]] });
  expect(() => shiftImpact(start, one, short, short)).toThrow(
    "INVALID_HORIZON",
  );
  for (const invalid of [[0, -1], [0, NaN], [0, 0.5], [0, 2], Array<number>(2)])
    expect(() => shiftImpact(invalid, one, full, full)).toThrow(
      "INVALID_HORIZON",
    );
  for (const mask of [[true], Array<boolean>(2), [...one, false]])
    expect(() => shiftImpact(start, mask, full, full)).toThrow(
      "INVALID_COHORT",
    );
});

test("reject contradictory stable IDs, failures, dates and duplicate appearances", () => {
  const start = [0, 0, 0, 1];
  const base = history(start, 5, { 0: [[0, 1, "declined"]], 1: [[0, 2]] });
  const check = (mutate: (h: typeof base) => void) => {
    const h = structuredClone(base);
    mutate(h);
    expect(() =>
      shiftImpact(
        start,
        start.map(() => false),
        base,
        h,
      ),
    ).toThrow();
  };
  check((h) => h.first.pop());
  check((h) => h.first.reverse());
  check((h) => {
    h.completed[2] = -1;
  });
  check((h) => {
    h.withdrawn[0] = 3;
  });
  check((h) => {
    h.withdrawn[3] = 0;
  });
  check((h) => {
    h.withdrawn[1] = 0;
  });
  check((h) => h.rounds[0].cancelled.push({ a: 0, b: 1 }));
  check((h) => h.rounds[0].cancelled.push({ a: 1, b: 2 }));
  check((h) => h.rounds[0].selected.push({ a: 1, b: 2 }));
  check((h) => h.rounds[0].selected.push({ a: 2, b: 3 }));
  check((h) => h.rounds[0].selected.push({ a: 2, b: 4 }));
  check((h) => h.rounds[1].selected.push({ a: 0, b: 1 }));
  check((h) => h.rounds[2].selected.push({ a: 2, b: 3 }));
});

test("trace links a loss only to its earliest role before day 28 and follows exposed neighbors to replay end", () => {
  const starts = [0, 0, 0, 0, 0, 0, 0, 0];
  const baseline = history(starts, 6, {
    1: [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
    ],
  });
  const trial = history(
    starts,
    6,
    {
      0: [[0, 1, "declined"]],
      2: [[2, 5, "noShow"]],
      4: [[6, 7]],
    },
    { 3: 2 },
  );
  const trace = traceImpact(starts, baseline, trial, [
    { week: 0, recipients: [0, 1], neighbors: [2, 3, 4] },
    { week: 2, recipients: [2, 5], neighbors: [] },
    { week: 4, recipients: [6, 7], neighbors: [] },
  ]);
  // Person 2 received another offer after losing a neighbor, and is
  // classified by that first role. The last offer was outside the window.
  expect(trace).toEqual({
    neighborEvents: 3,
    neighborReoffered: 1,
    neighborExited: 1,
    neighborUnresolved: 1,
    lostNeighbor: 3,
    lostRecipient: 3,
    lostOther: 2,
  });
});
