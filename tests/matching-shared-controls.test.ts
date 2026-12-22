import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  asyncBenchmark,
  asyncPanels,
} from "../scripts/matching-research/benchmark-async";
import {
  sharedPrior,
  type sharedControls,
} from "../scripts/matching-research/benchmark-shared-controls";
import { reviewRoster } from "../scripts/matching-research/review-roster";
import { n, round, seed, sum } from "../scripts/matching-research/simulate";

type Controls = ReturnType<typeof sharedControls>;
type Panel = ReturnType<typeof sharedPrior>;
type Name = Parameters<typeof sharedPrior>[0];

function read<T>(name: string): T {
  const url = new URL(
    `../resources/docs/matching-research/${name}.json`,
    import.meta.url,
  );
  return JSON.parse(readFileSync(url, "utf8"));
}
const prior = (name: Name) => read<Panel>(`shared-prior-${name}`);
const controls = read<Controls>("shared-controls");
const previous = read<Controls>("async-controls");
function result(p: Panel, policy: string) {
  const row = p.results.find((r) => r.policy === policy);
  assert(row);
  return row;
}

test("the new pool IDs exclude all earlier decision samples and invalid overrides fail before simulation", () => {
  for (const { first, pools } of Object.values(asyncPanels))
    expect(first + pools).toBeLessThanOrEqual(controls.standard.first);
  for (const first of [-1, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER])
    expect(() => asyncBenchmark("open", 2, first)).toThrow(
      "INVALID_POOL_INDEX",
    );
  expect(() => sharedPrior("slow" as never)).toThrow("INVALID_PANEL");
});

for (const name of ["standard", "open", "tight", "busy", "pressure"] as const) {
  test(`${name} preserves the earlier forecasts and policies on the new reviewer roster`, () => {
    const panel = prior(name);
    const original = read<Panel>(`async-${name}`);
    const first = name === "pressure" ? 131000 : 130000;
    const pools = name === "pressure" ? 1000 : name === "open" ? 200 : 400;
    expect(original).toMatchObject(asyncPanels[name]);
    expect(panel).toMatchObject({
      ...asyncPanels[name],
      first,
      pools,
      panel: name,
      synthetic: true,
      seed,
      members: n,
      lossTraining: original.lossTraining,
      caps: original.caps,
      costs: original.costs,
      rates: original.rates,
      limits: original.limits,
      workload: original.workload,
      contactLimits: original.contactLimits,
    });
    expect(panel.results.map((r) => r.policy)).toEqual(
      original.results.map((r) => r.policy),
    );
    const staffed = sum(
      Array.from({ length: pools }, (_, i) =>
        sum(reviewRoster(first + i, 11, panel.conditions).map((w) => w.base)),
      ),
    );
    expect(panel.staffed).toBe(staffed);
    expect(panel.fixed.activity.scheduled).toBe(staffed);
    expect(panel.fixed.all.entrants).toBe(n * pools);
    const base = result(panel, "firstDispatch");
    for (const r of panel.results) {
      expect(r.activity.scheduled + r.activity.expired).toBe(staffed);
      expect(r.blocked.all.people).toBe(base.blocked.all.people);
      expect(r.byGroup.later.met28 - panel.fixed.later.met28).toBe(
        r.byGroup.later.gainedMeeting - r.byGroup.later.lostMeeting,
      );
      expect(r.byGroup.later.met28 - base.byGroup.later.met28).toBe(
        r.vsFirstDispatch.later.gainedMeeting -
          r.vsFirstDispatch.later.lostMeeting,
      );
    }
  });
}

for (const key of ["standard", "open"] as const) {
  test(`${key} broad controls reproduce all common outcomes in the independent reviewer simulation`, () => {
    const panel = prior(key);
    const { first, pools, roster, results, allocations } = controls[key];
    expect(controls).toMatchObject({ synthetic: true, seed, members: n });
    expect([first, pools, roster.staffed]).toEqual([
      panel.first,
      panel.pools,
      panel.staffed,
    ]);
    const policies = results.map((r) => r.policy);
    expect(policies).toEqual(previous[key].results.map((r) => r.policy));
    expect(new Set(policies).size).toBe(key === "standard" ? 108 : 118);
    expect(allocations).toBe(11 * pools * policies.length);
    const fixed = results.find((r) => r.policy === "selectedGuard");
    assert(fixed);
    for (const r of results) {
      const { higher, lower, tied, delta } = r.minusFixed;
      expect(higher + lower + tied).toBe(pools);
      expect(r.met28 - fixed.met28).toBe(r.gainedMeeting - r.lostMeeting);
      expect(delta).toBe(round((r.met28 - fixed.met28) / pools));
      if (r.policy !== "additionalSlots")
        expect(r.scheduled).toBeLessThanOrEqual(roster.staffed);
    }
    const adaptive = result(panel, "adaptiveBudget");
    for (const { policy, activity, all, later, both } of [
      panel.fixed,
      { ...adaptive, ...adaptive.byGroup },
    ]) {
      expect(results.find((r) => r.policy === policy)).toMatchObject({
        scheduled: activity.scheduled,
        usedExtra: activity.usedExtra,
        meetings: activity.met,
        fitPerMeeting: round(activity.points / activity.met),
        laterPlacesLost: activity.omittedLater,
        oneWindowPlacesLost: activity.omittedOneWindow,
        met28: all.met28,
        offered28: all.offered28,
        gainedMeeting: all.gainedMeeting,
        lostMeeting: all.lostMeeting,
        lostOffer: all.lostOffer,
        laterMet28: later.met28,
        laterLostMeeting: later.lostMeeting,
        laterLostOffer: later.lostOffer,
        bothMet28: both.met28,
      });
    }
    expect(results.find((r) => r.policy === adaptive.policy)).toMatchObject({
      oneWindowMet28: adaptive.byGroup.oneWindow.met28,
      finalIntakeMet28: adaptive.byGroup.finalIntake.met28,
    });
  });
}

test("a smaller outreach budget leaves every policy that ignores it unchanged", () => {
  const standard = prior("standard");
  const busy = prior("busy");
  expect(busy.fixed).toEqual(standard.fixed);
  expect(prior("tight").fixed.activity).toEqual(standard.fixed.activity);
  for (const policy of [
    "adaptiveBudget",
    "individual",
    "firstDispatch",
    "combined",
    "protectCredit",
    "delayOnly",
  ]) {
    // The comparator itself depends on the available minutes.
    const { vsReserved: baseline, ...expected } = result(standard, policy);
    const { vsReserved: changed, ...actual } = result(busy, policy);
    expect(actual).toEqual(expected);
    expect(changed.met28).toEqual(baseline.met28);
  }
});

test("the pool override leaves the next default replay on the original histories", () => {
  const altered = asyncBenchmark("standard", 8, 130000);
  const original = asyncBenchmark("standard", 8);
  expect([altered.first, original.first]).toEqual([130000, 100000]);
  for (const [run, saved] of [
    [altered, prior("standard")],
    [original, read<Panel>("async-standard")],
  ]) {
    expect(run.examples.length).toBeGreaterThan(0);
    expect(run.examples).toEqual(saved.examples.slice(0, run.examples.length));
  }
}, 120000);
