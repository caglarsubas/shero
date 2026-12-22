import assert from "node:assert/strict";
import { staffingWorld } from "./adaptive-fixtures";
import { prepare, totals } from "./benchmark-adaptive";
import { loadFit } from "./benchmark-downstream";
import { paired } from "./benchmark-preferences";
import { simulate } from "./benchmark-staffing";
import { downstreamGate } from "./downstream";
import { predictor } from "./downstream-model";
import { references, scoreOpening } from "./downstream-sample";
import {
  guaranteeController,
  guaranteeRules,
  service,
  type Rule,
} from "./guarantee";
import { guaranteeImpact } from "./guarantee-impact";
import { recoveryRounds, type Obligation } from "./recovery-obligations";
import { budgetLimits } from "./review-budget";
import { reviewRoster } from "./review-roster";
import { n, round, seed, sum } from "./simulate";

const standard = {
  first: 60000,
  pools: 400,
  conditions: "standard",
  regime: "correlated",
} as const;
export const cohorts = {
  standard,
  open: { ...standard, conditions: "open", pools: 200 },
  tight: { ...standard, conditions: "tight" },
  stress: { ...standard, first: 61000, regime: "stress" },
  retrospective: { ...standard, first: 53000, pools: 4000 },
  confirmation: { ...standard, first: 62000, pools: 4000 },
  replication: { ...standard, first: 66000, pools: 3000 },
} as const;
const sets = {
  comparison: ["standard", "open", "tight", "stress"],
  retrospective: ["retrospective"],
  confirmation: ["confirmation"],
  replication: ["replication"],
} as const;
type Mode = keyof typeof sets;
const controls = ["selectedGuard", "protectedOpening", "lossOnly"] as const;
const names = [...controls, "adaptiveBudget", ...guaranteeRules] as const;
type Name = (typeof names)[number];
type Run = ReturnType<typeof simulate>;
type Controller = ReturnType<typeof guaranteeController>;
type Study = ReturnType<typeof prepare>;
type Pool = ReturnType<typeof staffingWorld>;
const groups = [
  "all",
  "later",
  "oneWindow",
  "both",
  "finalIntake",
  "afterShift",
] as const;
const reasons = [
  "exposure",
  "failedShift",
  "cancelled",
  "noShow",
  "miss",
  "displaced",
] as const;

