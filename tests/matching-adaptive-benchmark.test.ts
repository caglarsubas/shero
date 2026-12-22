import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import old from "../resources/docs/matching-research/multi-results.json";
import { adaptiveBenchmark } from "../scripts/matching-research/benchmark-adaptive";
import { targets } from "../scripts/matching-research/multi-language";
import { sum } from "../scripts/matching-research/simulate";

test("the frozen selection and all protected decisions reproduce the full adaptive benchmark", () => {
  expect(() => adaptiveBenchmark(1)).toThrow("INVALID_RUNS");
  expect(() => adaptiveBenchmark(201)).toThrow("INVALID_RUNS");
  const data = adaptiveBenchmark();
  const url = new URL(
    "../resources/docs/matching-research/adaptive-results.json",
    import.meta.url,
  );
  expect(data).toEqual(JSON.parse(readFileSync(url, "utf8")));
  for (const t of targets) {
    const decision = data.selection[t];
    expect(decision.fallback).toBe(false);
    expect(decision.risks).toHaveLength(5);
    for (const r of decision.risks) {
      assert(r.normal !== null && r.stress !== null);
      expect(r.mean).toBe((r.normal + r.stress) / 2);
    }
    const winner = decision.risks.find((r) => r.name === decision.winner);
    expect(winner?.mean).toBe(
      Math.min(...decision.risks.map((x) => Number(x.mean))),
    );
  }
  for (const sample of [
    data.rolling,
    data.stress,
    data.original,
    data.confirmation,
  ]) {
    const { results, runs, weeks, predictions } = sample;
    expect(results.length).toBe(sample === data.confirmation ? 8 : 95);
    expect(new Set(results.map((r) => r.policy)).size).toBe(results.length);
    expect(sample.allocations).toBe(results.length * runs * weeks);
    const row = (policy: string) => {
      const r = results.find((x) => x.policy === policy);
      assert(r);
      return r;
    };
    if (sample === data.confirmation) {
      for (const name of [
        "firstOpening",
        "openingStack",
        "openingStatistical",
        "selectedGuard",
        "adaptive",
        "adaptiveAccess",
      ])
        row(name);
    } else for (const r of old.scarce.results) row(r.policy);
    for (const {
      policy,
      reference,
      met28,
      later28,
      oneWindow28,
    } of sample.contrasts) {
      const a = row(policy).byGroup,
        b = row(reference).byGroup;
      expect(met28.delta).toBeCloseTo((a.all.met - b.all.met) / runs, 5);
      expect(later28.delta).toBeCloseTo((a.later.met - b.later.met) / runs, 5);
      expect(oneWindow28.delta).toBeCloseTo(
        (a.oneWindow.met - b.oneWindow.met) / runs,
        5,
      );
    }
    const ref = row("preserveWait").counts;
    expect(predictions.constant.acceptance.count).toBe(ref.offered);
    expect(predictions.constant.cancellation.count).toBe(ref.accepted);
    expect(predictions.constant.meeting.positive).toBe(ref.met);
    const selected = predictions.comparisons.find((m) => m.name === "selected");
    assert(selected);
    for (const t of targets) {
      const source = predictions.comparisons.find(
        (m) => m.name === data.selection[t].winner,
      );
      expect(selected.calibrated.outcomes[t]).toEqual(
        source?.calibrated.outcomes[t],
      );
    }
    const base = row("stackFloor").byGroup;
    for (const r of results) {
      const { counts: c, weeklySlots, byGroup: g, access: a, timing: p } = r;
      expect(sum(weeklySlots)).toBe(c.budget);
      expect(c.budget).toBe(
        (3 * weeks + (r.policy === "additionalSlots" ? 2 : 0)) * runs,
      );
      expect(weeklySlots.slice(8)).toEqual(Array(weeks - 8).fill(runs * 3));
      expect(c.offered).toBe(c.accepted + c.declined);
      expect(c.accepted).toBe(c.cancelled + c.noShow + c.met);
      expect(g.all.entrants).toBe(40 * runs);
      expect(g.oneWindow.entrants).toBe(20 * runs);
      expect(g.later.entrants).toBe((weeks === 11 ? 28 : 16) * runs);
      expect(g.finalIntake.entrants).toBe((weeks === 11 ? 12 : 0) * runs);
      expect(g.all.met).toBe(g.initial.met + g.later.met);
      expect(g.laterOneWindow.met).toBeLessThanOrEqual(
        Math.min(g.later.met, g.oneWindow.met),
      );
      expect(g.all.offered).toBe(c.offered28);
      for (const name of Object.keys(g) as (keyof typeof g)[]) {
        const x = g[name];
        expect(x.met).toBeLessThanOrEqual(x.offered);
        expect(x.offered).toBeLessThanOrEqual(x.entrants);
        expect(x.met - base[name].met).toBe(x.gained - x.lost);
        const d = x.minusStackFloor;
        if (!x.entrants) expect(d).toBeNull();
        else {
          assert(d);
          expect(d.lower + d.higher + d.tied).toBe(runs);
        }
      }
      if (
        ![
          "firstOpening",
          "openingStack",
          "openingStatistical",
          "adaptive",
          "adaptiveAccess",
          "adaptiveStack",
          "adaptiveStatistical",
          "selectedGuard",
        ].includes(r.policy)
      )
        continue;
      expect(
        a.omittedOneWindow +
          a.omittedLater +
          a.omittedBoth +
          a.higherHistoricalRisk,
      ).toBe(0);
      expect(a.higherCancellation).toBe(0);
      expect(a.lowerMeeting).toBe(0);
      expect(
        c.lateOmitted +
          c.vulnerableToTwo +
          c.overdueOmissions +
          c.removed +
          c.priorLost +
          c.lostCapacity,
      ).toBe(0);
      expect(p.saved).toBe(p.released + p.deadline);
      expect(p.used).toBeLessThanOrEqual(p.saved);
      expect(p.saved).toBeLessThanOrEqual(2 * runs);
    }
  }
  const adaptive = data.rolling.results.find((r) => r.policy === "adaptive");
  assert(adaptive);
  expect(adaptive.timing.used).toBeGreaterThan(0);
  expect(adaptive.timing.reserved).toBeGreaterThan(0);
  expect(
    data.rolling.results.find((r) => r.policy === "stackEarly")?.access
      .omittedLater,
  ).toBeGreaterThan(0);
}, 300000);
