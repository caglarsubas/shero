import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { prepare } from "../scripts/matching-research/benchmark-adaptive";
import { loadFit } from "../scripts/matching-research/benchmark-downstream";
import { simulate } from "../scripts/matching-research/benchmark-staffing";
import {
  openingPaths,
  references,
  scoreOpening,
} from "../scripts/matching-research/downstream-sample";
import {
  releaseExamples,
  secondRisk,
} from "../scripts/matching-research/second-risk";
import { shiftImpact } from "../scripts/matching-research/shift-impact";

test("each second opening uses its own live queue and a first-only comparator", () => {
  const study = prepare();
  // This pool has two alternative follow-ups after the same first week.
  const index = 39035;
  const path = openingPaths(study, index);
  const branches = releaseExamples(study, index);
  const { previous } = references(study);
  const impact = (before: typeof path.baseline, after: typeof path.baseline) =>
    shiftImpact(
      path.pool.w.tape.arrival,
      path.pool.w.context.map((c) => c.constrained),
      before,
      after,
    ).later;
  expect(branches.map((b) => b.first.week)).toEqual(
    path.options.map((o) => o.week),
  );
  expect(branches[0].second.length).toBeGreaterThan(1);
  for (const { first, second } of branches) {
    const one = path.branch(first.week);
    expect(first.later).toEqual(impact(path.baseline, one));
    const options = new Map<number, number[]>();
    const shadow = simulate(
      path.pool,
      path.roster,
      previous,
      study,
      scoreOpening(path.pool, study, (features, week) => {
        if (week > first.week) options.set(week, features);
        return week === first.week;
      }),
    );
    expect(shadow.history).toEqual(one);
    expect(second.map((o) => o.week)).toEqual([...options.keys()]);
    for (const { week, example } of second) {
      const two = simulate(
        path.pool,
        path.roster,
        previous,
        study,
        (s) => s.week === first.week || s.week === week,
      );
      const expected = impact(one, two.history);
      expect(example).toEqual({
        features: options.get(week),
        lostOffer: expected.lostOffer > 0,
        lostMeeting: expected.lostMeeting > 0,
        gainedMeeting: expected.gainedMeeting > 0,
      });
    }
  }
}, 180000);

test("saved forecasts reproduce on disjoint pools using fixed training prevalences", () => {
  const saved: ReturnType<typeof secondRisk> = JSON.parse(
    readFileSync(
      new URL(
        "../resources/docs/matching-research/budget-risk.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const fit = loadFit();
  expect(saved.start).toBe(39000);
  expect(saved.start + saved.pools).toBe(41000);
  for (const cohort of Object.values(fit.cohorts))
    expect(saved.start).toBeGreaterThanOrEqual(cohort.first + cohort.pools);
  expect(saved.firstWithSecond).toBeLessThanOrEqual(saved.first.openings);
  expect(saved.second.represented).toBeLessThanOrEqual(saved.firstWithSecond);
  expect(saved.firstWithSecond).toBeLessThanOrEqual(saved.second.openings);
  for (const step of [saved.first, saved.second]) {
    assert(step.metrics);
    for (const target of [
      "lostOffer",
      "lostMeeting",
      "gainedMeeting",
    ] as const) {
      const { base, calibrated } = step.metrics[target];
      expect(base.predicted).toBeCloseTo(
        fit.summary.heads[target].trainingRate,
        5,
      );
      expect(calibrated.count).toBe(step.openings);
      expect(calibrated.positive).toBe(base.positive);
      expect(calibrated.positive).toBeGreaterThanOrEqual(step[target].pools);
      expect(calibrated.positive).toBeLessThanOrEqual(
        step[target].peopleAcrossBranches,
      );
    }
  }
  expect(secondRisk()).toEqual(saved);
}, 300000);
