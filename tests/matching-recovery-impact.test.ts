import { expect, test } from "vitest";
import { type OfferResult, replay } from "../scripts/matching-research/dynamic";
import { recoveryImpact } from "../scripts/matching-research/recovery-impact";

type Offer = [number, number, OfferResult?];

function history(
  arrival: number[],
  plan: Record<number, Offer[]>,
  horizon = 9,
) {
  return replay(
    {
      arrival,
      initialWaitHours: arrival.map((_, i) => i),
      weeks: Array.from({ length: horizon }, (_, week) => ({
        withdrawals: [],
        cancellations: [],
        reconfirmed: arrival.flatMap((start, i) => (start <= week ? [i] : [])),
        edges: (plan[week] ?? []).map(([a, b]) => ({ a, b })),
      })),
    },
    5,
    (s) => s.reference,
    (week, a, b) =>
      plan[week].find(([x, y]) => x === a && y === b)?.[2] ?? "met",
  );
}

test("each possible change vs lossOnly has a unique explanation from fixed and protected histories", () => {
  // Each row represents fixed, protected opening, lossOnly, trial, in order.
  const changes = {
    "0001": "freshGain",
    "0101": "recoveredGain",
    "1001": "restoredPersistentLoss",
    "1101": "restoredNewLoss",
    "0010": "droppedNewGain",
    "0110": "droppedRetainedGain",
    "1010": "reintroducedLoss",
    "1110": "newLoss",
  } as const;
  const starts = [0, 0, 2, 2];
  const h = (hit: boolean, prior = false) =>
    history(starts, {
      1: prior ? [[0, 1]] : [],
      2: hit ? [[2, 3]] : [],
    });
  for (let i = 0; i < 16; i++) {
    const bits = i.toString(2).padStart(4, "0");
    const [f, p, l, t] = [...bits].map(Number);
    const r = recoveryImpact(
      starts,
      [false, false, true, false],
      h(!!f),
      h(!!p, true),
      h(!!l),
      h(!!t),
      1,
    );
    expect(r.later).toEqual(r.afterRelease);
    expect(r.oneWindow).toEqual(r.both);
    expect(r.both.entrants).toBe(1);
    expect(r.later.entrants).toBe(2);
    expect(r.later.met28).toBe(2 * t);
    expect(r.later.offered28).toBe(2 * t);
    for (const k of ["Offer", "Meeting"] as const) {
      for (const [pattern, label] of Object.entries(changes)) {
        expect(r.later[`${label}${k}`]).toBe(pattern === bits ? 2 : 0);
      }
      expect(r.both[`forgoneGain${k}`]).toBe(Number(!f && p && !l));
      expect(r.later[`gained${k}`]).toBe(!f && t ? 2 : 0);
      expect(r.later[`lost${k}`]).toBe(f && !t ? 2 : 0);
      expect(r.later[`gainedVsLossOnly${k}`]).toBe(!l && t ? 2 : 0);
      expect(r.later[`lostVsLossOnly${k}`]).toBe(l && !t ? 2 : 0);
      expect(r.later[`netVsLossOnly${k}`]).toBe(2 * (t - l));
    }
  }
});

test("recoveries require the same member and distinguish failed offers from meetings", () => {
  const starts = [0, 0, 1, 2, 5, 5, 5, 5];
  const fixed = history(starts, {});
  const previous = history(starts, { 1: [[0, 1]], 3: [[2, 3]], 5: [[4, 5]] });
  const trial = history(starts, {
    5: [
      [2, 3],
      [4, 5, "noShow"],
    ],
    8: [[6, 7]],
  });
  const before = structuredClone({ fixed, previous, trial });
  const r = recoveryImpact(
    starts,
    starts.map(() => false),
    fixed,
    previous,
    fixed,
    trial,
    1,
  );
  // Member 2 entered in the release week. The same day is just too late
  // for member 2 and the last eligible day for member 3.
  expect(r.later).toMatchObject({
    entrants: 6,
    forgoneGainMeeting: 4,
    recoveredGainMeeting: 1,
    recoveredGainOffer: 3,
    freshGainMeeting: 2,
  });
  expect(r.afterRelease.entrants).toBe(5);
  expect(r.afterRelease.forgoneGainMeeting).toBe(3);
  expect(r.finalIntake).toMatchObject({
    entrants: 4,
    met28: 2,
    offered28: 4,
    recoveredGainOffer: 2,
    recoveredGainMeeting: 0,
    freshGainMeeting: 2,
  });
  expect({ fixed, previous, trial }).toEqual(before);
});

test("a trial release does not create an after-release cohort when protected opening made none", () => {
  const starts = [0, 0, 2, 2];
  const fixed = history(starts, { 1: [[0, 1]] });
  const trial = history(starts, { 2: [[2, 3]] });
  const r = recoveryImpact(
    starts,
    starts.map(() => true),
    fixed,
    fixed,
    fixed,
    trial,
    undefined,
  );
  expect(Object.values(r.afterRelease).every((n) => n === 0)).toBe(true);
  expect(r.all).toMatchObject({
    newLossMeeting: 2,
    freshGainMeeting: 2,
    netVsLossOnlyMeeting: 0,
  });
});

test("reject malformed cohorts, broken histories, inconsistent horizons and invalid release anchors", () => {
  const starts = [0, 0, 0, 0];
  const one = starts.map(() => false);
  const fixed = history(starts, { 1: [[0, 1]] });
  const previous = history(starts, {
    1: [
      [0, 1],
      [2, 3],
    ],
  });
  const inspect = (week: number | undefined, prior = previous) =>
    recoveryImpact(starts, one, fixed, prior, fixed, fixed, week);
  expect(inspect(1).all.forgoneGainMeeting).toBe(2);
  for (const bad of [undefined, -1, 0, 1.5, 2, 8, 9])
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
  expect(() =>
    recoveryImpact(starts, [], fixed, previous, fixed, fixed, 1),
  ).toThrow("INVALID_COHORT");
  const short = history(starts, {}, 4);
  expect(() =>
    recoveryImpact(starts, one, fixed, previous, short, short, 1),
  ).toThrow("INVALID_HORIZON");
  const broken = structuredClone(fixed);
  broken.first[0] = -1;
  expect(() =>
    recoveryImpact(starts, one, fixed, previous, broken, fixed, 1),
  ).toThrow("INVALID_HISTORY");
});
