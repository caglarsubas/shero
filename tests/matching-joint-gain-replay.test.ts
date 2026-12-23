import assert from "node:assert/strict";
import { test, expect, beforeAll } from "vitest";
import {
  cellKey,
  possible,
} from "../scripts/matching-research/continuation-model";
import { incumbents } from "../scripts/matching-research/continuation-panels";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import {
  evidence,
  withEvidence,
} from "../scripts/matching-research/joint-gain-fit";
import {
  context,
  loadModel,
  decide,
  forecast,
  path,
} from "../scripts/matching-research/joint-gain-model";
import { panels, run } from "../scripts/matching-research/joint-gain-panels";
import {
  collect,
  partition,
  paced,
} from "../scripts/matching-research/joint-gain-sample";

let prior: ReturnType<typeof incumbents>;
beforeAll(() => {
  prior = incumbents();
}, 180000);
test("resume the frozen policy after each abstention without borrowing a simultaneous decision or losing an earlier claim", () => {
  const i = 821228,
    d = panels[partition("train", i)],
    [b] = collect("train", i, 4, prior.config);
  expect(
    b.examples.map((e) => [
      e.week,
      e.pool,
      e.history.team,
      e.history.pool,
      e.history.claim,
    ]),
  ).toEqual([
    [22, 1, 0, 0, 0],
    [23, 3, 1, 0, 0],
    [24, 1, 2, 1, 1],
  ]);
  const result = prior.policy(
    streamTeam(i, d, prior.config.setup),
    d,
    "continuation",
    b.pace,
  );
  expect(result.counts.proposed).toBe(b.examples.length);
  expect(result.counts.postVeto).toBe(2);
  expect(result.counts.sameClaimVeto).toBe(1);
  expect(b.examples[1]).toMatchObject({ before: 0, after: 1, accepted: false });
}, 180000);
test("closed windows, future labels and unobserved outcomes cannot manufacture a timely gain", () => {
  const i = 820024,
    m = loadModel(),
    d = panels.standard,
    s = collect("train", i, 4, prior.config)[0].examples[0];
  expect(possible(s, "meeting")).toBe(false);
  const v = decide("jointGain", m, d, paced(i), s);
  expect(v.reason).toBe("closed");
  expect(v.f.gain).toBe(0);
  const changed = {
    ...s,
    accepted: true,
    after: 0,
    before: null,
    swap: { offer: true, meeting: true, opportunity: true },
  };
  expect(decide("jointGain", m, d, paced(i), changed)).toEqual(v);
}, 180000);
test("only direct evidence in the correct group can activate a genuine nomination and keep its original slot", () => {
  const i = 828172,
    d = panels[partition("train", i)],
    pace = paced(i),
    s = collect("train", i, 4, prior.config)[0].examples[0];
  const team = streamTeam(i, d, prior.config.setup);
  const m = withEvidence(loadModel().fit, []);
  const key = context(s, d, pace);
  expect(key).toBe("busy/paced/initial/flexFlex");
  const score = () => decide("jointGain", m, d, pace, s);
  expect(score().qualified).toBe(true);
  expect(score().reason).toBe("sparse");
  expect(() => decide("jointGain", m, panels.standard, pace, s)).toThrow();
  expect(() => decide("jointGain", m, d, !pace, s)).toThrow();
  const wrong = { ...s, pair: { ...s.pair, cell: "singleFlex" as const } };
  expect(() => decide("jointGain", m, d, pace, wrong)).toThrow();
  const good = evidence(
    Array.from({ length: 40 }, (_, team) => ({
      team,
      gain: true,
      harm: false,
      immediate: false,
    })),
  );
  for (const k of Object.keys(m.support)) if (k !== key) m.support[k] = good;
  expect(score().reason).toBe("sparse");
  const keep = run(team, d, pace, "retain", m, prior),
    abstain = run(team, d, pace, "jointGain", m, prior);
  expect(abstain.result.changes).toEqual(keep.result.changes);
  expect(abstain.result.counts).toEqual(keep.result.counts);
  m.support[key] = good;
  const changed = run(team, d, pace, "jointGain", m, prior);
  expect(changed.result.counts).toMatchObject({
    swaps: 1,
    replays: 1,
    selectedWide: 0,
    claimDisplaced: 0,
    peopleRemoved: 0,
  });
  expect(changed.trace).toMatchObject([
    { key, action: "accept", before: 2, after: 2 },
  ]);
  expect(changed.trace[0].gain).toBe(score().f.gain);
}, 180000);
test("group offsets affect the direct probability without changing the shared prediction, and the risk masses are disjoint", () => {
  const i = 828172,
    d = panels.busy,
    m = loadModel(),
    r = collect("train", i, 4, prior.config)[0].examples[0];
  const k = cellKey("initial", r.pair.cell, d, true);
  const base = forecast(m.fit, r, k, false),
    partial = forecast(m.fit, r, k);
  assert(partial.gain > 0 && partial.gain < 1);
  const logit = (p: number) => Math.log(p / (1 - p));
  expect(logit(partial.gain) - logit(base.gain)).toBeCloseTo(
    path(k).reduce((v, g) => v + m.fit.heads.gain.offsets[g].shift, 0),
    10,
  );
  expect(partial.immediate).toBeLessThanOrEqual(partial.harm);
  expect(partial.harm + partial.gain).toBeLessThanOrEqual(1);
  m.fit.heads.gain.offsets[k].shift += 1;
  expect(forecast(m.fit, r, k).gain).toBeGreaterThan(partial.gain);
  expect(forecast(m.fit, r, k, false)).toEqual(base);
}, 180000);
