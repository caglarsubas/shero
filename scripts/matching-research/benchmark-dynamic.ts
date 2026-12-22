import assert from "node:assert/strict";
import { experiments } from "./benchmark-hybrid";
import {
  chooseVariant,
  completeGraph,
  paired,
  variants,
  type Variant,
} from "./benchmark-preferences";
import { dynamicMatching, replay, type Snapshot } from "./dynamic";
import { dynamics, schedule, type Schedule } from "./dynamic-fixtures";
import { hybridForMembers, type HybridLimits } from "./hybrid";
import { asOf, fixture, satisfaction } from "./preference-fixtures";
import { mean, n, round, seed, sum } from "./simulate";

type Profiles = ReturnType<typeof fixture>;
type Treatment = Omit<HybridLimits, "deferred"> & { policy: string };
const controls: Treatment[] = [
  ...experiments,
  {
    policy: "dynamicBackupTen",
    maxDisplaced: 2,
    protectAfterHours: 336,
    protection: "priority",
    protectFirst: 10,
    backup: true,
  },
  {
    policy: "dynamicBackup",
    maxDisplaced: 2,
    protectAfterHours: 336,
    protection: "priority",
    backup: true,
  },
  {
    policy: "jointOnly",
    maxDisplaced: 2,
    protectAfterHours: 336,
    protection: "joint",
  },
  {
    policy: "dynamic",
    maxDisplaced: 2,
    protectAfterHours: 336,
    protection: "priority",
  },
  {
    policy: "dynamicTen",
    maxDisplaced: 2,
    protectAfterHours: 336,
    protection: "priority",
    protectFirst: 10,
  },
  {
    policy: "dynamicFour",
    maxDisplaced: 4,
    protectAfterHours: 336,
    protection: "priority",
  },
];
export const methods = [...variants, ...controls];
export type Method = Variant | Treatment;

export function chooseDynamicPolicy(s: Snapshot, p: Profiles, method: Method) {
  const now = asOf + s.week * 168 * 3600000;
  const subset = <T>(list: T[]) => s.ids.map((i) => list[i]);
  const people = subset(p.people);
  if (typeof method !== "string") {
    const limits = {
      ...method,
      protectFirst: Math.min(s.ids.length, method.protectFirst ?? 0),
    };
    if (method.protection === "priority")
      return dynamicMatching(s, people, now, limits);
    return hybridForMembers(people, s.edges, s.capacity, now, s.waits, {
      ...limits,
      deferred: s.deferred,
    });
  }
  // All arms see the same eligibility rules. Reindex every control with the
  // same current wait order, including the one-person opt-out.
  const active = {
    people,
    equal: subset(p.equal),
    shuffled: subset(p.shuffled),
    masked: subset(p.masked),
    optOut: subset(p.optOut),
    subject: s.ids.indexOf(p.subject),
  };
  return chooseVariant(
    completeGraph(s.edges, active, now),
    active,
    method,
    s.capacity,
    now,
  );
}

function measure(
  tape: Schedule,
  p: Profiles,
  capacity: number,
  method: Method,
) {
  const history = replay(tape, capacity, (s) =>
    chooseDynamicPolicy(s, p, method),
  );
  for (const r of history.rounds) {
    if (typeof method !== "string") {
      assert.equal(r.remainingCapacityLoss, 0);
      assert(r.displaced.length <= method.maxDisplaced);
      if (method.protection) assert.equal(r.jointlyMissed.length, 0);
      if (method.backup) assert.equal(r.vulnerableBatch, false);
      if (method.protection === "priority")
        assert.equal(r.priorCoverageLost.length, 0);
    }
  }
  return evaluateOutcome(tape, p, history);
}

export function evaluateOutcome(
  tape: Schedule,
  p: Profiles,
  history: ReturnType<typeof replay>,
) {
  const { first, completed, withdrawn, rounds } = history;
  const distinct = (ids: number[]) => new Set(ids);
  const displaced = distinct(rounds.flatMap((r) => r.displaced));
  const cancelled = distinct(
    rounds.flatMap((r) => r.cancelled.flatMap(({ a, b }) => [a, b])),
  );
  const counted = (ids: Set<number>, times: number[]) =>
    [...ids].filter((id) => times[id] >= 0).length;
  // A person affected by a cancellation can have multiple attempts, but can
  // leave on only one surviving pair. Each endpoint owns its own 28-day clock.
  const inside = (id: number, t: number) =>
    t >= tape.arrival[id] && t < tape.arrival[id] + 4;
  const by28 = completed.map((t, id) => inside(id, t));
  const fit = Array<number>(n).fill(0);
  for (const [t, r] of rounds.entries()) {
    for (const { a, b } of r.selected) {
      if (completed[a] !== t) continue;
      assert.equal(completed[b], t);
      const points = satisfaction(p.people[a], p.people[b]);
      for (const id of [a, b]) if (by28[id]) fit[id] = points;
    }
  }
  const days = first.map((t, id) =>
    inside(id, t) ? 7 * (t - tape.arrival[id]) : 28,
  );
  const survivorCount = by28.filter(Boolean).length;
  const totals = {
    offered28: first.filter((t, id) => inside(id, t)).length,
    uncancelled28: survivorCount,
    laterArrivals28: by28.filter((yes, i) => yes && tape.arrival[i] > 0).length,
    poolFit28: mean(fit),
    daysToFirstCapped28: mean(days),
    firstTenInFirst: first.slice(0, 10).filter((t) => t === 0).length,
    attempts: sum(rounds.map((r) => r.selected.length)),
    cancelledPairs: sum(rounds.map((r) => r.cancelled.length)),
    peopleCancelled: cancelled.size,
    recoveredAfterCancellation: counted(cancelled, completed),
    uncancelledAtEnd: completed.filter((t) => t >= 0).length,
    withdrew: withdrawn.filter((t) => t >= 0).length,
    stillWaiting: completed.filter((t, i) => t === -1 && withdrawn[i] === -1)
      .length,
    displaced: displaced.size,
    displacedThenRecovered: counted(displaced, completed),
    displacedThenWithdrew: counted(displaced, withdrawn),
    displacedStillWaiting: [...displaced].filter(
      (id) => completed[id] < 0 && withdrawn[id] < 0,
    ).length,
    strandedAtDisplacement: sum(rounds.map((r) => r.stranded.length)),
    jointlyMissedAtDisplacement: sum(rounds.map((r) => r.jointlyMissed.length)),
    pendingCoverageLost: sum(rounds.map((r) => r.priorCoverageLost.length)),
    pendingStranded: sum(rounds.map((r) => r.pendingStranded.length)),
    conflictWithReference: sum(
      rounds.map((r) => r.conflictWithReference.length),
    ),
    displacingBatches: rounds.filter((r) => r.displaced.length).length,
    vulnerableBatches: rounds.filter((r) => r.vulnerableBatch).length,
    pendingNoEdgeAtStart: distinct(rounds.flatMap((r) => r.pendingWithoutEdge))
      .size,
    lostCapacity: sum(rounds.map((r) => r.remainingCapacityLoss)),
  };
  assert.equal(
    totals.uncancelledAtEnd + totals.withdrew + totals.stillWaiting,
    n,
  );
  assert.equal(
    totals.displacedThenRecovered +
      totals.displacedThenWithdrew +
      totals.displacedStillWaiting,
    totals.displaced,
  );
  assert.equal(
    2 * (totals.attempts - totals.cancelledPairs),
    totals.uncancelledAtEnd,
  );
  return { totals, by28, days };
}

