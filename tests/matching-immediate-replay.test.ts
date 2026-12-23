import assert from "node:assert/strict";
import { test, expect, beforeAll } from "vitest";
import {
  cellKey,
  possible,
} from "../scripts/matching-research/continuation-model";
import { incumbents } from "../scripts/matching-research/continuation-panels";
import { individualNames } from "../scripts/matching-research/counterfactual-state";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { evidence } from "../scripts/matching-research/joint-gain-fit";
import { run as priorRun } from "../scripts/matching-research/joint-gain-panels";
import {
  loadModel as previous,
  context,
  path,
} from "../scripts/matching-research/joint-gain-model";
import { withEvidence } from "../scripts/matching-research/immediate-fit";
import {
  loadModel,
  decide,
  forecast,
} from "../scripts/matching-research/immediate-model";
import { panels, run } from "../scripts/matching-research/immediate-panels";
import {
  collect,
  partition,
  paced,
} from "../scripts/matching-research/immediate-sample";

let prior: ReturnType<typeof incumbents>;
beforeAll(() => {
  prior = incumbents();
}, 180000);
test("resume the frozen policy after each abstention without borrowing a simultaneous decision or losing an earlier claim", () => {
  const i = 950620,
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
    [20, 1, 0, 0, 0],
    [23, 2, 1, 0, 0],
    [25, 2, 2, 1, 1],
  ]);
  const { result } = priorRun(
    streamTeam(i, d, prior.config.setup),
    d,
    b.pace,
    "jointGain",
    previous(),
    prior,
  );
  expect(result.counts.proposed).toBe(b.examples.length);
  expect(result.counts.postVeto).toBe(2);
  expect(result.counts.sameClaimVeto).toBe(1);
  expect(b.examples[1]).toMatchObject({ before: 4, after: 4, accepted: false });
}, 180000);
test("closed windows, future labels and unobserved outcomes cannot manufacture a timely gain", () => {
  const i = 950000,
    m = loadModel(),
    d = panels.standard,
    s = collect("train", i, 4, prior.config)[0].examples[0];
  expect(possible(s, "meeting")).toBe(false);
  const v = decide("fourWay", m, d, paced(i), s);
  expect(v.reason).toBe("closed");
  expect(v.f.gain).toBe(0);
  const changed = {
    ...s,
    accepted: true,
    after: 0,
    before: null,
    swap: { offer: true, meeting: true, opportunity: true },
  };
  expect(decide("fourWay", m, d, paced(i), changed)).toEqual(v);
}, 180000);
test("only direct evidence in the correct group can activate a genuine nomination and keep its original slot", () => {
  const i = 954324,
    d = panels[partition("train", i)],
    pace = paced(i),
    s = collect("train", i, 4, prior.config)[0].examples[0];
  const team = streamTeam(i, d, prior.config.setup);
  const m = withEvidence(loadModel().fit, []);
  const key = context(s, d, pace);
  expect(key).toBe("busy/paced/initial/singleFlex");
  const score = () => decide("fourWay", m, d, pace, s);
  expect(score().qualified).toBe(true);
  expect(score().reason).toBe("sparse");
  expect(() => decide("fourWay", m, panels.standard, pace, s)).toThrow();
  expect(() => decide("fourWay", m, d, !pace, s)).toThrow();
  const wrong = { ...s, pair: { ...s.pair, cell: "flexFlex" as const } };
  expect(() => decide("fourWay", m, d, pace, wrong)).toThrow();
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
    abstain = run(team, d, pace, "fourWay", m, prior);
  expect(abstain.result.changes).toEqual(keep.result.changes);
  expect(abstain.result.counts).toEqual(keep.result.counts);
  m.support[key] = good;
  const changed = run(team, d, pace, "fourWay", m, prior);
  expect(changed.result.counts).toMatchObject({
    swaps: 1,
    replays: 1,
    selectedWide: 0,
    claimDisplaced: 0,
    peopleRemoved: 0,
  });
  expect(changed.trace).toMatchObject([
    { key, action: "accept", before: 8, after: 8 },
  ]);
  expect(changed.trace[0].gain).toBe(score().f.gain);
}, 180000);
test("group offsets affect the direct probability without changing the shared prediction, and the risk masses are disjoint", () => {
  const i = 954324,
    d = panels.busy,
    m = loadModel(),
    r = collect("train", i, 4, prior.config)[0].examples[0];
  const k = cellKey("initial", r.pair.cell, d, true);
  const base = forecast(m.fit, r, k, "global"),
    partial = forecast(m.fit, r, k);
  assert(partial.gain > 0 && partial.gain < 1);
  const logit = (p: number) => Math.log(p / (1 - p));
  expect(
    logit(1 - partial.mass.neither) - logit(1 - base.mass.neither),
  ).toBeCloseTo(
    path(k).reduce((v, g) => v + m.fit.heads.any.offsets[g].shift, 0),
    10,
  );
  expect(partial.immediate).toBeLessThanOrEqual(partial.harm);
  expect(partial.harm + partial.gain).toBeLessThanOrEqual(1);
  const { mass, conditional: c, scores } = partial;
  expect(scores.now.difference).toBe(mass.replacementOnly - mass.originalOnly);
  expect(partial.immediate).toBe(mass.originalOnly);
  expect(c.originalOnly.gain).toBe(0);
  expect(c.originalOnly.harm).toBe(1);
  expect(c.replacementOnly.gain).toBe(c.replacementOnly.improved);
  expect(c.both.gain).toBe(c.both.improved);
  expect(partial.gain).toBeCloseTo(
    mass.both * c.both.gain +
      mass.replacementOnly * c.replacementOnly.gain +
      mass.neither * c.neither.gain,
    12,
  );
  expect(forecast(m.fit, r, k, "independent").conditional).toEqual(c);
  const future = {
    ...r,
    accepted: true,
    before: 0,
    after: 8,
    swap: r.original,
    original: r.swap,
  };
  expect(forecast(m.fit, future, k)).toEqual(partial);
  m.fit.heads.any.offsets[k].shift += 1;
  expect(forecast(m.fit, r, k).mass.neither).toBeLessThan(partial.mass.neither);
  expect(forecast(m.fit, r, k, "global")).toEqual(base);
}, 180000);
test("a prior offer leaves only meeting gains open in every branch, and the fourth decision closes both", () => {
  const i = 954324,
    m = loadModel(),
    d = panels.busy;
  const s = collect("train", i, 4, prior.config)[0].examples[0];
  const key = context(s, d, paced(i));
  s.partner[individualNames.indexOf("priorOffers")] = 1;
  const f = forecast(m.fit, s, key);
  for (const x of Object.values(f.conditional)) {
    expect(x.offer).toBe(0);
    expect(x.meeting).toBe(x.improved);
  }
  expect(f.meeting).toBeGreaterThan(0);
  s.partner[individualNames.indexOf("within28")] = 0;
  const closed = decide("fourWay", m, d, paced(i), s);
  expect(closed.reason).toBe("closed");
  expect(closed.f).toMatchObject({
    gain: 0,
    offer: 0,
    meeting: 0,
    improved: 0,
  });
  expect(closed.f.immediate).toBeGreaterThan(0);
}, 180000);
