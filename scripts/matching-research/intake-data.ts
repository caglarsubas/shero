import assert from "node:assert/strict";
import { settings } from "./claimant-sample";
import { validateInput, vectors } from "./loss-features";
import { label } from "./loss-fit";
import { probabilities, type Component } from "./loss-model";
import { panels } from "./loss-references";
import type { Input, Observed } from "./loss-sample";
import { teamSize } from "./shared-types";
import { optionFeatures } from "./slot-replay";
import { sum } from "./simulate";
import {
  condition,
  inclusion,
  selected,
  size,
  stages,
  type Sample,
  type Stage,
} from "./intake-sample";

export const regimes = ["steady", "variable"] as const;
export const cells = settings.flatMap((k) => regimes.map((v) => `${k}/${v}`));
export const types = ["switch", "partners"] as const;
export type Context = ReturnType<typeof condition>;
export const group = (c: Context) => `${c.panel}/${regimes[+c.variable]}`;
export function checkContext(input: Input, c: Context) {
  assert(settings.includes(c.panel) && typeof c.variable === "boolean");
  const design = panels[c.panel];
  assert(input.week < design.activeWeeks);
  for (const o of input.options) {
    assert(o.key.startsWith(`${c.panel}/paced/`));
    for (const [key, v] of [
      ["busy", design.busy],
      ["pressure", design.pressure],
      ["annual", design.activeWeeks === 52],
      ["open", o.open],
    ] as const)
      assert.equal(o.x[optionFeatures.indexOf(key)], +v);
  }
}
export function counts(input: Input) {
  return {
    open: input.options.filter((t) => t.open).length,
    qualified: input.options.filter((t) => t.qualified).length,
  };
}
export function verify(stage: Stage, rows: Sample[]) {
  assert.equal(rows.length, size(stage) / teamSize);
  for (const [i, r] of rows.entries()) {
    const expected = stages[stage].first + i * teamSize;
    assert.equal(r.id, expected);
    assert.deepEqual(
      { panel: r.panel, variable: r.variable },
      condition(stage, r.id),
    );
    const keep = r.census.filter((t) =>
      selected(stage, r.id, t.week, t.pool, t),
    );
    assert.equal(keep.length, r.slots.length);
    const ids = new Set<string>();
    let week = -1;
    for (const t of r.census) {
      const key = [t.week, t.pool].join("/");
      assert(
        !ids.has(key) &&
          Number.isInteger(t.pool) &&
          t.pool >= 0 &&
          t.pool < teamSize &&
          Number.isInteger(t.week) &&
          t.week >= 0 &&
          t.week >= week &&
          t.week < panels[r.panel].activeWeeks,
      );
      ids.add(key);
      week = t.week;
    }
    for (const [j, s] of r.slots.entries()) {
      const { input, outcomes, pairs } = s;
      validateInput(input);
      checkContext(input, r);
      assert.deepEqual(
        { week: input.week, pool: input.pool, ...counts(input) },
        keep[j],
      );
      const open = input.options.filter((t) => t.open).map((t) => t.index);
      assert.deepEqual(
        outcomes.map((t) => t.index),
        open,
      );
      assert.equal(
        new Set([s.old, s.claim, ...outcomes.map((t) => t.partner)]).size,
        open.length + 2,
      );
      assert.equal(pairs.length, open.length * (open.length + 1));
      for (const a of [0, ...open])
        for (const b of [0, ...open]) {
          if (a === b) continue;
          const t = label(s, a, b),
            other = label(s, b, a);
          assert(!t.futureSingle || t.future);
          assert(!t.actual.future || t.future);
          assert(!t.actual.futureSingle || (t.actual.future && t.futureSingle));
          assert(
            t.people.every(
              (k) => Number.isInteger(k) && k >= 0 && k < input.people.length,
            ),
          );
          assert(
            t.actual.people.every(
              (k) => t.people.includes(k) && !other.actual.people.includes(k),
            ),
          );
          if (!b) {
            const y = outcomes.find((o) => o.index === a)?.y;
            assert(y);
            assert.equal(y.robust, +(t.future || t.people.length > 0));
            assert.equal(y.future, +t.actual.future);
          }
        }
    }
  }
}
export function volume(rows: Sample[]) {
  const census = rows.flatMap((r) => r.census),
    kept = rows.flatMap((r) => r.slots);
  return {
    teams: rows.length,
    pools: rows.length * teamSize,
    slots: census.length,
    open: census.filter((t) => t.open).length,
    multiOpen: census.filter((t) => t.open >= 2).length,
    qualified: census.filter((t) => t.qualified).length,
    multiQualified: census.filter((t) => t.qualified >= 2).length,
    qualifiedPartners: sum(census.map((t) => t.qualified)),
    sampled: kept.length,
    sampledTeams: rows.filter((t) => t.slots.length > 0).length,
    multiTeams: rows.filter((t) => t.census.some((x) => x.qualified >= 2))
      .length,
    pairs: sum(kept.map((t) => t.pairs.length / 2)),
  };
}
export type Predictor = {
  cell: string;
  kind: (typeof types)[number];
  qualified: boolean;
  multiple: boolean;
  p: number;
};
export function profile(
  c: Context,
  input: Input,
  a: number,
  b: number,
  p: number,
): Predictor {
  const left = input.options.find((t) => t.index === a),
    right = input.options.find((t) => t.index === b);
  assert(left?.open && a !== b && (!b || right?.open));
  return {
    cell: group(c),
    kind: b ? "partners" : "switch",
    qualified: left.qualified && (!b || !!right?.qualified),
    multiple: counts(input).open >= 2,
    p,
  };
}
export type Case = Predictor & {
  team: number;
  weight: number;
  actual: number;
  y: number;
  single: number;
  priorActual: number;
};
export function examples(stage: Stage, data: Sample[], head: Component) {
  const rows: Case[] = [];
  for (const r of data)
    for (const s of r.slots) {
      const probability = inclusion(stage, counts(s.input));
      assert(probability > 0);
      for (const t of s.pairs) {
        if (!t.a) continue;
        const q = probabilities(
          head,
          "future",
          vectors(s.input, t.a, t.b).team,
        );
        rows.push({
          ...profile(r, s.input, t.a, t.b, q.left),
          team: r.id,
          weight: 1 / probability,
          actual: +t.actual.future,
          y: +t.future,
          single: +t.futureSingle,
          priorActual: q.observedLeft,
        });
      }
    }
  return rows;
}
export function exposure(s: Observed, a: number, b: number) {
  const x = label(s, a, b);
  return {
    existing: +!!x.people.length,
    future: +x.future,
    any: +(!!x.people.length || x.future),
    single: +x.futureSingle,
    originalFuture: +x.actual.future,
    delayed: x.actual.delayed,
    missed: x.actual.missed,
  };
}
