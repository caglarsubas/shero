import assert from "node:assert/strict";
import { staffingWorld } from "./adaptive-fixtures";
import { prepare, totals } from "./benchmark-adaptive";
import { loadFit } from "./benchmark-downstream";
import { paired } from "./benchmark-preferences";
import { simulate } from "./benchmark-staffing";
import { budgetGate } from "./budget-gate";
import { downstreamGate } from "./downstream";
import { predictor } from "./downstream-model";
import { references, scoreOpening } from "./downstream-sample";
import { recoveryImpact } from "./recovery-impact";
import {
  budgetLimits,
  budgetRules,
  followUpRules,
  reviewBudget,
} from "./review-budget";
import { reviewRoster } from "./review-roster";
import { shiftImpact } from "./shift-impact";
import { n, round, seed, sum } from "./simulate";

const standard = {
  first: 42000,
  pools: 400,
  conditions: "standard",
  regime: "correlated",
} as const;
export const budgetCohorts = {
  standard,
  open: { ...standard, conditions: "open", pools: 200 },
  tight: { ...standard, conditions: "tight" },
  stress: { ...standard, first: 43000, regime: "stress" },
  retrospective: { ...standard, first: 37000, pools: 2000 },
  development: { ...standard, first: 50000, pools: 3000 },
  confirmation: { ...standard, first: 44000, pools: 6000 },
  followUp: { ...standard, first: 53000, pools: 4000 },
} as const;
type Panel = keyof typeof budgetCohorts;
const sets = {
  comparison: ["standard", "open", "tight", "stress", "retrospective"],
  development: ["development"],
  confirmation: ["confirmation"],
  followUp: ["followUp"],
} as const;
type Mode = keyof typeof sets;
const frozen = ["lossOnly", "lateOnly", "allowSecond"] as const;
const mainPolicies = [
  "selectedGuard",
  "protectedOpening",
  ...frozen,
  ...budgetRules,
] as const;
type Name = (typeof mainPolicies)[number] | (typeof followUpRules)[number];
type Run = ReturnType<typeof simulate>;
type Pool = ReturnType<typeof staffingWorld>;
type Ledger = ReturnType<ReturnType<typeof reviewBudget>["summary"]>;
const groups = [
  "all",
  "later",
  "oneWindow",
  "both",
  "finalIntake",
  "afterRelease",
] as const;
type Group = (typeof groups)[number];

function measure(
  pool: Pool,
  fixed: Run,
  previous: Run,
  lossOnly: Run,
  trial: Run,
  ledger?: Ledger,
) {
  const { counts, access, timing, protection, used } = trial.row;
  const impact = recoveryImpact(
    pool.w.tape.arrival,
    pool.w.context.map((p) => p.constrained),
    fixed.history,
    previous.history,
    lossOnly.history,
    trial.history,
    previous.releases?.[0]?.week,
  );
  assert.equal(counts.met28, impact.all.met28);
  assert.equal(counts.offered28, impact.all.offered28);
  if (ledger) {
    assert(protection && timing);
    assert.equal(ledger.first + ledger.second, used);
    assert.equal(ledger.seen, used + trial.gateVetoes);
    assert.equal(
      ledger.limit +
        ledger.noTarget +
        ledger.reserve +
        ledger.cumulative +
        ledger.threshold,
      trial.gateVetoes,
    );
    assert.equal(
      protection.releasedChangedBatch +
        protection.strandedOnRelease +
        protection.jointLossOnRelease +
        counts.priorLost +
        counts.lateOmitted +
        counts.overdueOmissions +
        counts.lostCapacity +
        counts.vulnerableToTwo,
      0,
    );
  }
  return {
    impact,
    ledger,
    counts: {
      scheduled: counts.budget,
      saved: timing?.saved ?? 0,
      expired: timing?.expired ?? 0,
      usedExtra: used,
      offered: counts.offered,
      declined: counts.declined,
      cancelled: counts.cancelled,
      noShow: counts.noShow,
      meetings: counts.met,
      points: counts.points,
      laterPlaces: access.later,
      laterPlacesLost: access.omittedLater,
      oneWindowPlaces: access.oneWindow,
      oneWindowPlacesLost: access.omittedOneWindow,
      exposed: protection?.exposed ?? 0,
      failedExtra: protection?.failedExtra ?? 0,
      claims: protection?.claims ?? 0,
      reoffered: protection?.reoffered ?? 0,
      exited: protection?.exited ?? 0,
      unresolved: protection?.unresolved ?? 0,
    },
  };
}
type Row = ReturnType<typeof measure>;
function summarize(policy: Name, rows: Row[], staffed: number) {
  const counts = totals(rows.map((r) => r.counts));
  assert.equal(counts.scheduled + counts.expired, staffed);
  const byGroup = Object.fromEntries(
    groups.map((g) => [g, totals(rows.map((r) => r.impact[g]))]),
  ) as Row["impact"];
  const ledgers = rows.flatMap((r) => (r.ledger ? [r.ledger] : []));
  function decisions() {
    const { meeting, offer, ...tally } = totals(ledgers);
    return {
      ...tally,
      meeting: round(meeting),
      offer: round(offer),
      maxMeeting: Math.max(...ledgers.map((r) => r.meeting)),
      maxOffer: Math.max(...ledgers.map((r) => r.offer)),
    };
  }
  return {
    policy,
    counts,
    fitPerMeeting: counts.meetings
      ? round(counts.points / counts.meetings)
      : null,
    ...(ledgers.length ? { decisions: decisions() } : {}),
    byGroup,
  };
}

