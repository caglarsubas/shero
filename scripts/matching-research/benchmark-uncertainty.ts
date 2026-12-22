import assert from "node:assert/strict";
import { byWait, type Pair } from "./allocator";
import {
  chooseDynamicPolicy,
  compare,
  evaluateOutcome,
  methods,
  summarizePolicy,
  type Method,
} from "./benchmark-dynamic";
import { paired } from "./benchmark-preferences";
import { replay, type Snapshot, type Staffing } from "./dynamic";
import { forecast, type Forecast } from "./forecast";
import { coversTogether, survivesWithdrawals } from "./opportunity";
import { asOf, fixture } from "./preference-fixtures";
import { n, round, seed, sum } from "./simulate";
import {
  signals,
  uncertainSchedule,
  type Regime,
} from "./uncertainty-fixtures";
import { uncertaintyMatching, type UncertaintyOptions } from "./uncertainty";

type Arm = Required<UncertaintyOptions> & { policy: string };
const main: Arm = {
  policy: "uncertainty",
  objective: "balanced",
  withdrawalLimit: 2,
  minContinuationShare: 0.25,
  protectFirst: 0,
};
const arms: Arm[] = [
  main,
  { ...main, policy: "riskOnly", withdrawalLimit: 0, minContinuationShare: 0 },
  {
    ...main,
    policy: "twoExitsOnly",
    objective: "fit",
    minContinuationShare: 0,
  },
  { ...main, policy: "scenariosOnly", objective: "fit", withdrawalLimit: 0 },
  { ...main, policy: "noRiskWeight", objective: "fit" },
  { ...main, policy: "noExitGuard", withdrawalLimit: 0 },
  { ...main, policy: "noScenarioGuard", minContinuationShare: 0 },
  { ...main, policy: "oneExit", withdrawalLimit: 1 },
  { ...main, policy: "oneExitNoRisk", withdrawalLimit: 1, objective: "fit" },
  { ...main, policy: "threeExits", withdrawalLimit: 3 },
  { ...main, policy: "protectTenUncertain", protectFirst: 10 },
  { ...main, policy: "expectedFit", objective: "expectedFit" },
  { ...main, policy: "halfScenarios", minContinuationShare: 0.5 },
];
export const uncertaintyPolicies = [...methods, ...arms];
export function policyName(method: Policy) {
  return typeof method === "string"
    ? method === "people"
      ? "personalized"
      : method
    : method.policy;
}
const drawCount = 48;
const ids = Array.from({ length: n }, (_, i) => i);
const endpoints = ({ a, b }: Pair) => [a, b];
const key = (a: number, b: number) => Math.min(a, b) * n + Math.max(a, b);

// Cache random draws for a whole pool-week, then intersect them with the
// policy's current edges. Only local forecasts reach the allocator.
export function projectForecast(full: Forecast, s: Snapshot): Forecast {
  const local = new Map(s.edges.map((e) => [key(s.ids[e.a], s.ids[e.b]), e]));
  return {
    survival: s.ids.map((a) => s.ids.map((b) => full.survival[a][b])),
    continuations: full.continuations.map((graph) => {
      const visible: Pair[] = [];
      for (const { a, b } of graph) {
        const pair = local.get(key(a, b));
        if (pair) visible.push({ a: pair.a, b: pair.b });
      }
      return visible.sort(byWait);
    }),
  };
}

