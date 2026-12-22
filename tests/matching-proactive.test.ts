import { expect, test } from "vitest";
import {
  waitReference,
  type Pair,
} from "../scripts/matching-research/allocator";
import type { Calibrator } from "../scripts/matching-research/calibration";
import {
  replay,
  type Snapshot,
  type Staffing,
} from "../scripts/matching-research/dynamic";
import type { Schedule } from "../scripts/matching-research/dynamic-fixtures";
import type { Member } from "../scripts/matching-research/preferences";
import {
  floatingSlots,
  opportunityCredits,
  proactiveMatching,
  reachesAnother,
  targetedReview,
  type PriorityRule,
} from "../scripts/matching-research/proactive";
import {
  optimizeProtected,
  protectedMatching,
} from "../scripts/matching-research/protected";
import {
  OpportunityHistory,
  type OpportunityRecord,
} from "../scripts/matching-research/underserved";

const pair = (a: number, b: number): Pair => ({ a, b });
const ab = pair(0, 1),
  ac = pair(0, 2),
  bd = pair(1, 3),
  cd = pair(2, 3),
  ef = pair(4, 5);
const counts = (misses = 0, outside = 0, noOption = 0): OpportunityRecord => ({
  misses,
  outside,
  noOption,
});
const signal = (group = 0, constrained = false) => ({ group, constrained });
const model: Calibrator = {
  firstPool: 1000,
  runs: 30,
  bins: [10, 40, 20, 30, 50, 60].map((p) => ({
    offered: 98,
    cancelled: p - 1,
    probability: p / 100,
  })),
};

// Every eligible edge has equal, complete fit unless a test removes evidence.
function member(index: number): Member {
  const id = String(index);
  const evidence = {
    confirmedAt: 0,
    matchingAt: 0,
    sourceExpiresAt: 1,
    matchingUntil: null,
    revoked: false,
  };
  return {
    id,
    revision: 1,
    facts: { marriage: { ...evidence, value: "Yes" } },
    preferences: {
      owner: id,
      revision: 1,
      entries: { marriage: { ...evidence, accepts: ["Yes"], weight: 1 } },
    },
  };
}

function snapshot(edges: Pair[], capacity = 1, week = 0): Snapshot {
  const ids = [0, 1, 2, 3, 4, 5];
  return {
    week,
    ids,
    edges,
    capacity,
    waits: ids.map((i) => 6 - i),
    deferred: [],
    reference: waitReference(ids.length, edges, capacity).batch,
  };
}

test("credit thresholds distinguish feasible misses, outside misses and weeks without options", () => {
  const prior = [
    counts(2, 1),
    counts(3, 2),
    counts(1, 1, 2),
    counts(0, 0, 3),
    counts(140, 130),
  ];
  const signals = prior.map((_, i) => signal(0, i !== 1));
  const credits = (rule?: PriorityRule) =>
    opportunityCredits(prior, signals, rule);
  expect(credits()).toEqual([2, 3, 0, 0, 100]);
  expect(credits({ population: "outside" })).toEqual([0, 2, 0, 0, 100]);
  expect(credits({ population: "oneWindow" })).toEqual([2, 0, 0, 0, 100]);
  expect(credits({ population: "includingGaps", threshold: 3 })).toEqual([
    0, 3, 3, 3, 100,
  ]);
  expect(credits({ threshold: 1 })).toEqual([2, 3, 1, 0, 100]);
  expect(opportunityCredits([], [])).toEqual([]);
});

test("invalid counts, signals, populations and thresholds fail before prioritization", () => {
  const signals = [signal()];
  for (const threshold of [0, -1, NaN, 1.5, Infinity, 2 ** 53])
    expect(() =>
      opportunityCredits([counts()], signals, { threshold }),
    ).toThrow("INVALID_PRIORITY_RULE");
  expect(() =>
    opportunityCredits([counts()], signals, {
      population: "any",
    } as unknown as PriorityRule),
  ).toThrow("INVALID_PRIORITY_RULE");
  for (const prior of [
    [],
    Array<OpportunityRecord>(1),
    [counts(1, 2)],
    [counts(-1)],
    [counts(1, -1)],
    [counts(1.5)],
    [counts(2, 0.5)],
    [counts(0, 0, NaN)],
    [counts(Infinity)],
    [counts(Number.MAX_SAFE_INTEGER, 0, 1)],
  ])
    expect(() => opportunityCredits(prior, signals)).toThrow("INVALID_HISTORY");
  expect(() =>
    opportunityCredits([counts()], Array<(typeof signals)[number]>(1)),
  ).toThrow("INVALID_HISTORY");
});

