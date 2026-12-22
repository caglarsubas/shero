import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import {
  downstreamBenchmark,
  loadFit,
  panels,
} from "../scripts/matching-research/benchmark-downstream";
import type { downstreamControls } from "../scripts/matching-research/benchmark-downstream-controls";
import { cohorts } from "../scripts/matching-research/downstream-cohorts";
import { guardRules } from "../scripts/matching-research/downstream";
import { predictor } from "../scripts/matching-research/downstream-model";
import { round } from "../scripts/matching-research/simulate";

const read = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
type Saved = ReturnType<typeof downstreamBenchmark>;

test("risk fitting, calibration, cutoff selection and prediction checks exclude every evaluation pool", () => {
  const fit = loadFit();
  expect(fit.cohorts).toEqual(cohorts);
  const ranges = [
    cohorts.training,
    cohorts.calibration,
    cohorts.selection,
    cohorts.standard,
    cohorts.stress,
    cohorts.confirmation,
    cohorts.prediction,
  ];
  for (const [i, r] of ranges.entries()) {
    expect(r.first).toBeGreaterThanOrEqual(
      i ? ranges[i - 1].first + ranges[i - 1].pools : 22200,
    );
  }
  for (const r of [cohorts.open, cohorts.tight]) {
    expect(r.first).toBe(cohorts.standard.first);
    expect(r.pools).toBeLessThanOrEqual(cohorts.standard.pools);
  }
  expect(fit.summary.trainingCount).toBeGreaterThanOrEqual(
    fit.represented.training,
  );
  expect(fit.summary.calibrationCount).toBeGreaterThanOrEqual(
    fit.represented.calibration,
  );
  expect(fit.selectionOpenings).toBeGreaterThanOrEqual(
    fit.represented.selection,
  );
  const forecast = predictor(fit.summary.heads);
  expect(() => forecast([])).toThrow("INVALID_VECTOR");
  for (const t of ["lostOffer", "lostMeeting", "gainedMeeting"] as const) {
    const m = fit.metrics[t];
    expect(m.calibrated.count).toBeGreaterThanOrEqual(
      fit.represented.prediction,
    );
    expect(m.base.count).toBe(m.calibrated.count);
    expect(m.raw.positive).toBe(m.calibrated.positive);
    expect(m.base.predicted).toBeCloseTo(fit.summary.heads[t].trainingRate, 5);
  }
});

