import assert from "node:assert/strict";
import { asyncAudit } from "./async-audit";
import {
  asyncRules,
  asyncService,
  caps,
  costs,
  workload,
  type AsyncRule,
} from "./async-renewal";
import { loadRisk, riskCohorts } from "./async-risk";
import { timingFixture } from "./async-timing";
import { prepare, totals } from "./benchmark-adaptive";
import { clockRules } from "./benchmark-clock";
import { loadFit } from "./benchmark-downstream";
import { measure } from "./benchmark-guarantee";
import { paired } from "./benchmark-preferences";
import {
  renewalRow,
  renewalRunner,
  summarizePolicy,
  type RenewalPolicy,
} from "./benchmark-renewal";
import { simulate } from "./benchmark-staffing";
import { predictor } from "./downstream-model";
import { references } from "./downstream-sample";
import { guaranteeRules } from "./guarantee";
import { recoveryRounds } from "./recovery-obligations";
import {
  outreachRules,
  contactLimits,
  responseRates,
  syntheticChannel,
} from "./renewal";
import { outreachAudit } from "./renewal-audit";
import { renewalWorld } from "./renewal-fixtures";
import { budgetLimits } from "./review-budget";
import { reviewRoster } from "./review-roster";
import { shiftImpact } from "./shift-impact";
import { n, round, seed, sum } from "./simulate";