function commonCases(base: Obligation[], trial: Obligation[]) {
  // Same ID, same event week and cause. Neither path can earn a delivery
  // by simply creating fewer obligations. Unmatched cases stay in totals.
  const out = {
    common: 0,
    earlier: 0,
    later: 0,
    addedOnTime: 0,
    missedOnTime: 0,
    addedDelivery: 0,
    missedDelivery: 0,
  };
  const due = (r: Obligation) =>
    r.status === "offered" ? (r.closed as number) : Infinity;
  for (const b of base) {
    const t = trial.find(
      (o) => o.id === b.id && o.opened === b.opened && o.reason === b.reason,
    );
    if (!t) continue;
    const x = due(b),
      y = due(t);
    out.common++;
    out.earlier += Number(y < x);
    out.later += Number(y > x);
    out.addedOnTime += Number(x > b.due && y <= t.due);
    out.missedOnTime += Number(x <= b.due && y > t.due);
    out.addedDelivery += Number(x === Infinity && y !== Infinity);
    out.missedDelivery += Number(y === Infinity && x !== Infinity);
  }
  return out;
}
export function measure(
  pool: Pool,
  fixed: Run,
  budget: Run,
  run: Run,
  records: Obligation[],
  controller?: Controller,
) {
  const { counts, access, used, timing, protection } = run.row;
  const impact = guaranteeImpact(
    pool.w.tape.arrival,
    pool.w.context.map((p) => p.constrained),
    fixed.history,
    budget.history,
    run.history,
    budget.releases?.[0]?.week,
  );
  assert.equal(impact.all.met28, counts.met28);
  assert.equal(impact.all.offered28, counts.offered28);
  const activity = {
    scheduled: counts.budget,
    saved: timing?.saved ?? 0,
    expired: timing?.expired ?? 0,
    usedExtra: used,
    offered: counts.offered,
    met: counts.met,
    points: counts.points,
    declined: counts.declined,
    cancelled: counts.cancelled,
    noShow: counts.noShow,
    laterPlaces: access.later,
    oneWindowPlaces: access.oneWindow,
    omittedLater: access.omittedLater,
    omittedOneWindow: access.omittedOneWindow,
  };
  if (!controller) return { impact, activity };
  const d = controller.summary(),
    rows = controller.book.report();
  assert(protection && timing);
  assert(d.meeting <= budgetLimits.meeting && d.offer <= budgetLimits.offer);
  assert.equal(used, d.first + d.second);
  assert.equal(d.previews, run.gateVetoes + used);
  assert.equal(
    d.previews,
    d.seen + d.edge + d.joint + d.withdrawals + d.reserved + d.isolated,
  );
  assert.equal(
    d.seen,
    d.limit + d.noTarget + d.reserve + d.threshold + d.cumulative + used,
  );
  assert.equal(d.dueAttempts, d.dueServed + d.dueBlocked);
  assert.equal(d.dueServed, controller.redemptions.length);
  assert.equal(
    d.exceptions,
    controller.redemptions.filter((t) => t.exception).length,
  );
  assert.equal(
    protection.releasedChangedBatch +
      protection.strandedOnRelease +
      protection.jointLossOnRelease +
      counts.lostCapacity +
      counts.priorLost +
      counts.vulnerableToTwo +
      counts.overdueOmissions,
    0,
  );
  if (controller.enforce) assert.equal(d.certified, used);
  for (const { id, week } of controller.redemptions) {
    assert(
      rows.some(
        (o) =>
          o.id === id &&
          o.status === "offered" &&
          o.closed === week &&
          o.shifted &&
          o.opened < week,
      ),
    );
    assert(
      run.releases?.some(
        (r) =>
          r.week === week && r.recipients.includes(id) && !r.neighbors.length,
      ),
    );
  }
  for (const r of rows) {
    const t = run.history.rounds.findIndex(
      (w, i) =>
        i > r.opened && w.selected.some((p) => p.a === r.id || p.b === r.id),
    );
    const exit = run.history.withdrawn[r.id];
    assert.equal(
      r.status,
      t >= 0 ? "offered" : exit >= 0 ? "withdrawn" : "open",
    );
    assert.equal(r.closed, t >= 0 ? t : exit >= 0 ? exit : undefined);
    assert.equal(r.escalated, (r.closed ?? run.history.rounds.length) > r.due);
  }
  const work = {
    all: service(rows),
    later: service(rows.filter((r) => r.arrival > 0)),
    both: service(rows.filter((r) => r.arrival > 0 && r.oneWindow)),
    ...Object.fromEntries(
      reasons.map((cause) => [
        cause,
        service(rows.filter((r) => r.reason === cause)),
      ]),
    ),
  } as Record<
    "all" | "later" | "both" | (typeof reasons)[number],
    ReturnType<typeof service>
  >;
  return {
    impact,
    activity,
    audit: { decisions: d, work, common: commonCases(records, rows) },
  };
}
type Row = ReturnType<typeof measure>;
function evaluate(
  study: Study,
  fit: ReturnType<typeof loadFit>,
  panel: keyof typeof cohorts,
  size?: number,
) {
  const design = cohorts[panel],
    pools = size ?? design.pools;
  const predict = predictor(fit.summary.heads),
    ref = references(study);
  const data = new Map<Name, Row[]>(names.map((name) => [name, []]));
  function rows(name: Name) {
    const list = data.get(name);
    assert(list);
    return list;
  }
  let staffed = 0;
  const examples: {
    pool: number;
    claims: Obligation[];
    redemptions: Controller["redemptions"];
  }[] = [];
  for (let i = design.first; i < design.first + pools; i++) {
    const pool = staffingWorld(i, design.regime),
      roster = reviewRoster(i, pool.w.tape.weeks.length, design.conditions);
    staffed += sum(roster.map((w) => w.base));
    const fixed = simulate(pool, roster, ref.fixed, study);
    const previous = simulate(pool, roster, ref.previous, study);
    const loss = downstreamGate("lossOnly", fit.cut, predict, () => {
      throw new Error("NO_DRAW");
    });
    const lossOnly = simulate(
      pool,
      roster,
      ref.previous,
      study,
      scoreOpening(pool, study, loss.decide),
    );
    function execute(rule: Rule) {
      const controller = guaranteeController(
        pool,
        study,
        predict,
        fit.cut.lossMax,
        rule,
      );
      return {
        controller,
        run: simulate(
          pool,
          roster,
          ref.previous,
          study,
          controller.gate,
          controller,
        ),
      };
    }
    const baseline = execute("adaptiveBudget");
    const budget = baseline.run,
      records = baseline.controller.book.report();
    for (const [j, name] of controls.entries())
      rows(name).push(
        measure(pool, fixed, budget, [fixed, previous, lossOnly][j], records),
      );
    rows("adaptiveBudget").push(
      measure(pool, fixed, budget, budget, records, baseline.controller),
    );
    for (const name of guaranteeRules) {
      const { controller, run } = execute(name);
      rows(name).push(measure(pool, fixed, budget, run, records, controller));
      if (
        name === "individual" &&
        examples.length < 3 &&
        controller.redemptions.some((t) => t.exception)
      ) {
        const claims = controller.book
          .report()
          .filter((o) => controller.redemptions.some((t) => t.id === o.id));
        examples.push({ pool: i, claims, redemptions: controller.redemptions });
      }
    }
  }
  function summarize(policy: Name) {
    const set = rows(policy);
    const activity = totals(set.map((r) => r.activity));
    assert.equal(activity.scheduled + activity.expired, staffed);
    const byGroup = Object.fromEntries(
      groups.map((k) => [k, totals(set.map((r) => r.impact[k]))]),
    ) as Row["impact"];
    const audits = set.flatMap((r) => (r.audit ? [r.audit] : []));
    function summary() {
      const log = audits.map((r) => r.decisions);
      const { meeting, offer, ...rest } = totals(log);
      const work = Object.fromEntries(
        Object.keys(audits[0].work).map((k) => [
          k,
          totals(audits.map((r) => r.work[k as keyof typeof r.work])),
        ]),
      ) as (typeof audits)[number]["work"];
      return {
        decisions: {
          ...rest,
          meeting: round(meeting),
          offer: round(offer),
          maxMeeting: Math.max(...log.map((x) => x.meeting)),
          maxOffer: Math.max(...log.map((x) => x.offer)),
        },
        work,
        common: totals(audits.map((r) => r.common)),
      };
    }
    return {
      policy,
      activity,
      fitPerMeeting: activity.met
        ? round(activity.points / activity.met)
        : null,
      byGroup,
      ...(audits.length ? { audit: summary() } : {}),
    };
  }
  function contrast(policy: Name, reference: Name) {
    const a = rows(policy),
      b = rows(reference);
    const delta = (f: (r: Row) => number) =>
      paired(a.map((r, i) => f(r) - f(b[i])));
    return {
      policy,
      reference,
      used: delta((r) => r.activity.usedExtra),
      met28: delta((r) => r.impact.all.met28),
      laterMet28: delta((r) => r.impact.later.met28),
      laterOffer28: delta((r) => r.impact.later.offered28),
      laterLostMeeting: delta((r) => r.impact.later.lostMeeting),
      laterLostOffer: delta((r) => r.impact.later.lostOffer),
      bothMet28: delta((r) => r.impact.both.met28),
      afterShiftMet28: delta((r) => r.impact.afterShift.met28),
      ...(a[0].audit && b[0].audit
        ? {
            onTime: delta((r) => r.audit?.work.all.onTime ?? 0),
            escalated: delta((r) => r.audit?.work.all.escalated ?? 0),
          }
        : {}),
    };
  }
  return {
    ...design,
    pools,
    staffed,
    examples,
    results: names.map(summarize),
    contrasts: [
      ...names
        .filter((n) => n !== "individual")
        .map((n) => contrast("individual", n)),
      ...guaranteeRules
        .filter((n) => n !== "individual")
        .map((n) => contrast(n, "adaptiveBudget")),
    ],
  };
}
export function guaranteeBenchmark(mode: Mode = "comparison", size?: number) {
  if (!Object.hasOwn(sets, mode)) throw new Error("INVALID_MODE");
  if (
    size !== undefined &&
    (!Number.isSafeInteger(size) || size < 2 || size > 200)
  )
    throw new Error("INVALID_RUNS");
  const study = prepare(),
    fit = loadFit();
  return {
    synthetic: true,
    version: 1,
    mode,
    seed,
    members: n,
    recoveryRounds,
    limits: budgetLimits,
    panels: sets[mode].map((panel) => ({
      panel,
      ...evaluate(study, fit, panel, size),
    })),
  };
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      guaranteeBenchmark(process.argv[2] as Mode | undefined),
      null,
      2,
    ),
  );
