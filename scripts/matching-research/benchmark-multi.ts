import assert from "node:assert/strict";
import { waitReference } from "./allocator";
import { paired } from "./benchmark-preferences";
import { proactivePolicies, proactiveStrategy } from "./benchmark-proactive";
import { auditAccess } from "./benchmark-protected";
import { fitCalibrator, type Calibrator } from "./calibration";
import { pilotModels } from "./decision-pilot";
import { replay, type Snapshot } from "./dynamic";
import {
  current,
  observe,
  sample,
  trainModels,
  validateModels,
} from "./multi-evaluation";
import type { LanguageScorer } from "./multi-language";
import { outcomeWorld, samples } from "./multi-fixtures";
import {
  multiMatching,
  offerInputs,
  predictOffer,
  type Model,
  type Scale,
} from "./multi-outcome";
import { survivesWithdrawals } from "./opportunity";
import { satisfaction } from "./preference-fixtures";
import { n, round, seed, sum } from "./simulate";
import type { Regime } from "./uncertainty-fixtures";

export type MultiArm = ReturnType<typeof proactivePolicies>[number] & {
  model?: Model;
  scale?: Scale;
  useReadiness?: boolean;
  protectForecast?: boolean;
  protectArrivals?: boolean;
  score?: LanguageScorer;
};
type Pool = ReturnType<typeof outcomeWorld>;

export function multiPolicies(
  calibrator: Calibrator,
  models: Model[],
  timing: boolean,
) {
  const arms: MultiArm[] = proactivePolicies(pilotModels(calibrator), timing);
  for (const model of models) {
    arms.push(
      { policy: `${model.name}MultiRaw`, model, scale: "raw" },
      { policy: `${model.name}Multi`, model },
    );
    if (model.name === "stack") {
      arms.push(
        { policy: "stackNoReadiness", model, useReadiness: false },
        { policy: "stackFloor", model, protectForecast: true },
      );
      if (timing)
        arms.push(
          { policy: "stackEarly", model, timing: "front" },
          { policy: "stackFloating", model, timing: "floating" },
        );
    }
  }
  return arms;
}

export function multiStrategy(
  pool: Pool,
  arm: MultiArm,
  guard: Calibrator,
  pilot: Calibrator,
  capacity: number,
) {
  const { w } = pool;
  const { model } = arm;
  return proactiveStrategy(
    w,
    arm,
    guard,
    pilot,
    capacity,
    false,
    model
      ? (s, prior) =>
          multiMatching(
            s,
            current(pool, s),
            prior,
            guard,
            model,
            arm.protectArrivals
              ? {
                  ...arm,
                  protectAlso: s.ids.map((id) => w.tape.arrival[id] > 0),
                }
              : arm,
          )
      : undefined,
  );
}

function run(
  pool: Pool,
  arm: MultiArm,
  guard: Calibrator,
  pilot: Calibrator,
  capacity: number,
  observations: ReturnType<typeof sample>,
) {
  const { w, resolve } = pool;
  const { ledger, select, staffing } = multiStrategy(
    pool,
    arm,
    guard,
    pilot,
    capacity,
  );
  const decisions: Snapshot[] = [];
  const history = replay(
    w.tape,
    staffing,
    (s) => {
      decisions.push(s);
      const pairs = select(s);
      ledger.record(s, pairs);
      return pairs;
    },
    resolve,
  );
  if (arm.policy === "preserveWait")
    observe(observations, pool, decisions, history);
  return measureMulti(pool, arm, guard, capacity, decisions, history);
}

