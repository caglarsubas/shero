import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyPlatt, predictLogistic, type fitPlatt } from "./multi-statistics";
import { outcomes, stages, type Outcome } from "./proposal-pairs";
import { names, validateInputs, type Input } from "./proposal-state";
import { seed } from "./simulate";

export const regions = [
  "standard",
  "busy",
  "pressure",
  "annual",
  "annualPressure",
] as const;
export type Region = (typeof regions)[number];
export function region(x: number[]): Region {
  return x[names.indexOf("pressure")]
    ? x[names.indexOf("annual")]
      ? "annualPressure"
      : "pressure"
    : x[names.indexOf("annual")]
      ? "annual"
      : x[names.indexOf("busy")]
        ? "busy"
        : "standard";
}

export const percentiles = {
  access: 0.95,
  repeat: 0.92,
  meeting: 0.95,
  recovery: 0.95,
};
export const modelDesign = {
  version: 1,
  seed,
  synthetic: true,
  features: names,
  outcomes,
  stages,
  behavior: "deadlineReserve",
  intervention: "submit an eligible proposal versus skip before staffing",
  penalty: 5,
  offsetPenalty: 12,
  percentiles,
} as const;
export type Scores = Record<Outcome, number>;
export type Models = Record<
  Outcome,
  { weights: number[]; platt: ReturnType<typeof fitPlatt>; rate: number }
>;
export type Offsets = Record<Region, Scores>;
export type Limits = Record<keyof typeof percentiles, number>;
export type Model = { models: Models; limits: Record<Region, Limits> };
export const file = new URL(
  "../../resources/docs/matching-research/proposal-fit.json",
  import.meta.url,
);
export const correctionFile = new URL(
  "../../resources/docs/matching-research/proposal-selection.json",
  import.meta.url,
);
export const unit = (x: number) => Number.isFinite(x) && x >= 0 && x <= 1;
export function validateModel(m: Model) {
  for (const k of outcomes) {
    const { weights, platt, rate } = m.models[k];
    assert(
      weights.length === names.length + 1 &&
        weights.every(Number.isFinite) &&
        unit(rate),
    );
    applyPlatt(platt, 0.5);
  }
  for (const g of regions)
    for (const k of Object.keys(percentiles) as (keyof Limits)[])
      assert(unit(m.limits[g][k]));
}
export function loadModel(): Model {
  const data = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(data.design, modelDesign);
  validateModel(data);
  return { models: data.models, limits: data.limits };
}
export function loadOffsets(): Offsets {
  const data = JSON.parse(readFileSync(correctionFile, "utf8"));
  assert.deepEqual(data.design, modelDesign);
  for (const g of regions)
    for (const k of outcomes) {
      const v = data.offsets[g][k];
      assert(Number.isFinite(v) && Math.abs(v) <= 1.5);
    }
  return data.offsets;
}

export function shift(p: number, offset: number) {
  if (!unit(p) || !Number.isFinite(offset) || Math.abs(offset) > 1.5)
    throw new Error("INVALID_OFFSET");
  if (offset === 0 || p === 0 || p === 1) return p;
  return p / (p + (1 - p) * Math.exp(-offset));
}
export function predict(
  x: number[],
  models: Models,
  offsets?: Offsets,
): Scores {
  validateInputs(x);
  const correction = offsets?.[region(x)];
  const p = {} as Scores;
  for (const k of outcomes) {
    const m = models[k];
    const raw = applyPlatt(m.platt, predictLogistic(m.weights, x));
    p[k] = shift(raw, correction ? correction[k] : 0);
  }
  // Even alone this request cannot fit in the announced balance.
  // Queue effects can still occur through changes in denial priority.
  if (!x[names.indexOf("affordable")]) p.approved = 0;
  return p;
}
// The sums are upper bounds using separate estimated probabilities.
// The risk of fewer completed pairs and fewer recovered claims
// is limited separately, even when the potential upside is large.
export function burdens(p: Scores): Limits {
  if (!outcomes.every((k) => unit(p[k])))
    throw new Error("INVALID_PROPOSAL_FORECAST");
  return {
    access: Math.min(1, p.futureAccess + p.otherAccess + p.currentAccess),
    repeat: Math.min(1, p.currentRepeat + p.futureRepeat + p.otherRepeat),
    meeting: p.pairLoss,
    recovery: p.recoveryLoss,
  };
}
export const variants = [
  "accessScreen",
  "balanced",
  "fixedCutoffs",
  "recalibrated",
] as const;
export type Variant = (typeof variants)[number];
export function partnerRank(
  input: Input,
  p: Pick<
    Scores,
    | "pairGain"
    | "pairLoss"
    | "laterGain"
    | "laterLoss"
    | "recoveryGain"
    | "recoveryLoss"
  >,
  burden: Pick<Limits, "repeat" | "access">,
) {
  // Only rerank within a single claimant's permitted choices. Retain
  // Experiment 19's high-benefit band before comparing the new forecasts.
  const merit =
    2 * (p.pairGain - p.pairLoss) +
    1.5 * (p.laterGain - p.laterLoss) +
    (input.due ? 4 : 2) * (p.recoveryGain - p.recoveryLoss) -
    burden.repeat -
    burden.access;
  return 10 + 20 * Number(input.legacy.rank >= 3) + merit;
}
export function assess(
  input: Input,
  p: Scores,
  limits: Limits,
  protect: boolean,
) {
  const burden = burdens(p);
  if (input.legacy.block)
    return { allow: false, rank: -1, reason: "individual" as const };
  for (const k of ["access", "repeat", "meeting", "recovery"] as const) {
    if (!unit(limits[k])) throw new Error("INVALID_PROPOSAL_LIMIT");
    if ((protect || k === "access" || k === "repeat") && burden[k] > limits[k])
      return { allow: false, rank: -1, reason: k };
  }
  const rank = protect ? partnerRank(input, p, burden) : input.legacy.rank;
  return { allow: true, rank, reason: null };
}
// The two single-event limits were predeclared as quantiles, and
// a monotone recalibration transports those quantiles exactly. The
// composite access and repeat ceilings retain their absolute values.
export function transported(limits: Limits, correction: Scores): Limits {
  return {
    ...limits,
    meeting: shift(limits.meeting, correction.pairLoss),
    recovery: shift(limits.recovery, correction.recoveryLoss),
  };
}
export function needsOffsets(variant: Variant) {
  return variant === "recalibrated" || variant === "fixedCutoffs";
}
export function buildRule(model: Model, variant: Variant, offsets?: Offsets) {
  if (!variants.includes(variant) || needsOffsets(variant) !== !!offsets)
    throw new Error("INVALID_PROPOSAL_VARIANT");
  return (input: Input) => {
    const g = region(input.x);
    const limits =
      variant === "recalibrated" && offsets
        ? transported(model.limits[g], offsets[g])
        : model.limits[g];
    return assess(
      input,
      predict(input.x, model.models, offsets),
      limits,
      variant !== "accessScreen",
    );
  };
}
