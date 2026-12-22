import assert from "node:assert/strict";
import { allocate, type Pair, type Edge } from "./allocator";
import { asOf, fixture, pointsFor, satisfaction } from "./preference-fixtures";
import { reciprocal } from "./preferences";
import { personalized, withinBatch } from "./personalized";
import {
  cap,
  mean,
  n,
  policies,
  pool,
  round,
  rounds,
  scenarios,
  seed,
  sum,
} from "./simulate";

type Profiles = ReturnType<typeof fixture>;
const controls = ["people", "equal", "shuffled", "masked", "optOut"] as const;
export const variants = [
  ...policies,
  ...controls,
  "sameBatch",
  "sameProtectedBatch",
  "safeSwaps",
] as const;
function isControl(k: Variant): k is (typeof controls)[number] {
  return controls.some((key) => key === k);
}
export type Variant = (typeof variants)[number];
export type History = {
  partner: number[];
  ownPoints: number[];
  when: number[];
  weak: number;
  uniform: number;
  half: number;
  high: number;
};

// Experiment 1's scored methods require integer directions. In this complete
// fixture all importance weights sum to ten, so this conversion is exact.
export function completeGraph(
  snapshot: Pair[],
  { people }: Profiles,
  now = asOf,
): Edge[] {
  return snapshot.map(({ a, b }) => {
    const { ab, ba } = reciprocal(people[a], people[b], now);
    assert(ab?.coverage === 1 && ba?.coverage === 1);
    const edge = {
      a,
      b,
      ab: Math.round(ab.lower * 100),
      ba: Math.round(ba.lower * 100),
    };
    assert.equal(edge.ab, pointsFor(people[a], people[b]));
    assert.equal(edge.ba, pointsFor(people[b], people[a]));
    return edge;
  });
}

// Use only allowed indices for every preference-based policy, including
// controls with deliberately hidden evidence.
export function chooseVariant(
  graph: Edge[],
  profiles: Profiles,
  policy: Variant,
  capacity: number,
  now: number,
): Pair[] {
  const allowed = graph.map(({ a, b }) => ({ a, b }));
  if (isControl(policy))
    return personalized(profiles[policy], allowed, capacity, now);
  if (
    policy === "sameBatch" ||
    policy === "sameProtectedBatch" ||
    policy === "safeSwaps"
  ) {
    const current = allocate(
      profiles.people.length,
      graph,
      capacity,
      policy === "sameProtectedBatch" ? "preserveWait" : "batchWait",
    );
    return withinBatch(
      profiles.people,
      allowed,
      current,
      now,
      policy === "safeSwaps",
    );
  }
  return allocate(profiles.people.length, graph, capacity, policy);
}

export function run(
  snapshots: Edge[][],
  profiles: Profiles,
  policy: Variant | ((graph: Edge[], t: number) => Pair[]),
): History {
  const partner = Array<number>(n).fill(-1);
  const ownPoints = Array<number>(n).fill(-1);
  const when = Array<number>(n).fill(rounds);
  let weak = 0,
    uniform = 0,
    half = 0,
    high = 0;
  for (const [t, snapshot] of snapshots.entries()) {
    const available = ({ a, b }: Pair) =>
      partner[a] === -1 && partner[b] === -1;
    const graph = snapshot.filter(available);
    const chosen =
      typeof policy === "function"
        ? policy(graph, t)
        : chooseVariant(graph, profiles, policy, cap, asOf);
    assert(chosen.length <= cap);
    for (const { a, b } of chosen) {
      assert(available({ a, b }) && graph.some((e) => e.a === a && e.b === b));
      partner[a] = b;
      partner[b] = a;
      when[a] = when[b] = t;
      const left = profiles.people[a],
        right = profiles.people[b];
      ownPoints[a] = pointsFor(left, right);
      ownPoints[b] = pointsFor(right, left);
      const points = Math.min(ownPoints[a], ownPoints[b]);
      weak += 2 * points;
      uniform += 2 * satisfaction(left, right, true);
      if (points >= 50) half += 2;
      if (points >= 70) high += 2;
    }
  }
  return { partner, when, ownPoints, weak, uniform, half, high };
}
export const count = (r: History) => r.partner.filter((p) => p !== -1).length;
export function paired(values: number[]) {
  const avg = mean(values);
  return {
    delta: round(avg),
    se: round(
      Math.sqrt(
        sum(values.map((v) => (v - avg) ** 2)) /
          (values.length - 1) /
          values.length,
      ),
    ),
    higher: values.filter((v) => v > 0).length,
    tied: values.filter((v) => v === 0).length,
    lower: values.filter((v) => v < 0).length,
  };
}

