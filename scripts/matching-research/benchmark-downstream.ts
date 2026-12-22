import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { staffingWorld } from "./adaptive-fixtures";
import { prepare, totals } from "./benchmark-adaptive";
import { paired } from "./benchmark-preferences";
import { policies, simulate } from "./benchmark-staffing";
import { downstreamGate, guardRules } from "./downstream";
import { cohorts } from "./downstream-cohorts";
import { featureNames } from "./downstream-features";
import { downstreamImpact } from "./downstream-impact";
import { predictor } from "./downstream-model";
import { scoreOpening } from "./downstream-sample";
import type { trainGuard } from "./fit-downstream";
import { reviewRoster } from "./review-roster";
import { shiftImpact } from "./shift-impact";
import { draws, n, round, seed, sum } from "./simulate";

type Fit = ReturnType<typeof trainGuard>;
type Study = ReturnType<typeof prepare>;
type Pool = ReturnType<typeof staffingWorld>;
type Run = ReturnType<typeof simulate>;
type Tally = ReturnType<typeof downstreamGate>["tally"];
const groups = ["all", "later", "oneWindow", "both", "finalIntake"] as const;
const controls = [
  "selectedGuard",
  "protectedOpening",
  "staffedOpening",
  "resilientOpening",
  "isolatedOpening",
] as const;
const names = [...controls, ...guardRules];
type Name = (typeof names)[number];
export const panels = [
  "standard",
  "open",
  "tight",
  "stress",
  "confirmation",
  "retrospective",
] as const;
type Panel = (typeof panels)[number];