export function world(
  index: number,
  regime: Regime,
  capacity: number,
  alignWindows = false,
  rolling = false,
) {
  const tape = uncertainSchedule(index, regime, alignWindows, rolling);
  const profiles = fixture(index);
  const context = signals(index);
  const full = tape.weeks.map(({ edges }, week) =>
    forecast(
      { week, ids, edges, capacity, waits: [], reference: [], deferred: [] },
      context,
      index,
      drawCount,
    ),
  );
  let missed = 0,
    resumed = 0,
    multiple = 0,
    large = 0;
  let opportunities = 0,
    predicted = 0,
    cancelled = 0,
    brier = 0,
    flatBrier = 0;
  const gone = new Set<number>();
  const flat = 1 - (((0.95 + 0.82) / 2) * 0.95) ** 2;
  // Evaluate forecasts on all potential ready edges, before any policy
  // removes people. The generated shocks exist for unselected pairs too.
  for (const [t, week] of tape.weeks.entries()) {
    if (week.withdrawals.length >= 2) multiple++;
    if (week.withdrawals.length >= 5) large++;
    for (const id of week.withdrawals) gone.add(id);
    const renewed = new Set(week.reconfirmed);
    const shock = new Set(week.cancellations);
    for (const i of ids) {
      if (t <= tape.arrival[i] || gone.has(i)) continue;
      if (!renewed.has(i)) missed++;
      else if (!tape.weeks[t - 1].reconfirmed.includes(i)) resumed++;
    }
    for (const { a, b } of week.edges) {
      if (!renewed.has(a) || !renewed.has(b)) continue;
      const p = 1 - full[t].survival[a][b];
      const y = Number(shock.has(a) || shock.has(b));
      opportunities++;
      predicted += p;
      cancelled += y;
      brier += (p - y) ** 2;
      flatBrier += (flat - y) ** 2;
    }
  }
  return {
    tape,
    profiles,
    context,
    full,
    diagnostics: {
      missed,
      resumed,
      multiple,
      large,
      opportunities,
      predicted,
      cancelled,
      brier,
      flatBrier,
    },
  };
}

type World = ReturnType<typeof world>;
type Policy = Arm | Method;
function isNew(method: Policy): method is Arm {
  return typeof method !== "string" && "objective" in method;
}

export function chooseUncertaintyPolicy(w: World, s: Snapshot, method: Policy) {
  if (!isNew(method)) return chooseDynamicPolicy(s, w.profiles, method);
  return uncertaintyMatching(
    s,
    s.ids.map((i) => w.profiles.people[i]),
    asOf + s.week * 168 * 3600000,
    projectForecast(w.full[s.week], s),
    method,
  );
}

