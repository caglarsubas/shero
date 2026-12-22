import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { prepare } from "../scripts/matching-research/benchmark-adaptive";
import { loadFit } from "../scripts/matching-research/benchmark-downstream";
import type { releaseBenchmark } from "../scripts/matching-research/benchmark-release";
import { simulate } from "../scripts/matching-research/benchmark-staffing";
import {
  downstreamGate,
  limits,
} from "../scripts/matching-research/downstream";
import { cohorts } from "../scripts/matching-research/downstream-cohorts";
import {
  downstreamScores,
  predictor,
} from "../scripts/matching-research/downstream-model";
import {
  examples,
  openingPaths,
  references,
  scoreOpening,
} from "../scripts/matching-research/downstream-sample";

test("saved release comparisons reconcile individual losses and gains across both controls", () => {
  const saved: ReturnType<typeof releaseBenchmark> = JSON.parse(
    readFileSync(
      new URL(
        "../resources/docs/matching-research/downstream-release.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const { fixed, protectedOpening: prior, pools, results } = saved;
  expect(saved.first).toBeGreaterThanOrEqual(
    cohorts.prediction.first + cohorts.prediction.pools,
  );
  expect(saved.selection).toEqual(cohorts.selection);
  expect(new Set(results.map((r) => r.policy)).size).toBe(5);
  for (const r of results) {
    const { counts, laterVsProtected: audit, expectedRandom } = r;
    expect(audit.entrants).toBe(pools * 28);
    expect(audit.afterReleaseEntrants).toBe(
      results[0].laterVsProtected.afterReleaseEntrants,
    );
    for (const kind of ["Meeting", "Offer"] as const) {
      const reach = kind === "Meeting" ? "laterMet28" : "laterOffered28";
      const lost = `laterLost${kind}` as const;
      const gained = `laterGained${kind}` as const;
      expect(audit[`avoided${kind}`] + audit[`persisted${kind}`]).toBe(
        prior[lost],
      );
      expect(audit[`newLoss${kind}`] + audit[`persisted${kind}`]).toBe(
        counts[lost],
      );
      expect(audit[`retainedGain${kind}`] + audit[`newGain${kind}`]).toBe(
        counts[gained],
      );
      expect(audit[`retainedGain${kind}`] + audit[`forgoneGain${kind}`]).toBe(
        prior[gained],
      );
      for (const row of [prior, counts, expectedRandom]) {
        expect(row[reach] - fixed[reach]).toBeCloseTo(
          row[gained] - row[lost],
          3,
        );
      }
      for (const [ref, paired] of [
        [prior, r.vsProtected],
        [expectedRandom, r.vsRandom],
      ] as const) {
        const { higher, tied, lower, delta } = paired[lost];
        expect(higher + tied + lower).toBe(pools);
        expect(delta).toBeCloseTo((counts[lost] - ref[lost]) / pools, 4);
      }
    }
  }
});

test("single-shift branches reproduce the online simulation and the frozen forecasts on independent pools", () => {
  const fit = loadFit();
  const study = prepare();
  const predict = predictor(fit.summary.heads);
  const selection = examples(study, cohorts.selection);
  expect(selection.rows.length).toBe(fit.selectionOpenings);
  expect(limits(selection.rows.map((r) => predict(r.features)))).toEqual(
    fit.cut,
  );
  const check = examples(study, cohorts.prediction);
  expect(check.represented).toBe(fit.represented.prediction);
  expect(
    downstreamScores({ predict, summary: fit.summary }, check.rows),
  ).toEqual(fit.metrics);
  let shifted = 0,
    rejected = 0,
    laterChoice = 0;
  // With the first-only cap, every possible decision is exactly one
  // branch or the original fixed history. Check equivalence under replay.
  for (let i = 37000; i < 37060; i++) {
    const p = openingPaths(study, i);
    const ref = references(study);
    for (const rule of [
      "downstream",
      "lossOnly",
      "lateOnly",
      "cautious",
      "benefitOnly",
    ] as const) {
      const gate = downstreamGate(rule, fit.cut, predict, () => 0);
      const first = p.options.find((o) => gate.decide(o.features, o.week));
      const live = downstreamGate(rule, fit.cut, predict, () => 0);
      const history = simulate(
        p.pool,
        p.roster,
        ref.previous,
        study,
        scoreOpening(p.pool, study, live.decide),
      ).history;
      if (!first) {
        assert.deepEqual(history, p.baseline);
        if (p.options.length) rejected++;
      } else {
        assert.deepEqual(history, p.branch(first.week));
        if (first !== p.options[0]) laterChoice++;
        shifted++;
      }
    }
  }
  expect(shifted).toBeGreaterThan(0);
  expect(rejected).toBeGreaterThan(0);
  expect(laterChoice).toBeGreaterThan(0);
}, 300000);
