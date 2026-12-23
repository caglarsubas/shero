import { expect, test } from "vitest";
import { configuration } from "../scripts/matching-research/arrival-panels";
import { controlled } from "../scripts/matching-research/claimant-control";
import {
  horizons,
  loadModel as prior,
} from "../scripts/matching-research/claimant-model";
import { paired } from "../scripts/matching-research/claimant-probe";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import type { Menu } from "../scripts/matching-research/joint-allocation";
import { accept, screening } from "../scripts/matching-research/paired-control";
import { effect, loadModel } from "../scripts/matching-research/paired-model";
import { panels } from "../scripts/matching-research/paired-panels";
import { branch, comparable } from "../scripts/matching-research/paired-sample";
import { replayPolicy } from "../scripts/matching-research/standby-panels";
const w = { week: 5, weekly: 24, available: 7, denials: [0, 0, 0, 0] };
const m: Menu = {
  pool: 0,
  claim: { id: 0, oneWindow: true, arrival: 0 },
  kind: "renew",
  opened: 2,
  partners: [
    { id: 1, oneWindow: false, arrival: 0, rank: 30 },
    { id: 2, oneWindow: false, arrival: 4, rank: 29.98 },
  ],
};
test("only one eligible partner may change and every funded claim stays in place", () => {
  const plan = branch(w, [m]);
  const change = { week: w.week, pool: 0, index: 1, plan };
  expect(branch(w, [m], change).funded).toEqual([{ pool: 0, index: 1 }]);
  expect(branch(w, [m], { ...change, week: w.week + 1 })).toEqual(plan);
  expect(plan.funded).toEqual([{ pool: 0, index: 0 }]);
  for (const edit of [
    { pool: 1 },
    { index: 0 },
    { index: 2 },
    { plan: { ...plan, funded: [] } },
  ])
    expect(() => branch(w, [m], { ...change, ...edit })).toThrow();
  expect(() => branch(w, [{ ...m, opened: 1 }], change)).toThrow();
  for (const edit of [{ oneWindow: true }, { arrival: 3 }]) {
    const menus = [
      { ...m, partners: [{ ...m.partners[0], ...edit }, m.partners[1]] },
    ];
    expect(() =>
      branch(w, menus, { ...change, plan: branch(w, menus) }),
    ).toThrow("INVALID_PAIR_INTERVENTION");
  }
  expect(comparable(30, 29.95)).toBe(true);
  expect(comparable(30, 29.94999)).toBe(false);
  expect(comparable(20, 19.999)).toBe(false);
  for (const rank of [NaN, -1, 31])
    expect(() => comparable(30, rank)).toThrow();
});
test("an estimated loss at any deadline blocks a substitution and the stacked guard also checks the earlier model", () => {
  const good = effect(0.2, 0.7);
  const scores = { now: good, next: good, four: good, end: good };
  const prior = { now: 0, next: 0, four: 0, end: 0 };
  for (const h of horizons) {
    const drop = { ...scores, [h]: effect(0.1, 0.5 - 1e-9) };
    expect(accept("paired", drop, prior)).toBe(false);
    expect(accept("pooledPair", drop, prior)).toBe(false);
    expect(accept("stacked", drop, prior)).toBe(false);
    const decline = { ...prior, [h]: -1e-9 };
    expect(accept("paired", scores, decline)).toBe(true);
    expect(accept("stacked", scores, decline)).toBe(false);
    expect(accept("stacked", { ...scores, [h]: effect(0.1, 0.5) }, prior)).toBe(
      true,
    );
  }
});
test("a claim outside the original allocation cannot spend idle time on an untrained comparison", () => {
  const screen = screening("paired", loadModel(), prior());
  const missing = (): number[] => {
    throw new Error("missing preview");
  };
  expect(screen.guard.allow(m, 1, w.week, missing, [])).toBe(false);
  expect(() =>
    screen.guard.allow(m, 1, w.week, missing, [{ pool: 0, index: 0 }]),
  ).toThrow("missing preview");
  expect(Object.values(screen.counts).every((n) => n === 0)).toBe(true);
});
test("restore exactly the selected partner and measure a single-window recovery where the models disagreed", () => {
  const d = panels.replication,
    config = configuration(),
    base = prior(),
    model = loadModel();
  const team = streamTeam(514260, d, config.setup);
  const make = () => screening("paired", model, base);
  const screen = make();
  const controls = controlled("comparable", base, undefined, screen.guard);
  const { decision } = replayPolicy(
    team,
    d,
    "guarded",
    true,
    config,
    "joint",
    controls,
  );
  expect(controls.changes).toHaveLength(1);
  expect(controls.counts.selectedDrop).toBe(1);
  expect(screen.counts.singleFlexSelected).toBe(1);
  expect(screen.counts.singleFlexGained).toBe(0);
  expect(screen.counts.singleFlexForecastGain).toBeGreaterThanOrEqual(
    screen.counts.singleFlexForecastLoss,
  );
  const extra = { guard: () => make().guard, outcome: screen.outcome };
  const replay = paired(
    team,
    d,
    config,
    base,
    "comparable",
    decision,
    controls.changes,
    extra,
  );
  expect(replay).toMatchObject({ replays: 1, fourGained: 1, fourLost: 0 });
  expect(screen.counts.singleFlexGained).toBe(1);
  const x = controls.changes[0];
  expect(() =>
    paired(
      team,
      d,
      config,
      base,
      "comparable",
      decision,
      [{ ...x, opened: x.opened + 1 }],
      extra,
    ),
  ).toThrow();
  expect(() => screen.outcome(x, 0, null)).toThrow();
}, 120000);
