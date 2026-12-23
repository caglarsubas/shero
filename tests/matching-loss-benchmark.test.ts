import { readFileSync } from "node:fs";
import type { report } from "../scripts/matching-research/benchmark-loss-fit";
import { bandsAt } from "../scripts/matching-research/loss-assessment";
import { file, design } from "../scripts/matching-research/loss-model";
import { expect, test } from "vitest";
import {
  collect,
  type summarize,
} from "../scripts/matching-research/benchmark-loss";
import { minutes } from "../scripts/matching-research/continuous-workload";
import { branches } from "../scripts/matching-research/loss-branches";
import {
  arms,
  diagnostics,
  resolve,
} from "../scripts/matching-research/loss-ledger";
import { loadModel } from "../scripts/matching-research/loss-model";
import { panels } from "../scripts/matching-research/loss-references";
import { primary, rule } from "../scripts/matching-research/loss-rule";
import { aggregate, archive } from "../scripts/matching-research/loss-totals";
import {
  compare,
  funding,
  type Match,
} from "../scripts/matching-research/loss-work";
import type { Panel } from "../scripts/matching-research/screened-panels";
import { draws, sum } from "../scripts/matching-research/simulate";
import { loadModel as previous } from "../scripts/matching-research/slot-model";
import { combine, names } from "../scripts/matching-research/slot-panels";
import { references } from "../scripts/matching-research/slot-references";
import { commonCosts } from "../scripts/matching-research/standby-work";

