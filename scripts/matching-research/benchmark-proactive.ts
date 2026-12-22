import assert from "node:assert/strict";
import { waitReference, type Pair } from "./allocator";
import { paired } from "./benchmark-preferences";
import {
  auditAccess,
  chooseProtectedPolicy,
  protectedName,
  protectedPolicies,
} from "./benchmark-protected";
import { replayAndScore, world } from "./benchmark-uncertainty";
import { fitCalibrator, riskBin, type Calibrator } from "./calibration";
import { pilotModels, pilotScores, type HeldOutCounts } from "./decision-pilot";
import type { Snapshot, Staffing } from "./dynamic";
import { asOf } from "./preference-fixtures";
import {
  floatingSlots,
  proactiveMatching,
  targetedReview,
  reachesAnother,
  type PriorityRule,
} from "./proactive";
import { protectedMatching } from "./protected";
import { n, round, seed, sum } from "./simulate";
import type { Regime } from "./uncertainty-fixtures";
import { OpportunityHistory, type OpportunityRecord } from "./underserved";

type World = ReturnType<typeof world>;
type Old = (typeof protectedPolicies)[number];
type Arm = {
  policy: string;
  previous?: Old;
  rule?: PriorityRule;
  probabilities?: number[];
  timing?:
    "direct" | "jointOnly" | "front" | "floating" | "protectedFront" | "added";
};
const primary: Arm = { policy: "proactive" };
const fixed: Arm[] = [
  primary,
  { policy: "afterOne", rule: { threshold: 1 } },
  { policy: "afterThree", rule: { threshold: 3 } },
  { policy: "outsideOnly", rule: { population: "outside" } },
  { policy: "oneWindowOnly", rule: { population: "oneWindow" } },
  { policy: "includingGaps", rule: { population: "includingGaps" } },
];
const timing: Arm[] = [
  { policy: "protectedFront", timing: "protectedFront" },
  { policy: "targetedReview", timing: "direct" },
  { policy: "targetedJointOnly", timing: "jointOnly" },
  { policy: "earlySlots", timing: "front" },
  { policy: "floatingSlots", timing: "floating" },
  { policy: "additionalSlots", timing: "added" },
];
const endpoints = (edges: Pair[]) =>
  new Set(edges.flatMap(({ a, b }) => [a, b]));
const firstPoolIndex = 10000;

export function proactiveStrategy(
  w: World,
  arm: Arm,
  model: Calibrator,
  pilot: Calibrator,
  capacity: number,
  commonStart: boolean,
  override?: (s: Snapshot, prior: OpportunityRecord[]) => Pair[],
) {
  const ledger = new OpportunityHistory(
    w.tape.continuous ? w.tape.arrival.length : undefined,
  );
  const select = (s: Snapshot) => {
    const members = s.ids.map((i) => w.profiles.people[i]);
    const signals = s.ids.map((i) => w.context[i]);
    const now = asOf + s.week * 168 * 3600000;
    if ((commonStart && s.week < 2) || arm.timing === "protectedFront")
      return protectedMatching(s, members, now, signals, model);
    if (override) return override(s, ledger.prior(s));
    if (arm.previous !== undefined)
      return chooseProtectedPolicy(w, s, arm.previous, model, pilot);
    if (
      s.capacity > capacity &&
      (arm.timing === "direct" || arm.timing === "jointOnly")
    )
      return targetedReview(
        s,
        members,
        now,
        signals,
        model,
        ledger.prior(s),
        arm.timing === "direct",
      );
    return proactiveMatching(
      s,
      members,
      now,
      signals,
      model,
      ledger.prior(s),
      arm.rule,
      arm.probabilities,
    );
  };

  // The last two weeks have two fixed slots and a third that can move
  // earlier. Only the added arm has two additional funded slots.
  const staffing: Staffing = arm.timing
    ? {
        base: arm.timing === "added" ? 3 : [3, 3, 3, 3, 3, 3, 2, 2],
        addSlot:
          arm.timing === "front" ||
          arm.timing === "protectedFront" ||
          arm.timing === "direct" ||
          arm.timing === "jointOnly"
            ? (s) => s.week === 2 || s.week === 3
            : floatingSlots(
                8,
                2,
                (s) =>
                  s.week >= 2 && reachesAnother(s, ledger.prior(s), select),
              ),
      }
    : capacity;
  return { ledger, select, staffing };
}