export function measureMulti(
  pool: Pool,
  arm: MultiArm,
  guard: Calibrator,
  capacity: number,
  decisions: Snapshot[],
  history: ReturnType<typeof replay>,
  calendar?: { ordinary: readonly number[]; budget: number },
) {
  const { w } = pool;
  const { model } = arm;
  const access = auditAccess({ history, decisions }, w.context, guard);
  const { first, completed, rounds } = history;
  let budget = 0,
    offered = 0,
    declined = 0,
    cancelled = 0,
    noShow = 0,
    met = 0,
    points = 0;
  let lateOmitted = 0,
    lateOneWindow = 0,
    lateOverdue = 0;
  let oneWindowChanged = 0,
    higherCancellation = 0,
    lowerMeeting = 0;
  let displaced = 0,
    vulnerableToTwo = 0,
    overdueOmissions = 0,
    lostCapacity = 0,
    priorLost = 0;
  for (const [t, r] of rounds.entries()) {
    const s = decisions[t];
    budget += s.capacity;
    offered += r.selected.length;
    declined += r.declined?.length ?? 0;
    cancelled += r.cancelled.length;
    noShow += r.noShow?.length ?? 0;
    for (const { a, b } of r.selected)
      if (completed[a] === t) {
        assert.equal(completed[b], t);
        met++;
        points += satisfaction(w.profiles.people[a], w.profiles.people[b]);
      }
    lostCapacity += r.remainingCapacityLoss;
    priorLost += r.priorCoverageLost.length;
    const base = calendar?.ordinary[t] ?? capacity;
    if (s.capacity < base) {
      const ordinary = waitReference(s.ids.length, s.edges, base).batch;
      const selected = new Set(r.selected.flatMap((p) => [p.a, p.b]));
      for (const i of ordinary.flatMap((p) => [p.a, p.b])) {
        if (selected.has(s.ids[i])) continue;
        lateOmitted++;
        if (w.context[s.ids[i]].constrained) lateOneWindow++;
        if (s.waits[i] >= 336) lateOverdue++;
      }
    }
    if (model) {
      // Independently reconstruct partner changes from the stable offer log.
      const e = current(pool, s);
      for (const { a, b } of s.reference)
        for (const i of [a, b]) {
          if (!e.signals[i].constrained) continue;
          const id = s.ids[i];
          const actual = r.selected.find((p) => p.a === id || p.b === id);
          assert(actual);
          const j = s.ids.indexOf(actual.a === id ? actual.b : actual.a);
          if (j === a || j === b) continue;
          oneWindowChanged++;
          const old = offerInputs(e, a, b, arm.score);
          const changed = offerInputs(e, i, j, arm.score);
          assert(old && changed);
          const previous = predictOffer(model, arm.scale ?? "calibrated", old);
          const next = predictOffer(model, arm.scale ?? "calibrated", changed);
          if (next.cancellation > previous.cancellation) higherCancellation++;
          if (next.bounded < previous.bounded) lowerMeeting++;
        }
      assert(r.displaced.length <= 2);
      assert.equal(r.selected.length, s.reference.length);
    }
    if (!r.displaced.length) continue;
    displaced += r.displaced.length;
    const taken = new Set(r.selected.flatMap(({ a, b }) => [a, b]));
    const rest = s.edges.filter(
      ({ a, b }) => !taken.has(s.ids[a]) && !taken.has(s.ids[b]),
    );
    const moved = r.displaced.map((id) => s.ids.indexOf(id));
    overdueOmissions += moved.filter((i) => s.waits[i] >= 336).length;
    if (!survivesWithdrawals(s.ids.length, rest, moved, 2)) vulnerableToTwo++;
  }
  const accepted = offered - declined;
  assert.equal(accepted, cancelled + noShow + met);
  assert.equal(
    budget,
    calendar?.budget ??
      decisions.length * capacity + (arm.timing === "added" ? 2 : 0),
  );
  if (model)
    assert.equal(
      access.removed +
        access.worseOdds +
        vulnerableToTwo +
        overdueOmissions +
        lostCapacity +
        priorLost,
      0,
    );
  if (arm.protectForecast) assert.equal(higherCancellation + lowerMeeting, 0);
  const within = (t: number, id: number) =>
    t >= w.tape.arrival[id] && t < w.tape.arrival[id] + 4;
  const offered28 = first.filter(within).length;
  const met28 = completed.filter(within).length;
  const oneWindow28 = completed.filter(
    (t, id) => within(t, id) && w.context[id].constrained,
  ).length;
  return {
    budget,
    offered,
    declined,
    accepted,
    cancelled,
    noShow,
    met,
    points,
    offered28,
    met28,
    oneWindow28,
    flexible28: met28 - oneWindow28,
    displaced,
    vulnerableToTwo,
    overdueOmissions,
    lostCapacity,
    priorLost,
    lateOmitted,
    lateOneWindow,
    lateOverdue,
    oneWindowChanged,
    higherCancellation,
    lowerMeeting,
    ...access,
  };
}
type Row = ReturnType<typeof run>;
function summary(rows: Row[]) {
  const total = (key: keyof Row) => sum(rows.map((r) => r[key]));
  const average = (key: keyof Row) => round(total(key) / rows.length);
  const counts = Object.fromEntries(
    (Object.keys(rows[0]) as (keyof Row)[]).map((k) => [k, total(k)]),
  ) as Row;
  const means = {
    meetings: average("met"),
    offered28: average("offered28"),
    met28: average("met28"),
    oneWindow28: average("oneWindow28"),
    flexible28: average("flexible28"),
    fitPerMeeting: counts.met ? round(counts.points / counts.met) : null,
  };
  const { oneWindowChanged, higherCancellation, lowerMeeting, ...totals } =
    counts;
  return { counts: totals, means };
}
function comparison(rows: Row[], base: Row[]) {
  const difference = (key: keyof Row) =>
    paired(rows.map((r, i) => r[key] - base[i][key]));
  return {
    meetings: difference("met"),
    met28: difference("met28"),
    oneWindow28: difference("oneWindow28"),
    offered28: difference("offered28"),
  };
}

