import assert from "node:assert/strict";
import { staffingWorld } from "./adaptive-fixtures";
import { prepare, totals } from "./benchmark-adaptive";
import { loadFit } from "./benchmark-downstream";
import { measure } from "./benchmark-guarantee";
import { paired } from "./benchmark-preferences";
import { simulate } from "./benchmark-staffing";
import { clockAuditor, commonClocks } from "./clock-audit";
import { predictor } from "./downstream-model";
import { references } from "./downstream-sample";
import { guaranteeController, guaranteeRules, type Rule } from "./guarantee";
import { recoveryRounds, type Obligation } from "./recovery-obligations";
import { budgetLimits } from "./review-budget";
import { reviewRoster } from "./review-roster";
import { shiftImpact } from "./shift-impact";
import { n, round, seed, sum } from "./simulate";

const standard = {
  first: 70000,
  pools: 400,
  conditions: "standard",
  regime: "correlated",
} as const;
export const clockPanels = {
  standard,
  open: { ...standard, conditions: "open", pools: 200 },
  tight: { ...standard, conditions: "tight" },
  stress: { ...standard, first: 71000, regime: "stress" },
  historical: { ...standard, first: 60000 },
  confirmation: { ...standard, first: 72000, pools: 3000 },
  replication: { ...standard, first: 75000, pools: 3000 },
  followUp: { ...standard, first: 78000, pools: 4000 },
} as const;
export const clockRules = {
  eligibleClock: { clock: "eligible" },
  calendarReserved: { clock: "calendar", reservation: "reserve" },
  eligibleReserved: { clock: "eligible", reservation: "reserve" },
  eligibleDispatch: { clock: "eligible", reservation: "dispatch" },
  firstAvailable: { clock: "eligible", reservation: "firstAvailable" },
  firstDispatch: { clock: "eligible", reservation: "firstDispatch" },
} as const;
type Panel = keyof typeof clockPanels;
type Policy = Rule | keyof typeof clockRules;
type Run = ReturnType<typeof simulate>;
type Controller = ReturnType<typeof guaranteeController>;
type Pool = ReturnType<typeof staffingWorld>;
type Replay = { run: Run; controller: Controller; rows: Obligation[] };

// With and without the one-round hold, everything up to that choice
// must agree. Compare the original named claim, even if it later reopens.
function holdEffect(withHold: Replay, without: Replay) {
  const [h] = withHold.controller.reservation?.holds ?? [];
  const trial = withHold.run.history.rounds;
  const base = without.run.history.rounds;
  const cut = h?.week ?? trial.length;
  assert.deepEqual(trial.slice(0, cut), base.slice(0, cut));
  const result = {
    held: 0,
    changedCurrentOffer: 0,
    earlier: 0,
    later: 0,
    addedByExpiry: 0,
    lostByExpiry: 0,
  };
  if (!h) return result;
  result.held++;
  result.changedCurrentOffer = Number(
    base[h.week].selected.length > trial[h.week].selected.length,
  );
  function delivered(rows: Obligation[]) {
    const r = rows.find((o) => o.id === h.id && o.opened === h.opened);
    assert(r);
    return r.status === "offered" ? (r.closed ?? Infinity) : Infinity;
  }
  const x = delivered(without.rows),
    y = delivered(withHold.rows);
  result.earlier = Number(y < x);
  result.later = Number(y > x);
  result.addedByExpiry = Number(x > h.expires && y <= h.expires);
  result.lostByExpiry = Number(x <= h.expires && y > h.expires);
  return result;
}

