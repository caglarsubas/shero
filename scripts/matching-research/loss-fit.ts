import assert from "node:assert/strict";
import { settings } from "./claimant-sample";
import {
  validateInput,
  vectors,
  scopes,
  type Scope,
  type Vector,
} from "./loss-features";
import {
  checkCounts,
  design,
  validate,
  type Component,
  type Fit,
} from "./loss-model";
import {
  partition,
  stages,
  type Stage,
  type Sample,
  type Observed,
  type Contrast,
} from "./loss-sample";
import { fitLogistic, fitPlatt, predictLogistic } from "./multi-statistics";
import { variable } from "./screened-sample";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";

export function verify(stage: Stage, rows: Sample[]) {
  const s = stages[stage];
  assert.equal(rows.length, (settings.length * s.size) / teamSize);
  for (const [j, r] of rows.entries()) {
    assert.equal(r.id, s.first + j * teamSize);
    assert.equal(r.panel, partition(stage, r.id));
    assert.equal(r.variable, variable(r.id));
    const seen = new Set<string>();
    for (const slot of r.slots) {
      const { input, pairs, outcomes, claim, old } = slot;
      const key = [input.week, input.pool].join("/");
      assert(!seen.has(key));
      seen.add(key);
      validateInput(input);
      const ids = [0, ...input.options.map((t) => t.index)];
      assert.equal(pairs.length, ids.length * (ids.length - 1));
      assert.deepEqual(
        outcomes.map((t) => t.index),
        ids.slice(1),
      );
      assert.equal(
        new Set([old, claim, ...outcomes.map((t) => t.partner)]).size,
        ids.length + 1,
      );
      for (const a of ids)
        for (const b of ids) {
          if (a === b) continue;
          const q = label(slot, a, b),
            z = label(slot, b, a);
          assert(
            q.people.every(
              (i) => Number.isInteger(i) && i >= 0 && i < input.people.length,
            ),
          );
          assert.equal(new Set(q.people).size, q.people.length);
          assert(
            q.actual.people.every(
              (i) => q.people.includes(i) && !z.actual.people.includes(i),
            ),
          );
          assert(!q.actual.future || q.future);
          assert(!q.futureSingle || q.future);
          assert.equal(
            q.actual.missed + q.actual.delayed > 0,
            q.actual.future || q.actual.people.length > 0,
          );
        }
    }
  }
}
export function volume(rows: Sample[]) {
  const s = rows.flatMap((t) => t.slots),
    oo = s.flatMap((t) => t.input.options);
  const count = (open: boolean, qualified: boolean) =>
    s.filter(
      (t) =>
        t.input.options.filter(
          (v) => (!open || v.open) && (!qualified || v.qualified),
        ).length >= 2,
    ).length;
  const n = (t: Observed) => t.input.options.length;
  const pairs = (t: Observed) => (n(t) * (n(t) + 1)) / 2;
  return {
    teams: rows.length,
    pools: rows.length * teamSize,
    exposed: rows.filter((r) => r.slots.length > 0).length,
    slots: s.length,
    alternatives: oo.length,
    open: oo.filter((o) => o.open).length,
    qualified: oo.filter((o) => o.qualified).length,
    multi: count(false, false),
    multiOpen: count(true, false),
    multiPass: count(true, true),
    pairs: sum(s.map(pairs)),
    alternativesOnly: sum(s.map((t) => pairs(t) - n(t))),
    personPairs: sum(s.map((t) => pairs(t) * t.input.people.length)),
    people: sum(
      rows.map(
        (r) =>
          new Set(
            r.slots.flatMap((t) =>
              t.input.people.map((p) => [p.pool, p.id].join("/")),
            ),
          ).size,
      ),
    ),
  };
}
export function label(s: Observed, a: number, b: number) {
  const r = s.pairs.find((y) => y.a === a && y.b === b);
  if (!r) throw Error("INCOMPLETE_LOSS_PAIR");
  return r;
}
export function event(
  k: Scope,
  r: Pick<Contrast, "people" | "future">,
  i: number,
) {
  if (k === "future") return r.future;
  if (k === "existing") return r.people.length > 0;
  if (!Number.isInteger(i) || i < 0) throw Error("INVALID_PERSON_INDEX");
  return r.people.includes(i);
}
export function unordered(s: Observed) {
  return s.pairs
    .filter((x) => x.a < x.b)
    .map((left) => ({ left, right: label(s, left.b, left.a) }));
}
export type Example = Vector & {
  left: boolean;
  right: boolean;
  observedLeft: boolean;
  observedRight: boolean;
};
export function examples(k: Scope, rows: Sample[]): Example[] {
  const all: Example[] = [];
  for (const t of rows)
    for (const s of t.slots)
      for (const { left, right } of unordered(s)) {
        const x = vectors(s.input, left.a, left.b);
        const add = (i: number, v: Vector) =>
          all.push({
            ...v,
            left: event(k, left, i),
            right: event(k, right, i),
            observedLeft: event(k, left.actual, i),
            observedRight: event(k, right.actual, i),
          });
        if (k === "person")
          s.input.people.forEach((p, i) => {
            add(i, x.person(p));
          });
        else add(-1, x.team);
      }
  return all;
}
export function counts(xs: Example[]) {
  let any = 0,
    both = 0,
    observedOnly = 0,
    observedBoth = 0;
  for (const r of xs) {
    assert((!r.observedLeft || r.left) && (!r.observedRight || r.right));
    const n = +r.observedLeft + +r.observedRight;
    any += +(r.left || r.right);
    if (r.left && r.right) {
      both++;
      observedBoth += n;
    } else observedOnly += n;
  }
  return { n: xs.length, any, both, observedOnly, observedBoth };
}
// Each unordered pair contributes once. Mirror exclusive cases with the
// same total objective (including double penalty) to force a zero intercept.
export function component(k: Scope, t: Example[], c: Example[]): Component {
  const train = counts(t),
    calibrate = counts(c);
  checkCounts(train, k);
  checkCounts(calibrate, k);
  const union = (xs: Example[]) =>
    xs.map((r) => ({ features: r.spread, label: r.left || r.right }));
  const mirror = (xs: Example[]) =>
    xs.flatMap((r) =>
      r.left === r.right
        ? []
        : [
            { features: r.direction, label: r.left },
            { features: r.direction.map((x) => -x), label: r.right },
          ],
    );
  function estimate(f: typeof union, odd: boolean) {
    const weights = fitLogistic(f(t), design.penalty * (odd ? 2 : 1));
    if (odd) weights[0] = 0;
    const platt = fitPlatt(
      f(c).map((r) => ({
        score: predictLogistic(weights, r.features),
        label: r.label,
      })),
    );
    if (odd) platt.intercept = 0;
    return { weights, platt };
  }
  return {
    any: estimate(union, false),
    side: estimate(mirror, true),
    train,
    calibrate,
  };
}
export function trainModel(train: Sample[], calibrate: Sample[]) {
  verify("train", train);
  verify("calibrate", calibrate);
  const fit = Object.fromEntries(
    scopes.map((k) => [
      k,
      component(k, examples(k, train), examples(k, calibrate)),
    ]),
  ) as Fit;
  validate({ fit, support: {} });
  return fit;
}
