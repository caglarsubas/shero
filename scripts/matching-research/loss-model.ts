import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyPlatt, predictLogistic } from "./multi-statistics";
import {
  dimensions,
  names,
  scopes,
  type Scope,
  type Vector,
} from "./loss-features";
import { stages } from "./loss-sample";
import type { Proof } from "./screened-model";
import { approval, design as prior } from "./slot-model";
import { keys } from "./continuation-model";
import { unit } from "./proposal-model";

export const design = {
  synthetic: true,
  version: 1,
  pace: true,
  stages,
  scopes,
  names,
  penalty: 4,
  event:
    "First offer later or absent by the fourth opening for this person under one partner compared with another",
  horizon:
    "Original path and union over original, thinner and denser future arrivals",
  existing: "Arrived no later than the decision in any of the four pools",
  future: "Admitted strictly after dispatch, with four observable openings",
  selection:
    "One independent evidence check per team at its first passing slot, then retain",
  labels: ["neither", "leftOnly", "rightOnly", "both"],
  ceilings: {
    member: prior.maxMember,
    future: prior.maxFuture,
    first: prior.maxFirst,
    immediate: prior.maxImmediate,
    harm: prior.maxHarm,
  },
  minGain: prior.minGain,
} as const;
export const file = new URL(
  "../../resources/docs/matching-research/loss-fit.json",
  import.meta.url,
);
export type Head = {
  weights: number[];
  platt: { slope: number; intercept: number };
};
export type Counts = {
  n: number;
  any: number;
  both: number;
  observedOnly: number;
  observedBoth: number;
};
export type Component = {
  any: Head;
  side: Head;
  train: Counts;
  calibrate: Counts;
};
export type Fit = Record<Scope, Component>;
export type Model = { fit: Fit; support: Record<string, Proof> };

export function checkCounts(t: Counts, k: Scope) {
  const { n, any, both, observedOnly, observedBoth } = t;
  assert(
    [n, any, both, observedOnly, observedBoth].every(
      (x) => Number.isSafeInteger(x) && x >= 0,
    ),
  );
  assert(
    any < n &&
      any > both &&
      observedOnly <= any - both &&
      observedBoth <= both * (k === "person" ? 1 : 2),
  );
}
export function validate({ fit, support }: Model) {
  assert.deepEqual(Object.keys(fit), [...scopes]);
  for (const k of scopes) {
    const m = fit[k];
    checkCounts(m.train, k);
    checkCounts(m.calibrate, k);
    const { spread, direction } = dimensions(k);
    for (const [h, n] of [
      [m.any, spread],
      [m.side, direction],
    ] as const) {
      assert(h.weights.length === n + 1 && h.weights.every(Number.isFinite));
      assert(unit(applyPlatt(h.platt, 0.5)));
    }
    assert(m.side.weights[0] === 0 && m.side.platt.intercept === 0);
  }
  for (const [key, proof] of Object.entries(support)) {
    const [count, role, size, ...context] = key.split("/").reverse();
    assert(keys.includes(context.reverse().join("/")));
    assert(
      ["one", "multiple"].includes(size) &&
        ["nominee", "alternative"].includes(role) &&
        ["alone", "choice"].includes(count),
    );
    if (size === "one") assert(role === "nominee" && count === "alone");
    assert(approval(proof) !== "invalid");
  }
}
export function loadModel(): Model {
  const r = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(r.design, design);
  validate(r.model);
  return r.model;
}
const smoothed = (n: number, d: number) => (n + 0.5) / (d + 1);
// Any disagreement is symmetric. Conditional direction is antisymmetric.
// Both branches can lose to the other through different arrival paths or
// different people. Never force those cases into a single winning side.
export function probabilities(m: Component, k: Scope, x: Vector) {
  const any = applyPlatt(m.any.platt, predictLogistic(m.any.weights, x.spread));
  const z = m.side.weights
    .slice(1)
    .reduce((v, w, i) => v + w * x.direction[i], 0);
  if (!Number.isFinite(z) || m.side.weights.length !== x.direction.length + 1)
    throw Error("INVALID_LOSS_DIRECTION");
  // Evaluate a common absolute margin and reflect once for exact reversal.
  const probability = applyPlatt(
    m.side.platt,
    predictLogistic([0, 1], [Math.abs(z)]),
  );
  const t = m.train;
  const both = any * smoothed(t.both, t.any);
  const larger = (any - both) * probability,
    smaller = (any - both) * (1 - probability);
  const leftOnly = z >= 0 ? larger : smaller,
    rightOnly = z >= 0 ? smaller : larger;
  const left = leftOnly + both,
    right = rightOnly + both;
  const visible = smoothed(t.observedOnly, t.any - t.both);
  const shared = smoothed(t.observedBoth, 2 * t.both);
  // A single person cannot be later on both sides of the same original tape.
  const common = both * (k === "person" ? Math.min(0.5, shared) : shared);
  return {
    neither: 1 - any,
    leftOnly,
    rightOnly,
    both,
    left,
    right,
    observedLeft: leftOnly * visible + common,
    observedRight: rightOnly * visible + common,
  };
}
export type Law = ReturnType<typeof probabilities>;