test("two slots can reach a repeat outsider without extra staff or displacement of overdue people", () => {
  // Person 10 has an edge each week but is outside all three wait references.
  // In week 2, 0 and 1 have waited 336h. Changing both pairs can include 10
  // while retaining them. Displaced 12 can still meet 13, 14 or 15.
  const week = (reconfirmed: number[], edges: Pair[]) => ({
    reconfirmed,
    edges,
    withdrawals: [],
    cancellations: [],
  });
  const tape: Schedule = {
    arrival: Array.from({ length: 17 }, (_, i) => (i < 11 ? 0 : 2)),
    initialWaitHours: Array(17).fill(0),
    weeks: [
      week([2, 3, 4, 5, 10], [cd, ef, pair(2, 10)]),
      week([6, 7, 8, 9, 10], [pair(6, 7), pair(8, 9), pair(6, 10)]),
      week(
        [0, 1, 10, 11, 12, 13, 14, 15, 16],
        [
          ab,
          pair(0, 11),
          pair(1, 10),
          pair(11, 12),
          pair(12, 13),
          pair(12, 14),
          pair(12, 15),
          pair(13, 14),
          pair(15, 16),
        ],
      ),
    ],
  };
  const history = new OpportunityHistory();
  const result = replay(tape, 2, (s) => {
    const people = s.ids.map(member);
    const context = s.ids.map(() => signal());
    const prior = history.prior(s);
    const index = s.ids.indexOf(10);
    expect(prior[index]).toEqual(counts(s.week, s.week));
    expect(s.reference.flatMap(({ a, b }) => [a, b])).not.toContain(index);
    expect(protectedMatching(s, people, 0, context, model)).toEqual(
      s.reference,
    );
    const selected = proactiveMatching(s, people, 0, context, model, prior, {
      population: "outside",
    });
    history.record(s, selected);
    return selected;
  });
  expect(result.first[10]).toBe(2);
  expect(result.rounds.map((r) => r.selected.length)).toEqual([2, 2, 2]);
  expect(result.rounds[2]).toMatchObject({
    selected: [pair(0, 11), pair(1, 10)],
    displaced: [12],
    jointlyMissed: [],
    remainingCapacityLoss: 0,
  });
});

test("credit cannot override two exits, deferral, overdue waits, access or missing evidence", () => {
  const graph = [ab, ac, cd, bd, pair(1, 4), pair(1, 5)];
  const base = snapshot(graph);
  const prior = base.ids.map((i) => (i === 2 ? counts(2, 2) : counts()));
  function plan(s = base, protectedB = false, missing = -1) {
    const people = s.ids.map(member);
    if (missing >= 0) people[missing].preferences = null;
    return proactiveMatching(
      s,
      people,
      0,
      s.ids.map((i) => signal(0, protectedB && i === 1)),
      model,
      prior,
    );
  }
  expect(plan()).toEqual([ac]);
  // Without BF, two withdrawals could leave B without D and E.
  expect(plan(snapshot(graph.slice(0, -1)))).toEqual([ab]);
  expect(plan({ ...base, deferred: [1] })).toEqual([ab]);
  expect(plan({ ...base, waits: [337, 336, 4, 3, 2, 1] })).toEqual([ab]);
  expect(plan(base, true)).toEqual([ab]);
  for (const missing of [1, 2])
    expect(plan(base, false, missing)).toEqual([ab]);
});

const ce = pair(2, 4),
  df = pair(3, 5),
  dg = pair(3, 6),
  dh = pair(3, 7);
const gh = pair(6, 7),
  ij = pair(8, 9);

// AB is the ordinary slot. CD is the wait reference for a transferred
// slot. C has only one window and E missed the first two references.
function transferred(edges = [ab, cd, ce, ef, df, dg, dh]) {
  const ids = Array.from({ length: 10 }, (_, i) => i);
  const s: Snapshot = {
    week: 2,
    capacity: 2,
    ids,
    edges,
    deferred: [],
    waits: ids.map(() => 336),
    reference: waitReference(ids.length, edges, 2).batch,
  };
  const people = ids.map(member);
  const context = ids.map((i) => signal(Number(i === 4), i === 2));
  const prior = ids.map((i) => (i === 4 ? counts(2, 2) : counts()));
  const ordinary = () => proactiveMatching(s, people, 0, context, model, prior);
  const review = (protectTwo?: boolean) =>
    targetedReview(s, people, 0, context, model, prior, protectTwo);
  return { s, people, context, prior, ordinary, review };
}

