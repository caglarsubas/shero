import assert from "node:assert/strict";
import { allocate, maximum, type Pair, type Edge } from "./allocator";
import {
  compare,
  completeGraph,
  count,
  paired,
  run,
  summarize,
  variants,
  type History,
} from "./benchmark-preferences";
import { hybridForMembers, type HybridLimits } from "./hybrid";
import { asOf, fixture, satisfaction } from "./preference-fixtures";
import {
  cap,
  mean,
  n,
  pool,
  round,
  rounds,
  scenarios,
  seed,
  sum,
} from "./simulate";

const week = 7 * 24;
const review = 2 * week;
const initialHours = Array.from({ length: n }, (_, i) =>
  Math.floor(((n - 1 - i) * review) / n),
);
export const experiments: Experiment[] = [
  { policy: "hybrid", maxDisplaced: 2, protectAfterHours: review },
  { policy: "rosterOnly", maxDisplaced: 0, protectAfterHours: review },
  { policy: "displaceOne", maxDisplaced: 1, protectAfterHours: review },
  { policy: "displaceFour", maxDisplaced: 4, protectAfterHours: review },
  {
    policy: "protectTen",
    maxDisplaced: 2,
    protectAfterHours: review,
    protectFirst: 10,
  },
  {
    policy: "protectTenAllowFour",
    maxDisplaced: 4,
    protectAfterHours: review,
    protectFirst: 10,
  },
  { policy: "protectWeekOne", maxDisplaced: 2, protectAfterHours: week },
  { policy: "protectWeekThree", maxDisplaced: 2, protectAfterHours: 3 * week },
];
type Experiment = Omit<HybridLimits, "deferred"> & { policy: string };
type Profiles = ReturnType<typeof fixture>;
const roster = (pairs: Pair[]) => new Set(pairs.flatMap(({ a, b }) => [a, b]));
function degrees(graph: Pair[]) {
  const degree = Array<number>(n).fill(0);
  for (const { a, b } of graph) {
    degree[a]++;
    degree[b]++;
  }
  return degree;
}

// Compare each decision against the wait reference on the hybrid's CURRENT
// graph. Previous choices can make it diverge from an independent wait replay.
function replay(
  snapshots: Edge[][],
  profiles: Profiles,
  experiment: Experiment,
) {
  const { people } = profiles;
  const { maxDisplaced, protectAfterHours, protectFirst = 0 } = experiment;
  const deferred = new Set<number>();
  let maxMoved = 0,
    improvedBatches = 0,
    nonempty = 0,
    returnedToReference = 0;
  const history = run(snapshots, profiles, (graph, t) => {
    const waits = initialHours.map((h) => h + t * week);
    const selected = hybridForMembers(
      people,
      graph.map(({ a, b }) => ({ a, b })),
      cap,
      asOf + t * week * 3600000,
      waits,
      {
        maxDisplaced,
        protectAfterHours,
        protectFirst,
        deferred: [...deferred],
      },
    );
    const reference = allocate(n, graph, cap, "preserveWait");
    const chosen = roster(selected);
    const before = roster(reference);
    const degree = degrees(graph);
    const moved = [...before].filter((i) => !chosen.has(i));
    const residual = graph.filter(
      ({ a, b }) => !chosen.has(a) && !chosen.has(b),
    );
    assert.equal(selected.length, reference.length);
    assert.equal(selected.length + maximum(n, residual), maximum(n, graph));
    assert(moved.length <= maxDisplaced);
    if (reference.length) {
      nonempty++;
      assert(chosen.has(reference[0].a));
    }
    for (const id of before) {
      if (deferred.has(id)) returnedToReference++;
      if (
        id < protectFirst ||
        waits[id] >= protectAfterHours ||
        degree[id] === 1 ||
        deferred.has(id)
      )
        assert(chosen.has(id));
    }
    for (const i of moved) deferred.add(i);
    maxMoved = Math.max(maxMoved, moved.length);
    const points = (pairs: Pair[]) =>
      sum(pairs.map(({ a, b }) => satisfaction(people[a], people[b])));
    const gain = points(selected) - points(reference);
    assert(gain >= 0 && (gain > 0 || !moved.length));
    if (gain > 0) improvedBatches++;
    return selected;
  });
  const neverReturned = [...deferred].filter(
    (i) => history.when[i] === rounds,
  ).length;
  return {
    history,
    maxMoved,
    nonempty,
    improvedBatches,
    returnedToReference,
    displaced: deferred.size,
    neverReturned,
  };
}

