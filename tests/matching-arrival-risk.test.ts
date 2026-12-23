import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  claimWeights,
  fit as fitCorrections,
  coverage,
  prepare,
  evaluate,
} from "../scripts/matching-research/arrival-fit";
import {
  adjust,
  design,
  events,
  features,
  forecast,
  loadCalibration,
  prior,
  targets,
  teamRule,
  type Calibration,
  type Risks,
  file,
} from "../scripts/matching-research/arrival-risk";
import {
  setting,
  studies,
  pairedTeams,
} from "../scripts/matching-research/arrival-sample";
import {
  burdens,
  buildRule,
  loadModel,
  loadOffsets,
  predict,
} from "../scripts/matching-research/proposal-model";
import { names, type Input } from "../scripts/matching-research/proposal-state";
import {
  outcomes,
  type Labels,
} from "../scripts/matching-research/proposal-pairs";
import type { report } from "../scripts/matching-research/benchmark-arrival-risk";
import { commonThree } from "../scripts/matching-research/arrival-work";
import { draws, sum } from "../scripts/matching-research/simulate";

const zero = Object.fromEntries(outcomes.map((k) => [k, false])) as Labels;
const unchanged = Object.fromEntries(
  events.map((k) => [k, design.features.map(() => 0)]),
) as Calibration;
test("a recurring claim shares one vote and every nonempty team carries unit weight", () => {
  expect(claimWeights([])).toEqual([]);
  expect(claimWeights(["0/2/3", "0/2/3", "1/2/3", "0/2/7"])).toEqual([
    1 / 6,
    1 / 6,
    1 / 3,
    1 / 3,
  ]);
  expect(sum(claimWeights(Array(90).fill("same")))).toBeCloseTo(1);
  const row = (hit: boolean, weight: number) => ({
    weight,
    approved: false,
    labels: targets({ ...zero, otherAccess: hit }),
    prior: Object.fromEntries(events.map((k) => [k, 0.5])) as Risks,
    x: design.features.map((_, j) => Number(!j)),
  });
  const data = [
    {
      id: 0,
      regime: "busy" as const,
      claims: 1,
      rows: Array.from({ length: 100 }, () => row(true, 0.01)),
    },
    { id: 4, regime: "standard" as const, claims: 1, rows: [row(false, 1)] },
    { id: 8, regime: "standard" as const, claims: 0, rows: [] },
  ];
  const weighted = fitCorrections(data, true),
    perRequest = fitCorrections(data, false);
  expect(weighted.access[0]).toBeCloseTo(0);
  expect(perRequest.access[0]).toBeGreaterThan(0);
  expect(coverage(data)).toMatchObject({
    teams: 3,
    empty: 1,
    claims: 2,
    submissions: 101,
  });
  const audit = evaluate(data, weighted, perRequest);
  expect(audit.access).toMatchObject({
    teams: 2,
    positiveTeams: 1,
    observed: 0.5,
    positive: 100,
  });
  expect(audit.access.team.brier).toBeLessThan(audit.access.request.brier);
});
test("one intervention counts a team loss once, without cancelling simultaneous gains", () => {
  expect(
    targets({
      ...zero,
      currentAccess: true,
      futureAccess: true,
      otherAccess: true,
      otherRepeat: true,
      laterGain: true,
    }),
  ).toMatchObject({ access: true, repeat: true, laterGain: true });
  for (const k of ["currentRepeat", "futureRepeat", "otherRepeat"] as const)
    expect(targets({ ...zero, [k]: true }).repeat).toBe(true);
  expect(targets(zero).access).toBe(false);
  expect(adjust(0, 1)).toBe(0);
  expect(adjust(1, -1)).toBe(1);
  expect(() => adjust(2, 0)).toThrow();
  expect(() => adjust(0.5, Infinity)).toThrow();
});
test("a zero log-odds correction reproduces Experiment 20 and cannot bypass an individual veto", () => {
  const model = loadModel(),
    offsets = loadOffsets();
  const rule = teamRule(model, offsets, unchanged),
    old = buildRule(model, "recalibrated", offsets);
  const x = names.map(() => 0);
  const input: Input = {
    x,
    legacy: { rank: 1, block: null },
    due: false,
    affordable: false,
    timely: false,
    futureAccess: 0,
    futureRepeat: 0,
  };
  const base = predict(x, model.models, offsets),
    p = prior(base);
  expect(p.access).toBe(burdens(base).access);
  expect(forecast(unchanged, features(x), p)).toEqual(p);
  expect(rule(input)).toMatchObject({
    allow: old(input).allow,
    rank: old(input).rank,
  });
  expect(
    rule({ ...input, legacy: { rank: -1, block: "member", id: 4 } }),
  ).toEqual({ allow: false, rank: -1 });
  const invalid = structuredClone(unchanged);
  invalid.repeat.pop();
  expect(() => teamRule(model, offsets, invalid)).toThrow();
});
test("calibration and audit contain disjoint complete four-pool teams with both spending plans", () => {
  const saved = JSON.parse(readFileSync(file, "utf8")) as ReturnType<
    typeof report
  >;
  expect(saved.design).toEqual(design);
  expect(saved.calibration).toEqual(loadCalibration());
  for (const stage of ["fit", "audit"] as const) {
    const s = studies[stage],
      c = stage === "fit" ? saved.training : saved.audit;
    expect(c.teams * 4).toBe(s.pools);
    expect(c.claims).toBeLessThan(c.submissions);
    expect(c.empty).toBe(0);
    const all = Array.from({ length: s.pools / 4 }, (_, j) =>
      setting(stage, s.first + 4 * j),
    );
    for (const [g, v] of Object.entries(c.regimes)) {
      const teams = all.filter((d) => d.regime === g);
      expect(teams.length).toBe(v.teams);
      expect(teams.filter((d) => d.paced)).toHaveLength(v.teams / 2);
    }
    expect(() => setting(stage, s.first + 1)).toThrow();
    expect(() => setting(stage, s.first + s.pools)).toThrow();
  }
  for (const k of events) {
    const q = saved.quality[k];
    expect(q.teams).toBe(saved.audit.teams - saved.audit.empty);
    expect(q.positiveTeams).toBeLessThanOrEqual(q.positive);
    expect(q.positive).toBe(
      sum(Object.values(q.byRegime).map((v) => v?.positive ?? 0)),
    );
    for (const v of [q.before, q.team, q.request]) {
      expect(v.brier).toBeGreaterThanOrEqual(0);
      expect(v.brier).toBeLessThanOrEqual(1);
    }
    for (const [lo, hi] of Object.values(q.brierDelta95))
      expect(lo).toBeLessThanOrEqual(hi);
  }
});
test("replaying the first team pairs only actual submissions and preserves claim openings", () => {
  const { first, pools } = studies.fit;
  const rule = buildRule(loadModel(), "recalibrated", loadOffsets());
  const sample = pairedTeams("fit", first, 4, rule);
  const groups = Array.from({ length: pools / 4 }, (_, i) =>
    i === 0 ? sample[0] : { id: first + i * 4, rows: [] },
  );
  expect(sample[0].rows.length).toBeGreaterThan(0);
  expect(sum(prepare("fit", groups)[0].rows.map((r) => r.weight))).toBeCloseTo(
    1,
  );
  expect(() => prepare("audit", groups)).toThrow();
  groups[0].rows.push(groups[0].rows[0]);
  expect(() => prepare("fit", groups)).toThrow();
}, 90000);