export function compare(rows: History[], reference: History[]) {
  let gained = 0,
    lost = 0,
    later = 0,
    earlier = 0,
    improved = 0,
    worse = 0,
    changedPartner = 0;
  for (const [j, row] of rows.entries()) {
    const base = reference[j];
    for (let id = 0; id < n; id++) {
      if (base.partner[id] === -1 && row.partner[id] !== -1) gained++;
      else if (base.partner[id] !== -1 && row.partner[id] === -1) lost++;
      else if (row.partner[id] !== -1) {
        if (row.partner[id] !== base.partner[id]) changedPartner++;
        if (row.ownPoints[id] > base.ownPoints[id]) improved++;
        if (row.ownPoints[id] < base.ownPoints[id]) worse++;
        if (row.when[id] < base.when[id]) earlier++;
        if (row.when[id] > base.when[id]) later++;
      }
    }
  }
  assert.equal(gained - lost, sum(rows.map(count)) - sum(reference.map(count)));
  const perPool = (x: number) => round(x / rows.length);
  return {
    inclusion: paired(rows.map((r, j) => count(r) - count(reference[j]))),
    weakerPointsPerReady: paired(
      rows.map((r, j) => (r.weak - reference[j].weak) / n),
    ),
    gained: perPool(gained),
    lost: perPool(lost),
    earlier: perPool(earlier),
    later: perPool(later),
    improved: perPool(improved),
    worse: perPool(worse),
    changedPartner: perPool(changedPartner),
  };
}
export function summarize(
  policy: string,
  rows: History[],
  oneOption: number[][],
) {
  const runs = rows.length;
  const totalOne = sum(oneOption.map((list) => list.length));
  const included = sum(rows.map(count));
  const one = sum(
    rows.map(
      (r, i) => oneOption[i].filter((id) => r.partner[id] !== -1).length,
    ),
  );
  return {
    policy,
    meanPeople: round(included / runs),
    meanOldestTenInFirst: round(
      mean(rows.map((r) => r.when.slice(0, 10).filter((t) => t === 0).length)),
    ),
    oneOptionShare: totalOne ? round(one / totalOne) : null,
    weakAmongSelected: included
      ? round(sum(rows.map((r) => r.weak)) / included)
      : null,
    weakPerReady: round(mean(rows.map((r) => r.weak / n))),
    uniformWeakPerReady: round(mean(rows.map((r) => r.uniform / n))),
    bothAtLeast50People: round(mean(rows.map((r) => r.half))),
    bothAtLeast70People: round(mean(rows.map((r) => r.high))),
  };
}

function evaluate(scenario: (typeof scenarios)[number], runs: number) {
  const histories = Object.fromEntries(
    variants.map((k) => [k, [] as History[]]),
  ) as Record<Variant, History[]>;
  const oneOption: number[][] = [];
  const subject = {
    gained: 0,
    lost: 0,
    earlier: 0,
    later: 0,
    changedPartner: 0,
  };
  for (let index = 0; index < runs; index++) {
    const profiles = fixture(index);
    const snapshots = pool(index)[scenario].map((edges) =>
      completeGraph(edges, profiles),
    );
    const degrees = Array<number>(n).fill(0);
    for (const { a, b } of snapshots[0]) {
      degrees[a]++;
      degrees[b]++;
    }
    oneOption.push(degrees.flatMap((d, id) => (d === 1 ? [id] : [])));
    for (const policy of variants) {
      const result = run(snapshots, profiles, policy);
      if (scenario !== "changing" && isControl(policy))
        assert.equal(count(result), count(histories.preserveWait[index]));
      if (policy === "sameBatch" || policy === "safeSwaps")
        assert.deepEqual(result.when, histories.batchWait[index].when);
      if (policy === "safeSwaps")
        assert(
          result.ownPoints.every(
            (v, i) => v >= histories.batchWait[index].ownPoints[i],
          ),
        );
      if (policy === "sameProtectedBatch")
        assert.deepEqual(result.when, histories.preserveWait[index].when);
      histories[policy].push(result);
    }
    const i = profiles.subject,
      before = histories.people[index],
      after = histories.optOut[index];
    if (before.partner[i] === -1 && after.partner[i] !== -1) subject.gained++;
    else if (before.partner[i] !== -1 && after.partner[i] === -1)
      subject.lost++;
    else {
      if (before.partner[i] !== after.partner[i]) subject.changedPartner++;
      if (after.when[i] < before.when[i]) subject.earlier++;
      if (after.when[i] > before.when[i]) subject.later++;
    }
  }
  const totalOne = sum(oneOption.map((list) => list.length));
  const name = (k: Variant) => (k === "people" ? "personalized" : k);
  return {
    scenario,
    initialOneOption: totalOne,
    optOutSubject: subject,
    results: variants.map((k) => summarize(name(k), histories[k], oneOption)),
    withinBatchMinusCurrent: compare(histories.sameBatch, histories.batchWait),
    safeSwapsMinusCurrent: compare(histories.safeSwaps, histories.batchWait),
    withinBatchMinusProtected: compare(
      histories.sameProtectedBatch,
      histories.preserveWait,
    ),
    personalizedMinus: variants
      .filter((k) => k !== "people")
      .map((k) => ({
        policy: name(k),
        ...compare(histories.people, histories[k]),
      })),
  };
}

export function preferenceBenchmark(runs = 200) {
  if (!Number.isInteger(runs) || runs < 2)
    throw new Error("NEED_MULTIPLE_POOLS");
  return {
    synthetic: true,
    version: 1,
    seed,
    runs,
    members: n,
    capacity: cap,
    rounds,
    scenarios: scenarios.map((s) => evaluate(s, runs)),
  };
}
if (import.meta.main)
  console.log(JSON.stringify(preferenceBenchmark(), null, 2));
