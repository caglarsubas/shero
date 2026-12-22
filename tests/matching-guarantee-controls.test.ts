import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { prepare } from "../scripts/matching-research/benchmark-adaptive";
import type { budgetBenchmark } from "../scripts/matching-research/benchmark-budget";
import {
  budgetReplays,
  type guaranteeControls,
} from "../scripts/matching-research/benchmark-guarantee-controls";
import {
  budgetRules,
  followUpRules,
} from "../scripts/matching-research/review-budget";
import { round, sum } from "../scripts/matching-research/simulate";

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
type Saved = ReturnType<typeof guaranteeControls>;
const panels = ["standard", "open"] as const;
const rules = [...budgetRules, ...followUpRules];

test("budget controls reproduce the prior standard and fully staffed budget comparison", () => {
  const prior: Saved = read("budget-controls");
  const comparison: ReturnType<typeof budgetBenchmark> =
    read("budget-comparison");
  const study = prepare();
  for (const key of panels) {
    const reference = comparison.panels.find((p) => p.panel === key);
    assert(reference);
    const baseline = prior[key];
    expect(baseline.first).toBe(reference.first);
    expect(baseline.pools).toBe(reference.pools);
    const rows = budgetReplays(baseline, study);
    expect(rows.map((r) => r.policy)).toEqual(rules);
    for (const rule of budgetRules) {
      const ref = reference.results.find((r) => r.policy === rule);
      assert(ref);
      const { counts, byGroup: g } = ref;
      expect(rows.find((r) => r.policy === rule)).toMatchObject({
        scheduled: counts.scheduled,
        usedExtra: counts.usedExtra,
        meetings: counts.meetings,
        fitPerMeeting: ref.fitPerMeeting,
        laterPlacesLost: counts.laterPlacesLost,
        oneWindowPlacesLost: counts.oneWindowPlacesLost,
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
      });
    }
  }
}, 180000);

test("fresh controls retain the complete earlier policy list and reconcile access, staffing and gains", () => {
  const prior: Saved = read("budget-controls");
  const controls: Saved = read("guarantee-controls");
  expect(controls).toMatchObject({
    seed: prior.seed,
    members: prior.members,
    synthetic: true,
  });
  for (const key of panels) {
    const { roster, results, pools, first, allocations } = controls[key];
    expect(first).toBe(60000);
    expect(pools).toBe(key === "standard" ? 400 : 200);
    expect(results.map((r) => r.policy)).toEqual([
      ...prior[key].results.map((r) => r.policy),
      ...rules,
    ]);
    expect(new Set(results.map((r) => r.policy)).size).toBe(results.length);
    expect(roster.staffed).toBe(sum(roster.weeklyBase));
    expect(allocations).toBe(results.length * pools * roster.weeklyBase.length);
    const fixed = results.find((r) => r.policy === "selectedGuard");
    const lossOnly = results.find((r) => r.policy === "lossOnly");
    assert(fixed && lossOnly);
    expect(fixed.scheduled).toBe(roster.staffed);
    for (const r of results) {
      expect(r.met28 - fixed.met28).toBe(r.gainedMeeting - r.lostMeeting);
      expect(r.minusFixed.delta).toBe(round((r.met28 - fixed.met28) / pools));
      const { higher, tied, lower } = r.minusFixed;
      expect(higher + tied + lower).toBe(pools);
      expect(r.laterLostMeeting).toBeLessThanOrEqual(r.lostMeeting);
      expect(r.laterLostOffer).toBeLessThanOrEqual(r.lostOffer);
      expect(r.bothMet28).toBeLessThanOrEqual(
        Math.min(r.laterMet28, r.oneWindowMet28),
      );
    }
    for (const r of results.slice(-rules.length)) {
      expect(r.laterPlacesLost + r.oneWindowPlacesLost).toBe(0);
      expect(r.scheduled).toBeLessThanOrEqual(roster.staffed);
      expect(r.usedExtra).toBeLessThanOrEqual(
        (r.policy === "adaptiveOnce" ? 1 : 2) * pools,
      );
      if (r.policy === "anchoredBudget" || r.policy === "reservedBudget") {
        expect(r.usedExtra).toBeGreaterThanOrEqual(lossOnly.usedExtra);
        expect(r.usedExtra).toBeLessThanOrEqual(2 * lossOnly.usedExtra);
      }
    }
  }
});
