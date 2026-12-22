import { expect, test } from "vitest";
import { type OfferResult, replay } from "../scripts/matching-research/dynamic";
import { guaranteeImpact } from "../scripts/matching-research/guarantee-impact";

type Offer = [number, number, OfferResult?];
function history(
  arrival: number[],
  plan: Record<number, Offer[]>,
  horizon = 9,
  exits: Record<number, number> = {},
) {
  return replay(
    {
      arrival,
      initialWaitHours: arrival.map((_, i) => i),
      weeks: Array.from({ length: horizon }, (_, week) => ({
        reconfirmed: arrival.flatMap((start, id) =>
          start <= week && (exits[id] ?? Infinity) > week ? [id] : [],
        ),
        withdrawals: arrival.flatMap((_, id) =>
          exits[id] === week ? [id] : [],
        ),
        cancellations: [],
        edges: (plan[week] ?? []).map(([a, b]) => ({ a, b })),
      })),
    },
    5,
    (s) => s.reference,
    (week, a, b) =>
      plan[week].find(([i, j]) => a === i && b === j)?.[2] ?? "met",
  );
}

test("the three paths assign each possible outcome change to one category and a common cohort", () => {
  const arrival = [0, 0, 1, 5, 5];
  const one = [false, true, false, true, false];
  const h = (hit: boolean, extra = false) =>
    history(arrival, {
      1: extra ? [[0, 1]] : [],
      8: hit ? [[3, 4]] : [],
    });
  const cells = {
    "001": "newGain",
    "010": "droppedGain",
    "011": "retainedGain",
    "100": "persistentLoss",
    "101": "restored",
    "110": "newLoss",
  } as const;
  for (let i = 0; i < 8; i++) {
    const bits = i.toString(2).padStart(3, "0");
    const [f, b, t] = [...bits].map(Number);
    const r = guaranteeImpact(arrival, one, h(!!f), h(!!b, true), h(!!t), 1);
    expect(r.later.entrants).toBe(3);
    expect(r.oneWindow.entrants).toBe(2);
    expect(r.afterShift.entrants).toBe(2);
    expect(r.afterShift).toEqual(r.finalIntake);
    expect(r.both.entrants).toBe(1);
    expect(r.both.offered28).toBe(t);
    expect(r.both.met28).toBe(t);
    for (const kind of ["Offer", "Meeting"] as const) {
      for (const [pattern, cell] of Object.entries(cells))
        expect(r.both[`${cell}${kind}`]).toBe(Number(bits === pattern));
      expect(r.both[`gained${kind}`]).toBe(Number(!f && t));
      expect(r.both[`lost${kind}`]).toBe(Number(f && !t));
    }
  }
});

test("replacement is one-to-one, strictly subsequent and measured against each person's own entry", () => {
  const arrival = [0, 2, 0, 0, 0, 0, 0, 0, 0, 0];
  const budget = history(arrival, {
    1: [[0, 2, "declined"]],
    2: [
      [0, 3, "noShow"],
      [1, 4, "cancelled"],
    ],
    3: [[0, 5, "cancelled"]],
    5: [[0, 6]],
    7: [[1, 8]],
  });
  const trial = history(arrival, {
    0: [[0, 7, "declined"]],
    3: [[0, 9, "declined"]],
    4: [[0, 1, "noShow"]],
    5: [
      [0, 6],
      [1, 7],
    ],
  });
  const before = structuredClone({ budget, trial });
  const result = guaranteeImpact(
    arrival,
    arrival.map((_, i) => i === 0),
    budget,
    budget,
    trial,
    undefined,
  );
  // ID 0 misses two weeks. A trial-only offer before both misses and
  // common weeks with either partner cannot replace either missing week.
  expect(result.oneWindow).toMatchObject({
    missingOfferWeeks: 2,
    recoveredOfferWeeks: 1,
    missingPeople: 1,
    recoveredPeople: 1,
    missingOfferWeeks28: 2,
    recoveredOfferWeeks28: 0,
    missingPeople28: 1,
    recoveredPeople28: 0,
    completedPeople28: 0,
  });
  // ID 1 enters later, receives two subsequent offers for just one miss
  // and meets before the budget's last scheduled offer.
  expect(result.later).toMatchObject({
    entrants: 1,
    missingOfferWeeks: 1,
    recoveredOfferWeeks: 1,
    missingPeople: 1,
    recoveredPeople: 1,
    missingOfferWeeks28: 1,
    recoveredOfferWeeks28: 1,
    missingPeople28: 1,
    recoveredPeople28: 1,
    completedPeople28: 1,
    gainedMeeting: 1,
    newGainMeeting: 1,
  });
  expect(Object.values(result.afterShift).every((n) => n === 0)).toBe(true);
  expect({ budget, trial }).toEqual(before);
});