type Result = ReturnType<typeof measure>;
type Metric = keyof Result["totals"];
export function compare(rows: Result[], base: Result[]) {
  const diff = (key: Metric) =>
    paired(rows.map((r, i) => r.totals[key] - base[i].totals[key]));
  let gained = 0,
    lost = 0,
    earlier = 0,
    later = 0;
  for (const [j, row] of rows.entries())
    for (let i = 0; i < n; i++) {
      if (row.by28[i] && !base[j].by28[i]) gained++;
      if (!row.by28[i] && base[j].by28[i]) lost++;
      if (row.days[i] < 28 && base[j].days[i] < 28) {
        if (row.days[i] < base[j].days[i]) earlier++;
        if (row.days[i] > base[j].days[i]) later++;
      }
    }
  return {
    uncancelled28: diff("uncancelled28"),
    poolFit28: diff("poolFit28"),
    displacedStillWaiting: diff("displacedStillWaiting"),
    gained: round(gained / rows.length),
    lost: round(lost / rows.length),
    earlier: round(earlier / rows.length),
    later: round(later / rows.length),
  };
}

export function summarizePolicy(policy: string, rows: Result[]) {
  const keys = Object.keys(rows[0].totals) as Metric[];
  const average = (k: Metric) => mean(rows.map((r) => r.totals[k]));
  return {
    policy,
    ...(Object.fromEntries(keys.map((k) => [k, round(average(k))])) as Record<
      Metric,
      number
    >),
    fitPerUncancelled28: average("uncancelled28")
      ? round((average("poolFit28") * n) / average("uncancelled28"))
      : null,
  };
}

function evaluate(
  scenario: (typeof dynamics)[number],
  runs: number,
  offset: number,
  capacity: number,
) {
  const pools = Array.from({ length: runs }, (_, i) => ({
    tape: schedule(i + offset, scenario),
    profiles: fixture(i + offset),
  }));
  const histories = methods.map((method) => ({
    policy:
      typeof method === "string"
        ? method === "people"
          ? "personalized"
          : method
        : method.policy,
    rows: pools.map(({ tape, profiles }) =>
      measure(tape, profiles, capacity, method),
    ),
  }));
  const main = histories.find((h) => h.policy === "dynamic");
  const combined = histories.find((h) => h.policy === "dynamicBackupTen");
  const backup = histories.find((h) => h.policy === "dynamicBackup");
  assert(main && backup && combined);

  return {
    scenario,
    firstPoolIndex: offset,
    capacity,
    results: histories.map(({ policy, rows }) => summarizePolicy(policy, rows)),
    combinedMinus: histories
      .filter((h) =>
        [
          "batchWait",
          "hybrid",
          "dynamic",
          "dynamicTen",
          "dynamicBackup",
        ].includes(h.policy),
      )
      .map(({ policy, rows }) => ({ policy, ...compare(combined.rows, rows) })),
    backupMinus: histories
      .filter((h) =>
        [
          "batchWait",
          "personalized",
          "hybrid",
          "dynamic",
          "dynamicTen",
        ].includes(h.policy),
      )
      .map(({ policy, rows }) => ({ policy, ...compare(backup.rows, rows) })),
    dynamicMinus: histories
      .filter((h) => h !== main)
      .map(({ policy, rows }) => ({ policy, ...compare(main.rows, rows) })),
  };
}

export function dynamicBenchmark(runs = 200) {
  if (!Number.isInteger(runs) || runs < 2)
    throw new Error("NEED_MULTIPLE_POOLS");
  return {
    synthetic: true,
    version: 1,
    seed,
    runs,
    members: n,
    weeks: 8,
    controls,
    scenarios: dynamics.map((s) => evaluate(s, runs, 0, 5)),
    constrained: evaluate("turnover", runs, 0, 3),
    replication: evaluate("turnover", runs, runs, 5),
  };
}
if (import.meta.main) console.log(JSON.stringify(dynamicBenchmark(), null, 2));
