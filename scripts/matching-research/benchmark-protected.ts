import assert from "node:assert/strict";
import type { Pair } from "./allocator";
import { compare } from "./benchmark-dynamic";
import { paired } from "./benchmark-preferences";
import {
  chooseUncertaintyPolicy,
  policyName,
  replayAndScore,
  summary,
  uncertaintyPolicies,
  world,
} from "./benchmark-uncertainty";
import { fitCalibrator, riskBin, type Calibrator } from "./calibration";
import { CalibrationMetrics } from "./calibration-metrics";
import type { Snapshot } from "./dynamic";
import { priorSurvival } from "./forecast";
import { asOf } from "./preference-fixtures";
import { protectedMatching, type ProtectedOptions } from "./protected";
import { mean, n, round, seed, sum } from "./simulate";
import type { Regime, Signal } from "./uncertainty-fixtures";

type Arm = Required<ProtectedOptions> & { policy: string };
const main: Arm = {
  policy: "protected",
  access: "individual",
  ranking: "calibrated",
};
const small: Arm = { ...main, policy: "protectedSmall" };
const arms: Arm[] = [
  main,
  small,
  { ...main, policy: "calibratedOnly", access: "none" },
  { ...main, policy: "protectPlaces", access: "people" },
  { ...main, policy: "protectGroup", access: "group" },
  { ...main, policy: "protectedFit", ranking: "fit" },
  { ...main, policy: "protectedPrior", ranking: "prior" },
];
type Policy = (typeof uncertaintyPolicies)[number] | Arm;
export const protectedPolicies = [...uncertaintyPolicies, ...arms];
export function protectedName(method: Policy) {
  return isArm(method) ? method.policy : policyName(method);
}
export function chooseProtectedPolicy(
  w: ReturnType<typeof world>,
  s: Snapshot,
  method: Policy,
  model: Calibrator,
  pilot: Calibrator,
) {
  if (!isArm(method)) return chooseUncertaintyPolicy(w, s, method);
  return protectedMatching(
    s,
    s.ids.map((i) => w.profiles.people[i]),
    asOf + s.week * 168 * 3600000,
    s.ids.map((i) => w.context[i]),
    method === small ? pilot : model,
    method,
  );
}
type Run = ReturnType<typeof replayAndScore>;
const isArm = (method: Policy): method is Arm =>
  typeof method === "object" && "access" in method;

// Same held-out offers for each predictor. Pair scores include cancellations
// by either endpoint. Retain pool totals to account for shared shocks.
class RiskAudit {
  private metrics = new CalibrationMetrics();
  private pools: { offers: number; prior: number; flat: number }[] = [];
  constructor(readonly model: Calibrator) {}
  add(run: Run, people: Signal[]) {
    const model = this.model;
    const flat =
      sum(model.bins.map((b) => b.cancelled)) /
      sum(model.bins.map((b) => b.offered));
    const pool = { offers: 0, prior: 0, flat: 0 };
    for (const { selected, cancelled } of run.history.rounds) {
      for (const { a, b } of selected) {
        const event = cancelled.some((e) => e.a === a && e.b === b);
        const x = people[a],
          y = people[b];
        const bin = riskBin(x, y);
        const calibrated = model.bins[bin].probability;
        const prior = 1 - priorSurvival(x, y);
        this.metrics.add(
          bin,
          Number(x.constrained) + Number(y.constrained),
          event,
          calibrated,
          prior,
          flat,
        );
        const loss = (p: number) => (p - Number(event)) ** 2;
        pool.offers++;
        pool.prior += loss(calibrated) - loss(prior);
        pool.flat += loss(calibrated) - loss(flat);
      }
    }
    this.pools.push(pool);
  }
  summary() {
    const result = this.metrics.summary();
    const difference = (k: "flat" | "prior") => {
      if (!result.offers) return null;
      const delta = sum(this.pools.map((p) => p[k])) / result.offers;
      const count = this.pools.length;
      const variance = sum(
        this.pools.map((p) => (p[k] - delta * p.offers) ** 2),
      );
      const se = Math.sqrt((variance * count) / (count - 1)) / result.offers;
      return { delta: +delta.toFixed(7), se: +se.toFixed(7) };
    };
    return {
      trainingPools: this.model.runs,
      ...result,
      brierMinusPrior: difference("prior"),
      brierMinusFlat: difference("flat"),
    };
  }
}