function evaluate(
  runs: number,
  regime: Regime,
  capacity: number,
  guard: Calibrator,
  pilot: Calibrator,
  fits: ReturnType<typeof trainModels>,
  placebo = false,
) {
  const arms = multiPolicies(guard, fits.models, capacity === 3).filter(
    (a) =>
      !placebo ||
      a.model ||
      [
        "preserveWait",
        "proactive",
        "protected",
        "earlySlots",
        "floatingSlots",
      ].includes(a.policy),
  );
  const data = sample();
  const histories = arms.map((arm) => ({ arm, rows: [] as Row[] }));
  for (let i = 0; i < runs; i++) {
    const pool = outcomeWorld("test", i, regime, capacity, placebo);
    for (const { arm, rows } of histories)
      rows.push(run(pool, arm, guard, pilot, capacity, data));
  }
  function base(name: string) {
    const result = histories.find((h) => h.arm.policy === name);
    assert(result);
    return result.rows;
  }
  const results = histories.map(({ arm, rows }) => {
    const control =
      arm.timing === "front"
        ? "earlySlots"
        : arm.timing === "floating"
          ? "floatingSlots"
          : "proactive";
    return {
      policy: arm.policy,
      ...summary(rows),
      minusProactive: comparison(rows, base("proactive")),
      ...(arm.model
        ? {
            model: arm.model.name,
            oneWindowAudit: {
              changed: sum(rows.map((r) => r.oneWindowChanged)),
              higherCancellation: sum(rows.map((r) => r.higherCancellation)),
              lowerMeeting: sum(rows.map((r) => r.lowerMeeting)),
            },
            scale: arm.scale ?? "calibrated",
            ...(control === "proactive"
              ? { minusStatistical: comparison(rows, base("statisticalMulti")) }
              : {
                  control,
                  minusSameScheduleRule: comparison(rows, base(control)),
                }),
          }
        : {}),
    };
  });
  return {
    runs,
    regime,
    capacity,
    placebo,
    decisions: runs * 8 * arms.length,
    predictions: validateModels(fits, data),
    results,
  };
}
export function multiBenchmark(runs = 200) {
  if (!Number.isSafeInteger(runs) || runs < 2 || runs * 2 > samples.test.pools)
    throw new Error("INVALID_RUNS");
  const guard = fitCalibrator(),
    pilot = fitCalibrator(1000, 400);
  const fits = trainModels();
  return {
    synthetic: true,
    version: 1,
    seed,
    members: n,
    weeks: 8,
    samples,
    ...fits.summary,
    scarce: evaluate(2 * runs, "correlated", 3, guard, pilot, fits),
    stress: evaluate(runs, "stress", 3, guard, pilot, fits),
    usual: evaluate(runs, "correlated", 5, guard, pilot, fits),
    unrelatedNotes: evaluate(
      2 * runs,
      "correlated",
      3,
      guard,
      pilot,
      fits,
      true,
    ),
  };
}
if (import.meta.main) console.log(JSON.stringify(multiBenchmark(), null, 2));