function read(panel: string): ReturnType<typeof summarize> {
  return JSON.parse(
    readFileSync(
      new URL(
        `../resources/docs/matching-research/loss-${panel}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
}
test("all fourteen workloads and the preassigned tie order match exhaustive search", () => {
  const rnd = draws("loss/blocks", 32);
  for (let trial = 0; trial < 56; trial++) {
    const n = 3 + rnd(7),
      order = Array.from({ length: n }, (_, j) => (j + trial) % n);
    const costs = order.map(() => Array.from({ length: 14 }, () => rnd(5) + 1));
    costs[1] = costs[0].map((x) => 6 - x);
    if (trial % 3 === 0) costs[2] = costs[1].slice();
    if (trial % 5 === 0) costs[n - 1][12] = 0;
    let count = 0,
      mask = 0;
    for (let bits = 1; bits < 2 ** n; bits++) {
      const rows = order
        .filter((_, j) => bits & (1 << (n - 1 - j)))
        .map((i) => costs[i]);
      if (rows.length < count || rows.some((r) => r.includes(0))) continue;
      if (new Set(costs[0].map((_, j) => sum(rows.map((t) => t[j])))).size > 1)
        continue;
      count = rows.length;
      mask = bits;
    }
    const on = commonCosts(costs, order, 14);
    expect(on.filter(Boolean)).toHaveLength(count);
    expect(order.reduce((a, i) => 2 * a + Number(on[i]), 0)).toBe(mask);
  }
});
test("the thirteenth difference remains exact and can preclude a common funded set", () => {
  const order = Array.from({ length: 32 }, (_, j) => j);
  const rows: number[][] = order.map((i) =>
    Array.from({ length: 14 }, (_, j) => (i < 16 === j < 13 ? 116 : 1)),
  );
  expect(commonCosts(rows, order, 14).filter(Boolean)).toHaveLength(32);
  rows[0][12] = 115;
  expect(commonCosts(rows, order, 14).filter(Boolean)).toHaveLength(30);
  expect(commonCosts([[...Array(12).fill(10), 11, 10]], [0], 14)).toEqual([
    false,
  ]);
  expect(() => commonCosts([Array(14).fill(117)], [0], 14)).toThrow();
  expect(() =>
    commonCosts(
      rows,
      order.map(() => 0),
      14,
    ),
  ).toThrow();
});
test("wrong seed ranges, partial blocks, repeated identities and duplicated panels are rejected", async () => {
  await expect(collect("missing" as Panel)).rejects.toThrow();
  expect(() => branches("standard", panels.standard.first - 4, 4)).toThrow();
  expect(() => branches("standard", panels.standard.first + 2, 4)).toThrow();
  expect(() => funding([], arms)).toThrow();
  const p = read("standard");
  expect(() => aggregate([p.shared, p.shared], arms)).toThrow();
});
test("fresh trajectories recover E31 exactly and the online abstention rule matches branch selection", () => {
  const panel = "standard",
    d = panels[panel],
    m = loadModel(),
    prior = previous();
  const base = references(panel, d.first, 128, panels),
    replay = branches(panel, d.first, 128);
  const rows = base.map((b, i) => {
    const y = replay[i],
      r = resolve(b, y, m, prior, d.activeWeeks);
    expect(r.results.individual).toEqual(
      combine(b, y, prior).runs[names.indexOf("individual")],
    );
    const choose = rule(m, prior.fit);
    const picks = y.slots.map((s) => choose(s)).filter(Boolean);
    expect(picks).toEqual(
      r.decisions.at(-1) ? [r.decisions.at(-1)?.index] : [],
    );
    return r;
  });
  expect(() => resolve(base[0], replay[1], m, prior, d.activeWeeks)).toThrow();
  expect(() => funding(rows.slice(1), arms)).toThrow();
  expect(() => funding(rows, arms, "combined")).toThrow();
  const panelResult = read(panel);
  for (const [policies, block] of [
    [arms, panelResult.shared],
    [diagnostics, panelResult.diagnostics],
  ] as const) {
    const subset = compare(
      rows,
      policies,
      d.activeWeeks,
      funding(rows, policies),
    );
    expect(subset.fundedIds).toEqual(
      block.fundedIds.filter((id) => id < d.first + 128),
    );
  }
}, 180000);

function check(g: Match, order: readonly string[]) {
  expect(g.results.map((t) => t.arm)).toEqual(order);
  expect(g.teams).toBe(new Set(g.fundedIds).size);
  expect(g.feasible).toBe(g.teams > 0);
  if (g.basis !== "prospective") {
    const basis = g.basis;
    for (const t of g.results)
      expect(minutes(t.funded, basis) + g.ordinary).toBe(g.minutes);
  }
  for (const [i, c] of g.comparisons.entries()) {
    const a = c.access,
      r = g.results[i].funded;
    expect(c.reference).toBe(order[i]);
    expect(c.delta).toBe((g.results.at(-1)?.funded.repeated ?? 0) - r.repeated);
    expect(a.delayed + a.missed).toBe(a.resolved + a.unresolved + a.incomplete);
    expect(a.both).toBeLessThanOrEqual(Math.min(a.single, a.later));
    expect(a.delayed + a.missed).toBeLessThanOrEqual(a.opportunities);
    expect(a.people + a.censored).toBe(r.people + r.followUpPeople);
  }
}
test("six fresh panels balance all 14 arms, each pair, and each diagnostic on the same teams", () => {
  expect(new Set(arms).size).toBe(14);
  for (const [k, d] of Object.entries(panels)) {
    const p = read(k);
    expect(p.prospective.teams * p.teamSize).toBe(d.pools);
    check(p.shared, arms);
    check(p.prospective, arms);
    check(p.diagnostics, diagnostics);
    expect(p.pairs).toHaveLength(13);
    expect(p.combined).toHaveLength(13);
    for (const [i, x] of arms.slice(0, -1).entries()) {
      check(p.pairs[i], [x, primary]);
      check(p.combined[i], [x, primary]);
      expect(p.pairs[i].teams).toBeGreaterThanOrEqual(p.shared.teams);
    }
    expect(p.sensitivity.orders).toHaveLength(32);
    expect(p.sensitivity.orders[0]).toEqual({
      minutes: p.shared.minutes,
      replaced: 0,
      repeats: p.shared.results.map((t) => t.funded.repeated),
    });
    for (const x of p.direct) {
      expect(x.different).toBeLessThanOrEqual(x.exposed);
      expect(x.exposed).toBe(
        p.diagnostics.results.find((t) => t.arm === "openPaired")?.funded.swaps,
      );
      for (const s of [x.loss, x.gain])
        for (const v of [s.existing, s.future])
          expect(v.single).toBeLessThanOrEqual(v.delayed + v.missed);
    }
  }
  const a = archive();
  expect(a.shared.comparisons).toHaveLength(13);
  expect(a.prospective.teams).toBe(
    sum(Object.values(panels).map((p) => p.pools / 4)),
  );
});

test("lock, disjoint teams, directional samples and calibration bands reconcile before decisions", () => {
  const p: ReturnType<typeof report> = JSON.parse(readFileSync(file, "utf8"));
  const m = loadModel();
  expect(p.design).toEqual(design);
  expect(m.fit.person.train.n).toBe(p.counts.train.personPairs);
  expect(m.fit.future.calibrate.n).toBe(p.counts.calibrate.pairs);
  const seeds = new Set<number>();
  for (const [name, d] of Object.entries(design.stages)) {
    const c = p.counts[name];
    expect(c.pools).toBe(d.size * 5);
    for (let i = d.first; i < d.first + c.pools; i += 4) seeds.add(i);
  }
  for (const d of Object.values(panels))
    for (let i = d.first; i < d.first + d.pools; i += 4) seeds.add(i);
  expect(seeds.size).toBe(8960 + 2560);
  for (const [stage, data] of [
    ["validate", p.validation],
    ["evidence", p.evidence],
  ] as const) {
    const n = p.counts[stage],
      scores = data.scores;
    expect(scores.between.future.robust?.n).toBe(2 * n.alternativesOnly);
    expect(scores.retain.person.robust?.n).toBe(
      n.personPairs - (scores.between.person.robust?.n ?? 0) / 2,
    );
    expect(scores.qualified.existing.robust?.observed).toBe(
      data.qualified.existing,
    );
    expect(scores.qualified.future.robust?.observed).toBe(
      data.qualified.future,
    );
    expect(
      scores.bothQualified.future.bands.within.n +
        scores.bothQualified.future.bands.above.n,
    ).toBeGreaterThanOrEqual(2 * n.multiPass);
    for (const band of Object.values(scores))
      for (const res of Object.values(band)) {
        const { within, above } = res.bands;
        expect(within.n + above.n).toBe(res.robust?.n ?? 0);
        expect(within.observed + above.observed).toBe(
          res.robust?.observed ?? 0,
        );
        expect(within.expected + above.expected).toBeCloseTo(
          res.robust?.expected ?? 0,
          5,
        );
        if ((res.robust?.positiveTeams ?? 0) < 10)
          expect(res.robust?.comparison.interval ?? null).toBeNull();
      }
  }
  expect(
    bandsAt(
      [
        { team: 1, p: 0.01, y: 1 },
        { team: 1, p: 0, y: 0 },
        { team: 2, p: 0.02, y: 1 },
      ],
      0.01,
    ).within,
  ).toEqual({ n: 2, teams: 1, positiveTeams: 1, observed: 1, expected: 0.01 });
});
