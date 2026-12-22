import { expect, test } from "vitest";
import { downstreamImpact } from "../scripts/matching-research/downstream-impact";
import { replay, type OfferResult } from "../scripts/matching-research/dynamic";
import type { Release } from "../scripts/matching-research/review-safeguards";
import { shiftImpact } from "../scripts/matching-research/shift-impact";

type Offer = [number, number, OfferResult?];

function history(
  arrival: number[],
  plan: Record<number, Offer[]>,
  horizon = 9,
) {
  const schedule = {
    arrival,
    initialWaitHours: arrival.map((_, i) => i),
    weeks: Array.from({ length: horizon }, (_, t) => ({
      withdrawals: [],
      cancellations: [],
      reconfirmed: arrival.flatMap((start, i) => (start <= t ? [i] : [])),
      edges: (plan[t] ?? []).map(([a, b]) => ({ a, b })),
    })),
  };
  return replay(
    schedule,
    5,
    (s) => s.reference,
    (t, a, b) => plan[t].find(([x, y]) => x === a && y === b)?.[2] ?? "met",
  );
}

const release = (week: number, a: number, b: number): Release => ({
  week,
  recipients: [a, b],
  neighbors: [],
});

test("a third replay distinguishes prevented, persistent and new losses from retained, forgone and new gains", () => {
  const starts = [0, 0, 1, 1, 2, 2, 5, 5, 2, 2, 5, 5, 0, 0, 1, 1, 0, 0];
  const one = starts.map((_, i) => i % 2 === 0);
  const fixed = history(starts, {
    0: [[0, 1]],
    2: [[2, 3]],
    3: [[4, 5]],
    7: [[6, 7]],
  });
  const previous = history(starts, {
    0: [[0, 1]],
    1: [[12, 13]],
    2: [[2, 3]],
    4: [[8, 9]],
    6: [[10, 11]],
  });
  const trial = history(starts, {
    0: [[0, 1]],
    1: [[12, 13]],
    3: [[4, 5]],
    4: [
      [8, 9],
      [14, 15],
    ],
  });
  const releases = [release(1, 12, 13), release(6, 10, 11)];
  const before = structuredClone({ fixed, previous, trial, releases });
  const report = downstreamImpact(
    starts,
    one,
    fixed,
    previous,
    trial,
    releases,
  );
  expect(report.all).toMatchObject({
    entrants: 18,
    afterReleaseEntrants: 8,
    previousLostMeeting: 4,
    avoidedMeeting: 2,
    persistedMeeting: 2,
    newLossMeeting: 2,
    retainedGainMeeting: 4,
    forgoneGainMeeting: 2,
    newGainMeeting: 2,
    previousLostOffer: 4,
    avoidedOffer: 2,
    persistedOffer: 2,
    newLossOffer: 2,
    retainedGainOffer: 4,
    forgoneGainOffer: 2,
    newGainOffer: 2,
    previousLostMeetingAfterRelease: 4,
    previousLostMeetingPresent: 0,
    avoidedMeetingAfterRelease: 2,
    avoidedMeetingPresent: 0,
    previousLostOfferDownstream: 4,
    previousLostOfferOnRelease: 0,
    avoidedOfferDownstream: 2,
    avoidedOfferOnRelease: 0,
  });
  expect(report.finalIntake).toMatchObject({
    entrants: 4,
    afterReleaseEntrants: 4,
    persistedOffer: 2,
    forgoneGainMeeting: 2,
    previousLostMeetingAfterRelease: 2,
    avoidedMeeting: 0,
  });
  expect(report.both).toMatchObject({
    entrants: 6,
    avoidedOffer: 1,
    persistedOffer: 1,
    newLossOffer: 1,
    retainedGainOffer: 1,
    forgoneGainOffer: 1,
    newGainOffer: 1,
  });
  const old = shiftImpact(starts, one, fixed, previous);
  const current = shiftImpact(starts, one, fixed, trial);
  for (const name of [
    "all",
    "later",
    "oneWindow",
    "both",
    "finalIntake",
  ] as const) {
    const g = report[name];
    for (const k of ["Offer", "Meeting"] as const) {
      expect(g[`newLoss${k}Present`] + g[`newLoss${k}AfterRelease`]).toBe(
        g[`newLoss${k}`],
      );
      expect(g[`previousLost${k}`]).toBe(old[name][`lost${k}`]);
      expect(g[`avoided${k}`] + g[`persisted${k}`]).toBe(old[name][`lost${k}`]);
      expect(g[`newLoss${k}`] + g[`persisted${k}`]).toBe(
        current[name][`lost${k}`],
      );
      expect(g[`retainedGain${k}`] + g[`forgoneGain${k}`]).toBe(
        old[name][`gained${k}`],
      );
      expect(g[`retainedGain${k}`] + g[`newGain${k}`]).toBe(
        current[name][`gained${k}`],
      );
    }
  }
  expect({ fixed, previous, trial, releases }).toEqual(before);
});

