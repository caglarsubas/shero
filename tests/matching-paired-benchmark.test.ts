import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { configuration } from "../scripts/matching-research/arrival-panels";
import {
  audit,
  collect,
  summarize,
} from "../scripts/matching-research/benchmark-paired";
import { exactWork } from "../scripts/matching-research/benchmark-proposal";
import { tolerance } from "../scripts/matching-research/claimant-control";
import {
  horizons,
  loadModel,
} from "../scripts/matching-research/claimant-model";
import {
  panels,
  primary,
  references,
  arms,
  seven,
  simulate,
  type Panel,
  type Result,
} from "../scripts/matching-research/paired-panels";
import { policy as priorPolicy } from "../scripts/matching-research/claimant-panels";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { minutes } from "../scripts/matching-research/continuous-workload";
import {
  commonCosts,
  criteria,
  identicalTeams,
  passes,
} from "../scripts/matching-research/standby-work";
import { draws, sum } from "../scripts/matching-research/simulate";
const samples = Object.keys(panels) as Panel[];
const read = (p: Panel): ReturnType<typeof summarize> =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/paired-${p}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
test("seven-policy selection agrees with exact enumeration, including independent fifth and sixth differences", () => {
  const rng = draws("seven-policy", 25);
  for (let trial = 0; trial < 150; trial++) {
    const n = 1 + rng(10),
      order = Array.from({ length: n }, (_, i) => (i + trial) % n);
    const costs = order.map(() =>
      Array.from({ length: 7 }, () => rng(4) + Number(trial % 4 > 0)),
    );
    let count = 0,
      mask = 0;
    for (let m = 0; m < 2 ** n; m++) {
      const chosen = order
        .filter((_, i) => m & (1 << (n - i - 1)))
        .map((j) => costs[j]);
      if (chosen.length < count || chosen.some((c) => c.includes(0))) continue;
      const sums = costs[0].map((_, i) => sum(chosen.map((c) => c[i])));
      if (new Set(sums).size === 1) {
        count = chosen.length;
        mask = m;
      }
    }
    const actual = commonCosts(costs, order, 7);
    expect(actual.filter(Boolean)).toHaveLength(count);
    expect(order.reduce((v, i) => 2 * v + Number(actual[i]), 0)).toBe(mask);
  }
  const edge = Array.from({ length: 32 }, (_, i) =>
    i < 16 ? [116, 116, 116, 116, 116, 116, 1] : [1, 1, 1, 1, 1, 1, 116],
  );
  const order = edge.map((_, i) => i);
  expect(commonCosts(edge, order, 7).filter(Boolean)).toHaveLength(32);
  edge[0][4] = 115;
  expect(commonCosts(edge, order, 7).filter(Boolean)).toHaveLength(30);
  edge[0][4] = 116;
  edge[0][5] = 115;
  expect(commonCosts(edge, order, 7).filter(Boolean)).toHaveLength(30);
  expect(() => commonCosts([[1, 1, 1, 1, 1]], [0], 7)).toThrow(
    "INVALID_SEVEN_WAY_COSTS",
  );
  expect(() => commonCosts([[1, 1, 1, 1, 1, 117, 1]], [0], 7)).toThrow();
});
test("reject invalid samples and incomplete groups before any benchmark", async () => {
  await expect(collect("other" as Panel)).rejects.toThrow();
  expect(() => simulate("busy", panels.busy.first + 1, 4)).toThrow();
  expect(() => simulate("standard", panels.standard.first, 2049)).toThrow();
  expect(() => summarize("standard", [])).toThrow();
});
test("whole-team replay reproduces the first matched block, including prior policies with and without accrual", () => {
  const p = read("standard"),
    rows = simulate("standard", p.first, 128);
  const first = rows.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || seven.some((a) => a === r.arm),
    ),
  }));
  const work = exactWork<Result["counts"]>(first, "outreach", {
    primary,
    controls: references,
    same: [],
    ...criteria,
  });
  expect(work.blocks[0]).toEqual(p.outreach.blocks[0]);
  const same = identicalTeams<Result["counts"]>(rows, primary, references);
  assert(p.sameSeven.feasible);
  expect(p.sameSeven.blocks[0].treated).toBe(same.treated);
  expect(p.sameSeven.blocks[0].minutes).toBe(same.minutes);
  const d = panels.standard,
    config = configuration(),
    team = streamTeam(p.first, d, config.setup);
  const model = loadModel();
  for (const pace of [true, false]) {
    for (const arm of references) {
      const prior = priorPolicy(team, d, arm, pace, config, model);
      const report = (pace ? rows[0].paced : rows[0].raw).find(
        (r) => r.arm === arm,
      );
      assert(report);
      expect(report.counts).toMatchObject(prior.counts);
      expect(report.changes).toEqual(prior.changes);
    }
  }
  const example = rows.find((r) => r.first === 510044);
  assert(example);
  const selected = example.paced.find((r) => r.arm === primary);
  assert(selected);
  expect(selected.counts.replays).toBeGreaterThan(0);
  expect(() =>
    audit(
      { ...selected, counts: { ...selected.counts, swaps: 0 } },
      example.paced[0].counts,
      true,
    ),
  ).toThrow();
}, 360000);
test("all six earlier policies and all safeguards retain the same population at equal actual work", () => {
  for (const name of samples) {
    const p = read(name);
    expect(p).toMatchObject({
      ...panels[name],
      primary,
      synthetic: true,
      orders: 32,
      teamSize: 4,
      teamsPerBlock: 32,
      followUp: 8,
      tolerance,
      horizons,
    });
    const base = p.prospective.results[0].counts;
    expect(p.prospective.results.map((r) => r.arm)).toEqual(arms);
    expect(base).toMatchObject({ repeated: 0, recovered: 0, minutes: 0 });
    for (const r of p.prospective.results)
      expect(r.counts.minutes).toBeLessThanOrEqual(p.prospective.allowance);
    for (const k of ["outreach", "variants", "unpaced", "combined"] as const) {
      const view = p[k],
        basis = k === "combined" ? "combined" : "outreach";
      expect(view.results.map((r) => r.arm)).toEqual(
        k === "variants" ? arms.slice(1) : seven,
      );
      expect(sum(view.blocks.map((b) => b.ordinary + b.target))).toBe(
        view.minutes,
      );
      for (const r of view.results) {
        const c = r.counts;
        expect(minutes(c, basis)).toBe(view.minutes);
        // These full-population losses use ordinary service as reference.
        // The one-switch probes use the restored partner instead.
        expect(c.laterOfferLost).toBeGreaterThanOrEqual(
          Math.max(0, base.laterOffered - c.laterOffered),
        );
        expect(c.limitedOfferLost).toBeGreaterThanOrEqual(
          Math.max(0, base.limitedOffered - c.limitedOffered),
        );
        for (const value of [
          c.probeLaterOfferLost,
          c.probeLaterOfferGained,
          c.probeLimitedOfferLost,
          c.probeLimitedOfferGained,
        ]) {
          expect(value).toBeLessThanOrEqual(3 * c.replays);
        }
        audit(
          {
            arm: r.arm as Result["arm"],
            counts: c,
          },
          base,
          k !== "unpaced",
        );
        if (r.arm === primary) {
          expect(
            c.claimDisplaced + c.peopleRemoved + c.downBand + c.selectedWide,
          ).toBe(0);
          expect(
            c.laterSeatsAdded + c.limitedSeatsAdded - c.overlapChange,
          ).toBe(c.peopleAdded);
          for (const h of horizons) {
            expect(c[`${h}After`] - c[`${h}Before`]).toBe(
              c[`${h}Gained`] - c[`${h}Lost`],
            );
          }
        }
      }
    }
    const s = p.sameSeven;
    if (s.feasible) {
      expect(s.results.map((r) => r.arm)).toEqual(seven);
      expect(sum(s.blocks.map((b) => b.treated))).toBe(s.treated);
      expect(sum(s.blocks.map((b) => b.minutes))).toBe(s.minutes);
      for (const r of s.results) {
        expect(r.teamsWithWork).toBe(s.treated);
        expect(r.counts.minutes).toBe(s.minutes);
      }
    } else expect(s.minutes + s.treated).toBe(0);
  }
});
test("all seven arms reconcile individual effects and order sensitivity at equal cost", () => {
  for (const name of samples) {
    const p = read(name);
    for (const view of [
      p.outreach,
      p.combined,
      p.variants,
      p.unpaced,
      p.prospective,
      ...(p.sameSeven.feasible ? [p.sameSeven] : []),
    ]) {
      const a = view.results.find((r) => r.arm === primary)?.counts;
      assert(a);
      for (const c of view.comparisons) {
        const b = view.results.find((r) => r.arm === c.reference)?.counts;
        assert(b);
        for (const [label, k] of Object.entries({
          ...criteria.extra,
          repeated: "repeated",
          recovered: "recovered",
          laterOffers: "laterOffered",
          laterMeetings: "laterMet",
        } as const)) {
          expect(c.switches[label].more - c.switches[label].less).toBe(
            a[k] - b[k],
          );
        }
        if ("successes" in c) {
          expect(c.successes).toBeGreaterThanOrEqual(Number(passes(a, b)));
          expect(c.successes).toBeLessThanOrEqual(c.priorCriteria ?? -1);
          if ("jointPasses" in view && view.jointPasses !== undefined)
            assert(view.jointPasses <= c.successes);
          for (const k of [
            "repeated",
            "laterMet",
            "limitedMet",
            "pairs",
            "recovered",
          ] as const) {
            const m = c.metrics[k];
            assert(
              m.min <= m.total && m.total <= m.max && m.total === a[k] - b[k],
            );
          }
        } else expect(c.success).toBe(passes(a, b));
      }
    }
    for (const c of p.outreach.sameTeams)
      if (c.feasible) {
        expect(c.minutes).toBe(c.proposed.minutes);
        expect(c.minutes).toBe(c.prior.minutes);
        expect(c.success).toBe(passes(c.proposed, c.prior));
      }
  }
});