test("a failed offer can replace one missed week while a common meeting can close a queue without an extra offer", () => {
  const starts = [0, 0, 0, 0, 0, 0, 0, 0];
  const budget = history(starts, {
    0: [
      [0, 1, "declined"],
      [2, 3, "cancelled"],
    ],
    1: [[0, 4, "declined"]],
    3: [[2, 6]],
  });
  const trial = history(starts, {
    2: [[0, 5, "cancelled"]],
    3: [
      [2, 6],
      [0, 7, "noShow"],
    ],
  });
  const inspect = (id: number) =>
    guaranteeImpact(
      starts,
      starts.map((_, i) => i === id),
      budget,
      budget,
      trial,
      undefined,
    ).oneWindow;
  expect(inspect(0)).toMatchObject({
    missingOfferWeeks28: 2,
    recoveredOfferWeeks28: 2,
    missingPeople28: 1,
    recoveredPeople28: 1,
    completedPeople28: 0,
    offered28: 1,
    met28: 0,
  });
  expect(inspect(2)).toMatchObject({
    missingOfferWeeks28: 1,
    recoveredOfferWeeks28: 0,
    missingPeople28: 1,
    recoveredPeople28: 0,
    completedPeople28: 1,
    offered28: 1,
    met28: 1,
  });
});

test("exits stay in the cohort and never count as a recovery", () => {
  const arrival = [0, 0, 0, 0];
  const budget = history(arrival, { 1: [[0, 1]] }, 5);
  const trial = history(arrival, {}, 5, { 0: 2 });
  const r = guaranteeImpact(
    arrival,
    arrival.map(() => true),
    budget,
    budget,
    trial,
    undefined,
  );
  expect(r.all).toMatchObject({
    entrants: 4,
    missingOfferWeeks28: 2,
    missingPeople28: 2,
    recoveredPeople28: 0,
    completedPeople28: 0,
    lostMeeting: 2,
    newLossMeeting: 2,
    lostOffer: 2,
    newLossOffer: 2,
  });
});

test("reject invalid dates, unmatched first releases and corrupted histories before counting outcomes", () => {
  const starts = [0, 0, 0, 0];
  const one = starts.map(() => false);
  const fixed = history(starts, { 1: [[0, 1]] });
  const budget = history(starts, {
    1: [
      [0, 1],
      [2, 3],
    ],
  });
  const inspect = (week: number | undefined, b = budget, t = fixed) =>
    guaranteeImpact(starts, one, fixed, b, t, week);
  for (const bad of [undefined, -1, 0, 1.1, 2, 8, 9])
    expect(() => inspect(bad)).toThrow("INVALID_RELEASE");
  expect(() =>
    inspect(
      1,
      history(starts, {
        1: [
          [0, 2],
          [1, 3],
        ],
      }),
    ),
  ).toThrow("INVALID_RELEASE");
  expect(() =>
    inspect(
      1,
      history(starts, {
        1: [
          [0, 1, "declined"],
          [2, 3],
        ],
      }),
    ),
  ).toThrow("INVALID_RELEASE");
  expect(() => inspect(1, budget, history(starts, {}, 5))).toThrow(
    "INVALID_HORIZON",
  );
  expect(() => guaranteeImpact(starts, [], fixed, budget, fixed, 1)).toThrow(
    "INVALID_COHORT",
  );
  const broken = structuredClone(fixed);
  broken.completed[0] = -1;
  expect(() => inspect(1, budget, broken)).toThrow("INVALID_HISTORY");
  expect(() => inspect(1, broken)).toThrow("INVALID_HISTORY");
  expect(() => guaranteeImpact(starts, one, broken, budget, fixed, 1)).toThrow(
    "INVALID_HISTORY",
  );
});
