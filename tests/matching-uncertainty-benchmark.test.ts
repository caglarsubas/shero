import { expect, test } from "vitest";
import prior from "../resources/docs/matching-research/dynamic-results.json";
import saved from "../resources/docs/matching-research/uncertainty-results.json";
import { uncertaintyBenchmark } from "../scripts/matching-research/benchmark-uncertainty";

test("all prior rules and uncertainty arms replay with equal clocks, valid losses and distinct replications", () => {
  expect(() => uncertaintyBenchmark(1)).toThrow("NEED_MULTIPLE_POOLS");
  const data = uncertaintyBenchmark();
  expect(data).toEqual(saved);
  expect(data.replication.firstPoolIndex).toBe(data.runs);
  expect(data.constrained.inputs).toEqual(data.correlated.inputs);
  expect(data.constrained.capacity).toBe(3);
  expect(data.correlated.inputs.weeksAtLeastFiveExits).toBeGreaterThan(
    data.independent.inputs.weeksAtLeastFiveExits,
  );
  const policies = [...prior.replication.results, ...data.arms]
    .map((r) => r.policy)
    .sort();
  expect(new Set(policies).size).toBe(45);
  for (const sample of [
    data.independent,
    data.correlated,
    data.stress,
    data.replication,
    data.constrained,
  ]) {
    expect(sample.results.map((r) => r.policy).sort()).toEqual(policies);
    expect(sample.uncertaintyMinus).toHaveLength(policies.length - 1);
    expect(sample.inputs.renewedAfterGap).toBeGreaterThan(0);
    expect(sample.inputs.weeksAtLeastTwoExits).toBeGreaterThan(0);
    for (const row of sample.results) {
      expect(row.flexible28 + row.constrained28).toBeCloseTo(
        row.uncancelled28,
        4,
      );
      expect(Math.max(row.flexible28, row.constrained28)).toBeLessThanOrEqual(
        20,
      );
      const totals = row.batchTotals;
      const next = row.nextWeekTotals;
      expect(totals.vulnerableToOneExit).toBeLessThanOrEqual(
        totals.vulnerableToTwoExits,
      );
      expect(totals.vulnerableToTwoExits).toBeLessThanOrEqual(
        totals.vulnerableToThreeExits,
      );
      expect(totals.vulnerableToThreeExits).toBeLessThanOrEqual(
        totals.displaced,
      );
      expect(next.observed).toBeLessThanOrEqual(totals.displaced);
      expect(
        next.jointlyFeasible +
          next.withdrew +
          next.missedRenewal +
          next.noJointOption,
      ).toBe(next.observed);
      const arm = data.arms.find((a) => a.policy === row.policy);
      if (!arm) continue;
      expect(
        row.lostCapacity +
          row.jointlyMissedAtDisplacement +
          row.pendingCoverageLost,
      ).toBe(0);
      if (arm.withdrawalLimit >= 1) expect(totals.vulnerableToOneExit).toBe(0);
      if (arm.withdrawalLimit >= 2) expect(totals.vulnerableToTwoExits).toBe(0);
      if (arm.withdrawalLimit === 3)
        expect(totals.vulnerableToThreeExits).toBe(0);
      if (row.policy === "uncertainty")
        expect(totals.displaced).toBeGreaterThan(0);
    }
  }
}, 180000);
