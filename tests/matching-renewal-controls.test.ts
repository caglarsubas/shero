import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { clockPanels } from "../scripts/matching-research/benchmark-clock";
import type { renewalControls } from "../scripts/matching-research/benchmark-renewal-controls";
import {
  budgetRules,
  followUpRules,
} from "../scripts/matching-research/review-budget";
import { reviewRoster } from "../scripts/matching-research/review-roster";
import { n, round, seed, sum } from "../scripts/matching-research/simulate";

function read(name: string): ReturnType<typeof renewalControls> {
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

const previous = read("clock");
const current = read("renewal");

for (const key of ["standard", "open"] as const) {
  const { first, pools, roster, results } = current[key];

  test(`the ${key} controls keep all earlier policies on fresh pools with the correct weekly staffing`, () => {
    expect(current).toMatchObject({ synthetic: true, seed, members: n });
    expect(current[key]).toMatchObject({
      first: 83000,
      pools: key === "standard" ? 400 : 200,
      conditions: key,
      regime: "correlated",
      allocations: results.length * pools * 11,
    });
    expect(first).toBeGreaterThanOrEqual(
      clockPanels.followUp.first + clockPanels.followUp.pools,
    );
    const policies = results.map((r) => r.policy);
    expect(policies).toEqual(previous[key].results.map((r) => r.policy));
    expect(new Set(policies).size).toBe(key === "standard" ? 108 : 118);

    const weeks = Array.from({ length: pools }, (_, i) =>
      reviewRoster(first + i, 11, key),
    );
    const weeklyBase = Array.from({ length: 11 }, (_, t) =>
      sum(weeks.map((w) => w[t].base)),
    );
    const intake = weeks.flatMap((w) => w.slice(0, 8));
    expect(roster).toEqual({
      weeklyBase,
      staffed: sum(weeklyBase),
      planned: 33 * pools,
      movable: intake.filter((w) => w.movable).length,
      standby: intake.filter((w) => w.standby).length,
      available: intake.filter((w) => w.available).length,
    });
  });

  test(`the ${key} renewal controls reconcile outcomes, extra staffing and access safeguards`, () => {
    const fixed = results.find((r) => r.policy === "selectedGuard");
    assert(fixed);
    expect(fixed).toMatchObject({
      scheduled: roster.staffed,
      usedExtra: 0,
      gainedMeeting: 0,
      lostMeeting: 0,
      lostOffer: 0,
    });
    const budgets = new Set<string>([...budgetRules, ...followUpRules]);
    for (const r of results) {
      // Only the explicit overtime control receives extra funding.
      if (r.policy === "additionalSlots") {
        expect(key).toBe("open");
        expect(r.scheduled).toBe(roster.staffed + 2 * pools);
      } else {
        expect(r.scheduled).toBeLessThanOrEqual(roster.staffed);
      }
      expect(r.usedExtra).toBeLessThanOrEqual(
        (r.policy === "adaptiveOnce" ? 1 : 2) * pools,
      );
      if (budgets.has(r.policy))
        expect(r.laterPlacesLost + r.oneWindowPlacesLost).toBe(0);
      expect(r.met28 - fixed.met28).toBe(r.gainedMeeting - r.lostMeeting);
      const { delta, higher, lower, tied } = r.minusFixed;
      expect(delta).toBe(round((r.met28 - fixed.met28) / pools));
      expect(higher + lower + tied).toBe(pools);
      expect(r.met28).toBeLessThanOrEqual(
        Math.min(r.offered28, 2 * r.meetings),
      );
      expect(r.laterLostMeeting).toBeLessThanOrEqual(r.lostMeeting);
      expect(r.laterLostOffer).toBeLessThanOrEqual(r.lostOffer);
      expect(r.bothMet28).toBeLessThanOrEqual(
        Math.min(r.oneWindowMet28, r.laterMet28),
      );
      expect(r.finalIntakeMet28).toBeLessThanOrEqual(r.laterMet28);
    }
  });
}
