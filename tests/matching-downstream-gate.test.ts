import { expect, test } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import {
  downstreamGate,
  limits,
  type GuardRule,
} from "../scripts/matching-research/downstream";
import { replay, type Snapshot } from "../scripts/matching-research/dynamic";
import { reviewRoster } from "../scripts/matching-research/review-roster";
import {
  reviewSafeguards,
  type ShiftGate,
} from "../scripts/matching-research/review-safeguards";
import { reviewTiming } from "../scripts/matching-research/review-timing";

const forecast = (
  lostMeeting: number,
  gainedMeeting = 0.98,
  lostOffer = 0,
) => ({ lostMeeting, gainedMeeting, lostOffer });
const cut = {
  fraction: 0.65,
  benefitMin: 0.4,
  lossMax: 0.08,
  downstream: { maxLoss: 0.1, maxRatio: 0.1 },
  cautious: { maxLoss: 0.05, maxRatio: 0.05 },
};
const unused = (): never => {
  throw new Error("Unexpected model call or draw");
};
const none = { seen: 0, limit: 0, loss: 0, ratio: 0, control: 0, released: 0 };

test("cutoffs use the full selection rank after excluding excessive losses", () => {
  const selection = Array.from({ length: 10 }, (_, i) =>
    forecast((i + 1) / 100, i === 0 ? 0 : 0.98),
  );
  // Loss .01 has zero expected benefit and a ratio of .5. Ranking it
  // last moves the seventh smallest ratio to .08 and the fourth to .05.
  const original = structuredClone(selection);
  const expected = {
    fraction: 0.65,
    benefitMin: 0.98,
    lossMax: 0.07,
    downstream: { maxLoss: 0.08, maxRatio: 0.08 },
    cautious: { maxLoss: 0.06, maxRatio: 0.05 },
  };
  expect(limits(selection)).toEqual(expected);
  expect(selection).toEqual(original);
  expect(limits([...selection].reverse())).toEqual(expected);
  expect(() => limits([])).toThrow("EMPTY_SELECTION");
  expect(() => limits(Array<ReturnType<typeof forecast>>(4))).toThrow(
    "INVALID_FORECAST",
  );
});

test("identical scores on either side of an empirical cutoff receive identical decisions", () => {
  const tied = forecast(0.01, 0, 0.2);
  const same = limits(Array(10).fill(tied));
  // Half the offer risk dominates. The offset keeps a finite ratio of five.
  expect(same).toMatchObject({
    benefitMin: 0,
    lossMax: 0.1,
    downstream: { maxLoss: 0.1, maxRatio: 5 },
    cautious: { maxLoss: 0.1, maxRatio: 5 },
  });
  for (const rule of [
    "benefitOnly",
    "lossOnly",
    "downstream",
    "cautious",
  ] as const) {
    const vote = downstreamGate(rule, same, () => tied, unused);
    expect(vote.decide([], 7)).toBe(true);
    expect(vote.tally).toEqual({ ...none, seen: 1, released: 1 });
  }
  expect(limits([forecast(1, 0)]).downstream.maxRatio).toBe(50);
});

test("cutoffs are frozen at construction even if a caller changes the source", () => {
  const source = structuredClone(cut);
  const gate = downstreamGate(
    "downstream",
    source,
    () => forecast(0.11),
    unused,
  );
  const control = downstreamGate("random", source, unused, () => 0.65);
  source.downstream.maxLoss = 1;
  source.downstream.maxRatio = 50;
  source.fraction = 1;
  expect(gate.decide([], 1)).toBe(false);
  expect(gate.tally.loss).toBe(1);
  expect(control.decide([], 2)).toBe(false);
});