// Reconstruct the local reference and the selected batch independently by
// stable ID. A missed place and a retained place with worse odds are distinct.
export function auditAccess(
  run: Pick<Run, "history" | "decisions">,
  people: Signal[],
  model: Calibrator,
  prior = false,
) {
  let referencePlaces = 0,
    removed = 0,
    worseOdds = 0,
    groupLossBatches = 0;
  const chances = (pairs: Pair[]) => {
    const result = new Map<number, number>();
    for (const { a, b } of pairs) {
      const x = people[a],
        y = people[b];
      const survival = prior
        ? priorSurvival(x, y)
        : 1 - model.bins[riskBin(x, y)].probability;
      const units = Math.round(1_000_000 * survival);
      if (x.constrained) result.set(a, units);
      if (y.constrained) result.set(b, units);
    }
    return result;
  };
  for (const [t, s] of run.decisions.entries()) {
    const reference = chances(
      s.reference.map(({ a, b }) => ({ a: s.ids[a], b: s.ids[b] })),
    );
    const chosen = chances(run.history.rounds[t].selected);
    referencePlaces += reference.size;
    if (sum([...chosen.values()]) < sum([...reference.values()]))
      groupLossBatches++;
    for (const [id, p] of reference) {
      const q = chosen.get(id);
      if (q === undefined) removed++;
      else if (q < p) worseOdds++;
    }
  }
  return { referencePlaces, removed, worseOdds, groupLossBatches };
}

function measure(
  method: Policy,
  w: ReturnType<typeof world>,
  capacity: number,
  model: Calibrator,
  pilot: Calibrator,
  audits: RiskAudit[],
) {
  const selectedModel = method === small ? pilot : model;
  const selector = isArm(method)
    ? (s: Snapshot) => chooseProtectedPolicy(w, s, method, model, pilot)
    : method;
  const run = replayAndScore(w, selector, capacity);
  const { row, history, decisions } = run;
  const access = auditAccess(run, w.context, model);
  if (isArm(method)) {
    assert.equal(row.twoVulnerable, 0);
    const check =
      method.ranking === "prior" || method === small
        ? auditAccess(run, w.context, selectedModel, method.ranking === "prior")
        : access;
    if (method.access !== "none") assert.equal(check.removed, 0);
    if (method.access === "individual") assert.equal(check.worseOdds, 0);
    if (method.access === "individual" || method.access === "group")
      assert.equal(check.groupLossBatches, 0);
    for (const [t, r] of history.rounds.entries()) {
      assert.equal(r.selected.length, decisions[t].reference.length);
      assert(r.displaced.length <= 2);
      assert.equal(
        r.jointlyMissed.length +
          r.priorCoverageLost.length +
          r.remainingCapacityLoss,
        0,
      );
    }
  }
  for (const audit of audits) audit.add(run, w.context);
  const limited = w.context.flatMap((p, i) => (p.constrained ? [i] : []));
  const limitedDays = limited.map((i) => row.days[i]);
  return {
    ...row,
    access,
    limited,
    constrainedOffered28: limitedDays.filter((d) => d < 28).length,
    constrainedDays: mean(limitedDays),
    constrainedAfter14: limitedDays.filter((d) => d > 14).length,
  };
}
type Row = ReturnType<typeof measure>;

function totals(policy: string, rows: Row[]) {
  const count = (k: keyof Row["access"]) => sum(rows.map((r) => r.access[k]));
  return {
    ...summary(policy, rows),
    constrainedOffered28: round(mean(rows.map((r) => r.constrainedOffered28))),
    constrainedDays: round(mean(rows.map((r) => r.constrainedDays))),
    constrainedAfter14: round(mean(rows.map((r) => r.constrainedAfter14))),
    accessTotals: {
      referencePlaces: count("referencePlaces"),
      removed: count("removed"),
      worseOdds: count("worseOdds"),
      groupLossBatches: count("groupLossBatches"),
    },
  };
}
function differences(rows: Row[], base: Row[]) {
  let gained = 0,
    lost = 0;
  for (const [j, r] of rows.entries()) {
    for (const i of r.limited) {
      if (r.by28[i] && !base[j].by28[i]) gained++;
      if (!r.by28[i] && base[j].by28[i]) lost++;
    }
  }
  const diff = (
    key:
      "constrained" | "flexible" | "constrainedOffered28" | "constrainedDays",
  ) => paired(rows.map((r, i) => r[key] - base[i][key]));
  return {
    ...compare(rows, base),
    constrained28: diff("constrained"),
    flexible28: diff("flexible"),
    constrainedOffered28: diff("constrainedOffered28"),
    constrainedDays: diff("constrainedDays"),
    constrainedGained: round(gained / rows.length),
    constrainedLost: round(lost / rows.length),
  };
}