test("three-policy workload matching maximizes identical coverage against exhaustive enumeration", () => {
  const draw = draws("three-way-regression", 0);
  for (let rep = 0; rep < 40; rep++) {
    const costs = Array.from({ length: 8 }, (): [number, number, number] => [
      draw(7),
      draw(7),
      draw(7),
    ]);
    const order = costs.map((_, i) => (i + rep) % costs.length);
    const chosen = commonThree(costs, order);
    let max = 0;
    for (let mask = 0; mask < 1 << costs.length; mask++) {
      const selected = costs.filter((_, i) => mask & (1 << i));
      if (selected.some((t) => t.includes(0))) continue;
      const used = [0, 1, 2].map((i) => sum(selected.map((c) => c[i])));
      if (new Set(used).size === 1) max = Math.max(max, selected.length);
    }
    expect(chosen.filter(Boolean)).toHaveLength(max);
    for (const [i, yes] of chosen.entries())
      if (yes) assert(!costs[i].includes(0));
  }
  expect(
    commonThree(
      [
        [5, 4, 4],
        [5, 4, 4],
        [3, 4, 4],
      ],
      [1, 0, 2],
    ),
  ).toEqual([false, true, true]);
  expect(commonThree([[1, 2, 3]], [0])).toEqual([false]);
  expect(
    commonThree(
      Array(32).fill([5, 5, 5]),
      Array.from({ length: 32 }, (_, i) => i),
    ).every(Boolean),
  ).toBe(true);
  expect(() => commonThree([[5, 5, 5]], [1])).toThrow();
});
