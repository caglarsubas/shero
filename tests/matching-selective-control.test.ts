import assert from "node:assert/strict";
import { test, expect } from "vitest";
import { configuration } from "../scripts/matching-research/arrival-panels";
import {
  controlled,
  type Switch,
} from "../scripts/matching-research/claimant-control";
import { loadModel as loadPrior } from "../scripts/matching-research/claimant-model";
import { compareSwitch } from "../scripts/matching-research/claimant-probe";
import { featureNames } from "../scripts/matching-research/claimant-sample";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import {
  loadModel as oldModel,
  cells,
  groups,
} from "../scripts/matching-research/paired-model";
import {
  review,
  replayVetoes,
} from "../scripts/matching-research/selective-control";
import { extend } from "../scripts/matching-research/selective-evidence";
import { support } from "../scripts/matching-research/selective-fit";
import type { Model } from "../scripts/matching-research/selective-model";
import { panels } from "../scripts/matching-research/selective-panels";
import {
  collect,
  nominations,
} from "../scripts/matching-research/selective-sample";
import { replayPolicy } from "../scripts/matching-research/standby-panels";

test("training labels come only from selected changes, including a delayed recovery", () => {
  const [t] = collect("train", 530004, 4);
  expect(t.eligible).toBe(3);
  expect(t.examples.map((r) => [r.before, r.after])).toEqual([
    [0, 1],
    [11, 11],
  ]);
  expect(t.pace).toBe(true);
  for (const r of t.examples) {
    expect(r.base.rank - r.other.rank).toBeLessThanOrEqual(0.05 + 1e-12);
    expect(r.base.x[featureNames.indexOf("partnerLimited")]).toBe(0);
    expect(r.base.x[featureNames.indexOf("claimLimited")]).toBe(
      r.other.x[featureNames.indexOf("claimLimited")],
    );
  }
}, 180000);

test("a nomination must come from a funded claim and must add protected access", () => {
  const first = { id: 1, arrival: 0, oneWindow: false, rank: 30 };
  const alternate = { id: 2, arrival: 0, oneWindow: false, rank: 29.99 };
  const m = {
    pool: 0,
    opened: 1,
    kind: "renew" as const,
    claim: { id: 0, arrival: 0, oneWindow: true },
    partners: [first, alternate],
  };
  let visits = 0;
  const guard = nominations(() => {
    visits++;
    return false;
  });
  const change = {
    week: 5,
    pool: 0,
    id: 0,
    opened: 1,
    old: 1,
    next: 2,
    initial: { rank: 30, probability: { now: 0, next: 0, four: 0, end: 0 } },
    chosen: { rank: 29.99, probability: { now: 0, next: 0, four: 0, end: 0 } },
  };
  const read = () => featureNames.map(() => 0);
  expect(guard.allow(m, 1, 5, read, [])).toBe(false);
  expect(guard.allow(m, 1, 5, read, [{ pool: 0, index: 0 }])).toBe(true);
  expect(visits).toBe(0);
  assert(guard.review);
  expect(() => guard.review?.(change, m, 1, read)).toThrow();
  alternate.arrival = 4;
  expect(guard.review(change, m, 1, read)).toBe(false);
  expect(visits).toBe(1);
  first.oneWindow = true;
  expect(() => guard.review?.(change, m, 1, read)).toThrow();
  expect(visits).toBe(1);
});

// Make the point predictions favorable for every proposal. Only the
// independent evidence then determines the action in this fixture.
function fixture(): Model {
  const recovery = oldModel(),
    immediate = structuredClone(recovery.change.now);
  recovery.win.platt = { slope: 0, intercept: 1 };
  immediate.platt = { slope: 0, intercept: -5 };
  for (const k of groups) {
    recovery.win.offsets[k].shift = 0;
    immediate.offsets[k].shift = 0;
  }
  return { recovery, immediate, support: support([]) };
}
test("abstention keeps the original dispatch, one forced replay measures the lost week and no other change is forced", () => {
  const config = configuration(),
    prior = loadPrior(),
    model = fixture();
  const d = panels.standard,
    team = streamTeam(530004, d, config.setup);
  const run = (model: Model, force?: Switch) => {
    const screen = review("selective", model, prior, force);
    const ctrl = controlled("comparable", prior, undefined, screen.guard);
    const { decision } = replayPolicy(
      team,
      d,
      "guarded",
      true,
      config,
      "joint",
      ctrl,
    );
    screen.check();
    return { decision, screen, ctrl };
  };
  const a = run(model);
  expect(a.ctrl.changes).toHaveLength(0);
  expect(a.screen.counts.sparseCount).toBeGreaterThan(0);
  const x = a.screen.refused[0];
  const b = run(model, x);
  expect(b.ctrl.changes).toEqual([x]);
  expect(compareSwitch(x, a.decision, b.decision)).toEqual({
    before: 0,
    after: 1,
  });
  expect(() =>
    compareSwitch({ ...x, old: x.next }, a.decision, b.decision),
  ).toThrow();
  expect(() => run(model, { ...x, opened: x.opened - 1 })).toThrow();
  const priorTickets = a.decision.weeks[x.week].tickets.map((t) => ({ ...t }));
  replayVetoes(team, d, config, prior, model, a.decision, a.screen);
  expect(a.screen.counts.sparseNowLoss).toBeGreaterThanOrEqual(1);
  expect(a.screen.counts.sparseReplays).toBe(a.screen.refused.length);
  expect(a.decision.weeks[x.week].tickets).toEqual(priorTickets);
  expect(() => a.screen.outcome(x, 0, 1)).toThrow();
  const evidence = support(
    cells.flatMap((cell) =>
      Array.from({ length: 30 }, (_, team) => ({ team, cell, lost: false })),
    ),
  );
  const c = run({ ...model, support: evidence });
  expect(c.ctrl.changes).toHaveLength(2);
  expect(c.screen.counts.eligibleComparisons).toBe(3);
  expect(c.screen.refused).toHaveLength(0);
  expect(
    c.ctrl.counts.claimDisplaced +
      c.ctrl.counts.selectedWide +
      c.ctrl.counts.selectedDownBand,
  ).toBe(0);
}, 240000);

test("extra evidence changes which proposals get labels without changing optimizer decisions", () => {
  const model = fixture();
  const [all] = extend(630024, 4, model);
  expect(all.nominated).toBe(2);
  expect(all.examples).toHaveLength(2);
  model.immediate.platt.intercept = 5;
  const [none] = extend(630024, 4, model);
  expect(none).toEqual({ ...all, examples: [] });
  expect(() => collect("extension", 630024, 4)).toThrow(
    "INVALID_NOMINATION_FILTER",
  );
  expect(() => collect("validate", 590000, 4, () => true)).toThrow(
    "INVALID_NOMINATION_FILTER",
  );
}, 240000);