test("targeted review changes only the last pair and needs a repeat outsider", () => {
  const { s, review, ordinary, prior } = transferred();
  expect(s.reference).toEqual([ab, cd]);
  expect(ordinary()).toEqual([ab, cd]);
  // D's 336-hour priority is relaxed. D still has F, G and H as options.
  expect(review()).toEqual([ab, ce]);
  prior[4] = counts(2, 1);
  expect(review()).toEqual([ab, cd]);
  prior[4] = counts(2, 2);
  // D has positive credit, even though neither miss was outside.
  prior[3] = counts(2, 0);
  expect(review()).toEqual([ab, cd]);
});

test("targeted review keeps single-window places and rejects worse calibrated odds", () => {
  const { context, review } = transferred();
  // C retains the slot and gains from 0.7 survival on CD to 0.8 on CE.
  expect(review()).toEqual([ab, ce]);
  context[4] = signal();
  expect(review()).toEqual([ab, ce]);
  context[3] = signal(1);
  // CD now offers C 0.8 while CE offers 0.7.
  expect(review()).toEqual([ab, cd]);
  context[3] = signal(0, true);
  context[4] = signal(1);
  // Even improved odds for C cannot compensate for removing D.
  expect(review()).toEqual([ab, cd]);
});

test("targeted review freezes for unrelated deferrals or incomplete evidence", () => {
  const pending = transferred();
  pending.s.deferred = [8];
  expect(pending.review()).toEqual([ab, cd]);
  for (const missing of [0, 3, 4]) {
    const { people, review } = transferred();
    people[missing].preferences = null;
    expect(review()).toEqual([ab, cd]);
  }
});

test("joint-only review can accept two remaining alternatives but still requires a full continuation", () => {
  // Removing F and G after CE strands D.
  const fragile = transferred([ab, cd, ce, ef, df, dg]);
  expect(fragile.review()).toEqual([ab, cd]);
  expect(fragile.review(false)).toEqual([ab, ce]);
  // FG keeps the maximum possible after CE. D can only meet B or C,
  // both already selected, so even joint-only review must decline.
  const stranded = transferred([ab, cd, ce, ef, bd, pair(5, 6)]);
  expect(stranded.review(false)).toEqual([ab, cd]);
  // D has three fallbacks, but CE isolates F and destroys a perfect matching.
  const losesPair = transferred([ab, cd, ce, ef, dg, dh, pair(3, 8), gh, ij]);
  expect(losesPair.review()).toEqual([ab, cd]);
  expect(losesPair.review(false)).toEqual([ab, cd]);
});

test("two displaced people still need fallbacks after one of them withdraws", () => {
  const edges = [ab, cd, ef, pair(2, 6), pair(3, 8), pair(3, 9), gh, ij];
  const fragile = transferred(edges);
  const robust = transferred([...edges, pair(2, 7)]);
  for (const trial of [fragile, robust]) trial.context[2] = signal();
  // C and D can meet each other after EF. Losing D and G simultaneously
  // leaves C needing H, which is only possible in the second graph.
  expect(fragile.review(false)).toEqual([ab, ef]);
  expect(fragile.review()).toEqual([ab, cd]);
  expect(robust.review()).toEqual([ab, ef]);
});

test("alternative cancellation estimates can rerank offers but cannot lower calibrated access", () => {
  const s = snapshot([ab, cd, ac, bd], 2);
  const context = s.ids.map((i) => signal(i, i === 0 || i === 2));
  const rated = s.edges.map((edge) => ({ ...edge, fit: 1 }));
  // The challenger predicts survival 0 for AB and CD and 1 for AC and BD.
  // The historical model gives AC 0.5, below A's and C's floors of 0.8.
  const fake = [0, 0, 1, 0, 0, 0];
  const choose = (
    access: "none" | "individual",
    rankingCancellation?: number[],
  ) =>
    optimizeProtected(s.waits, rated, 2, [], context, model, {
      access,
      rankingCancellation,
    });
  expect(choose("none")).toEqual([ab, cd]);
  expect(choose("none", fake)).toEqual([ac, bd]);
  expect(choose("individual", fake)).toEqual([ab, cd]);

  const flexible = s.ids.map((i) => signal(i % 2));
  const plan = (scores?: number[]) =>
    proactiveMatching(
      s,
      s.ids.map(member),
      0,
      flexible,
      model,
      s.ids.map(() => counts()),
      {},
      scores,
    );
  expect(plan()).toEqual([ab, cd]);
  expect(plan([1, 0, 0, 0, 0, 0])).toEqual([ac, bd]);
});