test("loss, ratio and release cap are distinct vetoes and a veto does not spend a review", () => {
  const proposals = [
    forecast(0.11, 0),
    forecast(0, 1, 0.21),
    forecast(0.05, 0.1),
    forecast(0.1),
  ];
  const gate = downstreamGate("downstream", cut, ([i]) => proposals[i], unused);
  expect([0, 1, 2, 3, 4].map((i) => gate.decide([i], i))).toEqual([
    false,
    false,
    false,
    true,
    false,
  ]);
  expect(gate.tally).toEqual({
    ...none,
    seen: 5,
    loss: 2,
    ratio: 1,
    limit: 1,
    released: 1,
  });
  const cautious = downstreamGate(
    "cautious",
    cut,
    ([loss]) => forecast(loss),
    unused,
  );
  expect(cautious.decide([0.06], 1)).toBe(false);
  expect(cautious.decide([0.05], 4)).toBe(true);
  expect(cautious.tally).toEqual({ ...none, seen: 2, loss: 1, released: 1 });
});

test("only the second-release variant can approve twice, with both forecasts passing the same tests", () => {
  const gate = downstreamGate(
    "allowSecond",
    cut,
    ([loss]) => forecast(loss),
    unused,
  );
  expect(gate.decide([0.08], 1)).toBe(true);
  expect(gate.decide([0.11], 3)).toBe(false);
  expect(gate.decide([0.1], 6)).toBe(true);
  expect(gate.decide([], 7)).toBe(false);
  expect(gate.tally).toEqual({
    ...none,
    seen: 4,
    released: 2,
    limit: 1,
    loss: 1,
  });
});

test("each control uses only the intended signal and respects the first release", () => {
  const first = downstreamGate("firstOnly", cut, unused, unused);
  expect(first.decide([], 0)).toBe(true);
  expect(first.decide([], 2)).toBe(false);
  const late = downstreamGate("lateOnly", cut, unused, unused);
  const draws = [cut.fraction, cut.fraction - 0.001];
  const random = downstreamGate(
    "random",
    cut,
    unused,
    () => draws.shift() ?? unused(),
  );
  const loss = downstreamGate(
    "lossOnly",
    cut,
    ([p]) => forecast(0, 0, p),
    unused,
  );
  const benefit = downstreamGate(
    "benefitOnly",
    cut,
    ([p]) => forecast(1, p),
    unused,
  );
  expect(late.decide([], 4)).toBe(false);
  expect(late.decide([], 5)).toBe(true);
  expect(random.decide([], 1)).toBe(false);
  expect(random.decide([], 3)).toBe(true);
  expect(loss.decide([0.161], 0)).toBe(false);
  expect(loss.decide([0.16], 1)).toBe(true);
  expect(benefit.decide([0.399], 2)).toBe(false);
  expect(benefit.decide([0.4], 3)).toBe(true);
  for (const gate of [late, random, loss, benefit]) {
    expect(gate.decide([], 7)).toBe(false);
    expect(gate.tally).toEqual({
      ...none,
      seen: 3,
      control: 1,
      released: 1,
      limit: 1,
    });
  }
});

test("invalid forecasts, draws and out-of-order calls cannot consume a week", () => {
  for (const name of ["lostMeeting", "lostOffer", "gainedMeeting"] as const) {
    for (const x of [-0.01, 1.01, Infinity, NaN]) {
      const bad = { ...forecast(0), [name]: x };
      expect(() => limits([bad])).toThrow("INVALID_FORECAST");
      const gate = downstreamGate(
        "downstream",
        cut,
        ([retry]) => (retry ? forecast(0) : bad),
        unused,
      );
      expect(() => gate.decide([], 1)).toThrow("INVALID_FORECAST");
      expect(gate.tally).toEqual(none);
      expect(gate.decide([1], 1)).toBe(true);
    }
  }
  for (const x of [-0.1, 1, Infinity, NaN]) {
    let draw = x;
    const gate = downstreamGate("random", cut, unused, () => draw);
    expect(() => gate.decide([], 3)).toThrow("INVALID_DRAW");
    expect(gate.tally).toEqual(none);
    draw = 0;
    expect(gate.decide([], 3)).toBe(true);
  }
  const gate = downstreamGate("lateOnly", cut, unused, unused);
  expect(gate.decide([], 2)).toBe(false);
  for (const t of [-1, 0, 2, 3.5, 8, NaN, Infinity])
    expect(() => gate.decide([], t)).toThrow("INVALID_WEEK");
  expect(gate.tally).toEqual({ ...none, control: 1, seen: 1 });
  expect(gate.decide([], 7)).toBe(true);
});

