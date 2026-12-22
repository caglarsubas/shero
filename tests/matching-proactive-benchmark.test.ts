import assert from "node:assert/strict";
import { expect, test } from "vitest";
import previous from "../resources/docs/matching-research/protected-results.json";
import saved from "../resources/docs/matching-research/proactive-results.json";
import { proactiveBenchmark } from "../scripts/matching-research/benchmark-proactive";
import raw from "../scripts/matching-research/decision-pilot/raw.json";
import sem from "../scripts/matching-research/decision-pilot/semif.json";

test("the two model runs see identical synthetic states, including both wordings and option orders", () => {
  expect(raw.bins).toEqual(sem.bins);
  for (const [index, prompt] of sem.prompts.entries()) {
    const { question, state, id } = prompt;
    expect(raw.prompts[index]).toMatchObject({ question, state, id });
    for (const [order, series] of [prompt, prompt.reversed].entries()) {
      expect(series.scores).toHaveLength(6);
      for (const [i, [a, b]] of series.logitsAB.entries()) {
        const yes = 1 / (1 + Math.exp(order ? b - a : a - b));
        expect(series.scores[i]).toBeCloseTo(yes, 5);
      }
    }
  }
});

test("the full opportunity replay uses common initial misses and accounts for every staffed slot", () => {
  expect(() => proactiveBenchmark(1)).toThrow("INVALID_RUNS");
  const data = proactiveBenchmark();
  expect(data).toEqual(saved);
  const old = previous.correlated.results.map((r) => r.policy);
  const prior = new Set(old);
  expect(prior.size).toBe(52);
  for (const sample of [data.scarce, data.stress, data.usual]) {
    const find = (name: string) => {
      const row = sample.results.find((r) => r.policy === name);
      assert(row);
      return row;
    };
    expect(sample.firstPoolIndex).toBeGreaterThanOrEqual(
      data.training.firstPool + data.training.runs,
    );
    expect(sample.results.length).toBe(sample.commonStart ? 72 : 66);
    expect(sample.decisions).toBe(8 * sample.runs * sample.results.length);
    expect(new Set(sample.results.map((r) => r.policy)).size).toBe(
      sample.results.length,
    );
    for (const name of old) find(name);
    const baseline = find("protected");
    if (sample.commonStart) expect(baseline.cohort?.members).toBeGreaterThan(0);
    const counts = sample.predictions.counts;
    const total = (key: "offered" | "cancelled") =>
      counts.reduce((a, b) => a + b[key], 0);
    expect(total("offered")).toBe(find("preserveWait").counts.attempts);
    expect(total("cancelled")).toBe(find("preserveWait").counts.cancelled);
    for (const {
      policy,
      means,
      counts,
      cohort,
      minusProtected: d,
    } of sample.results) {
      expect(counts.budget).toBe(
        (8 * sample.capacity + (policy === "additionalSlots" ? 2 : 0)) *
          sample.runs,
      );
      expect(counts.attempts).toBeLessThanOrEqual(counts.budget);
      expect(counts.servedOffReference).toBeLessThanOrEqual(
        counts.servedOutsiders,
      );
      expect(counts.servedOutsiders).toBeLessThanOrEqual(
        counts.repeatedOutsiders,
      );
      expect(means.oneWindow + means.flexible).toBeCloseTo(means.access, 4);
      expect(d.access.higher + d.access.lower + d.access.tied).toBe(
        sample.runs,
      );
      if (sample.commonStart) {
        assert(cohort && baseline.cohort);
        expect(cohort.members).toBe(baseline.cohort.members);
        expect(cohort.oneWindow).toBe(baseline.cohort.oneWindow);
        expect(cohort.uncancelled28 - baseline.cohort.uncancelled28).toBe(
          d.gained - d.lost,
        );
        expect(cohort.uncancelled28).toBeLessThanOrEqual(cohort.offered28);
        expect(cohort.reachedByEnd + cohort.withdrew).toBeLessThanOrEqual(
          cohort.members,
        );
      } else expect(cohort).toBeUndefined();
      if (prior.has(policy)) continue;
      expect(
        counts.lostCapacity +
          counts.removed +
          counts.worseOdds +
          counts.groupLossBatches,
      ).toBe(0);
      if (policy !== "targetedJointOnly")
        expect(counts.vulnerableToTwo).toBe(0);
      if (!policy.startsWith("targeted"))
        expect(counts.overdueOmissions).toBe(0);
    }
  }
  const floating = data.scarce.results.find(
    (r) => r.policy === "floatingSlots",
  );
  assert(floating);
  expect(floating.counts.earlyAdded).toBeGreaterThan(0);
  expect(floating.counts.lateOmitted).toBeGreaterThan(0);
}, 240000);