test("ranking requires six valid cancellation probabilities and calibrated mode", () => {
  const s = snapshot([ab]);
  const choose = (
    rankingCancellation: number[],
    ranking: "fit" | "prior" | "calibrated" = "calibrated",
  ) =>
    protectedMatching(
      s,
      s.ids.map(member),
      0,
      s.ids.map(() => signal()),
      model,
      { rankingCancellation, ranking },
    );
  const six = Array<number>(6).fill(0);
  for (const invalid of [
    six.slice(1),
    [...six, 0],
    Array<number>(6),
    ...[-0.1, 1.1, NaN, Infinity].map((p) => [...six.slice(1), p]),
  ])
    expect(() => choose(invalid)).toThrow("INVALID_RANKING_PROBABILITIES");
  for (const ranking of ["prior", "fit"] as const)
    expect(() => choose(six, ranking)).toThrow("INVALID_RANKING_PROBABILITIES");
});

test("a floating slot must reach another repeat outsider without dropping an earlier one", () => {
  const s = snapshot([ab, ac, cd, pair(3, 4), ef, pair(1, 5)]);
  const targets = (...indices: number[]) =>
    s.ids.map((i) => (indices.includes(i) ? counts(2, 2) : counts(3, 1)));
  const seen: Snapshot[] = [];
  expect(
    reachesAnother(s, targets(1, 3), (current) => {
      seen.push(current);
      return current.reference;
    }),
  ).toBe(true);
  expect(seen).toEqual([s, { ...s, capacity: 2, reference: [ab, cd] }]);
  expect(reachesAnother(s, targets(1), (x) => x.reference)).toBe(false);
  // AC + DE adds C and D but drops B, despite a net gain.
  expect(
    reachesAnother(s, targets(1, 2, 3), (x) =>
      x.capacity === 1 ? [ab] : [ac, pair(3, 4)],
    ),
  ).toBe(false);
  const unexpected = () => {
    throw new Error("unnecessary trial");
  };
  expect(reachesAnother(s, targets(), unexpected)).toBe(false);
  expect(reachesAnother(snapshot([ab]), targets(1), unexpected)).toBe(false);
  expect(reachesAnother(snapshot([ab], 2), targets(1), unexpected)).toBe(false);
  const ids = Array.from({ length: 12 }, (_, id) => id);
  const edges = ids.filter((id) => id % 2 === 0).map((id) => pair(id, id + 1));
  const full = {
    ...s,
    ids,
    waits: ids.map(() => 1),
    edges,
    capacity: 5,
    reference: edges.slice(0, 5),
  };
  expect(
    reachesAnother(
      full,
      ids.map(() => counts(2, 2)),
      unexpected,
    ),
  ).toBe(false);
});

test("floating slots use the exact budget, first on useful weeks and then by the deadline", () => {
  const base = snapshot([]);
  // Enumerate every weekly demand pattern and budget over six weeks.
  for (let mask = 0; mask < 64; mask++) {
    const weeks = [0, 1, 2, 3, 4, 5];
    const useful = weeks.filter((week) => mask & (1 << week));
    const fallback = weeks.filter((week) => !useful.includes(week)).reverse();
    for (let budget = 0; budget <= weeks.length; budget++) {
      const add = floatingSlots(weeks.length, budget, (s) =>
        useful.includes(s.week),
      );
      const used = weeks.filter((week) => add({ ...base, week }));
      expect(used).toEqual(
        [...useful, ...fallback].slice(0, budget).sort((a, b) => a - b),
      );
    }
  }
});

test("invalid budgets and skipped, repeated or extra weeks cannot consume slots", () => {
  for (const [weeks, budget] of [
    [0, 0],
    [2.5, 1],
    [2, 3],
    [2, -1],
    [2, 0.5],
    [NaN, 1],
    [2, Infinity],
  ])
    expect(() => floatingSlots(weeks, budget, () => true)).toThrow(
      "INVALID_BUDGET",
    );
  const allocate = floatingSlots(2, 1, () => false);
  const add = (week: number) => allocate(snapshot([], 1, week));
  expect(() => add(1)).toThrow("INVALID_WEEK");
  expect(add(0)).toBe(false);
  expect(() => add(0)).toThrow("INVALID_WEEK");
  expect(add(1)).toBe(true);
  expect(() => add(2)).toThrow("INVALID_WEEK");
});