function evaluate(
  study: ReturnType<typeof prepare>,
  fit: ReturnType<typeof loadFit>,
  panel: Panel,
  size?: number,
) {
  const extra = panel === "followUp" ? followUpRules : [];
  const names: Name[] = [...mainPolicies, ...extra];
  const rules = [...budgetRules, ...extra];
  const design = budgetCohorts[panel];
  const pools = size ?? design.pools;
  if (!Number.isSafeInteger(pools) || pools < 2 || pools > design.pools)
    throw new Error("INVALID_RUNS");
  const ref = references(study),
    predict = predictor(fit.summary.heads);
  const data = new Map<Name, Row[]>(names.map((name) => [name, []]));
  const followUps: ReturnType<typeof shiftImpact>[] = [];
  function rows(name: Name) {
    const list = data.get(name);
    assert(list);
    return list;
  }
  let staffed = 0;
  for (let i = design.first; i < design.first + pools; i++) {
    const pool = staffingWorld(i, design.regime);
    const roster = reviewRoster(i, pool.w.tape.weeks.length, design.conditions);
    staffed += sum(roster.map((w) => w.base));
    const fixed = simulate(pool, roster, ref.fixed, study);
    const previous = simulate(pool, roster, ref.previous, study);
    const none = !previous.row.used;
    if (none) assert.deepEqual(fixed.history, previous.history);
    // The same first opportunity must be reached before any rule can
    // change history. Avoid redundant simulations in pools without one.
    const controls = frozen.map((name) => {
      if (none) return previous;
      const gate = downstreamGate(name, fit.cut, predict, () => {
        throw new Error("UNEXPECTED_DRAW");
      });
      return simulate(
        pool,
        roster,
        ref.previous,
        study,
        scoreOpening(pool, study, gate.decide),
      );
    });
    const [lossOnly] = controls;
    const save = (name: Name, run: Run, ledger?: Ledger) =>
      rows(name).push(measure(pool, fixed, previous, lossOnly, run, ledger));
    save("selectedGuard", fixed);
    save("protectedOpening", previous);
    for (const [j, name] of frozen.entries()) save(name, controls[j]);
    let once: Run | undefined;
    for (const name of rules) {
      const gate = reviewBudget(name, fit.cut.lossMax);
      const run = none
        ? previous
        : simulate(
            pool,
            roster,
            ref.previous,
            study,
            budgetGate(pool, study, predict, gate.decide),
          );
      const ledger = gate.summary();
      if (name !== "repeatLoss") {
        assert(
          ledger.meeting <= budgetLimits.meeting &&
            ledger.offer <= budgetLimits.offer,
        );
      }
      if (name === "anchoredBudget" || name === "reservedBudget") {
        assert.deepEqual(run.releases?.slice(0, 1), lossOnly.releases);
        if (!ledger.second) assert.deepEqual(run.history, lossOnly.history);
        else {
          const next = run.releases?.[1];
          assert(next && !next.neighbors.length);
          assert.deepEqual(
            run.history.rounds.slice(0, next.week),
            lossOnly.history.rounds.slice(0, next.week),
          );
        }
        if (name === "reservedBudget") {
          assert(
            ledger.meeting <= fit.cut.lossMax &&
              ledger.offer <= 2 * fit.cut.lossMax,
          );
        }
      }
      if (name === "adaptiveOnce") once = run;
      if (name === "adaptiveBudget") {
        assert(once);
        assert.deepEqual(run.releases?.slice(0, 1), once.releases);
        // Attribute the incremental difference only to the second decision.
        if (!ledger.second) assert.deepEqual(run.history, once.history);
        else {
          const next = run.releases?.[1];
          assert(next && !next.neighbors.length);
          assert.deepEqual(
            run.history.rounds.slice(0, next.week),
            once.history.rounds.slice(0, next.week),
          );
          followUps.push(
            shiftImpact(
              pool.w.tape.arrival,
              pool.w.context.map((p) => p.constrained),
              once.history,
              run.history,
            ),
          );
        }
      }
      save(name, run, ledger);
    }
  }
  function contrast(policy: Name, reference: Name) {
    const a = rows(policy),
      b = rows(reference);
    const delta = (f: (r: Row) => number) =>
      paired(a.map((r, i) => f(r) - f(b[i])));
    const change = (g: Group, k: keyof Row["impact"]["later"]) =>
      delta((r) => r.impact[g][k]);
    return {
      policy,
      reference,
      usedExtra: delta((r) => r.counts.usedExtra),
      met28: change("all", "met28"),
      laterMet28: change("later", "met28"),
      laterOffered28: change("later", "offered28"),
      laterLostMeeting: change("later", "lostMeeting"),
      laterLostOffer: change("later", "lostOffer"),
      laterGainedMeeting: change("later", "gainedMeeting"),
      afterMet28: change("afterRelease", "met28"),
      afterLostMeeting: change("afterRelease", "lostMeeting"),
      afterLostOffer: change("afterRelease", "lostOffer"),
      bothMet28: change("both", "met28"),
      bothLostMeeting: change("both", "lostMeeting"),
      bothLostOffer: change("both", "lostOffer"),
      finalMet28: change("finalIntake", "met28"),
    };
  }
  const results = names.map((name) => summarize(name, rows(name), staffed));
  const contrasts = [
    ...names
      .filter((n) => n !== "adaptiveBudget")
      .map((n) => contrast("adaptiveBudget", n)),
    ...rules
      .filter((n) => n !== "adaptiveBudget")
      .map((n) => contrast(n, "lossOnly")),
  ];
  // Compare exactly the people in pools that used a second credit with
  // their own first-only history. The rest had identical outcomes.
  const incremental = followUps.length
    ? {
        pools: followUps.length,
        all: totals(followUps.map((t) => t.all)),
        later: totals(followUps.map((t) => t.later)),
        both: totals(followUps.map((t) => t.both)),
      }
    : null;
  return { ...design, pools, staffed, results, contrasts, incremental };
}

export function budgetBenchmark(mode: Mode = "comparison", size?: number) {
  if (!Object.hasOwn(sets, mode)) throw new Error("INVALID_MODE");
  if (
    size !== undefined &&
    (!Number.isSafeInteger(size) || size < 2 || size > 200)
  )
    throw new Error("INVALID_RUNS");
  const study = prepare(),
    fit = loadFit();
  const panels = sets[mode].map((panel) => ({
    panel,
    ...evaluate(study, fit, panel, size),
  }));
  return {
    synthetic: true,
    version: 1,
    seed,
    members: n,
    mode,
    limits: budgetLimits,
    lossMax: fit.cut.lossMax,
    panels,
  };
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      budgetBenchmark(process.argv[2] as Mode | undefined),
      null,
      2,
    ),
  );
