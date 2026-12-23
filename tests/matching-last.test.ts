import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  type collect,
  design,
} from "../scripts/matching-research/benchmark-last";
import { asOf } from "../scripts/matching-research/preference-fixtures";
import { day } from "../scripts/matching-research/optional-fixtures";
import { key, opening } from "../scripts/matching-research/returning-model";
import {
  inputs,
  histories,
  masks,
  settings,
} from "../scripts/matching-research/returning-replay";
import {
  check,
  controls,
  controlsByHand,
  finality,
  hand,
  play,
} from "../scripts/matching-research/last-model";
import { cases } from "../scripts/matching-research/last-replay";
test("a returning edge can change E's only opening in either direction", () => {
  const [a, b, c, d, e, f] = controlsByHand();
  for (const r of [a, b, c, d, e, f]) {
    const [wait, , , , both] = r.arms;
    if (r !== f) expect(both.complete).toEqual(wait.complete);
    expect(both.hidden).toEqual(wait.hidden);
  }
  expect(d.arms[2].complete).toEqual([["AC", "BD"], ["AE"]]);
  expect(d.arms[2].hidden).toEqual([["AB", "CD"], ["AC"]]);
  expect(e.arms[3].complete).toEqual([["AC", "BD"], ["AB"]]);
  expect(e.arms[3].hidden).toEqual([["AB", "CD"], ["AE"]]);
  expect(f.arms[4].complete).toEqual([["AC", "BD"], ["AE"]]);
});
test("missing, stale, duplicate and already offered records cannot establish finality", () => {
  const { complete, calendar } = hand("both", "none");
  const earlier = opening(complete, calendar[0], new Set(), asOf, 2, "wait");
  const history = { ...earlier, week: 0 };
  const now = opening(
    complete,
    calendar[1],
    new Set(),
    asOf + 7 * day,
    2,
    "protected",
  );
  expect(
    check(now, finality(1, 2, [history], now.graph), "both").replacements,
  ).toBe(2);
  for (const log of [
    [],
    [history, history],
    [{ ...history, week: 1 }],
    [{ ...history, graph: [...history.graph, history.graph[2]] }],
    [{ ...history, selected: now.selected }],
  ]) {
    expect(
      check(now, finality(1, 2, log, now.graph), "both").replacements,
    ).toBe(0);
  }
  expect(
    check(now, finality(1, null, [history], now.graph), "both").replacements,
  ).toBe(0);
  const prior = opening(
    complete,
    calendar[1],
    new Set(now.selected.map(key)),
    asOf,
    2,
    "protected",
  );
  expect(prior.replacements).toBe(0);
});
test("review uses current two-way permissions and ignores optional evidence behind a revocation", () => {
  for (const side of ["left", "right"] as const) {
    for (const fault of [
      { block: true },
      { eligible: false },
      { reason: false },
      { pass: true },
      { firm: false },
      { hold: true },
      { until: asOf + 7 * day },
    ]) {
      const { complete, calendar } = hand("both", "none");
      const link = calendar[1][2];
      calendar[1][2] = { ...link, [side]: { ...link[side], ...fault } };
      const r = play(complete, calendar, 2, "returning", "both")[1];
      expect(r.graph.map(key)).not.toContain(key(link));
      expect(r.replacements).toBe(0);
    }
  }
  const { complete, calendar } = hand("both", "none");
  const fact = complete[6].facts.marriage;
  assert(fact);
  fact.revoked = true;
  Object.defineProperty(fact, "value", {
    get() {
      throw Error("forbidden");
    },
  });
  const facts: Partial<(typeof complete)[6]["facts"]> = complete[6].facts;
  delete facts.children;
  delete facts.exclusivity;
  expect(play(complete, calendar, 2, "returning", "both")[1].replacements).toBe(
    0,
  );
  expect(fact.revoked).toBe(true);
});
test("a third appearance invalidates the two-appearance argument", () => {
  const { complete, calendar } = hand("both", "AC");
  const outcome = (rule: "both" | "wait") =>
    play(complete, calendar, 2, "returning", rule)[2].selected.map(key);
  expect(outcome("both")).not.toEqual(outcome("wait"));
  // This fabricated violation is why unknown limits must abstain.
  const r = opening(complete, calendar[1], new Set(), asOf, 2, "protected");
  expect(check(r, finality(1, null, [], r.graph), "both").replacements).toBe(0);
});
test("replay the two distinct previously failing pools without including them in confirmation", () => {
  for (const [index, loss] of [
    [1120010, 4],
    [1120148, 1],
  ]) {
    expect(index).toBeLessThan(design.first);
    const samples = cases(inputs(index), "returning", 5);
    expect(samples[0][1].vsWait.counts.all.firstLoss).toBe(loss);
    for (const arms of samples) {
      const v = arms[4];
      expect(
        v.vsWait.counts.all.firstLoss + v.vsWait.graphs + v.vsWait.timing,
      ).toBe(0);
      expect(v.vsFull.timing).toBe(0);
    }
  }
});
test("all four fixed-capacity panels separate population and switch-conditional uncertainty", () => {
  for (const s of Object.keys(settings))
    for (const h of histories) {
      const p: ReturnType<typeof collect> = JSON.parse(
        readFileSync(
          new URL(
            `../resources/docs/matching-research/last-${s}-${h}.json`,
            import.meta.url,
          ),
          "utf8",
        ),
      );
      expect(p.design).toEqual(design);
      expect(p.panel.map((v) => v.mask)).toEqual(masks);
      for (const v of p.panel) {
        expect(v.arms.map((r) => r.k)).toEqual(controls);
        const [wait, prior, , , both] = v.arms;
        for (const r of v.arms) {
          expect(r.stats.minutes + 15 * r.stats.unfilled).toBe(p.budget);
          for (const [g, b] of Object.entries(r.benefit)) {
            expect(b.people).toBe(r.vsWait.access[g].people);
            expect(b.people).toBe(r.vsFull.access[g].people);
            expect(b.people).toBe(both.benefit[g].people);
          }
          expect(r.vsWait.switched.pools).toBe(r.switched);
          expect(r.vsWait.switched.firstUpper95 === null).toBe(!r.switched);
          expect(r.benefit.all.strict).toBeLessThanOrEqual(r.stats.strict);
          expect(r.benefit.all.actual).toBeGreaterThanOrEqual(
            r.benefit.all.strict,
          );
        }
        if (h === "fixed") expect(both.stats).toEqual(prior.stats);
        expect(both.stats.minutes).toBe(wait.stats.minutes);
        expect(both.vsWait.access.all.firstRecovery).toBeNull();
        expect(both.vsWait.access.all.directionalLoss).toBe(0);
        for (const c of [both.vsWait, both.vsFull]) {
          expect(c.graphPools + c.all.timing + c.all.first).toBe(0);
          expect(c.firstDivergence).toBeNull();
        }
      }
    }
});