test("the headline comparison distinguishes equal minutes from serving the same teams", () => {
  const reports = samples.map(read);
  const total = (arm: (typeof seven)[number], field: keyof Result["counts"]) =>
    sum(
      reports.map((p) => {
        const entry = p.outreach.results.find((r) => r.arm === arm);
        assert(entry);
        return entry.counts[field];
      }),
    );
  for (const arm of seven) expect(total(arm, "minutes")).toBe(153629);
  for (const [field, delta] of Object.entries({
    recovered: 2,
    repeated: -2,
    limitedRepeated: 1,
    limitedMet: 0,
    laterMet: 1,
    pairs: 4,
  }) as [keyof Result["counts"], number][]) {
    expect(total(primary, field) - total("claimant", field)).toBe(delta);
  }
  expect(total(primary, "singleFlexSelected")).toBe(81);
  expect(total(primary, "fourGained")).toBe(4);
  expect(total(primary, "fourLost")).toBe(0);
  expect(total(primary, "nowLost")).toBe(3);
  const common = reports.map((p) => {
    const match = p.outreach.sameTeams.find((r) => r.reference === "claimant");
    assert(match?.feasible);
    for (const key of [
      "recovered",
      "repeated",
      "laterMeetings",
      "limitedMeetings",
    ]) {
      expect(match.switches[key]).toEqual({ more: 0, less: 0 });
    }
    return match;
  });
  expect(sum(common.map((c) => c.treated))).toBe(2537);
  expect(sum(common.map((c) => c.minutes))).toBe(177992);
  expect(sum(common.map((c) => c.switches.laterOffers.more))).toBe(1);
  expect(sum(common.map((c) => c.switches.laterOffers.less))).toBe(2);
});
