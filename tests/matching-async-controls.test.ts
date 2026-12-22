import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { asyncControls } from "../scripts/matching-research/benchmark-async-controls";
import { renewalPanels } from "../scripts/matching-research/benchmark-renewal";
import {
  budgetRules,
  followUpRules,
} from "../scripts/matching-research/review-budget";
import { reviewRoster } from "../scripts/matching-research/review-roster";
import { n, round, seed, sum } from "../scripts/matching-research/simulate";

function read(name: string): ReturnType<typeof asyncControls> {
  const url = new URL(
    `../resources/docs/matching-research/${name}-controls.json`,
    import.meta.url,
  );
  return JSON.parse(readFileSync(url, "utf8"));
}
const previous = read("renewal");
const current = read("async");

test("asynchronous controls reuse the standard pools for open staffing and avoid every renewal panel", () => {
  expect(current).toMatchObject({
    synthetic: true,
    seed,
    members: n,
    standard: { first: 100000, pools: 400 },
    open: { first: 100000, pools: 200 },
  });
  for (const { first, pools } of Object.values(renewalPanels))
    expect(first + pools).toBeLessThanOrEqual(current.standard.first);
});

for (const key of ["standard", "open"] as const) {
  const { first, pools, roster, results } = current[key];
  test(`the ${key} comparison keeps the earlier policies and regenerates the staffing roster`, () => {
    const policies = results.map((r) => r.policy);
    expect(policies).toEqual(previous[key].results.map((r) => r.policy));
    expect(new Set(policies).size).toBe(key === "standard" ? 108 : 118);
    expect(current[key]).toMatchObject({
      conditions: key,
      regime: "correlated",
      allocations: policies.length * pools * 11,
    });
    const schedules = Array.from({ length: pools }, (_, i) =>
      reviewRoster(first + i, 11, key),
    );
    const intake = schedules.flatMap((s) => s.slice(0, 8));
    const weeklyBase = Array.from({ length: 11 }, (_, t) =>
      sum(schedules.map((s) => s[t].base)),
    );
    expect(roster).toEqual({
      weeklyBase,
      staffed: sum(weeklyBase),
      planned: 33 * pools,
      movable: intake.filter((w) => w.movable).length,
      standby: intake.filter((w) => w.standby).length,
      available: intake.filter((w) => w.available).length,
    });
  });

  test(`the ${key} controls reconcile paired outcomes, access and staffing`, () => {
    const fixed = results.find((r) => r.policy === "selectedGuard");
    assert(fixed);
    expect(fixed).toMatchObject({
      scheduled: roster.staffed,
      usedExtra: 0,
      gainedMeeting: 0,
      lostMeeting: 0,
      lostOffer: 0,
      minusFixed: { higher: 0, tied: pools, lower: 0, se: 0 },
    });
    const protectedRules = new Set<string>([...budgetRules, ...followUpRules]);
    for (const r of results) {
      if (r.policy === "additionalSlots") {
        expect(key).toBe("open");
        expect(r.scheduled).toBe(roster.staffed + 2 * pools);
      } else {
        expect(r.scheduled).toBeLessThanOrEqual(roster.staffed);
      }
      expect(r.usedExtra).toBeLessThanOrEqual(
        (r.policy === "adaptiveOnce" ? 1 : 2) * pools,
      );
      if (protectedRules.has(r.policy))
        expect(r.laterPlacesLost + r.oneWindowPlacesLost).toBe(0);
      const { delta, higher, lower, tied } = r.minusFixed;
      expect(r.met28 - fixed.met28).toBe(r.gainedMeeting - r.lostMeeting);
      expect(delta).toBe(round((r.met28 - fixed.met28) / pools));
      expect(higher + lower + tied).toBe(pools);
      expect(r.met28).toBeLessThanOrEqual(
        Math.min(r.offered28, 2 * r.meetings),
      );
      expect(r.laterLostMeeting).toBeLessThanOrEqual(r.lostMeeting);
      expect(r.laterLostOffer).toBeLessThanOrEqual(r.lostOffer);
      expect(
        r.laterMet28 - fixed.laterMet28 + r.laterLostMeeting,
      ).toBeGreaterThanOrEqual(0);
      expect(r.bothMet28).toBeLessThanOrEqual(
        Math.min(r.oneWindowMet28, r.laterMet28),
      );
      expect(r.finalIntakeMet28).toBeLessThanOrEqual(r.laterMet28);
    }
  });
}
