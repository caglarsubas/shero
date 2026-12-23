import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { keys } from "../scripts/matching-research/continuation-model";
import {
  affected,
  followUp,
  record,
} from "../scripts/matching-research/screened-impact";
import {
  labels,
  proof,
  train,
  withEvidence,
  type Label,
  type Row,
} from "../scripts/matching-research/screened-fit";
import {
  authorize,
  coherent,
  design,
  file,
  gate,
  groups,
  loadModel,
  predict,
  targets,
  validateModel,
  vector,
} from "../scripts/matching-research/screened-model";
import { stages } from "../scripts/matching-research/screened-sample";
import { panels } from "../scripts/matching-research/screened-panels";
import { settings } from "../scripts/matching-research/claimant-sample";
const win = (): Label => ({
  before: 0,
  after: 0,
  access: affected(),
  original: { offer: false, meeting: false, opportunity: false },
  swap: { offer: true, meeting: false, opportunity: true },
});
const good = () => labels(win(), win(), win());
const row = (team: number, key = keys[0]): Row => ({
  team,
  key,
  prior: { immediate: 0.03, gain: 0.04, harm: 0.06 },
  y: good(),
  access: affected(),
  low: affected(),
  high: affected(),
});
test("misses, within-deadline delays and incomplete recovery are distinct even with other-pool gains", () => {
  const x = affected(),
    follow = followUp();
  const put = (old: number, next: number) =>
    record(x, 6, true, old, next, 5, false, 6, 10, follow);
  put(9, -1);
  put(7, 9);
  put(-1, 9);
  put(6, 6);
  expect(x.all).toEqual({
    people: 4,
    opportunities: 3,
    delayed: 1,
    missed: 1,
    gains: 1,
    recovered: 1,
  });
  for (const g of Object.values(x)) expect(g).toEqual(x.all);
  expect(follow).toEqual({ resolved: 1, incomplete: 1, unresolved: 0 });
  record(x, 7, true, 8, -1, 5, false, 6, 10, follow);
  expect(x.all.people).toBe(4);
  record(x, 1, false, 4, 9, 4, true, 6, 10, follow);
  expect(follow.unresolved).toBe(1);
  expect(x.future.people).toBe(4);
  expect(() => record(x, 3, false, 4, 6, 5, true, 6, 10)).toThrow();
});
test("one adverse branch blocks the safe gain even when the actual tape is favorable", () => {
  const alt = win();
  record(alt.access, 4, true, 4, -1, 3, true, 10, 18);
  expect(labels(win(), alt, win())).toMatchObject({
    first: 0,
    low: 1,
    high: 0,
    robust: 1,
    gain: 1,
    unsafe: 1,
    safeGain: 0,
    future: 0,
  });
  expect(labels(alt, alt, alt)).toMatchObject({
    first: 1,
    future: 1,
    futureSingle: 1,
    robust: 1,
  });
  const delay = { ...win(), after: 1 };
  expect(labels(win(), win(), delay)).toMatchObject({
    gain: 1,
    unsafe: 1,
    safeGain: 0,
    robust: 0,
  });
  expect(labels(delay, win(), win())).toMatchObject({
    immediate: 1,
    harm: 1,
    gain: 0,
  });
  expect(
    labels({ ...win(), before: null, after: null }, win(), win()).safeGain,
  ).toBe(0);
});
test("protect an individual first offer independently of aggregate gains and stress", () => {
  const q = { ...good(), gain: 0.5, safeGain: 0.5 };
  expect(gate("screened", q)).toBe("accept");
  const future = {
    ...q,
    first: 0.012,
    future: 0.012,
    robust: 0.012,
    unsafe: 0.012,
  };
  expect(gate("postRisk", future)).toBe("accept");
  expect(gate("firstGuard", future)).toBe("harm");
  const high = { ...q, high: 0.06, robust: 0.06, unsafe: 0.06 };
  expect(gate("firstGuard", high)).toBe("accept");
  expect(gate("screened", high)).toBe("harm");
  expect(gate("screened", { ...q, futureSingle: 0.2 })).toBe("decline");
  expect(gate("screened", { ...q, future: NaN })).toBe("decline");
  expect(gate("screened", { ...q, safeGain: 0 })).toBe("gain");
  expect(() => groups(keys[0], 0.06)).toThrow();
});
test("shrink held-out cells, retain coherent marginals and reject missing or contaminated evidence", () => {
  const xs = Array.from({ length: 60 }, (_, i) => row(i));
  const fit = train(xs.slice(0, 44), xs.slice(44));
  const f = predict(fit, keys[0], 0.03, 8);
  expect(coherent(f)).toBe(true);
  expect(f.gain).toBeGreaterThan(predict(fit, keys[0], 0.03, 0).gain);
  const m = withEvidence(fit, xs);
  validateModel(m);
  expect(authorize(m.support[keys[0]])).toBe("accept");
  expect(authorize(m.support[keys[1]])).toBe("sparse");
  expect(authorize(proof(xs.slice(0, 58)))).toBe("unsafe");
  expect(authorize(proof(xs.slice(0, 59)))).toBe("accept");
  const bad = row(0);
  bad.y = { ...good(), first: 1, future: 1, unsafe: 1, robust: 1, safeGain: 0 };
  const e = proof([...xs, bad, bad]);
  expect(e).toMatchObject({
    teams: 60,
    wins: 59,
    harms: 1,
    firstTeams: 1,
    futureTeams: 1,
  });
  expect(authorize(e)).toBe("unsafe");
  m.support[keys[0]].firstUpper = 0;
  expect(() => validateModel(m)).toThrow();
  expect(() => train([], xs)).toThrow();
});
test("independent sampling, evidence and evaluation ranges and held-out accuracy reconcile", () => {
  const ranges = [
    ...Object.values(stages).map((s) => [s.first, s.size * settings.length]),
    ...Object.values(panels).map((d) => [d.first, d.pools]),
  ].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < ranges.length; i++)
    expect(ranges[i][0]).toBeGreaterThanOrEqual(
      ranges[i - 1][0] + ranges[i - 1][1],
    );
  const m = loadModel(),
    saved = JSON.parse(readFileSync(file, "utf8"));
  expect(m.fit.cells.all.n).toBe(
    saved.counts.train.selected + saved.counts.calibrate.selected,
  );
  expect(saved.design).toEqual(design);
  for (const k of ["validate", "evidence"]) {
    const v = saved[k === "validate" ? "validation" : "evidence"].selected;
    assert(v);
    expect(v.n).toBe(saved.counts[k].selected);
    const p = vector((t) => v.measures[t].predicted / v.n);
    expect(p.future).toBeLessThanOrEqual(p.first);
    for (const t of targets)
      expect(v.measures[t].brier).toBeGreaterThanOrEqual(0);
  }
  const wrong = structuredClone(m);
  wrong.fit.cells.all.n++;
  expect(() => validateModel(wrong)).toThrow();
});