function measure(
  w: World,
  arm: Arm,
  model: Calibrator,
  pilot: Calibrator,
  capacity: number,
  commonStart: boolean,
  heldOut: HeldOutCounts,
) {
  const { ledger, select, staffing } = proactiveStrategy(
    w,
    arm,
    model,
    pilot,
    capacity,
    commonStart,
  );
  const cohort = new Set<number>();
  const repeatMissed = new Set<number>();
  const repeatedOutsiders = new Set<number>();
  const servedOutsiders = new Set<number>();
  const servedOffReference = new Set<number>();
  let shifted = 0;
  const run = replayAndScore(
    w,
    (s) => {
      const chosen = select(s);
      const prior = ledger.prior(s);
      const eligible = endpoints(s.edges),
        reference = endpoints(s.reference),
        selected = endpoints(chosen);
      if (s.capacity > capacity) shifted++;
      for (const [i, id] of s.ids.entries()) {
        const p = prior[i];
        const missed = eligible.has(i) && !selected.has(i);
        const omitted = missed && !reference.has(i);
        if (missed && p.misses >= 1) repeatMissed.add(id);
        if (omitted && p.outside >= 1) {
          repeatedOutsiders.add(id);
          // Freeze this group before any policy can diverge. Even people
          // who never return stay in the denominator.
          if (commonStart && s.week === 1) cohort.add(id);
        }
        if (selected.has(i) && p.outside >= 2) {
          servedOutsiders.add(id);
          if (!reference.has(i)) servedOffReference.add(id);
        }
      }
      ledger.record(s, chosen);
      return chosen;
    },
    staffing,
  );
  const { row, history, decisions } = run;
  const access = auditAccess(run, w.context, model);
  const budget = sum(decisions.map((s) => s.capacity));
  assert.equal(budget, 8 * capacity + (arm.timing === "added" ? 2 : 0));
  if (arm.previous === undefined) {
    assert.equal(
      (arm.timing === "jointOnly" ? 0 : row.twoVulnerable) +
        row.totals.lostCapacity +
        row.totals.pendingCoverageLost +
        row.totals.jointlyMissedAtDisplacement +
        access.removed +
        access.worseOdds,
      0,
    );
    for (const [t, r] of history.rounds.entries()) {
      assert(r.displaced.length <= 2);
      assert.equal(r.selected.length, decisions[t].reference.length);
    }
  }
  if (arm.policy === "preserveWait") {
    for (const r of history.rounds) {
      for (const { a, b } of r.selected)
        heldOut[riskBin(w.context[a], w.context[b])].offered++;
      for (const { a, b } of r.cancelled)
        heldOut[riskBin(w.context[a], w.context[b])].cancelled++;
    }
  }

  // Audit the cost of shifting capacity against an unshifted reference
  // on each policy's own queue, including late weeks with fewer slots.
  let lateOmitted = 0,
    lateOneWindow = 0,
    earlyAdded = 0;
  for (const [t, s] of decisions.entries()) {
    if (s.capacity === capacity) continue;
    const baseline = endpoints(
      waitReference(s.ids.length, s.edges, capacity).batch,
    );
    const selected = endpoints(history.rounds[t].selected);
    if (s.capacity < capacity) {
      for (const i of baseline)
        if (!selected.has(s.ids[i])) {
          lateOmitted++;
          if (w.context[s.ids[i]].constrained) lateOneWindow++;
        }
    } else {
      for (const [i, id] of s.ids.entries())
        if (cohort.has(id) && selected.has(id) && !baseline.has(i))
          earlyAdded++;
    }
  }
  const group = [...cohort].sort((a, b) => a - b);
  const count = (f: (id: number) => boolean) => group.filter(f).length;
  const { totals } = row;
  return {
    group,
    by28: row.by28,
    means: {
      access: totals.uncancelled28,
      oneWindow: row.constrained,
      flexible: row.flexible,
      fit: totals.poolFit28,
      wait: totals.daysToFirstCapped28,
      displaced: totals.displaced,
      neverOffered: history.first.filter((t) => t < 0).length,
    },
    counts: {
      overdueOmissions: history.rounds.reduce(
        (acc, r, i) =>
          acc +
          r.displaced.filter(
            (id) => decisions[i].waits[decisions[i].ids.indexOf(id)] >= 336,
          ).length,
        0,
      ),
      budget,
      shifted,
      attempts: totals.attempts,
      cancelled: totals.cancelledPairs,
      displacingBatches: totals.displacingBatches,
      vulnerableToTwo: row.twoVulnerable,
      lostCapacity: totals.lostCapacity,
      ...access,
      lateOmitted,
      lateOneWindow,
      earlyAdded,
      repeatMissed: repeatMissed.size,
      repeatedOutsiders: repeatedOutsiders.size,
      servedOutsiders: servedOutsiders.size,
      servedOffReference: servedOffReference.size,
    },
    cohort: {
      members: group.length,
      oneWindow: count((i) => w.context[i].constrained),
      offered28: count((i) => row.days[i] < 28),
      uncancelled28: count((i) => row.by28[i]),
      oneWindow28: count((i) => w.context[i].constrained && row.by28[i]),
      reachedByEnd: count((i) => history.completed[i] >= 0),
      withdrew: count((i) => history.withdrawn[i] >= 0),
      neverOffered: count((i) => history.first[i] < 0),
    },
  };
}

