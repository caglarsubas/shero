import assert from "node:assert/strict";
import { prepare, totals } from "./benchmark-adaptive";
import { clockRules, metrics, summarize } from "./benchmark-clock";
import { loadFit } from "./benchmark-downstream";
import { measure } from "./benchmark-guarantee";
import { paired } from "./benchmark-preferences";
import { simulate } from "./benchmark-staffing";
import { commonClocks } from "./clock-audit";
import { predictor } from "./downstream-model";
import { references } from "./downstream-sample";
import { guaranteeController, guaranteeRules, type Rule } from "./guarantee";
import { recoveryRounds, type Obligation } from "./recovery-obligations";
import {
  contactLimits,
  outreachRules,
  recoveryOutreach,
  responseRates,
  syntheticChannel,
  type ContactService,
  type OutreachRule,
  type Scenario,
  type Request,
} from "./renewal";
import { outreachAudit } from "./renewal-audit";
import { renewalWorld } from "./renewal-fixtures";
import { renewalImpact } from "./renewal-impact";
import { budgetLimits } from "./review-budget";
import { reviewRoster } from "./review-roster";
import { shiftImpact } from "./shift-impact";
import { n, seed, sum } from "./simulate";

const standard = {
  first: 83000,
  pools: 400,
  conditions: "standard",
  regime: "correlated",
  scenario: "standard",
} as const;
const confirmation = { ...standard, first: 85000, pools: 3000 } as const;
export const renewalPanels = {
  standard,
  open: { ...standard, conditions: "open", pools: 200 },
  tight: { ...standard, conditions: "tight" },
  stress: { ...standard, first: 84000, regime: "stress", pools: 1000 },
  confirmation,
  replication: { ...confirmation, first: 88000 },
  low: { ...confirmation, scenario: "low" },
  silent: { ...confirmation, scenario: "silent", pools: 200 },
  followUp: { ...confirmation, first: 91000 },
} as const;
type Panel = keyof typeof renewalPanels;
export type RenewalPolicy = Rule | keyof typeof clockRules | OutreachRule;
type Policy = RenewalPolicy;
export type Trial = {
  run: ReturnType<typeof simulate>;
  controller: ReturnType<typeof guaranteeController>;
  rows: Obligation[];
  contacts: Request[];
};
type Row = {
  clock: ReturnType<typeof metrics>;
  blocked: ReturnType<typeof renewalImpact>;
  direct: ReturnType<typeof shiftImpact>;
  claims: ReturnType<typeof commonClocks>;
  contact: ReturnType<typeof outreachAudit>;
};
const outreach = (p: Policy): p is OutreachRule =>
  outreachRules.some((rule) => p === rule);
const clock = (p: Policy): p is keyof typeof clockRules =>
  Object.hasOwn(clockRules, p);

