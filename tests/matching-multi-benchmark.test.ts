import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import previous from "../resources/docs/matching-research/proactive-results.json";
import { multiBenchmark } from "../scripts/matching-research/benchmark-multi";
import { targets } from "../scripts/matching-research/multi-language";

test("all four outcomes are compared on common offers and every allocation is replayed", () => {
  expect(() => multiBenchmark(1)).toThrow("INVALID_RUNS");
  expect(() => multiBenchmark(201)).toThrow("INVALID_RUNS");
  const d = multiBenchmark();
  const file = new URL(
    "../resources/docs/matching-research/multi-results.json",
    import.meta.url,
  );
  expect(d).toEqual(JSON.parse(readFileSync(file, "utf8")));
  for (const counts of [d.training, d.calibration]) {
    expect(counts.cancellation.count).toBe(counts.acceptance.positive);
    expect(counts.acceptance.count).toBe(counts.meeting.count);
    expect(
      counts.meeting.positive + counts.cancellation.positive,
    ).toBeLessThanOrEqual(counts.acceptance.positive);
  }
  for (const sample of [d.scarce, d.stress, d.usual, d.unrelatedNotes]) {
    const { predictions, results, runs, capacity, placebo } = sample;
    const find = (name: string) => {
      const row = results.find((r) => r.policy === name);
      assert(row);
      return row;
    };
    if (!placebo) {
      const old = capacity === 3 ? previous.scarce : previous.usual;
      for (const arm of old.results) find(arm.policy);
    }
    expect(results.length).toBe(placebo ? 19 : capacity === 3 ? 86 : 78);
    expect(new Set(results.map((x) => x.policy)).size).toBe(results.length);
    expect(sample.decisions).toBe(runs * results.length * 8);
    const ref = find("preserveWait").counts;
    expect(predictions.constant.acceptance.count).toBe(ref.offered);
    expect(predictions.constant.acceptance.positive).toBe(ref.accepted);
    expect(predictions.constant.cancellation.count).toBe(ref.accepted);
    expect(predictions.constant.cancellation.positive).toBe(ref.cancelled);
    expect(predictions.constant.meeting.positive).toBe(ref.met);
    expect(predictions.comparisons).toHaveLength(5);
    for (const { raw, calibrated } of predictions.comparisons)
      for (const scale of [raw, calibrated]) {
        for (const t of targets) {
          expect(scale.outcomes[t].count).toBe(predictions.constant[t].count);
          expect(scale.outcomes[t].positive).toBe(
            predictions.constant[t].positive,
          );
          expect(scale.brierMinusStatistical[t].se).toBeGreaterThanOrEqual(0);
        }
        expect(scale.aboveAcceptance).toBeLessThanOrEqual(
          scale.aboveUncancelled,
        );
        expect(scale.boundedMeeting.predicted).toBeLessThanOrEqual(
          scale.outcomes.meeting.predicted,
        );
      }
    for (const r of results) {
      const c = r.counts;
      expect(c.budget).toBe(
        runs * (capacity * 8 + (r.policy === "additionalSlots" ? 2 : 0)),
      );
      expect(c.offered).toBeLessThanOrEqual(c.budget);
      expect(c.offered).toBe(c.accepted + c.declined);
      expect(c.accepted).toBe(c.cancelled + c.noShow + c.met);
      expect(c.met28).toBe(c.oneWindow28 + c.flexible28);
      expect(c.met28).toBeLessThanOrEqual(c.met * 2);
      expect(c.met28).toBeLessThanOrEqual(c.offered28);
      const p = r.minusProactive.met28;
      expect(p.higher + p.tied + p.lower).toBe(runs);
      if (!("model" in r)) continue;
      expect(
        c.vulnerableToTwo +
          c.overdueOmissions +
          c.removed +
          c.worseOdds +
          c.lostCapacity +
          c.priorLost,
      ).toBe(0);
      if (r.policy === "stackFloor") {
        assert(r.oneWindowAudit);
        expect(
          r.oneWindowAudit.lowerMeeting + r.oneWindowAudit.higherCancellation,
        ).toBe(0);
      }
    }
  }
  expect(d.unrelatedNotes.predictions.constant).toEqual(
    d.scarce.predictions.constant,
  );
  for (const name of ["statisticalMulti", "proactive", "preserveWait"]) {
    const row = (sample: typeof d.scarce) =>
      sample.results.find((r) => r.policy === name);
    expect(row(d.unrelatedNotes)).toEqual(row(d.scarce));
  }
  const early = d.scarce.results.find((r) => r.policy === "stackEarly");
  assert(early);
  expect(early.counts.lateOneWindow).toBeGreaterThan(0);
}, 300000);
