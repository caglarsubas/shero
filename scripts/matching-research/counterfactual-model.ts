import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  commonNames,
  individualNames,
  type DecisionState,
  type PersonState,
} from "./counterfactual-state";
import { applyPlatt, predictLogistic, type fitPlatt } from "./multi-statistics";
import { seed } from "./simulate";

export const modelFile = new URL(
  "../../resources/docs/matching-research/counterfactual-fit.json",
  import.meta.url,
);
export const design = {
  version: 1,
  synthetic: true,
  seed,
  commonNames,
  individualNames,
  penalty: 4,
  reference: "firstDispatch",
  behavior: "openAdaptive",
  comparison: "skip one approved request before dispatch",
} as const;
export const outcomes = [
  "added",
  "prevented",
  "both",
  "access",
  "benefit",
  "futureRepeat",
  "futureAccess",
] as const;
export type Outcome = (typeof outcomes)[number];
export type Model = {
  weights: number[];
  calibration: ReturnType<typeof fitPlatt>;
  rate: number;
};
export type Models = Record<Outcome, Model>;
export function width(k: Outcome) {
  return (
    commonNames.length +
    (k === "futureRepeat" || k === "futureAccess" ? 0 : individualNames.length)
  );
}
export function eligibleForAccess(m: PersonState) {
  return m.within28 && (m.later || m.limited);
}
export function eligibleForGain(m: PersonState) {
  return m.within28 && m.later && m.endpoint;
}
function unit(x: number) {
  return Number.isFinite(x) && x >= 0 && x <= 1;
}
function checkFeatures(x: number[], size: number) {
  if (x.length !== size || !x.every(unit))
    throw new Error("INVALID_COUNTERFACTUAL_FEATURES");
}
export function checkState(s: DecisionState) {
  checkFeatures(s.common, commonNames.length);
  if (
    !Number.isSafeInteger(s.week) ||
    s.week < 1 ||
    s.week >= (s.common[4] ? 52 : 26) ||
    s.common[2] !== s.week / 52 ||
    s.members.length > 40 ||
    new Set(s.members.map((m) => m.id)).size !== s.members.length ||
    s.members.filter((m) => m.endpoint).length !== 2 ||
    s.members.filter((m) => m.features[0] === 1).length !== 1 ||
    s.members.filter((m) => m.features[1] === 1).length !== 1
  )
    throw new Error("INVALID_DECISION");
  for (const m of s.members) {
    checkFeatures(m.features, individualNames.length);
    const [claim, partner, later, limited] = m.features;
    if (
      !Number.isSafeInteger(m.id) ||
      m.id < 0 ||
      claim + partner !== Number(m.endpoint) ||
      later !== Number(m.later) ||
      limited !== Number(m.limited) ||
      m.features[5] !== Number(m.within28)
    )
      throw new Error("INVALID_MEMBER");
  }
}
export function probability(model: Model, x: number[]) {
  return applyPlatt(model.calibration, predictLogistic(model.weights, x));
}
// These events partition a paired replay. Keep a person's potential
// outcomes coherent even if independent logistic fits extrapolate.
export function repeatChances(added: number, prevented: number, both: number) {
  if (![added, prevented, both].every(unit))
    throw new Error("INVALID_PROBABILITY");
  const scale = Math.max(1, added + prevented + both);
  return {
    withRequest: (added + both) / scale,
    withoutRequest: (prevented + both) / scale,
    added: added / scale,
    prevented: prevented / scale,
    change: (added - prevented) / scale,
  };
}
export function estimate(models: Models, s: DecisionState) {
  checkState(s);
  const members = s.members.map((m) => {
    const features = [...s.common, ...m.features];
    const p = (k: Outcome) => probability(models[k], features);
    return {
      id: m.id,
      ...repeatChances(p("added"), p("prevented"), p("both")),
      access: eligibleForAccess(m) ? p("access") : 0,
      benefit: eligibleForGain(m) ? p("benefit") : 0,
    };
  });
  return {
    members,
    futureRepeat: probability(models.futureRepeat, s.common),
    futureAccess: probability(models.futureAccess, s.common),
  };
}
export type Forecast = ReturnType<typeof estimate>;
export const strata = ["standard", "pressure", "annual"] as const;
export type Stratum = (typeof strata)[number];
export function stratum(s: DecisionState): Stratum {
  return s.common[0] ? "pressure" : s.common[4] ? "annual" : "standard";
}
export type Limits = {
  member: number;
  access: number;
  future: number;
  futureRepeat: number;
  benefit: number;
};
export type Thresholds = Record<Stratum, Limits>;
export type Instrument = { models: Models; thresholds: Thresholds };
export function loadInstrument(): Instrument {
  const data = JSON.parse(readFileSync(modelFile, "utf8"));
  assert.deepEqual(data.design, design);
  const { models, thresholds }: Instrument = data;
  for (const k of outcomes) {
    const m = models[k];
    assert(
      m.weights.length === width(k) + 1 &&
        m.weights.every(Number.isFinite) &&
        unit(m.rate),
    );
    applyPlatt(m.calibration, 0.5);
  }
  for (const name of strata) {
    const { member, access, future, futureRepeat, benefit } = thresholds[name];
    assert([member, access, future, futureRepeat, benefit].every(unit));
  }
  return { models, thresholds };
}