test("same-week partner substitutions count for first divergence even when nobody loses a first offer", () => {
  const starts = [1, 0, 2, 1];
  const fixed = history(starts, {
    2: [
      [0, 2],
      [1, 3],
    ],
  });
  const previous = history(starts, {
    1: [[0, 1, "noShow"]],
    2: [[2, 3, "declined"]],
  });
  const trial = history(starts, {
    2: [[0, 2]],
    3: [[1, 3, "cancelled"]],
  });
  const report = downstreamImpact(
    starts,
    [true, false, true, false],
    fixed,
    previous,
    trial,
    [release(1, 1, 0)],
  );
  expect(report.all).toMatchObject({
    afterReleaseEntrants: 1,
    previousLostOffer: 0,
    previousLostMeeting: 4,
    previousLostMeetingPresent: 3,
    previousLostMeetingAfterRelease: 1,
    previousLostMeetingOnRelease: 2,
    previousLostMeetingDownstream: 2,
    avoidedMeeting: 2,
    avoidedMeetingPresent: 1,
    avoidedMeetingAfterRelease: 1,
    avoidedMeetingOnRelease: 1,
    avoidedMeetingDownstream: 1,
    persistedMeeting: 2,
  });
  expect(report.both).toMatchObject({
    entrants: 2,
    previousLostMeetingOnRelease: 1,
    previousLostMeetingDownstream: 1,
    avoidedMeeting: 2,
    persistedMeeting: 0,
    avoidedOffer: 0,
  });
});

test("first release is a shared anchor even when an entrant arrives in the second release week", () => {
  const starts = [0, 0, 1, 2, 4, 4];
  const fixed = history(starts, { 4: [[2, 3]] });
  const previous = history(starts, { 1: [[0, 1]], 4: [[4, 5]], 5: [[2, 3]] });
  const trial = history(starts, { 3: [[2, 3, "cancelled"]] });
  const report = downstreamImpact(
    starts,
    starts.map(() => true),
    fixed,
    previous,
    trial,
    [release(1, 0, 1), release(4, 4, 5)],
  );
  // Both members have a later offer at week five. Only person 2 misses
  // their own four-round window. The trial restores their first offer alone.
  expect(report.all).toMatchObject({
    afterReleaseEntrants: 3,
    previousLostOffer: 1,
    previousLostMeeting: 1,
    previousLostMeetingAfterRelease: 0,
    previousLostMeetingPresent: 1,
    previousLostOfferDownstream: 1,
    previousLostOfferOnRelease: 0,
    avoidedOffer: 1,
    avoidedOfferPresent: 1,
    avoidedOfferDownstream: 1,
    avoidedMeeting: 0,
    persistedMeeting: 1,
    newLossMeeting: 1,
  });
});

test("no previous shift leaves an empty split even if the new policy changes outcomes", () => {
  const starts = [0, 0, 1, 1];
  const fixed = history(starts, { 0: [[0, 1]] });
  const trial = history(starts, { 1: [[2, 3]] });
  const report = downstreamImpact(
    starts,
    [false, false, false, false],
    fixed,
    fixed,
    trial,
    [],
  );
  expect(report.all).toMatchObject({
    entrants: 4,
    afterReleaseEntrants: 0,
    newLossOfferPresent: 2,
    newLossOfferAfterRelease: 0,
    newLossMeetingPresent: 2,
    newLossMeetingAfterRelease: 0,
    newGainOfferAfterRelease: 0,
    newGainMeetingAfterRelease: 0,
    previousLostOffer: 0,
    newLossOffer: 2,
    newGainOffer: 2,
    previousLostMeeting: 0,
    avoidedMeeting: 0,
    newLossMeeting: 2,
    newGainMeeting: 2,
  });
  expect(Object.values(report.oneWindow).every((v) => v === 0)).toBe(true);
});

