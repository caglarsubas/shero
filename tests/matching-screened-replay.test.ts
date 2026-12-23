import assert from "node:assert/strict";
import { beforeAll, expect, test } from "vitest";
import { incumbents } from "../scripts/matching-research/continuation-panels";
import { streamTeam } from "../scripts/matching-research/continuous-trial";
import { continuousWorld } from "../scripts/matching-research/continuous-world";
import {
  loadModel as previous,
  decide as priorDecision,
} from "../scripts/matching-research/immediate-model";
import {
  labels,
  train,
  withEvidence,
  type Row,
} from "../scripts/matching-research/screened-fit";
import { affected } from "../scripts/matching-research/screened-impact";
import {
  decide,
  loadModel,
  vector,
} from "../scripts/matching-research/screened-model";
import { panels, run } from "../scripts/matching-research/screened-panels";
import {
  collect,
  paced,
  partition,
  variable,
} from "../scripts/matching-research/screened-sample";

let prior: ReturnType<typeof incumbents>;
beforeAll(() => {
  prior = incumbents();
}, 180000);
test("vary only later arrivals, leaving the historical tape and default simulation intact", () => {
  const fixture = (volume?: Parameters<typeof continuousWorld>[3]) =>
    continuousWorld(1206780, "correlated", 20, volume).pool.w.tape;
  expect(fixture({ variable: false })).toEqual(fixture());
  const low = fixture({ variable: true, suffix: { after: 3, cap: 1 } }),
    high = fixture({ variable: true, suffix: { after: 3, cap: 5 } });
  const visible = (t: typeof low) => t.arrival.filter((a) => a <= 3);
  expect(visible(low)).toEqual(visible(high));
  expect(low.weeks.slice(0, 4)).toEqual(high.weeks.slice(0, 4));
  expect(low.arrival.filter((a) => a === 4)).toHaveLength(1);
  expect(high.arrival.filter((a) => a === 4)).toHaveLength(5);
  expect(() =>
    fixture({ variable: true, suffix: { after: -1, cap: 1 } }),
  ).toThrow();
  expect(() => partition("train", 1199996)).toThrow();
  expect(() => collect("train", 1200000, 3, prior.config)).toThrow();
}, 180000);
test("an on-time claimant does not excuse a future single-window miss, including in follow-up", () => {
  const [t] = collect("train", 1206780, 4, prior.config);
  const [x] = t.examples;
  assert(x.stress);
  expect(x.before).toBe(0);
  expect(x.after).toBe(0);
  expect(x.access.futureSingle.missed).toBe(1);
  expect(x.access.tail.missed).toBe(1);
  expect(labels(x, x.stress.low, x.stress.high)).toMatchObject({
    first: 1,
    future: 1,
    futureSingle: 1,
    low: 0,
    high: 0,
    unsafe: 1,
    harm: 0,
  });
}, 180000);
test("same nomination, stress-only loss and no access to future outcomes at the decision", () => {
  const i = 1210856,
    d = panels[partition("train", i)],
    m = loadModel(),
    old = previous();
  const [x] = collect("train", i, 4, prior.config)[0].examples;
  assert(x.stress);
  expect(labels(x, x.stress.low, x.stress.high)).toMatchObject({
    first: 0,
    low: 1,
    high: 0,
    unsafe: 1,
  });
  const r = decide("screened", m, old, d, paced(i), x);
  assert(r.f.q);
  const alt = {
    ...x,
    stress: null,
    access: affected(),
    before: 0,
    after: null,
    accepted: true,
    original: x.swap,
  };
  expect(decide("screened", m, old, d, paced(i), alt)).toEqual(r);
  expect(() => decide("screened", m, old, d, !paced(i), x)).toThrow();
  expect(() =>
    decide("screened", m, old, panels.standard, paced(i), x),
  ).toThrow();
}, 180000);
test("a passing proposal can switch with sufficient exact evidence while a failed screen cannot", () => {
  const i = 1203812,
    d = panels.standard,
    old = previous(),
    pace = paced(i);
  const [x] = collect("train", i, 4, prior.config)[0].examples;
  const f = priorDecision("fourWay", old, d, pace, x);
  expect(f.qualified).toBe(true);
  const xs: Row[] = Array.from({ length: 90 }, (_, team) => ({
    key: f.key,
    team,
    prior: f.f,
    y: vector((k) => +(k === "gain" || k === "safeGain")),
    access: affected(),
    low: affected(),
    high: affected(),
  }));
  const fit = train(xs.slice(0, 60), xs.slice(60));
  const m = withEvidence(fit, xs);
  const sparse = withEvidence(fit, []);
  const team = streamTeam(i, d, prior.config.setup, { variable: variable(i) });
  expect(decide("screened", sparse, old, d, pace, x).reason).toBe("sparse");
  const a = run(team, d, pace, "screened", m, old, prior);
  expect(a.result.counts).toMatchObject({
    swaps: 1,
    replays: 1,
    selectedWide: 0,
    claimDisplaced: 0,
    peopleRemoved: 0,
  });
  expect(a.trace[0]).toMatchObject({ action: "accept", before: 3, after: 3 });
  expect(a.trace[0].access).toEqual(x.access);
  const [other] = collect("train", 1200004, 4, prior.config);
  const [event] = other.examples;
  expect(event.stress).toBeNull();
  const rejected = decide("screened", m, old, d, other.pace, event);
  expect(rejected.qualified).toBe(false);
  expect(rejected.f.q).toBeNull();
}, 180000);