export function loadFit(): Fit {
  const fit: Fit = JSON.parse(
    readFileSync(
      new URL(
        "../../resources/docs/matching-research/downstream-fit.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  assert.equal(fit.version, 1);
  assert.equal(fit.synthetic, true);
  assert.equal(fit.seed, seed);
  assert.deepEqual(fit.featureNames, featureNames);
  assert.deepEqual(fit.cohorts, cohorts);
  assert.equal(fit.summary.featureCount, featureNames.length);
  return fit;
}

function measure(
  pool: Pool,
  fixed: Run,
  previous: Run,
  run: Run,
  tally?: Tally,
) {
  const {
    row: { counts, access, used, timing, protection },
    history,
  } = run;
  const arrival = pool.w.tape.arrival,
    one = pool.w.context.map((p) => p.constrained);
  assert(previous.releases);
  const impact = shiftImpact(arrival, one, fixed.history, history);
  const audit = downstreamImpact(
    arrival,
    one,
    fixed.history,
    previous.history,
    history,
    previous.releases,
  );
  assert.equal(impact.all.met28, counts.met28);
  assert.equal(impact.all.offered28, counts.offered28);
  if (tally) {
    assert(timing && protection);
    assert.equal(tally.released, used);
    assert.equal(tally.seen, used + run.gateVetoes);
    assert.equal(
      run.gateVetoes,
      tally.loss + tally.ratio + tally.limit + tally.control,
    );
    assert.equal(
      protection.releasedChangedBatch +
        protection.strandedOnRelease +
        protection.jointLossOnRelease,
      0,
    );
    assert.equal(
      access.omittedLater +
        access.omittedOneWindow +
        access.higherCancellation +
        access.higherHistoricalRisk +
        access.lowerMeeting,
      0,
    );
  }
  const countsByPool = {
    scheduled: counts.budget,
    offered: counts.offered,
    declined: counts.declined,
    cancelled: counts.cancelled,
    noShow: counts.noShow,
    meetings: counts.met,
    points: counts.points,
    usedExtra: used,
    saved: timing?.saved ?? 0,
    expired: timing?.expired ?? 0,
    vetoed: timing?.vetoed ?? 0,
    localVetoes: (timing?.vetoed ?? 0) - run.gateVetoes,
    stranded: protection?.strandedOnRelease ?? 0,
    jointLoss: protection?.jointLossOnRelease ?? 0,
    priorLost: counts.priorLost,
    lateOmitted: counts.lateOmitted,
    overdueOmissions: counts.overdueOmissions,
    lostCapacity: counts.lostCapacity,
    vulnerableToTwo: counts.vulnerableToTwo,
    ...access,
  };
  return { counts: countsByPool, impact, audit, tally };
}
type Row = ReturnType<typeof measure>;

function evaluate(study: Study, fit: Fit, panel: Panel, sampleSize?: number) {
  // Previously reported pools are a separate diagnosis, never a holdout.
  const design =
    panel === "retrospective"
      ? { ...cohorts.standard, first: 20000 }
      : cohorts[panel];
  const runs = sampleSize ?? design.pools;
  if (!Number.isSafeInteger(runs) || runs < 2 || runs > design.pools)
    throw new Error("INVALID_RUNS");
  const predict = predictor(fit.summary.heads);
  const arms = policies(study, design.conditions, false);
  function arm(name: Name) {
    const a = arms.find((x) => x.policy === name);
    assert(a);
    return a;
  }
  const rows = new Map<Name, Row[]>(names.map((name) => [name, []]));
  function get(name: Name) {
    const history = rows.get(name);
    assert(history);
    return history;
  }
  let scheduled = 0,
    noOpening = 0;
  for (let i = design.first; i < design.first + runs; i++) {
    const pool = staffingWorld(i, design.regime);
    const roster = reviewRoster(i, pool.w.tape.weeks.length, design.conditions);
    scheduled += sum(roster.map((w) => w.base));
    const [fixed, previous, ...rest] = controls.map((name) =>
      simulate(pool, roster, arm(name), study),
    );
    const common = [fixed, previous, ...rest];
    for (const [j, name] of controls.entries())
      get(name).push(measure(pool, fixed, previous, common[j]));
    // No protected opening implies the optional veto is never called.
    // Reuse that exact history for all policies with an empty decision log.
    const none = !previous.releases?.length;
    if (none) {
      assert.deepEqual(previous.history, fixed.history);
      noOpening++;
    }
    for (const rule of guardRules) {
      const draw = draws("shero-downstream-control-v1", i);
      const gate = downstreamGate(
        rule,
        fit.cut,
        predict,
        () => draw(1_000_000) / 1_000_000,
      );
      const run = none
        ? previous
        : simulate(
            pool,
            roster,
            arm("protectedOpening"),
            study,
            scoreOpening(pool, study, gate.decide),
          );
      if (rule !== "allowSecond") assert(run.row.used <= 1);
      get(rule).push(measure(pool, fixed, previous, run, gate.tally));
    }
  }
  function summarize(name: Name) {
    const trial = get(name);
    const counts = totals(trial.map((r) => r.counts));
    assert.equal(counts.scheduled + counts.expired, scheduled);
    const byGroup = Object.fromEntries(
      groups.map((g) => {
        const outcomes = totals(trial.map((r) => r.impact[g]));
        const audit = totals(trial.map((r) => r.audit[g]));
        assert.equal(
          outcomes.lostMeeting,
          audit.persistedMeeting + audit.newLossMeeting,
        );
        assert.equal(
          outcomes.lostOffer,
          audit.persistedOffer + audit.newLossOffer,
        );
        assert.equal(
          outcomes.gainedMeeting,
          audit.retainedGainMeeting + audit.newGainMeeting,
        );
        assert.equal(
          outcomes.gainedOffer,
          audit.retainedGainOffer + audit.newGainOffer,
        );
        return [g, { ...outcomes, vsProtected: audit }];
      }),
    ) as Record<
      (typeof groups)[number],
      Row["impact"]["all"] & { vsProtected: Row["audit"]["all"] }
    >;
    const tallies = trial.flatMap((r) => (r.tally ? [r.tally] : []));
    return {
      policy: name,
      counts,
      fitPerMeeting: counts.meetings
        ? round(counts.points / counts.meetings)
        : null,
      ...(tallies.length ? { decisions: totals(tallies) } : {}),
      byGroup,
    };
  }
  const comparisons: [Name, Name][] = [
    ...names
      .filter((n) => n !== "downstream")
      .map((n): [Name, Name] => ["downstream", n]),
    ["cautious", "protectedOpening"],
    ["allowSecond", "protectedOpening"],
    ["benefitOnly", "protectedOpening"],
    ["protectedOpening", "selectedGuard"],
  ];
  const contrasts = comparisons.map(([policy, reference]) => {
    const trial = get(policy),
      base = get(reference);
    const delta = (f: (r: Row) => number) =>
      paired(trial.map((r, i) => f(r) - f(base[i])));
    return {
      policy,
      reference,
      met28: delta((r) => r.impact.all.met28),
      laterMet28: delta((r) => r.impact.later.met28),
      laterLostMeeting: delta((r) => r.impact.later.lostMeeting),
      laterLostOffer: delta((r) => r.impact.later.lostOffer),
      laterOffered28: delta((r) => r.impact.later.offered28),
      missingPeople: delta((r) => r.impact.later.missingPeople),
      laterGainedMeeting: delta((r) => r.impact.later.gainedMeeting),
      afterReleaseLostMeeting: delta(
        (r) =>
          r.audit.all.newLossMeetingAfterRelease -
          r.audit.all.avoidedMeetingAfterRelease,
      ),
      afterReleaseLostOffer: delta(
        (r) =>
          r.audit.all.newLossOfferAfterRelease -
          r.audit.all.avoidedOfferAfterRelease,
      ),
      oneWindowMet28: delta((r) => r.impact.oneWindow.met28),
      bothMet28: delta((r) => r.impact.both.met28),
      finalIntakeMet28: delta((r) => r.impact.finalIntake.met28),
      usefulReviews: delta((r) => r.counts.usedExtra),
    };
  });
  return {
    ...design,
    pools: runs,
    scheduled,
    noOpening,
    results: names.map(summarize),
    contrasts,
  };
}
export function downstreamBenchmark(runs?: number) {
  if (
    runs !== undefined &&
    (!Number.isSafeInteger(runs) || runs < 2 || runs > 200)
  )
    throw new Error("INVALID_RUNS");
  const fit = loadFit(),
    study = prepare();
  const panel = (name: Panel) => evaluate(study, fit, name, runs);
  return {
    synthetic: true,
    version: 1,
    seed,
    members: n,
    cut: fit.cut,
    standard: panel("standard"),
    open: panel("open"),
    tight: panel("tight"),
    stress: panel("stress"),
    confirmation: panel("confirmation"),
    retrospective: panel("retrospective"),
  };
}
if (import.meta.main)
  console.log(JSON.stringify(downstreamBenchmark(), null, 2));