type Row = ReturnType<typeof measure>;
function aggregate(rows: Row[], field: "means" | "counts" | "cohort") {
  const grouped: Record<string, number> = {};
  for (const r of rows)
    for (const [k, v] of Object.entries(r[field]))
      grouped[k] = (grouped[k] ?? 0) + v;
  if (field === "means")
    for (const key of Object.keys(grouped))
      grouped[key] = round(grouped[key] / rows.length);
  return grouped;
}
function compare(rows: Row[], base: Row[]) {
  let gained = 0,
    lost = 0;
  for (const [j, r] of rows.entries()) {
    assert.deepEqual(r.group, base[j].group);
    for (const i of r.group) {
      if (r.by28[i] && !base[j].by28[i]) gained++;
      if (!r.by28[i] && base[j].by28[i]) lost++;
    }
  }
  const change = (key: keyof Row["means"]) =>
    paired(rows.map((r, i) => r.means[key] - base[i].means[key]));
  return {
    access: change("access"),
    oneWindow: change("oneWindow"),
    fit: change("fit"),
    cohort28: paired(
      rows.map((r, i) => r.cohort.uncancelled28 - base[i].cohort.uncancelled28),
    ),
    gained,
    lost,
  };
}
export function proactivePolicies(
  models: ReturnType<typeof pilotModels>,
  withTiming: boolean,
) {
  const arms: Arm[] = [
    ...protectedPolicies.map((previous) => ({
      previous,
      policy: protectedName(previous),
    })),
    ...fixed,
    ...models.flatMap((m) => [
      { policy: `${m.name}Raw`, probabilities: m.raw },
      { policy: `${m.name}Fitted`, probabilities: m.fit.probabilities },
    ]),
    ...(withTiming ? timing : []),
  ];
  return arms;
}

function evaluate(
  runs: number,
  regime: Regime,
  capacity: number,
  commonStart: boolean,
  training: Calibrator,
  pilot: Calibrator,
  models: ReturnType<typeof pilotModels>,
) {
  const arms = proactivePolicies(models, commonStart);
  const histories = arms.map((arm) => ({ arm, rows: [] as Row[] }));
  const heldOut = Array.from({ length: 6 }, () => ({
    offered: 0,
    cancelled: 0,
  }));
  for (let i = 0; i < runs; i++) {
    const w = world(firstPoolIndex + i, regime, capacity, true);
    for (const h of histories)
      h.rows.push(
        measure(w, h.arm, training, pilot, capacity, commonStart, heldOut),
      );
  }
  function get(name: string) {
    const h = histories.find((h) => h.arm.policy === name);
    assert(h);
    return h.rows;
  }
  const previous = get("protected");
  return {
    runs,
    regime,
    capacity,
    firstPoolIndex,
    commonStart,
    decisions: runs * 8 * arms.length,
    predictions: pilotScores(training, models, heldOut),
    results: histories.map(({ arm, rows }) => ({
      policy: arm.policy,
      means: aggregate(rows, "means"),
      counts: aggregate(rows, "counts"),
      cohort: commonStart ? aggregate(rows, "cohort") : undefined,
      minusProtected: compare(rows, previous),
    })),
    targetedMinusFront: commonStart
      ? compare(get("targetedReview"), get("earlySlots"))
      : undefined,
    floatingMinusFront: commonStart
      ? compare(get("floatingSlots"), get("earlySlots"))
      : undefined,
    floatingMinusFixed: commonStart
      ? compare(get("floatingSlots"), get("proactive"))
      : undefined,
    replication:
      commonStart && regime === "correlated"
        ? [0, runs / 2].map((start) => ({
            firstPoolIndex: firstPoolIndex + start,
            results: [
              "protected",
              "proactive",
              "earlySlots",
              "targetedReview",
              "floatingSlots",
              "additionalSlots",
            ].map((policy) => {
              const rows = get(policy).slice(start, start + runs / 2);
              return {
                policy,
                cohort: aggregate(rows, "cohort"),
                means: aggregate(rows, "means"),
              };
            }),
          }))
        : undefined,
  };
}

export function proactiveBenchmark(runs = 200) {
  if (
    !Number.isSafeInteger(runs) ||
    runs < 2 ||
    !Number.isSafeInteger(firstPoolIndex + 2 * runs)
  )
    throw new Error("INVALID_RUNS");
  const training = fitCalibrator(),
    pilot = fitCalibrator(1000, 400);
  assert(training.firstPool + training.runs <= firstPoolIndex);
  const models = pilotModels(training);
  return {
    synthetic: true,
    version: 1,
    seed,
    members: n,
    weeks: 8,
    training,
    models,
    fixed,
    timing,
    scarce: evaluate(2 * runs, "correlated", 3, true, training, pilot, models),
    stress: evaluate(runs, "stress", 3, true, training, pilot, models),
    usual: evaluate(runs, "correlated", 5, false, training, pilot, models),
  };
}
if (import.meta.main)
  console.log(JSON.stringify(proactiveBenchmark(), null, 2));
