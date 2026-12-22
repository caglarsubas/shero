import assert from "node:assert/strict";
import { staffingWorld } from "./adaptive-fixtures";
import { prepare, totals } from "./benchmark-adaptive";
import { loadFit } from "./benchmark-downstream";
import { downstreamControls } from "./benchmark-downstream-controls";
import { paired } from "./benchmark-preferences";
import { simulate } from "./benchmark-staffing";
import { downstreamGate, guardRules } from "./downstream";
import { predictor } from "./downstream-model";
import { references, scoreOpening } from "./downstream-sample";
import { reviewRoster } from "./review-roster";
import type { ShiftGate } from "./review-safeguards";
import { shiftImpact } from "./shift-impact";
import { draws, round } from "./simulate";

type Panel = ReturnType<typeof downstreamControls>["standard"];
type Row = Panel["results"][number];
type Observation = Omit<Row, "policy" | "fitPerMeeting" | "minusFixed"> & {
  points: number;
  difference: number;
};

// Replay the frozen Experiment 11 rules on the same tapes as the broader
// controls. Each rule gets its own spending state and original random stream.
export function guardControls(
  panel: Panel,
  study: ReturnType<typeof prepare>,
  fit: ReturnType<typeof loadFit>,
) {
  const predict = predictor(fit.summary.heads);
  return replayGuards(panel, study, guardRules, (policy, pool, i) => {
    const draw = draws("shero-downstream-control-v1", i);
    const gate = downstreamGate(
      policy,
      fit.cut,
      predict,
      () => draw(1_000_000) / 1_000_000,
    );
    return {
      gate: scoreOpening(pool, study, gate.decide),
      released: () => gate.tally.released,
    };
  });
}

export function replayGuards<T extends string>(
  panel: Panel,
  study: ReturnType<typeof prepare>,
  rules: readonly T[],
  build: (
    policy: T,
    pool: ReturnType<typeof staffingWorld>,
    index: number,
  ) => { gate: ShiftGate; released: () => number },
) {
  const { fixed, previous } = references(study);
  const arms = rules.map((policy) => ({
    policy,
    rows: [] as Observation[],
  }));
  const { first, pools, conditions, regime } = panel;
  let staffed = 0,
    fixedReach = 0;
  for (let i = first; i < first + pools; i++) {
    const pool = staffingWorld(i, regime);
    const roster = reviewRoster(i, pool.w.tape.weeks.length, conditions);
    const baseline = simulate(pool, roster, fixed, study);
    staffed += baseline.row.counts.budget;
    fixedReach += baseline.row.counts.met28;
    const one = pool.w.context.map((p) => p.constrained);
    for (const { policy, rows } of arms) {
      const { gate, released } = build(policy, pool, i);
      const {
        history,
        row: { counts, access, used },
      } = simulate(pool, roster, previous, study, gate);
      assert.equal(used, released());
      const g = shiftImpact(
        pool.w.tape.arrival,
        one,
        baseline.history,
        history,
      );
      rows.push({
        scheduled: counts.budget,
        usedExtra: used,
        meetings: counts.met,
        points: counts.points,
        laterPlacesLost: access.omittedLater,
        oneWindowPlacesLost: access.omittedOneWindow,
        met28: g.all.met28,
        offered28: g.all.offered28,
        gainedMeeting: g.all.gainedMeeting,
        lostMeeting: g.all.lostMeeting,
        lostOffer: g.all.lostOffer,
        laterMet28: g.later.met28,
        laterLostMeeting: g.later.lostMeeting,
        laterLostOffer: g.later.lostOffer,
        oneWindowMet28: g.oneWindow.met28,
        bothMet28: g.both.met28,
        finalIntakeMet28: g.finalIntake.met28,
        difference: g.all.met28 - baseline.row.counts.met28,
      });
    }
  }
  assert.equal(staffed, panel.roster.staffed);
  assert.equal(
    fixedReach,
    panel.results.find((r) => r.policy === fixed.policy)?.met28,
  );
  return arms.map(({ policy, rows }): Row => {
    const { points, difference, ...counts } = totals(rows);
    assert.equal(difference, counts.gainedMeeting - counts.lostMeeting);
    return {
      policy,
      ...counts,
      fitPerMeeting: counts.meetings ? round(points / counts.meetings) : null,
      minusFixed: paired(rows.map((r) => r.difference)),
    };
  });
}

export function budgetControls(start = 42000, study = prepare()) {
  const fit = loadFit();
  const controls = downstreamControls(start, study);
  for (const panel of [controls.standard, controls.open]) {
    const extra = guardControls(panel, study, fit);
    panel.results.push(...extra);
    panel.allocations +=
      panel.pools * panel.roster.weeklyBase.length * extra.length;
  }
  return controls;
}

if (import.meta.main) console.log(JSON.stringify(budgetControls(), null, 2));
