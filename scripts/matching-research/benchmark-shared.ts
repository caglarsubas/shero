import assert from "node:assert/strict";
import { asyncAudit } from "./async-audit";
import { asyncService, caps, costs, workload } from "./async-renewal";
import { loadRisk } from "./async-risk";
import { timingFixture } from "./async-timing";
import { prepare, totals } from "./benchmark-adaptive";
import { loadFit } from "./benchmark-downstream";
import { measure } from "./benchmark-guarantee";
import { paired } from "./benchmark-preferences";
import {
  renewalRow,
  renewalRunner,
  summarizePolicy,
  type Trial,
} from "./benchmark-renewal";
import { simulate } from "./benchmark-staffing";
import { predictor } from "./downstream-model";
import { references } from "./downstream-sample";
import { outreachAudit } from "./renewal-audit";
import { renewalWorld } from "./renewal-fixtures";
import { reviewRoster } from "./review-roster";
import { sharedReplay } from "./shared-replay";
import { loadSharedRisk, sharedCohorts } from "./shared-risk";
import { sharedRules, teamSize, shifts, type SharedRule } from "./shared-types";
import { shiftImpact } from "./shift-impact";
import { n, seed, sum, round } from "./simulate";

const standard = {
  first: 130000,
  pools: 400,
  conditions: "standard",
  regime: "correlated",
  load: "normal",
  pace: "standard",
} as const;
const pressure = {
  ...standard,
  first: 131000,
  pools: 1000,
  conditions: "tight",
  regime: "stress",
  load: "busy",
  pace: "slow",
} as const;
export const sharedPanels = {
  standard,
  open: { ...standard, conditions: "open", pools: 200 },
  tight: { ...standard, conditions: "tight" },
  busy: { ...standard, load: "busy" },
  pressure,
  confirmation: { ...standard, first: 132000, pools: 3000 },
  replication: { ...standard, first: 135000, pools: 3000 },
  scarce: { ...standard, first: 138000, pools: 3000, load: "busy" },
} as const;
type Panel = keyof typeof sharedPanels;
const rules = Object.keys(sharedRules) as SharedRule[];
const policies = [
  "adaptiveBudget",
  "individual",
  "firstDispatch",
  "protectCredit",
  "reserved",
  "balancedCap",
  ...rules,
] as const;
type Policy = (typeof policies)[number];
type Desk = ReturnType<typeof sharedReplay>["audit"];
type Row = ReturnType<typeof renewalRow> & {
  vsDedicated: ReturnType<typeof shiftImpact>["later"];
  vsLocal: ReturnType<typeof shiftImpact>["later"];
  vsTogether: ReturnType<typeof shiftImpact>["later"];
  vsPriority: ReturnType<typeof shiftImpact>["later"];
  loss: {
    activated: number;
    repeated: number;
    offer: number;
    meeting: number;
    access: number;
    repeatOffer: number;
    repeatMeeting: number;
    repeatAccess: number;
    repeatActivated: number;
  };
  minutes: number;
};
function summary(policy: Policy, rows: Row[], audits: Desk[]) {
  const desk = audits.length ? totals(audits) : undefined;
  if (desk) {
    for (const field of [
      "maxOffer",
      "maxMeeting",
      "maxAccess",
      "peakWeekly",
      "peakRolling",
    ] as const)
      desk[field] = Math.max(...audits.map((a) => a[field]));
    for (const field of ["spentOffer", "spentMeeting", "spentAccess"] as const)
      desk[field] = round(desk[field]);
  }
  const minutes = sum(rows.map((r) => r.minutes));
  const result = summarizePolicy(policy, rows);
  if (desk) {
    assert.equal(desk.minutes, minutes);
    assert.equal(desk.approved, result.contact.offered);
    assert.equal(desk.coordApproved, result.contact.coordinateOffered);
  }
  return {
    ...result,
    minutes,
    desk,
    loss: totals(rows.map((r) => r.loss)),
    vsDedicated: totals(rows.map((r) => r.vsDedicated)),
    vsLocal: totals(rows.map((r) => r.vsLocal)),
    vsTogether: totals(rows.map((r) => r.vsTogether)),
    vsPriority: totals(rows.map((r) => r.vsPriority)),
  };
}
export function sharedBenchmark(panel: Panel, size?: number) {
  if (!Object.hasOwn(sharedPanels, panel)) throw new Error("INVALID_PANEL");
  const design = sharedPanels[panel],
    pools = size ?? design.pools;
  if (
    !Number.isSafeInteger(pools) ||
    pools < teamSize * 2 ||
    pools > design.pools ||
    pools % teamSize
  )
    throw new Error("INVALID_RUNS");
  const study = prepare(),
    fit = loadFit(),
    predict = predictor(fit.summary.heads),
    ref = references(study),
    old = loadRisk(),
    repeat = loadSharedRisk();
  const data = new Map<Policy, { rows: Row[]; audits: Desk[] }>(
    policies.map((p) => [p, { rows: [], audits: [] }]),
  );
  function get(p: Policy) {
    const d = data.get(p);
    assert(d);
    return d;
  }
  const fixedRows: ReturnType<typeof measure>[] = [];
  const examples = new Map<string, object>();
  let staffed = 0;
  for (
    let first = design.first;
    first < design.first + pools;
    first += teamSize
  ) {
    const team = Array.from({ length: teamSize }, (_, i) => {
      const index = first + i,
        world = renewalWorld(index, design.regime),
        { pool } = world;
      const roster = reviewRoster(index, 11, design.conditions);
      staffed += sum(roster.map((w) => w.base));
      const execute = renewalRunner(
        index,
        world,
        roster,
        "standard",
        study,
        predict,
        fit.cut.lossMax,
        ref.previous,
      );
      const fixed = simulate(pool, roster, ref.fixed, study),
        budget = execute("adaptiveBudget"),
        individual = execute("individual"),
        base = execute("firstDispatch");
      fixedRows.push(measure(pool, fixed, budget.run, fixed, budget.rows));
      const trials = new Map<Policy, Trial>([
        ["adaptiveBudget", budget],
        ["individual", individual],
        ["firstDispatch", base],
        ["protectCredit", execute("protectCredit")],
      ]);
      const minutes = new Map<Policy, number>();
      for (const p of ["reserved", "balancedCap"] as const) {
        const inbox = asyncService(
          p,
          roster,
          timingFixture(index, design.pace),
          old,
          design.load,
        );
        const trial = execute("protectCredit", inbox);
        const q = asyncAudit(
          inbox,
          p,
          roster,
          design.load,
          2880,
          trial.contacts,
          old,
        );
        trials.set(p, trial);
        minutes.set(p, q.minutes);
      }
      return {
        index,
        world,
        roster,
        fixed,
        budget,
        individual,
        base,
        trials,
        minutes,
      };
    });
    for (const policy of rules) {
      const score = sharedRules[policy].model === "prior" ? old : repeat;
      const { trials, audit, weeks } = sharedReplay(
        team,
        policy,
        design.load,
        design.pace,
        score,
        study,
        predict,
        fit.cut.lossMax,
        ref.previous,
      );
      get(policy).audits.push(audit);
      for (const [i, t] of trials.entries()) {
        team[i].trials.set(policy, t);
        team[i].minutes.set(policy, 0);
      }
      for (const w of weeks) {
        for (const t of w.tickets) {
          if (t.sent === undefined) continue;
          const local = team[t.pool].minutes;
          local.set(
            policy,
            (local.get(policy) ?? 0) +
              t.setup +
              sum(t.parts.map((v) => v.finish - v.start)),
          );
          if (policy !== "priority") continue;
          const key =
            t.parts.length === 2
              ? "handoff"
              : t.prior && t.status === "approved"
                ? "repeat"
                : t.status === "stale"
                  ? "stale"
                  : t.parts[0]?.ids.length === 1 && t.kind === "coordinate"
                    ? "partial"
                    : undefined;
          if (key && !examples.has(key))
            examples.set(key, {
              key,
              first,
              week: w.week,
              shiftCaps: w.shiftCaps,
              minutes: w.minutes,
              ticket: {
                ...t,
                lapse: t.lapse === Infinity ? "no lapse" : t.lapse,
              },
              met: trials[t.pool].run.history.completed[t.id] === w.week,
            });
        }
      }
    }
    for (const {
      world,
      trials,
      minutes,
      fixed,
      budget,
      individual,
      base,
    } of team) {
      const { pool } = world;
      const one = pool.w.context.map((p) => p.constrained);
      for (const policy of policies) {
        const trial = trials.get(policy);
        assert(trial);
        const history = trial.run.history;
        const contact = outreachAudit(world, trial.contacts, history);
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
        const offer = Number(all.lostOffer > 0),
          meeting = Number(all.lostMeeting > 0);
        const access = Number(
          later.lostOffer +
            later.lostMeeting +
            oneWindow.lostOffer +
            oneWindow.lostMeeting >
            0,
        );
        const multiple = Number(contact.offered > 1);
        if (
          !contact.offered &&
          policy !== "adaptiveBudget" &&
          policy !== "individual"
        ) {
          assert.deepEqual(history, base.run.history);
          assert.deepEqual(trial.rows, base.rows);
        }
        const vs = (name: Policy) => {
          const ref = trials.get(name);
          assert(ref);
          return shiftImpact(pool.w.tape.arrival, one, ref.run.history, history)
            .later;
        };
        get(policy).rows.push({
          ...row,
          minutes: minutes.get(policy) ?? 0,
          vsDedicated: vs("balancedCap"),
          vsLocal: vs("local"),
          vsTogether: vs("together"),
          vsPriority: vs("priority"),
          loss: {
            activated: Number(contact.offered > 0),
            repeated: multiple,
            offer,
            meeting,
            access,
            repeatOffer: multiple * offer,
            repeatMeeting: multiple * meeting,
            repeatAccess: multiple * access,
            repeatActivated: Math.max(0, contact.offered - 1),
          },
        });
      }
    }
  }
  const results = policies.map((p) => summary(p, get(p).rows, get(p).audits));
  for (const r of results)
    assert.equal(r.activity.scheduled + r.activity.expired, staffed);
  function compare(policy: Policy, reference: Policy) {
    const a = get(policy).rows,
      b = get(reference).rows;
    // Pools sharing a reviewer are dependent. Pair the same four pools
    // in both arms before estimating uncertainty, retaining per-pool units.
    const delta = (f: (r: Row) => number) =>
      paired(
        Array.from({ length: pools / teamSize }, (_, i) => {
          const start = i * teamSize;
          return (
            sum(
              a
                .slice(start, start + teamSize)
                .map((r, j) => f(r) - f(b[start + j])),
            ) / teamSize
          );
        }),
      );
    return {
      policy,
      reference,
      blockedMet28: delta((r) => r.blocked.all.trialMet28),
      overdueDelivered: delta((r) => r.blocked.all.overdueDelivered),
      laterMet28: delta((r) => r.direct.later.met28),
      laterOffered28: delta((r) => r.direct.later.offered28),
      laterLostMeeting: delta((r) => r.direct.later.lostMeeting),
      laterLostOffer: delta((r) => r.direct.later.lostOffer),
      bothMet28: delta((r) => r.direct.both.met28),
      meetingPairs: delta((r) => r.clock.activity.met),
      protectedLossPools: delta((r) => r.loss.access),
      coordinated: delta((r) => r.contact.coordinateOffered),
      minutes: delta((r) => r.minutes),
      prompts: delta((r) => r.contact.prompts),
    };
  }
  return {
    synthetic: true,
    seed,
    members: n,
    panel,
    ...design,
    pools,
    teamSize,
    teams: pools / teamSize,
    staffed,
    shifts,
    caps,
    costs,
    workload: workload[design.load],
    training: sharedCohorts,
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
      ...rules.map((p) => compare(p, "balancedCap")),
      ...policies
        .filter((p) => p !== "priority" && p !== "balancedCap")
        .map((p) => compare("priority", p)),
      compare("together", "singleShift"),
      compare("split", "together"),
    ],
  };
}
if (import.meta.main)
  console.log(
    JSON.stringify(sharedBenchmark(process.argv[2] as Panel), null, 2),
  );
