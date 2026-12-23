import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import {
  commonFour,
  passes,
  criteria,
  identical,
} from "../scripts/matching-research/standby-work";
import {
  panels,
  type Panel,
  type Result,
  primary,
  references,
  quartet,
  arms,
  run,
  simulate,
} from "../scripts/matching-research/standby-panels";
import { summarize } from "../scripts/matching-research/benchmark-standby";
import {
  panels as prior,
  configuration,
  run as legacy,
} from "../scripts/matching-research/arrival-panels";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { minutes } from "../scripts/matching-research/continuous-workload";
import {
  exactWork,
  success,
} from "../scripts/matching-research/benchmark-proposal";
import { draws, sum } from "../scripts/matching-research/simulate";

const samples = Object.keys(panels) as Panel[];
const report = (p: Panel): ReturnType<typeof summarize> =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/standby-${p}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );

test("four-way equal staffing selects the largest feasible subset and follows the seeded tie order", () => {
  const rand = draws("four-way-enumeration", 22);
  for (let i = 0; i < 150; i++) {
    const n = 1 + rand(10);
    const costs = Array.from({ length: n }, () =>
      Array.from({ length: 4 }, () => rand(4) + Number(i % 2 === 0)),
    );
    const order = costs.map((_, j) => (i + j) % n);
    let most = -1,
      priority = -1;
    for (let mask = 0; mask < 2 ** n; mask++) {
      const rows = order
        .filter((_, j) => mask & (1 << (n - 1 - j)))
        .map((j) => costs[j]);
      if (rows.some((c) => c.includes(0))) continue;
      const totals = [0, 1, 2, 3].map((k) => sum(rows.map((c) => c[k])));
      if (totals.every((t) => t === totals[0]) && rows.length >= most) {
        most = rows.length;
        priority = mask;
      }
    }
    const result = commonFour(costs, order);
    expect(result.filter(Boolean)).toHaveLength(most);
    expect(order.reduce((s, j) => s * 2 + Number(result[j]), 0)).toBe(priority);
  }
  const full = Array.from({ length: 32 }, () => [116, 116, 116, 116]);
  expect(
    commonFour(
      full,
      full.map((_, i) => 31 - i),
    ).every(Boolean),
  ).toBe(true);
  expect(() => commonFour([[1, 2, 3]], [0])).toThrow();
  expect(() =>
    commonFour(
      full,
      full.map(() => 1),
    ),
  ).toThrow();
  expect(() => commonFour([[1, 2, 3, 117]], [0])).toThrow();
  expect(commonFour([[1, 1, 1, 2]], [0])).toEqual([false]);
});
test("single-window access tests apply separately to every entrant and the later subset", () => {
  const a = report("standard").outreach.results[0].counts;
  const better = { ...a, repeated: a.repeated - 1 };
  expect(passes(better, a)).toBe(true);
  expect(passes(a, a)).toBe(false);
  for (const k of [
    "limitedOffered",
    "limitedMet",
    "bothOffered",
    "bothMet",
    "limitedRepeated",
    "bothRepeated",
  ] as const) {
    const x = { ...better, [k]: a[k] + (k.endsWith("Repeated") ? 1 : -1) };
    expect(success(x, a)).toBe(true);
    expect(passes(x, a)).toBe(false);
  }
});
test("calibration and earlier experiments precede every fresh holdout", () => {
  const end = Math.max(...Object.values(prior).map((p) => p.first + p.pools));
  const rows = Object.values(panels).sort((a, b) => a.first - b.first);
  for (const [i, r] of rows.entries()) {
    expect(r.first % 4).toBe(0);
    expect(r.first).toBeGreaterThanOrEqual(
      i ? rows[i - 1].first + rows[i - 1].pools : end,
    );
  }
  expect(() => simulate("annual", panels.annual.first + 1, 4)).toThrow();
  expect(() =>
    simulate("pressure", panels.pressure.first, panels.pressure.pools + 4),
  ).toThrow();
});
test("the original rules reproduce population, personal switches and all common counts", () => {
  const config = configuration();
  for (const name of ["standard", "annualPressure"] as const) {
    const d = panels[name],
      team = streamTeam(d.first, d, config.setup);
    for (const arm of references)
      for (const pace of [true, false]) {
        const a = run(team, d, arm, pace, config);
        const b = legacy(team, d, arm, pace, config);
        expect(a.changes).toMatchObject(b.changes);
        const keys = (
          Object.keys(b.counts) as (keyof Result["counts"])[]
        ).filter((k) => k in a.counts);
        expect(keys.length).toBeGreaterThan(60);
        for (const k of keys)
          assert.equal(a.counts[k], Reflect.get(b.counts, k));
      }
  }
}, 240000);
test("fresh replay reproduces a full 32-team block with all four active algorithms", () => {
  const p = report("standard");
  const rows = simulate("standard", p.first, 128);
  const same = identical(rows);
  assert(same.feasible && p.sameFour.feasible);
  expect(same.blocks[0]).toEqual(p.sameFour.blocks[0]);
  const pared = rows.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || quartet.some((k) => r.arm === k),
    ),
  }));
  const work = exactWork(pared, "outreach", {
    primary,
    controls: references,
    same: [],
    ...criteria,
  });
  expect(work.blocks[0]).toEqual(p.outreach.blocks[0]);
  expect(() => summarize("standard", rows)).toThrow();
}, 300000);