export function summarizePolicy<T extends string>(policy: T, rows: Row[]) {
  const direct = (g: keyof Row["direct"]) =>
    totals(rows.map((r) => r.direct[g]));
  const blocked = (g: keyof Row["blocked"]) =>
    totals(rows.map((r) => r.blocked[g]));
  return {
    ...summarize(
      policy,
      rows.map((r) => r.clock),
    ),
    contact: totals(rows.map((r) => r.contact)),
    blocked: {
      all: blocked("all"),
      later: blocked("later"),
      both: blocked("both"),
    },
    vsFirstDispatch: {
      claims: totals(rows.map((r) => r.claims)),
      all: direct("all"),
      later: direct("later"),
      both: direct("both"),
      oneWindow: direct("oneWindow"),
      finalIntake: direct("finalIntake"),
    },
  };
}
export function renewalRunner(
  index: number,
  world: ReturnType<typeof renewalWorld>,
  roster: ReturnType<typeof reviewRoster>,
  scenario: Scenario,
  study: ReturnType<typeof prepare>,
  predict: ReturnType<typeof predictor>,
  lossMax: number,
  arm: ReturnType<typeof references>["previous"],
) {
  const { pool } = world;
  return function execute(policy: Policy, service?: ContactService): Trial {
    const parent = outreach(policy) ? "firstDispatch" : policy;
    const controller = guaranteeController(
      pool,
      study,
      predict,
      lossMax,
      clock(parent) ? "individual" : parent,
      clock(parent) ? clockRules[parent] : undefined,
    );
    const planner = outreach(policy)
      ? recoveryOutreach(
          policy,
          controller.book,
          world.compatible,
          (week, id) => world.weeks[week].slots[id],
          syntheticChannel(index, scenario, world),
          service,
        )
      : undefined;
    const run = simulate(
      pool,
      roster,
      arm,
      study,
      controller.gate,
      planner ? { ...controller, ...planner } : controller,
    );
    return {
      run,
      controller,
      rows: controller.book.report(),
      contacts: planner?.contacts ?? [],
    };
  };
}
export function renewalRow(
  pool: ReturnType<typeof renewalWorld>["pool"],
  fixed: ReturnType<typeof simulate>,
  budget: Trial,
  individual: Trial,
  base: Trial,
  trial: Trial,
  contact: ReturnType<typeof outreachAudit>,
): Row {
  const { run, contacts } = trial;
  return {
    clock: metrics(pool, fixed, budget, individual, trial),
    blocked: renewalImpact(
      base.rows,
      trial.rows,
      base.run.history,
      run.history,
      contacts,
    ),
    direct: shiftImpact(
      pool.w.tape.arrival,
      pool.w.context.map((p) => p.constrained),
      base.run.history,
      run.history,
    ),
    claims: commonClocks(base.rows, trial.rows),
    contact,
  };
}
export function renewalBenchmark(panel: Panel, size?: number) {
  if (!Object.hasOwn(renewalPanels, panel)) throw new Error("INVALID_PANEL");
  const design = renewalPanels[panel],
    pools = size ?? design.pools;
  if (!Number.isSafeInteger(pools) || pools < 2 || pools > design.pools)
    throw new Error("INVALID_RUNS");
  const study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads),
    ref = references(study);
  const broad = panel === "standard" || panel === "open";
  const policies: Policy[] = [
    "adaptiveBudget",
    ...(broad ? guaranteeRules : (["individual"] as const)),
    ...(broad
      ? (Object.keys(clockRules) as (keyof typeof clockRules)[])
      : (["firstDispatch"] as const)),
    ...outreachRules,
  ];
  const data = new Map<Policy, Row[]>(policies.map((p) => [p, []]));
  function rows(p: Policy) {
    const list = data.get(p);
    assert(list);
    return list;
  }
  const fixedRows: ReturnType<typeof measure>[] = [];
  const examples = new Map<
    string,
    {
      pool: number;
      request: Request;
      prior: Obligation;
      trial: Obligation;
      met: boolean;
    }
  >();
  let staffed = 0;
  for (let index = design.first; index < design.first + pools; index++) {
    const world = renewalWorld(index, design.regime),
      { pool } = world;
    const roster = reviewRoster(
      index,
      pool.w.tape.weeks.length,
      design.conditions,
    );
    staffed += sum(roster.map((w) => w.base));
    const fixed = simulate(pool, roster, ref.fixed, study);
    const execute = renewalRunner(
      index,
      world,
      roster,
      design.scenario,
      study,
      predict,
      fit.cut.lossMax,
      ref.previous,
    );
    const budget = execute("adaptiveBudget"),
      individual = execute("individual"),
      base = execute("firstDispatch");
    const consent = syntheticChannel(index, design.scenario, world);
    fixedRows.push(measure(pool, fixed, budget.run, fixed, budget.rows));
    for (const policy of policies) {
      const trial =
        policy === "adaptiveBudget"
          ? budget
          : policy === "individual"
            ? individual
            : policy === "firstDispatch"
              ? base
              : execute(policy);
      const { run, contacts } = trial;
      for (const c of contacts)
        for (const reply of c.replies) assert(consent.optedIn(reply.id));
      const contact = outreachAudit(world, contacts, run.history);
      if (outreach(policy) && !contact.confirmed) {
        assert.deepEqual(run.history, base.run.history);
        assert.deepEqual(trial.rows, base.rows);
      }
      rows(policy).push(
        renewalRow(pool, fixed, budget, individual, base, trial, contact),
      );
      if (policy === "combined")
        for (const request of contacts) {
          const matches = (r: Obligation) =>
            r.id === request.id && r.opened === request.opened;
          const prior = base.rows.find(matches),
            claim = trial.rows.find(matches);
          assert(claim);
          if (!prior || prior.reason !== claim.reason) continue;
          const met = run.history.completed[request.id] === request.week;
          const key =
            request.kind +
            (met ? "Met" : request.confirmed ? "Failed" : "Unconfirmed");
          if (!examples.has(key))
            examples.set(key, {
              pool: index,
              request,
              prior,
              trial: claim,
              met,
            });
        }
    }
  }
  const results = policies.map((p) => summarizePolicy(p, rows(p)));
  for (const r of results)
    assert.equal(r.activity.scheduled + r.activity.expired, staffed);
  function compare(policy: Policy, reference: Policy) {
    const trial = rows(policy),
      base = rows(reference);
    const delta = (f: (r: Row) => number) =>
      paired(trial.map((r, i) => f(r) - f(base[i])));
    return {
      policy,
      reference,
      blockedMet28: delta((r) => r.blocked.all.trialMet28),
      overdueDelivered: delta((r) => r.blocked.all.overdueDelivered),
      overdueMet: delta((r) => r.blocked.all.overdueMet),
      prompts: delta((r) => r.contact.prompts),
      laterLostVsFirstDispatch: delta((r) => r.direct.later.lostMeeting),
      laterLostOfferVsFirstDispatch: delta((r) => r.direct.later.lostOffer),
      blockedOffered28: delta((r) => r.blocked.all.trialOffered28),
      blockedLaterMet28: delta((r) => r.blocked.later.trialMet28),
      blockedBothMet28: delta((r) => r.blocked.both.trialMet28),
      meetingPairs: delta((r) => r.clock.activity.met),
      laterMet28: delta((r) => r.direct.later.met28),
      laterOffered28: delta((r) => r.direct.later.offered28),
      lostMeeting: delta((r) => r.clock.byGroup.later.lostMeeting),
      lostOffer: delta((r) => r.clock.byGroup.later.lostOffer),
      bothMet28: delta((r) => r.direct.both.met28),
      afterMet28: delta((r) => r.clock.byGroup.afterShift.met28),
      calendarOnTime: delta((r) => r.clock.work.all.calendarOnTime),
      calendarEscalated: delta((r) => r.clock.work.all.calendarEscalated),
      eligibleOnTime: delta((r) => r.clock.work.all.eligibleOnTime),
      used: delta((r) => r.clock.activity.usedExtra),
    };
  }
  return {
    synthetic: true,
    seed,
    members: n,
    recoveryRounds,
    limits: budgetLimits,
    contactLimits,
    panel,
    ...design,
    rates: responseRates[design.scenario],
    pools,
    staffed,
    fixed: {
      policy: "selectedGuard",
      activity: totals(fixedRows.map((r) => r.activity)),
      all: totals(fixedRows.map((r) => r.impact.all)),
      later: totals(fixedRows.map((r) => r.impact.later)),
      both: totals(fixedRows.map((r) => r.impact.both)),
    },
    results,
    examples: [...examples.values()],
    contrasts: [
      ...outreachRules.map((p) => compare(p, "firstDispatch")),
      ...policies
        .filter((p) => p !== "firstDispatch" && p !== "combined")
        .map((p) => compare("combined", p)),
    ],
  };
}
if (import.meta.main)
  console.log(
    JSON.stringify(renewalBenchmark(process.argv[2] as Panel), null, 2),
  );