function staffingTape(): Schedule {
  return {
    arrival: Array(6).fill(0),
    initialWaitHours: Array(6).fill(0),
    weeks: [0, 1].map((week) => ({
      reconfirmed: [0, 1, 2, 3, 4, 5],
      edges: [ab, cd, ef],
      withdrawals: [],
      cancellations: week ? [] : [4],
    })),
  };
}

test("moving a final slot reaches a repeat outsider one week sooner at equal total capacity", () => {
  const ids = [0, 1, 2, 3, 4, 5, 6, 7];
  const tape: Schedule = {
    arrival: ids.map(() => 0),
    initialWaitHours: ids.map(() => 0),
    weeks: Array.from({ length: 4 }, () => ({
      reconfirmed: ids,
      edges: [ab, cd, ef, pair(6, 7)],
      withdrawals: [],
      cancellations: [],
    })),
  };
  const fixed = replay(tape, 1, (s) => s.reference);
  const ledger = new OpportunityHistory();
  const select = (s: Snapshot) =>
    proactiveMatching(
      s,
      s.ids.map(member),
      0,
      s.ids.map(() => signal()),
      model,
      ledger.prior(s),
    );
  const addSlot = floatingSlots(4, 1, (s) =>
    reachesAnother(s, ledger.prior(s), select),
  );
  const capacities: number[] = [];
  const moved = replay(tape, { base: [1, 1, 1, 0], addSlot }, (s) => {
    capacities.push(s.capacity);
    const selected = select(s);
    ledger.record(s, selected);
    return selected;
  });
  expect(capacities).toEqual([1, 1, 2, 0]);
  expect(fixed.first).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  expect(moved.first).toEqual([0, 0, 1, 1, 2, 2, 2, 2]);
});

test("staffing sees only the base snapshot and the audit uses the expanded reference", () => {
  const tape = staffingTape();
  const original = structuredClone(tape);
  const seen: Snapshot[] = [];
  const result = replay(
    tape,
    {
      base: 1,
      addSlot: (s) => {
        expect(s.capacity).toBe(1);
        expect(s.reference).toEqual([ab]);
        expect(s).not.toHaveProperty("cancellations");
        s.ids.reverse();
        s.edges.length = 0;
        s.reference.length = 0;
        s.capacity = 5;
        return s.week === 0;
      },
    },
    (s) => {
      seen.push(s);
      return s.week ? s.reference : [ab, ef];
    },
  );
  expect(seen[0]).toMatchObject({
    capacity: 2,
    reference: [ab, cd],
    edges: [ab, cd, ef],
  });
  expect(result.rounds[0]).toMatchObject({
    selected: [ab, ef],
    displaced: [2, 3],
    cancelled: [ef],
  });
  expect(seen[1]).toMatchObject({
    ids: [2, 3, 4, 5],
    edges: [ab],
    deferred: [0, 1],
    capacity: 1,
  });
  expect(result.rounds[1].selected).toEqual([cd]);
  expect(tape).toEqual(original);
});

test("replay rejects invalid overrides and enforces the staffed capacity", () => {
  const tape = staffingTape();
  const choose = (s: Snapshot) => s.reference;
  for (const staffing of [
    { base: 5, addSlot: () => false },
    { base: [1], addSlot: () => false },
    { base: [1, 2, 3], addSlot: () => false },
    { base: [1, 5], addSlot: () => false },
    { base: 1 },
    { base: 1, addSlot: () => 1 },
  ])
    expect(() => replay(tape, staffing as Staffing, choose)).toThrow(
      "INVALID_STAFFING",
    );
  for (const invalid of [-1, 0.5, NaN])
    expect(() =>
      replay(tape, { base: [1, invalid], addSlot: () => false }, choose),
    ).toThrow("CAPACITY");
  expect(() =>
    replay(tape, { base: 1, addSlot: () => false }, () => [ab, cd]),
  ).toThrow("INVALID_SELECTION");
  expect(replay(tape, { base: 1, addSlot: () => false }, choose)).toEqual(
    replay(tape, 1, choose),
  );
  expect(replay(tape, { base: 1, addSlot: () => true }, choose)).toEqual(
    replay(tape, 2, choose),
  );
});
