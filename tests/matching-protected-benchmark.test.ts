import assert from "node:assert/strict";
import { expect, test } from "vitest";
import prior from "../resources/docs/matching-research/uncertainty-results.json";
import saved from "../resources/docs/matching-research/protected-results.json";
import { protectedBenchmark } from "../scripts/matching-research/benchmark-protected";

test("calibrated policies replay the held-out offers with two exits and explicit access floors", () => {
  expect(() => protectedBenchmark(1)).toThrow("INVALID_RUNS");
  const result = protectedBenchmark();
  expect(result).toEqual(saved);
  const { training, pilot, arms, correlated } = result;
  expect([training.firstPool, training.runs]).toEqual([4000, 4000]);
  expect(pilot.training.firstPool + pilot.training.runs).toBeLessThanOrEqual(
    pilot.firstPoolIndex,
  );
  expect(pilot.firstPoolIndex + pilot.runs).toBeLessThanOrEqual(
    training.firstPool,
  );
  expect(pilot.calibration.offers).toBe(7790);
  expect(pilot.calibration.calibrated.brier).toBe(0.196663);
  expect(correlated.splits?.map((s) => s.firstPoolIndex)).toEqual([8000, 8200]);
  const names = [...prior.correlated.results, ...arms]
    .map((r) => r.policy)
    .sort();
  expect(new Set(names).size).toBe(52);
  for (const sample of [
    correlated,
    result.independent,
    result.stress,
    result.constrained,
    result.unaligned,
  ]) {
    expect(sample.firstPoolIndex).toBeGreaterThanOrEqual(
      training.firstPool + training.runs,
    );
    expect(sample.results.map((r) => r.policy).sort()).toEqual(names);
    expect(sample.protectedMinus).toHaveLength(names.length - 1);
    const [fixed, small, chosen] = sample.calibration;
    expect([fixed.policy, small.policy, chosen.policy]).toEqual([
      "preserveWait",
      "preserveWait",
      "protected",
    ]);
    expect(fixed.trainingPools).toBe(4000);
    expect(small.trainingPools).toBe(400);
    expect(fixed.offers).toBe(small.offers);
    expect(fixed.prior).toEqual(small.prior);
    expect(fixed.strata.map((r) => [r.count, r.cancelled])).toEqual(
      small.strata.map((r) => [r.count, r.cancelled]),
    );
    for (const score of sample.calibration) {
      const row = sample.results.find((r) => r.policy === score.policy);
      assert(row);
      expect(score.offers).toBeCloseTo(row.attempts * sample.runs, 5);
      expect(score.cancelled).toBeCloseTo(row.cancelledPairs * sample.runs, 5);
      expect(score.brierMinusPrior?.delta).toBeCloseTo(
        (score.calibrated.brier ?? 0) - (score.prior.brier ?? 0),
        5,
      );
      expect(
        score.endpoints.constrained.count + score.endpoints.flexible.count,
      ).toBe(2 * score.offers);
    }
    for (const row of sample.results) {
      expect(row.constrained28 + row.flexible28).toBeCloseTo(
        row.uncancelled28,
        4,
      );
      expect(row.constrained28).toBeLessThanOrEqual(row.constrainedOffered28);
      expect(row.constrainedOffered28).toBeLessThanOrEqual(20);
      expect(row.constrainedDays).toBeLessThanOrEqual(28);
      const arm = arms.find((a) => a.policy === row.policy);
      if (!arm) continue;
      expect(row.batchTotals.vulnerableToTwoExits).toBe(0);
      expect(
        row.lostCapacity +
          row.jointlyMissedAtDisplacement +
          row.pendingCoverageLost,
      ).toBe(0);
      expect(row.accessTotals.referencePlaces).toBeGreaterThan(0);
      if (arm.access !== "none") expect(row.accessTotals.removed).toBe(0);
      // The common audit uses the full fit. The two alternative models
      // are also audited on their own forecasts inside the replay.
      if (arm.policy === "protectedSmall" || arm.policy === "protectedPrior")
        continue;
      if (arm.access === "individual")
        expect(row.accessTotals.worseOdds).toBe(0);
      if (arm.access === "individual" || arm.access === "group")
        expect(row.accessTotals.groupLossBatches).toBe(0);
    }
    for (const d of sample.protectedMinus) {
      expect(d.constrainedGained - d.constrainedLost).toBeCloseTo(
        d.constrained28.delta,
        4,
      );
      expect(
        d.constrained28.higher + d.constrained28.tied + d.constrained28.lower,
      ).toBe(sample.runs);
    }
  }
  const find = (policy: string) => {
    const row = correlated.results.find((r) => r.policy === policy);
    assert(row);
    return row;
  };
  expect(find("protected").batchTotals.displaced).toBeGreaterThan(0);
  expect(find("calibratedOnly").accessTotals.removed).toBeGreaterThan(0);
  expect(find("protectPlaces").accessTotals.worseOdds).toBeGreaterThan(0);
}, 240000);
