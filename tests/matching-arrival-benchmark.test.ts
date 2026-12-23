import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import {
  arms,
  simulate,
  panels,
  configuration,
  run,
  type Panel,
} from "../scripts/matching-research/arrival-panels";
import {
  primary,
  identical,
  trio,
} from "../scripts/matching-research/arrival-work";
import { studies } from "../scripts/matching-research/arrival-sample";
import { summarize } from "../scripts/matching-research/benchmark-arrival";
import {
  exactWork,
  success,
} from "../scripts/matching-research/benchmark-proposal";
import {
  panels as legacy,
  evaluate,
} from "../scripts/matching-research/proposal-panels";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { minutes } from "../scripts/matching-research/continuous-workload";
import { sum } from "../scripts/matching-research/simulate";

function read(name: Panel): ReturnType<typeof summarize> {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/arrival-${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
const samples = Object.keys(panels) as Panel[];
test("calibration, audit and decision panels have no overlapping teams", () => {
  const ranges = [
    ...Object.values(legacy),
    ...Object.values(studies),
    ...Object.values(panels),
  ].sort((a, b) => a.first - b.first);
  for (const [i, r] of ranges.entries()) {
    expect(r.first % 4).toBe(0);
    expect(r.pools % 4).toBe(0);
    if (i)
      expect(r.first).toBeGreaterThanOrEqual(
        ranges[i - 1].first + ranges[i - 1].pools,
      );
  }
  expect(() => simulate("annual", panels.annual.first + 1, 4)).toThrow();
  expect(() =>
    simulate("annual", panels.annual.first, panels.annual.pools + 4),
  ).toThrow();
});
test("both original comparators preserve Experiment 19 and 20 outcomes with and without pacing", () => {
  const system = configuration();
  for (const panel of ["standard", "annualPressure"] as const) {
    const d = panels[panel],
      team = streamTeam(d.first, d, system.setup);
    for (const k of [
      "deadlineReserve",
      "recalibrated",
      "accessScreen",
    ] as const)
      for (const pace of [true, false]) {
        const result = run(team, d, k, pace, system),
          old = evaluate(team, d, k, pace, system);
        expect(result.changes).toEqual(old.changes);
        expect(
          Object.entries(old.counts).filter(([key]) => key in result.counts)
            .length,
        ).toBeGreaterThan(50);
        for (const [key, value] of Object.entries(old.counts)) {
          if (Object.hasOwn(result.counts, key))
            expect(result.counts[key as keyof typeof result.counts]).toBe(
              value,
            );
        }
      }
  }
}, 120000);
test("a fresh 128-pool replay reproduces the three-way subset and the primary exact workload block", () => {
  const p = read("standard");
  const rows = simulate(p.panel, p.first, p.teamSize * p.teamsPerBlock);
  const all = identical(rows);
  assert(all.feasible && p.sameThree.feasible);
  expect(all.blocks[0]).toEqual(p.sameThree.blocks[0]);
  const blocks = rows.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || trio.some((k) => k === r.arm),
    ),
  }));
  const rechecked = exactWork(blocks, "outreach", {
    primary,
    controls: trio.slice(0, 2),
    same: [],
  });
  expect(rechecked.blocks[0]).toEqual(p.outreach.blocks[0]);
  expect(() => summarize(p.panel, rows)).toThrow();
}, 300000);
test("every holdout charges actual minutes, keeps the ordinary service population and reconciles held minutes", () => {
  for (const panel of samples) {
    const p = read(panel);
    expect(p).toMatchObject({
      ...panels[panel],
      primary,
      synthetic: true,
      followUp: 8,
      teamSize: 4,
      teamsPerBlock: 32,
      orders: 32,
    });
    expect(p.prospective.perTeam).toBe(12 + 2 * p.activeWeeks);
    expect(p.prospective.allowance * p.teamSize).toBe(
      p.prospective.perTeam * p.pools,
    );
    const baseline = p.full.results[0].counts;
    expect(baseline).toMatchObject({
      minutes: 0,
      approved: 0,
      repeated: 0,
      held: 0,
      recovered: 0,
    });
    for (const v of [p.full, p.prospective]) {
      expect(v.results.map((r) => r.arm)).toEqual(arms);
      for (const r of v.results) {
        if (v === p.prospective)
          expect(r.counts.minutes).toBeLessThanOrEqual(p.prospective.allowance);
        expect(r.teamsWithApproval).toBeLessThanOrEqual(r.teamsWithWork);
      }
    }
    for (const k of ["outreach", "combined", "variants", "unpaced"] as const) {
      const view = p[k],
        basis = k === "combined" ? "combined" : "outreach";
      expect(view.results.map((r) => r.arm)).toEqual(
        k === "variants" ? arms.slice(1) : trio,
      );
      expect(sum(view.blocks.map((b) => b.target + b.ordinary))).toBe(
        view.minutes,
      );
      expect(sum(view.blocks.map((b) => b.ordinary))).toBe(
        minutes(baseline, basis),
      );
      expect(
        view.blocks.every((b) => b.target > 0 && b.target <= b.upper),
      ).toBe(true);
      for (const { arm, counts: c } of view.results) {
        expect(minutes(c, basis)).toBe(view.minutes);
        expect(c.people).toBe(baseline.people);
        expect(c.later).toBe(baseline.later);
        expect(c.limited).toBe(baseline.limited);
        expect(c.outstanding).toBe(baseline.outstanding);
        expect(c.heldUsed + c.heldIdle).toBe(c.held);
        expect(c.heldUsed).toBeLessThanOrEqual(c.minutes);
        expect(c.heldIdle).toBeLessThanOrEqual(c.unused);
        expect(c.unused + c.minutes).toBe(c.available);
        expect(c.lateRecovered + c.earlyRecovered).toBeLessThanOrEqual(
          c.recovered,
        );
        expect(c.lateCases + c.earlyCases).toBeLessThanOrEqual(c.overdueSent);
        expect(c.protectedApproved).toBeLessThanOrEqual(c.timelyApproved);
        if (arm === "fixed")
          expect(c.lateCases + c.earlyCases + c.reclaimed).toBe(0);
        if (arm === "final") expect(c.earlyCases).toBe(0);
      }
    }
    const x = p.sameThree;
    if (!x.feasible) {
      expect(x.minutes + x.treated).toBe(0);
      continue;
    }
    expect(x.results.map((r) => r.arm)).toEqual(trio);
    expect(x.treated).toBe(sum(x.blocks.map((b) => b.treated)));
    expect(x.minutes).toBe(sum(x.blocks.map((b) => b.minutes)));
    for (const r of x.results) {
      expect(r.counts.minutes).toBe(x.minutes);
      expect(r.teamsWithWork).toBe(x.treated);
    }
  }
});
test("individual switches and 32 assignment orders reconcile with all five objectives", () => {
  for (const name of samples) {
    const p = read(name);
    for (const b of [
      p.outreach,
      p.variants,
      p.combined,
      p.unpaced,
      p.full,
      p.prospective,
      ...(p.sameThree.feasible ? [p.sameThree] : []),
    ]) {
      const a = b.results.find((r) => r.arm === primary)?.counts;
      assert(a);
      for (const c of b.comparisons) {
        const ref = b.results.find((r) => r.arm === c.reference)?.counts;
        assert(ref);
        for (const [label, key] of [
          ["laterOffers", "laterOffered"],
          ["laterMeetings", "laterMet"],
          ["repeated", "repeated"],
          ["recovered", "recovered"],
        ] as const)
          expect(c.switches[label].more - c.switches[label].less).toBe(
            a[key] - ref[key],
          );
        const ok = success(a, ref);
        if ("metrics" in c) {
          expect(c.successes).toBeGreaterThanOrEqual(Number(ok));
          expect(c.successes).toBeLessThanOrEqual(32 - Number(!ok));
          if ("jointPasses" in b && b.jointPasses !== undefined)
            expect(b.jointPasses).toBeLessThanOrEqual(c.successes);
          for (const k of [
            "repeated",
            "laterMet",
            "laterOffered",
            "pairs",
            "recovered",
            "limitedMet",
          ] as const) {
            const v = c.metrics[k];
            expect(v.total).toBe(a[k] - ref[k]);
            expect(v.min).toBeLessThanOrEqual(v.total);
            expect(v.max).toBeGreaterThanOrEqual(v.total);
            expect(Number.isFinite(v.se)).toBe(true);
          }
        } else expect(c.success).toBe(ok);
      }
    }
  }
});