test("unknown rules and malformed probability or ratio bounds fail closed", () => {
  expect(() => downstreamGate("bad" as GuardRule, cut, unused, unused)).toThrow(
    "INVALID_RULE",
  );
  for (const x of [-0.1, 1.01, Infinity, NaN]) {
    for (const field of ["fraction", "lossMax", "benefitMin"])
      expect(() =>
        downstreamGate("downstream", { ...cut, [field]: x }, unused, unused),
      ).toThrow("INVALID_LIMITS");
    for (const rule of ["downstream", "cautious"] as const) {
      for (const value of [{ maxLoss: x }, { maxRatio: x * 50 }]) {
        const bad = { ...cut, [rule]: { ...cut[rule], ...value } };
        expect(() => downstreamGate(rule, bad, unused, unused)).toThrow(
          "INVALID_LIMITS",
        );
      }
    }
  }
});

const pair = (a: number, b: number) => ({ a, b });
const ab = pair(0, 1),
  cd = pair(2, 3),
  ce = pair(2, 4),
  df = pair(3, 5);
const reference = (s: Snapshot) => s.reference;
function snapshots(
  week: number,
  ids: number[],
  edges: Pair[] = [ab, cd],
  deferred: number[] = [],
) {
  const snapshot = (capacity: number): Snapshot => ({
    ids,
    edges,
    week,
    capacity,
    deferred,
    waits: ids.map(() => 0),
    reference: waitReference(ids.length, edges, capacity).batch,
  });
  return [snapshot(1), snapshot(2)] as const;
}

test("the gate can never rescue an extension that violates existing hard checks", () => {
  const ids = [0, 1, 2, 3, 4, 5, 6];
  const guard = reviewSafeguards("protected", reference, unused);
  for (const inputs of [
    snapshots(0, ids, [ab, cd, ce]),
    snapshots(0, ids, [ab, cd, ce, df, pair(4, 6), pair(5, 6)]),
    snapshots(0, ids, [ab, cd], [4]),
  ])
    expect(guard.authorize(...inputs)).toBe(false);
  expect(guard.summary(ids.map(() => -1))).toMatchObject({
    stranded: 1,
    joint: 1,
    earlierClaims: 1,
  });
  expect(guard.gateVetoes).toBe(0);
  const alternate = reviewSafeguards(
    "protected",
    (s) => (s.capacity === 1 ? [ab] : [pair(0, 2), pair(1, 3)]),
    unused,
  );
  expect(
    alternate.authorize(...snapshots(0, ids, [ab, cd, pair(0, 2), pair(1, 3)])),
  ).toBe(false);
  expect(alternate.summary(ids.map(() => -1)).changedBatch).toBe(1);
});