function trace(replay: Replay) {
  const { controller: c, run, rows } = replay;
  const { holds = [], anchors = [] } = c.reservation ?? {};
  const stats = {
    held: holds.length,
    heldServed: 0,
    heldShifted: 0,
    heldCreditUsed: 0,
    repairs: anchors.length,
    repairedReleases: 0,
    targeted: c.redemptions.length,
    early: 0,
    earlyExceptions: 0,
    singleWindow: 0,
    firstChance: 0,
    secondChance: 0,
    laterChance: 0,
    met: 0,
  };
  const releases = run.releases ?? [];
  assert(holds.length <= 1);
  for (const h of holds) {
    const row = rows.find((r) => r.id === h.id && r.opened === h.opened);
    assert(row && row.opened < h.week && h.week < h.expires && h.expires <= 7);
    assert(!releases.some((r) => r.week === h.week));
    assert(!row.closed || row.closed > h.week);
    if (
      row.status === "offered" &&
      row.closed !== undefined &&
      row.closed <= h.expires
    ) {
      stats.heldServed++;
      if (row.shifted) stats.heldShifted++;
    }
    stats.heldCreditUsed += Number(
      releases.some((r) => r.week > h.week && r.week <= h.expires),
    );
  }
  for (const t of anchors) {
    const release = releases.find((r) => r.week === t);
    if (!release) continue;
    const s = run.decisions[t],
      tail = s.reference.at(-1);
    assert(
      tail &&
        release.recipients.includes(s.ids[tail.a]) &&
        release.recipients.includes(s.ids[tail.b]),
    );
    stats.repairedReleases++;
  }
  for (const { week, id, exception } of c.redemptions) {
    const row = rows.find((r) => r.id === id && r.closed === week);
    assert(row?.shifted && row.arrival > 0 && week < row.arrival + 4);
    if (row.blocked === 0) stats.firstChance++;
    else if (row.blocked === 1) stats.secondChance++;
    else stats.laterChance++;
    if (week < Math.min(row.due, row.arrival + 3)) {
      stats.early++;
      stats.earlyExceptions += Number(exception);
    }
    stats.singleWindow += Number(row.oneWindow);
    stats.met += Number(run.history.completed[id] === week);
  }
  return stats;
}
const both = (r: Obligation) => r.arrival > 0 && r.oneWindow;
export function metrics(
  pool: Pool,
  fixed: Run,
  budget: Replay,
  individual: Replay,
  trial: Replay,
) {
  const { run, controller, rows } = trial;
  const result = measure(pool, fixed, budget.run, run, budget.rows, controller);
  assert(result.audit);
  const audit = clockAuditor(run.decisions, run.history.rounds);
  const all = audit(rows);
  assert.equal(all.calendarOnTime, result.audit.work.all.onTime);
  assert.equal(all.calendarEscalated, result.audit.work.all.escalated);
  const { access } = run.row;
  assert.equal(
    access.omittedLater +
      access.omittedOneWindow +
      access.higherCancellation +
      access.higherHistoricalRisk +
      access.lowerMeeting,
    0,
  );
  const single = rows.filter(both);
  const direct = shiftImpact(
    pool.w.tape.arrival,
    pool.w.context.map((p) => p.constrained),
    individual.run.history,
    run.history,
  );
  return {
    laterVsIndividual: direct.later,
    bothVsIndividual: direct.both,
    activity: result.activity,
    byGroup: result.impact,
    decisions: result.audit.decisions,
    reservation: trace(trial),
    work: {
      all,
      later: audit(rows.filter((r) => r.arrival > 0)),
      both: audit(single),
      miss: audit(rows.filter((r) => r.reason === "miss")),
    },
    vsIndividual: commonClocks(individual.rows, rows),
    vsBudget: commonClocks(budget.rows, rows),
    singleVsIndividual: commonClocks(individual.rows.filter(both), single),
  };
}
type Row = ReturnType<typeof metrics>;
export function summarize<T extends string>(policy: T, rows: Row[]) {
  const activity = totals(rows.map((r) => r.activity));
  const decisions = rows.map((r) => r.decisions);
  const { meeting, offer, ...counts } = totals(decisions);
  const work = (g: keyof Row["work"]) => totals(rows.map((r) => r.work[g]));
  const group = (g: keyof Row["byGroup"]) =>
    totals(rows.map((r) => r.byGroup[g]));
  return {
    policy,
    laterVsIndividual: totals(rows.map((r) => r.laterVsIndividual)),
    bothVsIndividual: totals(rows.map((r) => r.bothVsIndividual)),
    activity,
    fitPerMeeting: activity.met ? round(activity.points / activity.met) : null,
    byGroup: {
      all: group("all"),
      later: group("later"),
      both: group("both"),
      oneWindow: group("oneWindow"),
      afterShift: group("afterShift"),
      finalIntake: group("finalIntake"),
    },
    decisions: {
      ...counts,
      meeting: round(meeting),
      offer: round(offer),
      maxMeeting: Math.max(...decisions.map((d) => d.meeting)),
      maxOffer: Math.max(...decisions.map((d) => d.offer)),
    },
    reservation: totals(rows.map((r) => r.reservation)),
    work: {
      all: work("all"),
      later: work("later"),
      both: work("both"),
      miss: work("miss"),
    },
    vsIndividual: totals(rows.map((r) => r.vsIndividual)),
    vsBudget: totals(rows.map((r) => r.vsBudget)),
    singleVsIndividual: totals(rows.map((r) => r.singleVsIndividual)),
  };
}
export function clockBenchmark(panel: Panel, size?: number) {
  if (!Object.hasOwn(clockPanels, panel)) throw new Error("INVALID_PANEL");
  const design = clockPanels[panel],
    pools = size ?? design.pools;
  if (!Number.isSafeInteger(pools) || pools < 2 || pools > design.pools)
    throw new Error("INVALID_RUNS");
  const study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads),
    ref = references(study);
  const broad =
    panel === "standard" || panel === "open" || panel === "historical";
  const policies: Policy[] = [
    "adaptiveBudget",
    ...(broad ? guaranteeRules : (["individual", "reserveDue"] as const)),
    ...(Object.keys(clockRules) as (keyof typeof clockRules)[]),
  ];
  const data = new Map<Policy, Row[]>(policies.map((p) => [p, []]));
  function rows(p: Policy) {
    const list = data.get(p);
    assert(list);
    return list;
  }
  const fixedRows: ReturnType<typeof measure>[] = [];
  const holds: ReturnType<typeof holdEffect>[] = [],
    firstHolds: ReturnType<typeof holdEffect>[] = [];
  const examples: {
    pool: number;
    policy: Policy;
    claim: Obligation;
    prior?: Obligation;
    exception: boolean;
  }[] = [];
  let staffed = 0;
  for (let index = design.first; index < design.first + pools; index++) {
    const pool = staffingWorld(index, design.regime);
    const roster = reviewRoster(
      index,
      pool.w.tape.weeks.length,
      design.conditions,
    );
    staffed += sum(roster.map((w) => w.base));
    const fixed = simulate(pool, roster, ref.fixed, study);
    function execute(policy: Policy): Replay {
      const isNew = (p: Policy): p is keyof typeof clockRules =>
        Object.hasOwn(clockRules, p);
      const controller = isNew(policy)
        ? guaranteeController(
            pool,
            study,
            predict,
            fit.cut.lossMax,
            "individual",
            clockRules[policy],
          )
        : guaranteeController(pool, study, predict, fit.cut.lossMax, policy);
      const run = simulate(
        pool,
        roster,
        ref.previous,
        study,
        controller.gate,
        controller,
      );
      return { run, controller, rows: controller.book.report() };
    }
    const budget = execute("adaptiveBudget"),
      individual = execute("individual");
    fixedRows.push(measure(pool, fixed, budget.run, fixed, budget.rows));
    const trials = new Map<Policy, Replay>();
    for (const policy of policies) {
      const trial =
        policy === "adaptiveBudget"
          ? budget
          : policy === "individual"
            ? individual
            : execute(policy);
      const row = metrics(pool, fixed, budget, individual, trial);
      trials.set(policy, trial);
      rows(policy).push(row);
      if (policy === "eligibleReserved" && examples.length < 4) {
        for (const t of trial.controller.redemptions) {
          const claim = trial.rows.find(
            (r) => r.id === t.id && r.closed === t.week,
          );
          assert(claim);
          const prior = individual.rows.find(
            (r) =>
              r.id === claim.id &&
              r.opened === claim.opened &&
              r.reason === claim.reason,
          );
          if (prior && prior.closed !== claim.closed)
            examples.push({
              pool: index,
              policy,
              claim,
              prior,
              exception: t.exception,
            });
        }
      }
    }
    function get(policy: Policy) {
      const trial = trials.get(policy);
      assert(trial);
      return trial;
    }
    holds.push(holdEffect(get("eligibleReserved"), get("eligibleDispatch")));
    firstHolds.push(holdEffect(get("firstAvailable"), get("firstDispatch")));
  }
  const results = policies.map((p) => summarize(p, rows(p)));
  for (const r of results)
    assert.equal(r.activity.scheduled + r.activity.expired, staffed);
  function compare(policy: Policy, reference: Policy) {
    const t = rows(policy),
      b = rows(reference);
    const delta = (f: (r: Row) => number) =>
      paired(t.map((r, i) => f(r) - f(b[i])));
    return {
      policy,
      reference,
      used: delta((r) => r.activity.usedExtra),
      laterMet28: delta((r) => r.byGroup.later.met28),
      laterOffered28: delta((r) => r.byGroup.later.offered28),
      lostMeeting: delta((r) => r.byGroup.later.lostMeeting),
      lostOffer: delta((r) => r.byGroup.later.lostOffer),
      bothMet28: delta((r) => r.byGroup.both.met28),
      afterMet28: delta((r) => r.byGroup.afterShift.met28),
      delivered: delta((r) => r.work.all.delivered),
      calendarOnTime: delta((r) => r.work.all.calendarOnTime),
      eligibleOnTime: delta((r) => r.work.all.eligibleOnTime),
      calendarEscalated: delta((r) => r.work.all.calendarEscalated),
      eligibleEscalated: delta((r) => r.work.all.eligibleEscalated),
    };
  }
  return {
    synthetic: true,
    seed,
    members: n,
    recoveryRounds,
    limits: budgetLimits,
    panel,
    ...design,
    pools,
    staffed,
    holdEffect: { eligible: totals(holds), first: totals(firstHolds) },
    fixed: {
      policy: "selectedGuard",
      activity: totals(fixedRows.map((r) => r.activity)),
      all: totals(fixedRows.map((r) => r.impact.all)),
      later: totals(fixedRows.map((r) => r.impact.later)),
      both: totals(fixedRows.map((r) => r.impact.both)),
    },
    results,
    examples,
    contrasts: [
      compare("firstDispatch", "firstAvailable"),
      compare("firstDispatch", "adaptiveBudget"),
      ...policies
        .filter((p) => p !== "eligibleReserved")
        .map((p) => compare("eligibleReserved", p)),
      ...policies
        .filter((p) => p !== "individual" && p !== "eligibleReserved")
        .map((p) => compare(p, "individual")),
    ],
  };
}
if (import.meta.main)
  console.log(
    JSON.stringify(clockBenchmark(process.argv[2] as Panel), null, 2),
  );
