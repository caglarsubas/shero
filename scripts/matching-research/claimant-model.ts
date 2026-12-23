import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  featureNames,
  settings,
  stages,
  type Example,
} from "./claimant-sample";
import { predictLogistic, applyPlatt, type fitPlatt } from "./multi-statistics";
import { unit } from "./proposal-model";
import { seed } from "./simulate";

export const horizons = ["now", "next", "four", "end"] as const;
export type Horizon = (typeof horizons)[number];
export type Chances = Record<Horizon, number>;
export type Model = Record<
  Horizon,
  { weights: number[]; platt: ReturnType<typeof fitPlatt> }
>;
export const design = {
  version: 1,
  synthetic: true,
  seed,
  settings,
  stages,
  featureNames,
  horizons,
  penalty: 4,
  label: "first offer closing the funded person's original claim",
  assignment:
    "random eligible partner when the incumbent is unprotected, same claimant and dispatch order",
  clock: "decision week, next week, fourth weekly decision, end of follow-up",
} as const;
export const file = new URL(
  "../../resources/docs/matching-research/claimant-fit.json",
  import.meta.url,
);
export function loadModel(): Model {
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(saved.design, design);
  validateModel(saved.model);
  return saved.model;
}
export function validateModel(model: Model) {
  for (const k of horizons) {
    const { weights, platt } = model[k];
    if (
      weights.length !== featureNames.length + 1 ||
      !weights.every(Number.isFinite)
    )
      throw new Error("INVALID_CLAIMANT_FIT");
    applyPlatt(platt, 0.5);
  }
}
export function served(delay: Example["delay"], k: Horizon) {
  if (delay === null) return false;
  if (!Number.isSafeInteger(delay) || delay < 0)
    throw new Error("INVALID_OFFER_DELAY");
  return delay < { now: 1, next: 2, four: 4, end: Infinity }[k];
}
export function validateChances(p: Chances) {
  if (
    !horizons.every((k, i) => unit(p[k]) && (!i || p[k] >= p[horizons[i - 1]]))
  )
    throw new Error("INVALID_CLAIMANT_PROBABILITY");
}
// Discrete hazards condition on a claim having had no offer so far.
// A withdrawal remains a non-recovery in every later interval.
export function chances(model: Model, x: number[], calibrated = true) {
  if (x.length !== featureNames.length || !x.every(unit))
    throw new Error("INVALID_CLAIMANT_FEATURES");
  const result = {} as Chances;
  let probability = 0;
  for (const k of horizons) {
    const { weights, platt } = model[k];
    const raw = predictLogistic(weights, x);
    probability +=
      (1 - probability) * (calibrated ? applyPlatt(platt, raw) : raw);
    result[k] = probability;
  }
  validateChances(result);
  return result;
}
