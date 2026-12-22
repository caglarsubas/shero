import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { prepare } from "../scripts/matching-research/benchmark-adaptive";
import {
  type budgetControls,
  guardControls,
} from "../scripts/matching-research/benchmark-budget-controls";
import {
  type downstreamBenchmark,
  loadFit,
} from "../scripts/matching-research/benchmark-downstream";
import { guardRules } from "../scripts/matching-research/downstream";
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
type Saved = ReturnType<typeof budgetControls>;
const panels = ["standard", "open"] as const;

test("the broad comparison reproduces all eight downstream rules on the earlier pools", () => {
  const controls: Saved = read("downstream-controls");
  const prior: ReturnType<typeof downstreamBenchmark> =
    read("downstream-results");
  const study = prepare();
  const fit = loadFit();
  for (const key of panels) {
    const guardRows = guardControls(controls[key], study, fit);
    for (const row of guardRows) {
      const ref = prior[key].results.find((r) => r.policy === row.policy);
      assert(ref);
      const { counts, byGroup } = ref;
      expect(row).toMatchObject({
        scheduled: counts.scheduled,
        usedExtra: counts.usedExtra,
        meetings: counts.meetings,
        fitPerMeeting: ref.fitPerMeeting,
        laterPlacesLost: counts.omittedLater,
        oneWindowPlacesLost: counts.omittedOneWindow,
        met28: byGroup.all.met28,
        offered28: byGroup.all.offered28,
        gainedMeeting: byGroup.all.gainedMeeting,
        lostMeeting: byGroup.all.lostMeeting,
        lostOffer: byGroup.all.lostOffer,
        laterMet28: byGroup.later.met28,
        laterLostMeeting: byGroup.later.lostMeeting,
        laterLostOffer: byGroup.later.lostOffer,
        oneWindowMet28: byGroup.oneWindow.met28,
        bothMet28: byGroup.both.met28,
        finalIntakeMet28: byGroup.finalIntake.met28,
      });
    }
  }
}, 120000);

test("fresh controls retain each historical policy and reconcile staffing, gains and losses", () => {
  const saved: Saved = read("budget-controls");
  const prior: Saved = read("downstream-controls");
  for (const key of panels) {
    const { first, results, pools, allocations, roster } = saved[key];
    expect(first).toBe(42000);
    expect(pools).toBe(key === "standard" ? 400 : 200);
    expect(results.map((r) => r.policy)).toEqual([
      ...prior[key].results.map((r) => r.policy),
      ...guardRules,
    ]);
    expect(new Set(results.map((r) => r.policy)).size).toBe(results.length);
    expect(allocations).toBe(pools * results.length * roster.weeklyBase.length);
    expect(roster.staffed).toBe(sum(roster.weeklyBase));
    const fixed = results.find((r) => r.policy === "selectedGuard");
    assert(fixed);
    expect(fixed.scheduled).toBe(roster.staffed);
    for (const row of results) {
      const difference = row.met28 - fixed.met28;
      expect(difference).toBe(row.gainedMeeting - row.lostMeeting);
      expect(row.minusFixed.delta).toBe(round(difference / pools));
      const { higher, tied, lower } = row.minusFixed;
      expect(higher + tied + lower).toBe(pools);
      expect(row.laterLostOffer).toBeLessThanOrEqual(row.lostOffer);
      expect(row.laterLostMeeting).toBeLessThanOrEqual(row.lostMeeting);
      expect(row.bothMet28).toBeLessThanOrEqual(
        Math.min(row.oneWindowMet28, row.laterMet28),
      );
    }
    for (const row of results.slice(-guardRules.length)) {
      expect(row.laterPlacesLost + row.oneWindowPlacesLost).toBe(0);
      expect(row.scheduled).toBeLessThanOrEqual(roster.staffed);
      expect(row.usedExtra).toBeLessThanOrEqual(
        pools * (row.policy === "allowSecond" ? 2 : 1),
      );
    }
  }
});