export function replayAndScore(
  w: World,
  method: Policy | ((s: Snapshot) => Pair[]),
  capacity: Staffing,
) {
  const { tape, profiles, context } = w;
  const decisions: Snapshot[] = [];
  const history = replay(tape, capacity, (s) => {
    decisions.push(s);
    return typeof method === "function"
      ? method(s)
      : chooseUncertaintyPolicy(w, s, method);
  });
  const outcome = evaluateOutcome(tape, profiles, history);
  const checked = typeof method !== "function" && isNew(method) ? method : null;
  let twoVulnerable = 0,
    threeVulnerable = 0,
    nextObserved = 0,
    nextJoint = 0;
  let missingRenewal = 0,
    departed = 0,
    renewedButMissed = 0;
  for (const [t, r] of history.rounds.entries()) {
    if (checked) {
      assert.equal(
        r.jointlyMissed.length +
          r.priorCoverageLost.length +
          r.remainingCapacityLoss,
        0,
      );
      assert(r.displaced.length <= 2);
      assert.equal(r.selected.length, decisions[t].reference.length);
    }
    if (!r.displaced.length) continue;
    const taken = new Set(r.selected.flatMap(endpoints));
    const s = decisions[t];
    const rest = s.edges.filter(
      (e) => !taken.has(s.ids[e.a]) && !taken.has(s.ids[e.b]),
    );
    const required = r.displaced.map((id) => s.ids.indexOf(id));
    const two = survivesWithdrawals(s.ids.length, rest, required, 2);
    const three = two && survivesWithdrawals(s.ids.length, rest, required, 3);
    if (!two) twoVulnerable++;
    if (!three) threeVulnerable++;
    if (checked) {
      if (checked.withdrawalLimit >= 2) assert(two);
      if (checked.withdrawalLimit === 3) assert(three);
      if (checked.minContinuationShare) {
        const valid = projectForecast(w.full[t], s).continuations.filter(
          (graph) =>
            coversTogether(
              s.ids.length,
              graph.filter(
                (e) => !taken.has(s.ids[e.a]) && !taken.has(s.ids[e.b]),
              ),
              required,
            ),
        ).length;
        assert(valid >= Math.ceil(drawCount * checked.minContinuationShare));
      }
    }
    // Next week's actual graph is inspected only after the replay. It can
    // include new partners; the allocator's projections cannot.
    const next = decisions[t + 1];
    if (!next) continue;
    nextObserved++;
    const targets = r.displaced.map((i) => next.ids.indexOf(i));
    if (r.displaced.some((i) => history.withdrawn[i] === t + 1)) departed++;
    else if (targets.includes(-1)) missingRenewal++;
    else if (coversTogether(next.ids.length, next.edges, targets)) nextJoint++;
    else renewedButMissed++;
  }
  const constrained = outcome.by28.filter(
    (yes, i) => yes && context[i].constrained,
  ).length;
  assert.equal(
    nextObserved,
    departed + missingRenewal + renewedButMissed + nextJoint,
  );
  const row = {
    ...outcome,
    constrained,
    flexible: outcome.totals.uncancelled28 - constrained,
    twoVulnerable,
    threeVulnerable,
    nextObserved,
    nextJoint,
    departed,
    missingRenewal,
    renewedButMissed,
  };
  return { row, decisions, history };
}
type Row = ReturnType<typeof replayAndScore>["row"];
export function summary(policy: string, rows: Row[]) {
  const total = (k: Exclude<keyof Row, "totals" | "days" | "by28">) =>
    sum(rows.map((r) => r[k]));
  return {
    ...summarizePolicy(policy, rows),
    constrained28: round(total("constrained") / rows.length),
    flexible28: round(total("flexible") / rows.length),
    cancellationRate: round(
      sum(rows.map((r) => r.totals.cancelledPairs)) /
        sum(rows.map((r) => r.totals.attempts)),
    ),
    batchTotals: {
      displaced: sum(rows.map((r) => r.totals.displacingBatches)),
      vulnerableToOneExit: sum(rows.map((r) => r.totals.vulnerableBatches)),
      vulnerableToTwoExits: total("twoVulnerable"),
      vulnerableToThreeExits: total("threeVulnerable"),
    },
    nextWeekTotals: {
      observed: total("nextObserved"),
      jointlyFeasible: total("nextJoint"),
      withdrew: total("departed"),
      missedRenewal: total("missingRenewal"),
      noJointOption: total("renewedButMissed"),
    },
  };
}
function evaluate(
  regime: Regime,
  capacity: number,
  offset: number,
  runs: number,
) {
  const histories = uncertaintyPolicies.map((method) => ({
    method,
    policy: policyName(method),
    rows: [] as Row[],
  }));
  const diagnostics: World["diagnostics"][] = [];
  for (let i = offset; i < offset + runs; i++) {
    const w = world(i, regime, capacity);
    diagnostics.push(w.diagnostics);
    for (const h of histories)
      h.rows.push(replayAndScore(w, h.method, capacity).row);
  }
  const target = histories.find((h) => h.method === main);
  assert(target);
  const total = (k: keyof World["diagnostics"]) =>
    sum(diagnostics.map((d) => d[k]));
  const rate = (k: keyof World["diagnostics"]) =>
    round(total(k) / total("opportunities"));
  return {
    regime,
    capacity,
    firstPoolIndex: offset,
    inputs: {
      poolWeeks: runs * 8,
      missedRenewals: total("missed"),
      renewedAfterGap: total("resumed"),
      weeksAtLeastTwoExits: total("multiple"),
      weeksAtLeastFiveExits: total("large"),
      potentialReadyPairs: total("opportunities"),
      predictedCancellation: rate("predicted"),
      realizedCancellation: rate("cancelled"),
      brier: rate("brier"),
      flatBrier: rate("flatBrier"),
    },
    results: histories.map((h) => summary(h.policy, h.rows)),
    uncertaintyMinus: histories
      .filter((h) => h !== target)
      .map((h) => ({
        policy: h.policy,
        ...compare(target.rows, h.rows),
        constrained28: paired(
          target.rows.map((r, i) => r.constrained - h.rows[i].constrained),
        ),
        flexible28: paired(
          target.rows.map((r, i) => r.flexible - h.rows[i].flexible),
        ),
      })),
  };
}

export function uncertaintyBenchmark(runs = 200) {
  if (!Number.isSafeInteger(runs) || runs < 2)
    throw new Error("NEED_MULTIPLE_POOLS");
  return {
    synthetic: true,
    version: 1,
    seed,
    runs,
    members: n,
    weeks: 8,
    drawCount,
    arms,
    correlated: evaluate("correlated", 5, 0, runs),
    independent: evaluate("independent", 5, 0, runs),
    stress: evaluate("stress", 5, 0, runs),
    constrained: evaluate("correlated", 3, 0, runs),
    replication: evaluate("correlated", 5, runs, runs),
  };
}
if (import.meta.main)
  console.log(JSON.stringify(uncertaintyBenchmark(), null, 2));