const firstPoolIndex = 8000;
function evaluate(
  runs: number,
  model: Calibrator,
  pilot: Calibrator,
  regime: Regime,
  capacity: number,
  alignWindows = true,
  split = false,
) {
  assert(model.firstPool + model.runs <= firstPoolIndex);
  assert(pilot.firstPool + pilot.runs <= firstPoolIndex);
  const histories = protectedPolicies.map((method) => {
    const policy = protectedName(method);
    return {
      method,
      policy,
      rows: [] as Row[],
      audits:
        policy === "preserveWait"
          ? [new RiskAudit(model), new RiskAudit(pilot)]
          : method === main
            ? [new RiskAudit(model)]
            : [],
    };
  });
  for (let i = firstPoolIndex; i < firstPoolIndex + runs; i++) {
    const w = world(i, regime, capacity, alignWindows);
    for (const h of histories)
      h.rows.push(measure(h.method, w, capacity, model, pilot, h.audits));
  }
  const target = histories.find((h) => h.method === main);
  assert(target);
  return {
    firstPoolIndex,
    runs,
    regime,
    capacity,
    alignWindows,
    calibration: histories.flatMap(({ policy, audits }) =>
      audits.map((audit) => ({ policy, ...audit.summary() })),
    ),
    results: histories.map(({ policy, rows }) => totals(policy, rows)),
    protectedMinus: histories
      .filter((h) => h !== target)
      .map(({ policy, rows }) => ({
        policy,
        ...differences(target.rows, rows),
      })),
    splits: split
      ? [0, runs / 2].map((start) => ({
          firstPoolIndex: firstPoolIndex + start,
          runs: runs / 2,
          results: histories
            .filter((h) =>
              [
                "protected",
                "calibratedOnly",
                "twoExitsOnly",
                "uncertainty",
                "dynamic",
                "preserveWait",
              ].includes(h.policy),
            )
            .map((h) =>
              totals(h.policy, h.rows.slice(start, start + runs / 2)),
            ),
        }))
      : undefined,
  };
}

// Preserve the original calibration check that led to the larger training
// sample. These observed pools never enter training or final evaluation.
function pilotCheck(training: Calibrator) {
  const first = 2000,
    runs = 400;
  const audit = new RiskAudit(training);
  for (let i = first; i < first + runs; i++) {
    const w = world(i, "correlated", 5, true);
    audit.add(replayAndScore(w, "preserveWait", 5), w.context);
  }
  return {
    firstPoolIndex: first,
    runs,
    training,
    calibration: audit.summary(),
  };
}

export function protectedBenchmark(runs = 200) {
  if (
    !Number.isSafeInteger(runs) ||
    runs < 2 ||
    !Number.isSafeInteger(firstPoolIndex + 2 * runs)
  )
    throw new Error("INVALID_RUNS");
  const pilot = fitCalibrator(1000, 400);
  const training = fitCalibrator();
  return {
    synthetic: true,
    version: 1,
    seed,
    members: n,
    weeks: 8,
    training,
    pilot: pilotCheck(pilot),
    arms,
    correlated: evaluate(
      2 * runs,
      training,
      pilot,
      "correlated",
      5,
      true,
      true,
    ),
    independent: evaluate(runs, training, pilot, "independent", 5),
    stress: evaluate(runs, training, pilot, "stress", 5),
    constrained: evaluate(runs, training, pilot, "correlated", 3),
    unaligned: evaluate(runs, training, pilot, "correlated", 5, false),
  };
}
if (import.meta.main)
  console.log(JSON.stringify(protectedBenchmark(), null, 2));