test("gate inputs are disposable copies and offer memory follows stable IDs through a readiness gap", () => {
  const past: boolean[][] = [];
  const guard = reviewSafeguards(
    "protected",
    reference,
    (s, ordinary, extra, offered) => {
      past.push([...offered]);
      expect(ordinary).toEqual([ab]);
      expect(extra).toEqual(cd);
      s.ids.reverse();
      s.edges.length = 0;
      s.reference[0].a = 20;
      ordinary[0].b = 30;
      extra.a = 10;
      offered.fill(true);
      return s.week === 2;
    },
  );
  const first = snapshots(0, [9, 8, 7, 6]);
  const untouched = structuredClone(first);
  expect(guard.authorize(...first)).toBe(false);
  expect(first).toEqual(untouched);
  expect(guard.choose(first[0])).toEqual([ab]);
  guard.observe(0, 8, 9, "declined");
  const [gap] = snapshots(1, [2, 3], [ab]);
  expect(guard.choose(gap)).toEqual([ab]);
  guard.observe(1, 2, 3, "cancelled");
  const last = snapshots(2, [8, 6, 2, 7, 9, 3]);
  const before = structuredClone(last);
  expect(guard.authorize(...last)).toBe(true);
  expect(last).toEqual(before);
  expect(past).toEqual([
    [false, false, false, false],
    [true, false, true, false, true, true],
  ]);
  expect(guard.choose(last[1])).toEqual([ab, cd]);
  guard.observe(2, 6, 8, "met");
  guard.observe(2, 2, 7, "noShow");
  expect(guard.releases).toEqual([
    { week: 2, recipients: [2, 7], neighbors: [] },
  ]);
  expect(guard.gateVetoes).toBe(1);
  expect(guard.summary(Array(10).fill(-1))).toMatchObject({
    failedExtra: 1,
    claims: 2,
    unresolved: 2,
  });
});

test("gate configuration and the vote must be valid before approval", () => {
  expect(() => reviewSafeguards("anchored", reference, () => true)).toThrow(
    "INVALID_GATE",
  );
  for (const input of [false, 0, {}, true])
    expect(() =>
      reviewSafeguards("protected", reference, input as ShiftGate),
    ).toThrow("INVALID_GATE");
  const invalid = reviewSafeguards(
    "protected",
    reference,
    () => 1 as unknown as boolean,
  );
  const next = snapshots(0, [1, 2, 3, 4]);
  expect(() => invalid.authorize(...next)).toThrow("INVALID_GATE");
  expect(invalid.gateVetoes).toBe(0);
  expect(invalid.releases).toEqual([]);
  expect(invalid.choose(next[0])).toEqual([ab]);
});

test.each([true, false])(
  "a deferred credit keeps its original lifetime, eventual approval %s",
  (allow) => {
    const gate = downstreamGate(
      "downstream",
      cut,
      ([t]) => forecast(allow && t === 3 ? 0.01 : 0.5),
      unused,
    );
    const guard = reviewSafeguards("protected", reference, (s) =>
      gate.decide([s.week], s.week),
    );
    const roster = reviewRoster(0, 8, "open");
    const timing = reviewTiming(roster, guard.authorize);
    const ids = Array.from({ length: 12 }, (_, i) => i);
    const tape = {
      arrival: ids.map(() => 0),
      initialWaitHours: ids.map(() => 0),
      weeks: roster.map((_, t) => ({
        withdrawals: [],
        cancellations: [],
        reconfirmed: ids,
        edges: Array.from({ length: t === 0 ? 2 : 4 }, (_, i) =>
          pair(i, 4 + ((t + i) % 8)),
        ),
      })),
    };
    const history = replay(
      tape,
      timing.staffing,
      guard.choose,
      (week, a, b) => {
        guard.observe(week, a, b, "declined");
        return "declined";
      },
    );
    const used = Number(allow);
    expect(timing.log.map((r) => r.balance)).toEqual([1, 1, 1, 0, 0, 0, 0, 0]);
    expect(timing.log[3]).toMatchObject({ released: used, expired: 1 - used });
    expect(timing.log[4].unusedDemand).toBe(1);
    expect(history.rounds.map((r) => r.selected.length)).toEqual([
      2,
      3,
      3,
      3 + used,
      3,
      3,
      3,
      3,
    ]);
    expect(guard.gateVetoes).toBe(3 - used);
    expect(gate.tally).toEqual({
      ...none,
      seen: 3,
      loss: 3 - used,
      released: used,
    });
    expect(guard.summary(history.withdrawn)).toMatchObject({
      failedExtra: used,
      claims: 2 * used,
    });
  },
);