test("reject malformed cohorts, mismatched histories and releases that cannot describe the prior decisions", () => {
  const starts = [0, 0, 1, 1, 2, 2],
    one = starts.map(() => true);
  const fixed = history(starts, {});
  const previous = history(starts, { 1: [[0, 1]], 2: [[2, 3]] });
  const first = release(1, 0, 1),
    second = release(2, 2, 3);
  const inspect = (releases: Release[]) =>
    downstreamImpact(starts, one, fixed, previous, fixed, releases);
  expect(() =>
    downstreamImpact(starts, [], fixed, previous, fixed, [first, second]),
  ).toThrow("INVALID_COHORT");
  expect(() =>
    downstreamImpact(starts, one, fixed, previous, history(starts, {}, 6), [
      first,
      second,
    ]),
  ).toThrow("INVALID_HORIZON");
  const wrong = structuredClone(previous);
  wrong.completed[0] = -1;
  expect(() =>
    downstreamImpact(starts, one, fixed, wrong, fixed, [first, second]),
  ).toThrow("INVALID_HISTORY");
  for (const bad of [
    [],
    [second],
    [second, first],
    [first, first],
    [release(-1, 0, 1)],
    [release(10, 0, 1)],
    [release(1, 0, 2)],
    [{ ...first, recipients: [1] }],
    [{ ...first, neighbors: [0] }],
    [{ ...first, neighbors: [2, 2] }],
    [{ ...first, neighbors: [4] }],
    [first, { ...second, neighbors: [1] }],
  ])
    expect(() => inspect(bad)).toThrow("INVALID_RELEASE");
  expect(inspect([first, second]).all.forgoneGainMeeting).toBe(4);
});

test("the first release must identify the added pair and preserve ordinary offers", () => {
  const starts = [0, 0, 0, 0];
  const fixed = history(starts, { 1: [[0, 1]] });
  const previous = history(starts, {
    1: [
      [0, 1],
      [2, 3],
    ],
  });
  const compare = (r: Release) =>
    downstreamImpact(
      starts,
      starts.map(() => true),
      fixed,
      previous,
      fixed,
      [r],
    );
  expect(() => compare(release(1, 0, 1))).toThrow("INVALID_RELEASE");
  expect(compare(release(1, 2, 3)).all.forgoneGainOffer).toBe(2);
  const contradicted = history(starts, { 1: [[0, 1, "declined"]] });
  expect(() =>
    downstreamImpact(
      starts,
      starts.map(() => true),
      fixed,
      contradicted,
      fixed,
      [],
    ),
  ).toThrow("INCONSISTENT_LOSS");
});

test("later entry splits use previous's first release even for trial-only losses and gains", () => {
  const starts = [0, 0, 1, 2, 2, 2, 2, 2, 2, 2];
  const fixed = history(starts, { 2: [[2, 3]] });
  const previous = history(starts, {
    1: [[0, 1]],
    2: [[2, 3]],
    3: [
      [4, 5],
      [6, 7],
    ],
  });
  const trial = history(starts, {
    2: [[0, 1]],
    3: [
      [4, 5],
      [8, 9],
    ],
  });
  const report = downstreamImpact(
    starts,
    starts.map((_, i) => i % 2 === 1),
    fixed,
    previous,
    trial,
    [release(1, 0, 1)],
  );
  for (const k of ["Offer", "Meeting"] as const) {
    // Members 2 and 3 arrive on opposite sides of the release boundary.
    expect(report.all[`newLoss${k}Present`]).toBe(1);
    expect(report.all[`newLoss${k}AfterRelease`]).toBe(1);
    expect(report.all[`retainedGain${k}`]).toBe(4);
    expect(report.all[`retainedGain${k}AfterRelease`]).toBe(2);
    expect(report.all[`forgoneGain${k}AfterRelease`]).toBe(2);
    expect(report.all[`newGain${k}AfterRelease`]).toBe(2);
    expect(report.both[`newLoss${k}Present`]).toBe(0);
    expect(report.both[`newLoss${k}AfterRelease`]).toBe(1);
    expect(report.both[`retainedGain${k}AfterRelease`]).toBe(1);
    expect(report.both[`forgoneGain${k}AfterRelease`]).toBe(1);
    expect(report.both[`newGain${k}AfterRelease`]).toBe(1);
  }
});
