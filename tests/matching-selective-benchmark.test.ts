import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { configuration } from "../scripts/matching-research/arrival-panels";
import { exactWork } from "../scripts/matching-research/benchmark-proposal";
import {
  audit,
  collect,
  summarize,
} from "../scripts/matching-research/benchmark-selective";
import {
  type report as supportReport,
  sensitivity,
} from "../scripts/matching-research/benchmark-selective-support";
import { loadModel as loadPrior } from "../scripts/matching-research/claimant-model";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { minutes } from "../scripts/matching-research/continuous-workload";
import {
  loadModel as loadPaired,
  cells,
} from "../scripts/matching-research/paired-model";
import { policy as previous } from "../scripts/matching-research/paired-panels";
import { decisions } from "../scripts/matching-research/selective-control";
import {
  design,
  loadModel,
} from "../scripts/matching-research/selective-model";
import {
  arms,
  eight,
  primary,
  references,
  panels,
  simulate,
  type Panel,
  type Result,
} from "../scripts/matching-research/selective-panels";
import { draws, sum } from "../scripts/matching-research/simulate";
import {
  commonCosts,
  criteria,
  identicalTeams,
  passes,
} from "../scripts/matching-research/standby-work";

const samples = Object.keys(panels) as Panel[];
const read = (p: Panel): ReturnType<typeof summarize> =>
  JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/selective-${p}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
test("matching actual minutes for eight policies gives the same optimum and tie breaks as exhaustive enumeration", () => {
  const rng = draws("eight-policy", 26);
  for (let trial = 0; trial < 120; trial++) {
    const n = 2 + rng(9),
      order = Array.from({ length: n }, (_, i) => (i + trial) % n);
    const costs = order.map(() =>
      Array.from({ length: 8 }, () => rng(4) + Number(trial % 3 !== 0)),
    );
    // Include known balanced solutions as well as sparse infeasible blocks.
    if (trial % 2 === 0) {
      costs[0] = costs[0].map((x) => x + 1);
      costs[1] = costs[0].map((x) => 6 - x);
    }
    let size = 0,
      mask = 0;
    for (let m = 0; m < 2 ** n; m++) {
      const group = order
        .filter((_, i) => m & (1 << (n - i - 1)))
        .map((j) => costs[j]);
      if (group.length < size || group.some((r) => r.includes(0))) continue;
      if (
        new Set(costs[0].map((_, i) => sum(group.map((r) => r[i])))).size === 1
      ) {
        size = group.length;
        mask = m;
      }
    }
    const selected = commonCosts(costs, order, 8);
    expect(selected.filter(Boolean)).toHaveLength(size);
    expect(order.reduce((v, i) => v * 2 + Number(selected[i]), 0)).toBe(mask);
  }
  const order = Array.from({ length: 32 }, (_, i) => i);
  const edge = order.map((i) =>
    i < 16
      ? [116, 116, 116, 116, 116, 116, 116, 1]
      : [1, 1, 1, 1, 1, 1, 1, 116],
  );
  expect(commonCosts(edge, order, 8).filter(Boolean)).toHaveLength(32);
  for (let j = 4; j <= 6; j++) {
    edge[0][j] = 115;
    expect(commonCosts(edge, order, 8).filter(Boolean)).toHaveLength(30);
    edge[0][j] = 116;
  }
  expect(() => commonCosts([[1, 1, 1, 1, 1, 1, 1]], [0], 8)).toThrow(
    "INVALID_EIGHT_WAY_COSTS",
  );
  expect(() => commonCosts([[1, 1, 1, 1, 1, 1, 117, 1]], [0], 8)).toThrow();
});
test("invalid panel and partial teams are rejected", async () => {
  await expect(collect("missing" as Panel)).rejects.toThrow();
  expect(() => simulate("annual", panels.annual.first + 2, 4)).toThrow();
  expect(() => simulate("busy", panels.busy.first, 1028)).toThrow();
  expect(() => summarize("standard", [])).toThrow();
});
test("the first 32-team block reproduces the previous seven algorithms and both exact cost searches", () => {
  const p = read("standard"),
    rows = simulate("standard", p.first, 128);
  const subset = rows.map((t) => ({
    first: t.first,
    raw: t.paced.filter(
      (r) => r.arm === "firstDispatch" || eight.some((a) => a === r.arm),
    ),
  }));
  const work = exactWork<Result["counts"]>(subset, "outreach", {
    primary,
    controls: references,
    same: [],
    ...criteria,
  });
  expect(work.blocks[0]).toEqual(p.outreach.blocks[0]);
  const same = identicalTeams<Result["counts"]>(rows, primary, references);
  assert(p.sameEight.feasible);
  expect(p.sameEight.blocks[0]).toMatchObject({
    treated: same.treated,
    minutes: same.minutes,
  });
  const config = configuration(),
    d = panels.standard,
    team = streamTeam(p.first, d, config.setup);
  const prior = loadPrior(),
    paired = loadPaired();
  for (const pace of [true, false]) {
    for (const arm of references) {
      const row = (pace ? rows[0].paced : rows[0].raw).find(
        (r) => r.arm === arm,
      );
      const old = previous(team, d, arm, pace, config, prior, paired);
      assert(row);
      expect(row.counts).toMatchObject(old.counts);
      expect(row.changes).toEqual(old.changes);
    }
  }
  const r = rows[0].paced.at(-1);
  assert(r);
  expect(() =>
    audit(
      { ...r, counts: { ...r.counts, acceptCount: r.counts.acceptCount + 1 } },
      rows[0].paced[0].counts,
      true,
    ),
  ).toThrow();
}, 360000);
test("each schedule group meets its own evidence rule, every veto is replayed and all cost comparisons reconcile", () => {
  const model = loadModel();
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
      pointLimit: design.pointLimit,
      minTeams: design.minTeams,
      upperLimit: design.upperLimit,
      alpha: design.alpha,
    });
    const base = p.prospective.results[0].counts;
    expect(p.prospective.results.map((r) => r.arm)).toEqual(arms);
    for (const r of p.prospective.results)
      expect(r.counts.minutes).toBeLessThanOrEqual(p.prospective.allowance);
    for (const key of [
      "outreach",
      "variants",
      "unpaced",
      "combined",
    ] as const) {
      const view = p[key];
      expect(view.results.map((r) => r.arm)).toEqual(
        key === "variants" ? arms.slice(1) : eight,
      );
      expect(sum(view.blocks.map((b) => b.ordinary + b.target))).toBe(
        view.minutes,
      );
      for (const r of view.results) {
        const c = r.counts;
        expect(minutes(c, key === "combined" ? "combined" : "outreach")).toBe(
          view.minutes,
        );
        audit(
          { arm: r.arm as Result["arm"], counts: c },
          base,
          key !== "unpaced",
        );
        if (r.arm !== primary) continue;
        expect(
          c.peopleRemoved + c.claimDisplaced + c.downBand + c.selectedWide,
        ).toBe(0);
        for (const cell of cells) {
          if (!c[`${cell}Accepted`]) continue;
          expect(model.support[cell].teams).toBeGreaterThanOrEqual(
            design.minTeams,
          );
          expect(model.support[cell].upper).toBeLessThanOrEqual(
            design.upperLimit,
          );
        }
        if (key !== "unpaced")
          for (const d of decisions)
            expect(c[`${d}Replays`]).toBe(c[`${d}Count`]);
      }
    }
    for (const c of p.outreach.sameTeams) {
      if (!c.feasible) continue;
      expect(c.minutes).toBe(c.proposed.minutes);
      expect(c.minutes).toBe(c.prior.minutes);
      expect(c.success).toBe(passes(c.proposed, c.prior));
    }
    const s = p.sameEight;
    if (s.feasible) {
      expect(s.results.map((r) => r.arm)).toEqual(eight);
      expect(sum(s.blocks.map((b) => b.minutes))).toBe(s.minutes);
      expect(sum(s.blocks.map((b) => b.treated))).toBe(s.treated);
      for (const r of s.results) {
        expect(r.teamsWithWork).toBe(s.treated);
        expect(r.counts.minutes).toBe(s.minutes);
      }
    } else expect(s.treated + s.minutes).toBe(0);
    for (const view of [
      p.outreach,
      p.combined,
      p.variants,
      p.unpaced,
      p.prospective,
      ...(s.feasible ? [s] : []),
    ]) {
      const a = view.results.find((r) => r.arm === primary)?.counts;
      assert(a);
      for (const c of view.comparisons) {
        const b = view.results.find((r) => r.arm === c.reference)?.counts;
        assert(b);
        for (const [name, k] of Object.entries({
          ...criteria.extra,
          repeated: "repeated",
          recovered: "recovered",
          laterOffers: "laterOffered",
          laterMeetings: "laterMet",
        } as const)) {
          expect(c.switches[name].more - c.switches[name].less).toBe(
            a[k] - b[k],
          );
        }
        if ("successes" in c) {
          expect(c.successes).toBeGreaterThanOrEqual(Number(passes(a, b)));
          if ("jointPasses" in view)
            expect(c.successes).toBeGreaterThanOrEqual(view.jointPasses ?? 0);
        } else expect(c.success).toBe(passes(a, b));
      }
    }
  }
});