test("all cohorts reconcile treatment, losses, later entry, recovery, access and staff time", () => {
  const data: Saved = read("downstream-results");
  const old = read("staffing-results");
  const controls: ReturnType<typeof downstreamControls> = read(
    "downstream-controls",
  );
  expect(data.cut).toEqual(loadFit().cut);
  expect(controls.standard.results.map((r) => r.policy)).toEqual(
    old.standard.results.map((r: { policy: string }) => r.policy),
  );
  expect(controls.open.results.map((r) => r.policy)).toEqual(
    old.open.results.map((r: { policy: string }) => r.policy),
  );
  for (const key of panels) {
    const panel = data[key];
    const { results, pools, scheduled } = panel;
    function row(s: string) {
      const r = results.find((x) => x.policy === s);
      assert(r);
      return r;
    }
    const fixed = row("selectedGuard"),
      previous = row("protectedOpening");
    expect(new Set(results.map((r) => r.policy)).size).toBe(
      5 + guardRules.length,
    );
    expect(results.filter((r) => r.decisions).map((r) => r.policy)).toEqual([
      ...guardRules,
    ]);
    expect(fixed.byGroup.all.entrants).toBe(pools * 40);
    expect(fixed.byGroup.later.entrants).toBe(pools * 28);
    expect(fixed.byGroup.finalIntake.entrants).toBe(pools * 12);
    expect(row("firstOnly").counts.usedExtra).toBe(pools - panel.noOpening);
    if (key === "standard" || key === "open") {
      const broad = controls[key];
      expect(broad.first).toBe(panel.first);
      expect(broad.pools).toBe(pools);
      expect(broad.roster.staffed).toBe(scheduled);
      for (const r of results.filter((r) => !r.decisions)) {
        const b = broad.results.find((x) => x.policy === r.policy);
        expect(b).toMatchObject({
          met28: r.byGroup.all.met28,
          lostMeeting: r.byGroup.all.lostMeeting,
          laterLostOffer: r.byGroup.later.lostOffer,
          usedExtra: r.counts.usedExtra,
        });
      }
    }
    if (key === "retrospective") {
      for (const r of results.filter((r) => !r.decisions)) {
        const saved = old.standard.results.find(
          (x: { policy: string }) => x.policy === r.policy,
        );
        expect(r.byGroup.all).toMatchObject({
          lostMeeting: saved.byGroup.all.lostMeeting,
          met28: saved.byGroup.all.met28,
          gainedOffer: saved.byGroup.all.gainedOffer,
        });
      }
    }
    for (const r of results) {
      const { counts: c, decisions: d } = r;
      expect(c.scheduled + c.expired).toBe(scheduled);
      expect(c.offered).toBe(c.declined + c.cancelled + c.noShow + c.meetings);
      expect(c.saved).toBe(c.usedExtra + c.expired);
      if (d) {
        expect(d.released).toBe(c.usedExtra);
        expect(d.seen).toBe(
          d.released + d.loss + d.ratio + d.limit + d.control,
        );
        expect(c.vetoed).toBe(c.localVetoes + d.seen - d.released);
        expect(d.released).toBeLessThanOrEqual(
          (pools - panel.noOpening) * (r.policy === "allowSecond" ? 2 : 1),
        );
        expect(
          c.stranded +
            c.jointLoss +
            c.lostCapacity +
            c.priorLost +
            c.lateOmitted +
            c.overdueOmissions +
            c.vulnerableToTwo,
        ).toBe(0);
        expect(
          c.omittedLater +
            c.omittedOneWindow +
            c.higherCancellation +
            c.lowerMeeting +
            c.higherHistoricalRisk,
        ).toBe(0);
      }
      for (const group of [
        "all",
        "later",
        "both",
        "oneWindow",
        "finalIntake",
      ] as const) {
        const f = fixed.byGroup[group],
          p = previous.byGroup[group],
          t = r.byGroup[group],
          a = t.vsProtected;
        expect(t.entrants).toBe(f.entrants);
        expect(t.met28 - f.met28).toBe(t.gainedMeeting - t.lostMeeting);
        expect(t.offered28 - f.offered28).toBe(t.gainedOffer - t.lostOffer);
        expect(a.afterReleaseEntrants).toBe(p.vsProtected.afterReleaseEntrants);
        for (const kind of ["Meeting", "Offer"] as const) {
          expect(a[`previousLost${kind}`]).toBe(p[`lost${kind}`]);
          expect(a[`avoided${kind}`] + a[`persisted${kind}`]).toBe(
            p[`lost${kind}`],
          );
          expect(a[`newLoss${kind}`] + a[`persisted${kind}`]).toBe(
            t[`lost${kind}`],
          );
          expect(a[`retainedGain${kind}`] + a[`forgoneGain${kind}`]).toBe(
            p[`gained${kind}`],
          );
          expect(a[`retainedGain${kind}`] + a[`newGain${kind}`]).toBe(
            t[`gained${kind}`],
          );
          expect(
            a[`avoided${kind}Downstream`] + a[`avoided${kind}OnRelease`],
          ).toBe(a[`avoided${kind}`]);
          expect(
            a[`avoided${kind}AfterRelease`] + a[`avoided${kind}Present`],
          ).toBe(a[`avoided${kind}`]);
          expect(
            a[`newLoss${kind}AfterRelease`] + a[`newLoss${kind}Present`],
          ).toBe(a[`newLoss${kind}`]);
          expect(a[`avoided${kind}AfterRelease`]).toBeLessThanOrEqual(
            a[`previousLost${kind}AfterRelease`],
          );
        }
      }
    }
    for (const pair of panel.contrasts) {
      const a = row(pair.policy),
        b = row(pair.reference);
      expect(pair.met28.delta).toBe(
        round((a.byGroup.all.met28 - b.byGroup.all.met28) / pools),
      );
      expect(pair.laterLostMeeting.delta).toBe(
        round(
          (a.byGroup.later.lostMeeting - b.byGroup.later.lostMeeting) / pools,
        ),
      );
      expect(pair.met28.higher + pair.met28.tied + pair.met28.lower).toBe(
        pools,
      );
    }
  }
});

test("a full replay with the frozen downstream scores reproduces every policy and paired comparison", () => {
  expect(() => downstreamBenchmark(1)).toThrow("INVALID_RUNS");
  expect(() => downstreamBenchmark(201)).toThrow("INVALID_RUNS");
  const saved = read("downstream-results");
  expect(downstreamBenchmark()).toEqual(saved);
}, 600000);