// Track time to suggestion from snapshot zero for everybody. Censor at day
// 28, including people without an edge. Initial queue age counts for review.
const additionalDays = (r: History) => mean(r.when) * 7;
const atReview = (r: History) =>
  r.when.filter((t, i) => initialHours[i] + t * week >= review).length;
function evaluate(
  scenario: (typeof scenarios)[number],
  runs: number,
  offset = 0,
) {
  const worlds = Array.from({ length: runs }, (_, i) => {
    const index = i + offset;
    const profiles = fixture(index);
    const snapshots = pool(index)[scenario].map((edges) =>
      completeGraph(edges, profiles),
    );
    const one = degrees(snapshots[0]).flatMap((d, i) => (d === 1 ? [i] : []));
    return { profiles, snapshots, one };
  });
  const oneOption = worlds.map((w) => w.one);
  const existing = variants.map((k) => ({
    policy: k === "people" ? "personalized" : k,
    rows: worlds.map((w) => run(w.snapshots, w.profiles, k)),
  }));
  const hybrids = experiments.map((experiment) => {
    const trials = worlds.map((w) =>
      replay(w.snapshots, w.profiles, experiment),
    );
    const perPool = (
      key: "displaced" | "neverReturned" | "returnedToReference",
    ) => round(mean(trials.map((t) => t[key])));
    return {
      policy: experiment.policy,
      rows: trials.map((t) => t.history),
      audit: {
        ...experiment,
        nonemptyBatches: sum(trials.map((t) => t.nonempty)),
        batchesWithHigherFit: sum(trials.map((t) => t.improvedBatches)),
        maxMovedInAnyBatch: Math.max(...trials.map((t) => t.maxMoved)),
        meanDisplaced: perPool("displaced"),
        meanDisplacedBackOnReference: perPool("returnedToReference"),
        meanDisplacedStillWaitingAtEnd: perPool("neverReturned"),
      },
    };
  });
  const reference = existing.find((k) => k.policy === "preserveWait");
  assert(reference);
  for (const { policy, rows } of hybrids)
    for (const [i, row] of rows.entries()) {
      const base: History = reference.rows[i];
      if (scenario !== "changing") assert.equal(count(row), count(base));
      if (policy === "rosterOnly") assert.deepEqual(row.when, base.when);
    }
  const main = hybrids.find((h) => h.policy === "hybrid");
  const firstTen = hybrids.find((h) => h.policy === "protectTen");
  assert(main && firstTen);
  const all = [...existing, ...hybrids];
  const contrast = (
    target: History[],
    { policy, rows }: { policy: string; rows: History[] },
  ) => {
    const change = (measure: (r: History, i: number) => number) =>
      paired(target.map((r, i) => measure(r, i) - measure(rows[i], i)));
    return {
      policy,
      ...compare(target, rows),
      additionalDays: change(additionalDays),
      peopleReaching14Days: change(atReview),
      oldestTenInFirst: change(
        (r) => r.when.slice(0, 10).filter((t) => t === 0).length,
      ),
      oneOptionIncluded: change(
        (r, i) => oneOption[i].filter((id) => r.partner[id] !== -1).length,
      ),
    };
  };
  return {
    scenario,
    initialOneOption: sum(oneOption.map((list) => list.length)),
    results: all.map(({ policy, rows }) => ({
      ...summarize(policy, rows, oneOption),
      meanAdditionalDays: round(mean(rows.map(additionalDays))),
      meanOldestTenAdditionalDays: round(
        mean(rows.map((r) => mean(r.when.slice(0, 10)) * 7)),
      ),
      meanPeopleReaching14Days: round(mean(rows.map(atReview))),
    })),
    constraints: hybrids.map((h) => h.audit),
    hybridMinus: all
      .filter((h) => h !== main)
      .map((h) => contrast(main.rows, h)),
    protectTenMinus: existing
      .filter((h) =>
        ["batchWait", "preserveWait", "personalized"].includes(h.policy),
      )
      .map((h) => contrast(firstTen.rows, h)),
  };
}
export function hybridBenchmark(runs = 200) {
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
    initialHours,
    hoursPerRound: week,
    scenarios: scenarios.map((s) => evaluate(s, runs)),
    // Recheck the same policies on a disjoint set of changing schedules.
    replication: { firstPoolIndex: runs, ...evaluate("changing", runs, runs) },
  };
}
if (import.meta.main) console.log(JSON.stringify(hybridBenchmark(), null, 2));