test("the original and expanded evidence cohorts are compared at equal minutes from the same starting pools", () => {
  const data: Awaited<ReturnType<typeof supportReport>> = JSON.parse(
    readFileSync(
      new URL(
        "../resources/docs/matching-research/selective-support.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  expect(() => sensitivity("missing" as Panel)).toThrow();
  expect(data).toMatchObject({
    primary,
    reference: "initialEvidence",
    orders: 32,
    synthetic: true,
  });
  expect(data.results.map((v) => v.panel)).toEqual(samples);
  const baseline = loadModel();
  let insufficient = 0;
  for (const p of data.results) {
    expect(p).toMatchObject(panels[p.panel]);
    expect(p.results.map((r) => r.arm)).toEqual([data.reference, primary]);
    expect(p.comparison.reference).toBe(data.reference);
    const main = read(p.panel);
    const base = main.prospective.results[0].counts;
    expect(p.same.treated * main.teamSize).toBe(p.pools);
    expect(p.same.proposed).toEqual(
      main.prospective.results.find((r) => r.arm === primary)?.counts,
    );
    for (const [a, b, spent] of [
      [p.results[0].counts, p.results[1].counts, p.minutes],
      [p.same.prior, p.same.proposed, p.same.minutes],
    ] as const) {
      expect(a.minutes).toBe(spent);
      expect(b.minutes).toBe(spent);
      expect(a.swaps).toBe(0);
      for (const counts of [a, b]) audit({ arm: primary, counts }, base, true);
      for (const c of cells)
        if (b[`${c}Accepted`])
          expect(baseline.support[c].teams).toBeGreaterThanOrEqual(
            design.minTeams,
          );
    }
    insufficient += p.results[0].counts.sparseCount;
    expect(p.same.success).toBe(passes(p.same.proposed, p.same.prior));
    for (const { metric, key } of [
      { metric: "repeated", key: "repeated" },
      { metric: "recovered", key: "recovered" },
      { metric: "laterMeetings", key: "laterMet" },
    ] as const) {
      const delta = p.comparison.switches[metric];
      expect(delta.more - delta.less).toBe(
        p.results[1].counts[key] - p.results[0].counts[key],
      );
    }
  }
  expect(insufficient).toBeGreaterThan(0);
});
