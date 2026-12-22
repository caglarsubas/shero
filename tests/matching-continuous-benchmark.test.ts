import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import controls from "../resources/docs/matching-research/continuous-controls.json";
import { oldPolicies } from "../scripts/matching-research/benchmark-continuous-controls";
import { summarizeStream } from "../scripts/matching-research/benchmark-continuous";
import {
  panelShard,
  panels,
  panelPolicies,
  scoredPolicies,
  type Panel,
} from "../scripts/matching-research/continuous-panels";
import {
  minutes,
  teamsPerBlock,
  matchWork,
  permutation,
} from "../scripts/matching-research/continuous-workload";
import { sum } from "../scripts/matching-research/simulate";

function result(panel: Panel): ReturnType<typeof summarizeStream> {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/continuous-${panel}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}

test("all benchmark policies include the same people and reconcile both exact minute budgets", () => {
  for (const key of Object.keys(panels) as Panel[]) {
    const p = result(key),
      policies = panelPolicies(key);
    expect(p).toMatchObject({
      ...panels[key],
      panel: key,
      synthetic: true,
      teamSize: 4,
      orders: 32,
      minutesPerPair: 15,
      followUp: 8,
    });
    expect(p.raw.map((x) => x.policy)).toEqual(policies);
    const base = p.raw[0].counts;
    expect(base).toMatchObject({
      minutes: 0,
      prompts: 0,
      approved: 0,
      accessLoss: 0,
      missingWeeks: 0,
      repeated: 0,
    });
    expect(base.afterEleven).toBeGreaterThan(0);
    expect(base.followUpMature).toBeGreaterThan(0);
    expect(base.followUpMature).toBeLessThan(base.followUpPeople);
    expect(base.followUpRepeated).toBe(0);
    expect(base.deliveredAfterEleven).toBeGreaterThan(0);
    for (const kind of ["outreach", "combined"] as const) {
      const b = p[kind];
      expect(b.ranges).toHaveLength(p.pools / (p.teamSize * teamsPerBlock));
      expect(sum(b.ranges.map((r) => r.target + r.baseline))).toBe(b.minutes);
      expect(sum(b.ranges.map((r) => r.baseline))).toBe(minutes(base, kind));
      expect(b.ranges.every((r) => r.target > 0 && r.target <= r.upper)).toBe(
        true,
      );
      expect(b.results.map((x) => x.policy)).toEqual(policies.slice(1));
      for (const { policy, counts: x, treated, sensitivity } of b.results) {
        expect(minutes(x, kind)).toBe(b.minutes);
        expect(treated).toBeGreaterThan(0);
        expect(treated * p.teamSize).toBeLessThanOrEqual(p.pools);
        expect(x).toMatchObject({
          people: base.people,
          later: base.later,
          limited: base.limited,
          both: base.both,
          afterEleven: base.afterEleven,
          followUpPeople: base.followUpPeople,
          followUpMature: base.followUpMature,
          blocked: base.blocked,
          outstanding: base.outstanding,
        });
        expect(x.met28 - base.met28).toBe(x.gains - x.losses);
        expect(x.laterMet - base.laterMet).toBe(x.laterGained - x.laterLost);
        expect(x.repeated).toBeGreaterThanOrEqual(sensitivity.repeated.min);
        expect(x.repeated).toBeLessThanOrEqual(sensitivity.repeated.max);
        expect(x.unrecovered).toBeLessThanOrEqual(x.repeated);
        expect(x.repeated + x.missingPeople).toBeLessThanOrEqual(
          x.missingWeeks,
        );
        expect(x.lateApprovals).toBeGreaterThan(0);
        if (policy === "protectedPath") {
          expect(x).toMatchObject({ repeatExposures: 0, fragileExposures: 0 });
          expect(x.blockedByShield).toBeGreaterThan(0);
        }
      }
      for (const c of b.contrasts) {
        const repeat = (id: string) =>
          b.results.find((r) => r.policy === id)?.counts.repeated ?? NaN;
        const m = c.metrics.repeated;
        expect(m.higher + m.lower + m.tied).toBe(b.ranges.length);
        expect(m.total).toBe(repeat(c.policy) - repeat(c.reference));
        expect(m.total).toBeGreaterThanOrEqual(m.min);
        expect(m.total).toBeLessThanOrEqual(m.max);
      }
    }
    expect(p.onPolicy.map((x) => x.policy)).toEqual(
      key === "stressHoldout"
        ? [...scoredPolicies, "pressurePath"]
        : scoredPolicies,
    );
    for (const row of p.onPolicy) {
      const raw = p.raw.find((x) => x.policy === row.policy)?.counts;
      expect(row.first?.repeat.trajectory.positive).toEqual(raw?.repeatPools);
      expect(row.first?.access.trajectory.positive).toEqual(raw?.accessLoss);
      expect(row.approvals).toEqual(raw?.approved);
      expect(row.first?.repeat.trajectory.count).toBe(
        row.approvals - Number(raw?.repeatApprovals),
      );
    }
  }
});
test("the earlier matching algorithms run without outreach on identical continuous admissions", () => {
  expect(controls.results.map((x) => x.policy)).toEqual(oldPolicies);
  for (const v of controls.results) {
    expect(v.people).toBe(controls.results[0].people);
    expect(v.minutes).toBe(0);
    expect(v.afterElevenMet).toBeGreaterThan(0);
    expect(v.offers).toBeGreaterThan(v.pairs);
  }
  expect(controls.results.at(-1)).toMatchObject({
    policy: "firstDispatch",
    repeated: 0,
    laterLost: 0,
    laterOfferLost: 0,
  });
});
test("a fresh replay recovers both exact workloads in the published first block", () => {
  const panel = "standard",
    p = result(panel);
  const rows = panelShard(panel, p.first, teamsPerBlock * p.teamSize);
  expect(() => summarizeStream(panel, rows)).toThrow();
  const order = permutation(p.first, 0);
  for (const basis of ["outreach", "combined"] as const) {
    const policies = p[basis].results.map((x) => x.policy);
    const base = rows.map((r) => minutes(r.values.firstDispatch, basis));
    const costs = policies.map((k) =>
      rows.map((r, i) => {
        const v = r.values[k];
        if (!v) throw new Error("MISSING_ARM");
        return minutes(v, basis) - base[i];
      }),
    );
    const { upper, target } = matchWork(costs, order);
    expect(p[basis].ranges[0]).toEqual({
      first: p.first,
      baseline: sum(base),
      upper,
      target,
    });
  }
  for (const { values, selected } of rows) {
    for (const k of scoredPolicies) {
      const approvals = selected[k].flatMap((x) => x.steps);
      expect(approvals).toHaveLength(values[k].approved);
      expect(approvals.every((x) => x.week < 26)).toBe(true);
    }
  }
}, 120000);