test("all six samples reconcile assignments, workload, releases, recoveries and review guarantees", () => {
  for (const name of samples) {
    const p = report(name);
    expect(p).toMatchObject({
      ...panels[name],
      primary,
      teamSize: 4,
      teamsPerBlock: 32,
      orders: 32,
      synthetic: true,
      followUp: 8,
    });
    const ordinary = p.prospective.results[0].counts;
    expect(ordinary).toMatchObject({ repeated: 0, minutes: 0, recovered: 0 });
    expect(p.prospective.results.map((r) => r.arm)).toEqual(arms);
    for (const r of p.prospective.results)
      expect(r.counts.minutes).toBeLessThanOrEqual(p.prospective.allowance);
    for (const k of ["outreach", "combined", "variants", "unpaced"] as const) {
      const v = p[k];
      expect(v.results.map((r) => r.arm)).toEqual(
        k === "variants" ? arms.slice(1) : quartet,
      );
      expect(sum(v.blocks.map((b) => b.target + b.ordinary))).toBe(v.minutes);
      expect(v.blocks.every((b) => b.target > 0 && b.target <= b.upper)).toBe(
        true,
      );
      for (const r of v.results) {
        const c = r.counts;
        expect(minutes(c, k === "combined" ? "combined" : "outreach")).toBe(
          v.minutes,
        );
        expect(c.minutesSent + c.minutesReviewed).toBe(c.minutes);
        for (const key of [
          "people",
          "limited",
          "later",
          "both",
          "outstanding",
          "followUpPeople",
        ] as const)
          expect(c[key]).toBe(ordinary[key]);
        if (r.arm === primary || r.arm === "minimum") {
          expect(c.limitedFunded).toBe(c.limitedAffordable);
          expect(c.laterFunded + c.jointConflict).toBe(c.laterAffordable);
          expect(c.jointShared + c.jointConflict).toBeLessThanOrEqual(
            c.jointDemand,
          );
        }
        if (r.arm !== primary) expect(c.optionVetoes).toBe(0);
        if (!["standby", "minimum", primary].includes(r.arm))
          expect(c.alternativeNeeded).toBe(0);
        if (!["tuesday", "standby", "minimum", primary].includes(r.arm))
          expect(c.tuesdaySent).toBe(0);
        for (const seq of [
          [
            c.limitedDemand,
            c.limitedAffordable,
            c.limitedFunded,
            c.limitedApproved,
          ],
          [c.tuesdaySent, c.tuesdayApproved, c.tuesdayRecovered],
          [c.finalSent, c.finalApproved, c.finalRecovered],
          [
            c.alternativeNeeded,
            c.alternativeTested,
            c.alternativeSubmitted,
            c.alternativeSent,
            c.alternativeApproved,
            c.alternativeRecovered,
          ],
          [c.outstanding, c.recovered, c.tuesdayRecovered + c.finalRecovered],
        ])
          expect(seq).toEqual([...seq].sort((a, b) => b - a));
      }
    }
    const x = p.sameFour;
    if (!x.feasible) {
      expect(x.minutes + x.treated).toBe(0);
      continue;
    }
    expect(sum(x.blocks.map((b) => b.minutes))).toBe(x.minutes);
    expect(sum(x.blocks.map((b) => b.treated))).toBe(x.treated);
    for (const r of x.results) {
      expect(r.teamsWithWork).toBe(x.treated);
      expect(r.counts.minutes).toBe(x.minutes);
    }
  }
});
test("individual changes reconcile including later single-window members and recovery claims", () => {
  for (const name of samples) {
    const p = report(name);
    for (const view of [
      p.outreach,
      p.combined,
      p.unpaced,
      p.prospective,
      p.variants,
      ...(p.sameFour.feasible ? [p.sameFour] : []),
    ]) {
      const a = view.results.find((r) => r.arm === primary)?.counts;
      assert(a);
      for (const comp of view.comparisons) {
        const b = view.results.find((r) => r.arm === comp.reference)?.counts;
        assert(b);
        for (const [key, metric] of Object.entries({
          ...criteria.extra,
          laterOffers: "laterOffered",
          laterMeetings: "laterMet",
          repeated: "repeated",
          recovered: "recovered",
        } as const)) {
          const tr = comp.switches[key];
          expect(tr.more - tr.less).toBe(a[metric] - b[metric]);
        }
        if ("successes" in comp) {
          expect(comp.successes).toBeGreaterThanOrEqual(Number(passes(a, b)));
          expect(comp.successes).toBeLessThanOrEqual(
            32 - Number(!passes(a, b)),
          );
          expect(comp.successes).toBeLessThanOrEqual(comp.priorCriteria ?? -1);
          if ("jointPasses" in view && view.jointPasses !== undefined)
            expect(view.jointPasses).toBeLessThanOrEqual(comp.successes);
          for (const key of [
            "laterMet",
            "limitedMet",
            "limitedOffered",
            "limitedRepeated",
            "pairs",
            "recovered",
            "repeated",
          ] as const) {
            const v = comp.metrics[key];
            expect(v.total).toBe(a[key] - b[key]);
            expect(v.min).toBeLessThanOrEqual(v.total);
            expect(v.max).toBeGreaterThanOrEqual(v.total);
          }
        } else expect(comp.success).toBe(passes(a, b));
      }
    }
  }
});
