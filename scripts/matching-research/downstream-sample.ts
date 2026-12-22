import assert from "node:assert/strict";
import { staffingWorld } from "./adaptive-fixtures";
import type { prepare } from "./benchmark-adaptive";
import { policies, simulate } from "./benchmark-staffing";
import { cohorts } from "./downstream-cohorts";
import { shiftFeatures } from "./downstream-features";
import { fitDownstream, type ShiftExample } from "./downstream-model";
import { current } from "./multi-evaluation";
import { offerInputs, predictOffer, readinessInput } from "./multi-outcome";
import { reviewRoster } from "./review-roster";
import type { ShiftGate } from "./review-safeguards";
import { shiftImpact } from "./shift-impact";

type Study = ReturnType<typeof prepare>;
type Pool = ReturnType<typeof staffingWorld>;
export function references(study: Study) {
  const arms = policies(study, "standard", false);
  function get(name: string) {
    const a = arms.find((x) => x.policy === name);
    assert(a);
    return a;
  }
  return { fixed: get("selectedGuard"), previous: get("protectedOpening") };
}

// Strict information boundary for learning and deployment. Only the
// ordinary queue's current evidence, entry dates and previous offers are
// converted to model inputs. No label callback reaches the predictor.
export function scoreOpening(
  pool: Pool,
  study: Study,
  decide: (features: number[], week: number) => boolean,
): ShiftGate {
  const { model } = references(study).previous;
  assert(model);
  return (s, ordinary, extra, offered) => {
    const e = current(pool, s);
    const proposal = offerInputs(e, extra.a, extra.b, study.score);
    if (!proposal) return false;
    const people = s.ids.map((id, i) => ({
      arrival: pool.w.tape.arrival[id],
      oneWindow: e.signals[i].constrained,
      readiness: model.heads.readiness.calibrated(
        readinessInput(e.signals[i], e.notes[i], study.score),
      ),
      offered: offered[i],
    }));
    const meeting = predictOffer(model, "calibrated", proposal).bounded;
    return decide(shiftFeatures(s, ordinary, extra, people, meeting), s.week);
  };
}

// Enumerate each legal first release along the no-shift trajectory. Branch
// from the same synthetic tape, force precisely that one decision and resume
// ordinary service, including recovery. No opportunity gets labeled by the
// results of another release. Pool boundaries stay intact across splits.
export function openingPaths(study: Study, index: number) {
  const pool = staffingWorld(index, "correlated");
  const roster = reviewRoster(index, pool.w.tape.weeks.length, "standard");
  const { fixed, previous } = references(study);
  const options: { week: number; features: number[] }[] = [];
  const shadow = simulate(
    pool,
    roster,
    previous,
    study,
    scoreOpening(pool, study, (features, week) => {
      options.push({ week, features });
      return false;
    }),
  );
  const baseline = simulate(pool, roster, fixed, study).history;
  assert.deepEqual(shadow.history, baseline);
  function branch(week: number) {
    assert(options.some((x) => x.week === week));
    const run = simulate(pool, roster, previous, study, (s) => s.week === week);
    assert.deepEqual(
      run.releases?.map((r) => r.week),
      [week],
    );
    assert.deepEqual(
      run.history.rounds.slice(0, week),
      baseline.rounds.slice(0, week),
    );
    return run.history;
  }
  return { pool, roster, options, baseline, branch };
}

export function isolatedShifts(study: Study, index: number) {
  const { pool, options, baseline, branch } = openingPaths(study, index);
  return options.map(({ week, features }): ShiftExample => {
    const { later } = shiftImpact(
      pool.w.tape.arrival,
      pool.w.context.map((s) => s.constrained),
      baseline,
      branch(week),
    );
    return {
      features,
      lostOffer: later.lostOffer > 0,
      lostMeeting: later.lostMeeting > 0,
      gainedMeeting: later.gainedMeeting > 0,
    };
  });
}

export function examples(
  study: Study,
  range: { first: number; pools: number },
) {
  const rows: ShiftExample[] = [];
  let represented = 0;
  for (let i = 0; i < range.pools; i++) {
    const cases = isolatedShifts(study, range.first + i);
    if (cases.length) represented++;
    rows.push(...cases);
  }
  return { rows, represented };
}
export function learn(study: Study) {
  const training = examples(study, cohorts.training);
  const calibration = examples(study, cohorts.calibration);
  const model = fitDownstream(training.rows, calibration.rows);
  return {
    model,
    trainingPools: training.represented,
    calibrationPools: calibration.represented,
  };
}