const standard = {
  first: 100000,
  pools: 400,
  regime: "correlated",
  conditions: "standard",
  pace: "standard",
  load: "normal",
  cutoff: 2880,
} as const;
export const asyncPanels = {
  standard,
  open: { ...standard, conditions: "open", pools: 200 },
  tight: { ...standard, conditions: "tight" },
  busy: { ...standard, load: "busy" },
  slow: { ...standard, pace: "slow" },
  short: { ...standard, cutoff: 1440 },
  expired: { ...standard, pace: "expired" },
  stress: { ...standard, first: 101000, regime: "stress", pools: 1000 },
  confirmation: { ...standard, first: 102000, pools: 3000 },
  replication: { ...standard, first: 105000, pools: 3000 },
  pressure: {
    ...standard,
    first: 108000,
    pools: 1500,
    conditions: "tight",
    regime: "stress",
    pace: "slow",
    load: "busy",
  },
} as const;
type Panel = keyof typeof asyncPanels;
type Policy = RenewalPolicy | AsyncRule;
const asyncPolicy = (p: Policy): p is AsyncRule => Object.hasOwn(asyncRules, p);
const treatments = Object.keys(asyncRules) as AsyncRule[];
type Row = ReturnType<typeof renewalRow> & {
  queue: ReturnType<typeof asyncAudit>;
  vsReserved: ReturnType<typeof shiftImpact>["later"];
  vsInstant: ReturnType<typeof shiftImpact>["later"];
  lost: { offer: number; meeting: number; access: number; activated: number };
};
function aggregate(policy: Policy, rows: Row[]) {
  const queue = totals(rows.map((r) => r.queue));
  const max = (field: keyof Row["queue"]) =>
    Math.max(...rows.map((r) => r.queue[field]));
  return {
    ...summarizePolicy(policy, rows),
    vsReserved: totals(rows.map((r) => r.vsReserved)),
    vsInstant: totals(rows.map((r) => r.vsInstant)),
    poolsWithLoss: totals(rows.map((r) => r.lost)),
    queue: {
      ...queue,
      maxWeekly: max("maxWeekly"),
      maxRolling: max("maxRolling"),
      spentOffer: round(queue.spentOffer),
      spentMeeting: round(queue.spentMeeting),
      spentAccess: round(queue.spentAccess),
      maxOffer: max("spentOffer"),
      maxMeeting: max("spentMeeting"),
      maxAccess: max("spentAccess"),
    },
  };
}
export function asyncBenchmark(
  panel: Panel,
  size?: number,
  firstOverride?: number,
) {
  if (!Object.hasOwn(asyncPanels, panel)) throw new Error("INVALID_PANEL");
  const original = asyncPanels[panel];
  const design = { ...original, first: firstOverride ?? original.first },
    pools = size ?? design.pools;
  if (!Number.isSafeInteger(pools) || pools < 2 || pools > design.pools)
    throw new Error("INVALID_RUNS");
  if (
    design.first < 0 ||
    !Number.isSafeInteger(design.first) ||
    !Number.isSafeInteger(design.first + pools)
  )
    throw new Error("INVALID_POOL_INDEX");
  const study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads),
    ref = references(study),
    score = loadRisk();
  const broad = panel === "standard" || panel === "open";
  const policies: Policy[] = [
    "adaptiveBudget",
    ...(broad ? guaranteeRules : (["individual"] as const)),
    ...(broad
      ? (Object.keys(clockRules) as (keyof typeof clockRules)[])
      : (["firstDispatch"] as const)),
    ...(broad ? outreachRules : (["combined", "protectCredit"] as const)),
    ...treatments,
  ];
  const data = new Map<Policy, Row[]>(policies.map((p) => [p, []]));
  function rows(p: Policy) {
    const r = data.get(p);
    assert(r);
    return r;
  }
  const fixedRows: ReturnType<typeof measure>[] = [];
  const examples = new Map<string, object>();
  let staffed = 0;
  for (let index = design.first; index < design.first + pools; index++) {
    const world = renewalWorld(index, design.regime),
      { pool } = world,
      roster = reviewRoster(index, world.weeks.length, design.conditions);
    staffed += sum(roster.map((w) => w.base));
    const run = renewalRunner(
      index,
      world,
      roster,
      "standard",
      study,
      predict,
      fit.cut.lossMax,
      ref.previous,
    );
    const fixed = simulate(pool, roster, ref.fixed, study);
    const budget = run("adaptiveBudget"),
      individual = run("individual"),
      base = run("firstDispatch"),
      instant = run("protectCredit");
    const timing = timingFixture(index, design.pace),
      consent = syntheticChannel(index, "standard", world);
    const service = (p: AsyncRule) =>
      asyncService(p, roster, timing, score, design.load, design.cutoff);
    const limited = service("reserved"),
      reserved = run("protectCredit", limited);
    const reused = new Map<Policy, typeof base>([
      ["adaptiveBudget", budget],
      ["individual", individual],
      ["firstDispatch", base],
      ["protectCredit", instant],
      ["reserved", reserved],
    ]);
    fixedRows.push(measure(pool, fixed, budget.run, fixed, budget.rows));
    const flags = pool.w.context.map((p) => p.constrained);
    for (const policy of policies) {
      const inbox = asyncPolicy(policy)
        ? policy === "reserved"
          ? limited
          : service(policy)
        : undefined;
      const trial =
        reused.get(policy) ??
        run(asyncPolicy(policy) ? "protectCredit" : policy, inbox);
      const { contacts } = trial,
        { history } = trial.run;
      for (const c of contacts)
        for (const r of c.replies) assert(consent.optedIn(r.id));
      const contact = outreachAudit(world, contacts, history);
      const queue = asyncAudit(
        inbox,
        asyncPolicy(policy) ? policy : undefined,
        roster,
        design.load,
        design.cutoff,
        contacts,
        score,
      );
      const row = renewalRow(
        pool,
        fixed,
        budget,
        individual,
        base,
        trial,
        contact,
      );
      const { all, later, oneWindow } = row.direct;
      const lost = {
        offer: Number(all.lostOffer > 0),
        meeting: Number(all.lostMeeting > 0),
        access: Number(
          later.lostMeeting +
            later.lostOffer +
            oneWindow.lostMeeting +
            oneWindow.lostOffer >
            0,
        ),
        activated: Number(contact.offered > 0),
      };
      if (inbox) {
        assert.equal(queue.approved, contact.offered);
        if (!contact.offered) {
          assert.deepEqual(history, base.run.history);
          assert.deepEqual(trial.rows, base.rows);
        }
        if (policy === "terminalOnly") {
          assert.deepEqual(
            history.rounds.slice(0, -1),
            base.run.history.rounds.slice(0, -1),
          );
          assert.equal(lost.offer + lost.meeting + lost.access, 0);
        }
        if (policy === "balancedCap") {
          for (const t of inbox.tickets) {
            const met = history.completed[t.id] === t.week;
            const key =
              t.result === "approved" ? (met ? "met" : "failed") : t.result;
            if (!examples.has(key))
              examples.set(key, {
                pool: index,
                case: key,
                week: t.week,
                id: t.id,
                partner: t.partner,
                kind: t.kind,
                budget: t.budget,
                send: t.send,
                minutes: t.minutes,
                risk: t.risk,
                events: t.events,
                reviewed: t.reviewed,
                expires: t.expires === Infinity ? "no lapse" : t.expires,
                met,
              });
          }
        }
      }
      const comparison = (other: typeof base) =>
        shiftImpact(pool.w.tape.arrival, flags, other.run.history, history)
          .later;
      rows(policy).push({
        ...row,
        queue,
        lost,
        vsReserved: comparison(reserved),
        vsInstant: comparison(instant),
      });
    }
  }
  const results = policies.map((p) => aggregate(p, rows(p)));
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
      blockedMet28: delta((r) => r.blocked.all.trialMet28),
      overdueDelivered: delta((r) => r.blocked.all.overdueDelivered),
      overdueMet: delta((r) => r.blocked.all.overdueMet),
      laterMet28: delta((r) => r.direct.later.met28),
      laterOffered28: delta((r) => r.direct.later.offered28),
      bothMet28: delta((r) => r.direct.both.met28),
      laterLostMeeting: delta((r) => r.direct.later.lostMeeting),
      laterLostOffer: delta((r) => r.direct.later.lostOffer),
      protectedLossPools: delta((r) => r.lost.access),
      meetingPairs: delta((r) => r.clock.activity.met),
      calendarEscalated: delta((r) => r.clock.work.all.calendarEscalated),
      prompts: delta((r) => r.contact.prompts),
      ...(asyncPolicy(reference)
        ? { minutes: delta((r) => r.queue.minutes) }
        : {}),
    };
  }
  return {
    synthetic: true,
    seed,
    members: n,
    panel,
    ...design,
    pools,
    staffed,
    rates: responseRates.standard,
    contactLimits,
    costs,
    workload: workload[design.load],
    caps,
    lossTraining: riskCohorts,
    limits: budgetLimits,
    recoveryRounds,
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
      ...treatments.map((p) => compare(p, "firstDispatch")),
      ...treatments
        .filter((p) => p !== "reserved")
        .map((p) => compare(p, "reserved")),
      ...policies
        .filter(
          (p) => !["balancedCap", "reserved", "firstDispatch"].includes(p),
        )
        .map((p) => compare("balancedCap", p)),
    ],
  };
}
if (import.meta.main)
  console.log(
    JSON.stringify(asyncBenchmark(process.argv[2] as Panel), null, 2),
  );
