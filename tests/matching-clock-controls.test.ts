import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { clockControls } from "../scripts/matching-research/benchmark-clock-controls";
import {
  budgetRules,
  followUpRules,
} from "../scripts/matching-research/review-budget";
import { reviewRoster } from "../scripts/matching-research/review-roster";
import { n, round, seed, sum } from "../scripts/matching-research/simulate";

function read(name: string): ReturnType<typeof clockControls> {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/${name}-controls.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}

for (const key of ["standard", "open"] as const) {
  test(`the ${key} clock controls replay all prior policies on the new paired roster`, () => {
    const controls = read("clock");
    expect(controls).toMatchObject({ synthetic: true, seed, members: n });
    const panel = controls[key];
    const { first, pools, results, roster, allocations } = panel;
    expect(panel).toMatchObject({
      first: 70000,
      pools: key === "standard" ? 400 : 200,
      conditions: key,
      regime: "correlated",
    });
    const policies = results.map((r) => r.policy);
    expect(policies).toEqual(
      read("guarantee")[key].results.map((r) => r.policy),
    );
    expect(new Set(policies).size).toBe(key === "standard" ? 108 : 118);

    const weeks = 11;
    const schedules = Array.from({ length: pools }, (_, i) =>
      reviewRoster(first + i, weeks, key),
    );
    const intake = schedules.flatMap((r) => r.slice(0, 8));
    const weeklyBase = Array.from({ length: weeks }, (_, t) =>
      sum(schedules.map((r) => r[t].base)),
    );
    expect(roster).toEqual({
      planned: pools * weeks * 3,
      staffed: sum(weeklyBase),
      weeklyBase,
      movable: intake.filter((w) => w.movable).length,
      standby: intake.filter((w) => w.standby).length,
      available: intake.filter((w) => w.available).length,
    });
    expect(allocations).toBe(results.length * pools * weeks);
  });

  test(`the ${key} clock controls reconcile paired outcomes and budget safeguards`, () => {
    const { results, pools, roster } = read("clock")[key];
    const fixed = results.find((r) => r.policy === "selectedGuard");
    const lossOnly = results.find((r) => r.policy === "lossOnly");
    assert(fixed && lossOnly);
    expect(fixed).toMatchObject({
      scheduled: roster.staffed,
      usedExtra: 0,
      lostMeeting: 0,
      lostOffer: 0,
    });
    for (const row of results) {
      const difference = row.met28 - fixed.met28;
      expect(difference).toBe(row.gainedMeeting - row.lostMeeting);
      expect(row.minusFixed.delta).toBe(round(difference / pools));
      const { higher, tied, lower } = row.minusFixed;
      expect(higher + tied + lower).toBe(pools);
      expect(row.met28).toBeLessThanOrEqual(row.offered28);
      expect(row.met28).toBeLessThanOrEqual(2 * row.meetings);
      expect(row.laterLostMeeting).toBeLessThanOrEqual(row.lostMeeting);
      expect(row.laterLostOffer).toBeLessThanOrEqual(row.lostOffer);
      expect(row.bothMet28).toBeLessThanOrEqual(
        Math.min(row.oneWindowMet28, row.laterMet28),
      );
      expect(row.finalIntakeMet28).toBeLessThanOrEqual(row.laterMet28);
    }

    for (const rule of [...budgetRules, ...followUpRules]) {
      const row = results.find((r) => r.policy === rule);
      assert(row);
      expect(row.laterPlacesLost + row.oneWindowPlacesLost).toBe(0);
      expect(row.scheduled).toBeLessThanOrEqual(roster.staffed);
      expect(row.usedExtra).toBeLessThanOrEqual(
        (rule === "adaptiveOnce" ? 1 : 2) * pools,
      );
      if (rule === "anchoredBudget" || rule === "reservedBudget") {
        expect(row.usedExtra).toBeGreaterThanOrEqual(lossOnly.usedExtra);
        expect(row.usedExtra).toBeLessThanOrEqual(2 * lossOnly.usedExtra);
      }
    }
  });
}
