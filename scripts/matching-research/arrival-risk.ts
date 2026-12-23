import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { maximum, modes } from "./arrival-reservations";
import { studies } from "./arrival-sample";
import {
  burdens,
  partnerRank,
  predict,
  region,
  regions,
  transported,
  type Model,
  type Offsets,
  type Scores,
  unit,
} from "./proposal-model";
import { type Rule, names } from "./proposal-state";
import type { Labels } from "./proposal-pairs";
import { seed } from "./simulate";

export const events = [
  "access",
  "repeat",
  "pairGain",
  "pairLoss",
  "recoveryGain",
  "recoveryLoss",
  "laterGain",
  "laterLoss",
] as const;
export type Event = (typeof events)[number];
export type Risks = Record<Event, number>;
export type Calibration = Record<Event, number[]>;
export const design = {
  seed,
  synthetic: true,
  version: 1,
  studies,
  modes,
  prior: "recalibrated",
  schedule: "dynamic",
  weight: "equal teams, then equal claims, then equal submissions",
  events,
  penalty: 0.5,
  features: [
    "intercept",
    ...regions,
    "paced",
    "due",
    "recentEndpoint",
    "tight",
    "repeatIntervention",
  ],
  resamples: 1000,
} as const;
export const file = new URL(
  "../../resources/docs/matching-research/arrival-risk.json",
  import.meta.url,
);
export function loadCalibration(): Calibration {
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(saved.design, design);
  validate(saved.calibration);
  return saved.calibration;
}
export function validate(c: Calibration) {
  for (const k of events)
    assert(
      c[k].length === design.features.length && c[k].every(Number.isFinite),
    );
}
export function targets(y: Labels) {
  return {
    access: y.currentAccess || y.futureAccess || y.otherAccess,
    repeat: y.currentRepeat || y.futureRepeat || y.otherRepeat,
    pairLoss: y.pairLoss,
    pairGain: y.pairGain,
    recoveryLoss: y.recoveryLoss,
    recoveryGain: y.recoveryGain,
    laterGain: y.laterGain,
    laterLoss: y.laterLoss,
  };
}
// A proposal can harm more than one pool. The binary targets above count
// each type of harm once across the entire team, including future entrants.
export function prior(p: Scores): Risks {
  const { access, repeat } = burdens(p);
  return {
    access,
    repeat,
    pairLoss: p.pairLoss,
    pairGain: p.pairGain,
    recoveryGain: p.recoveryGain,
    recoveryLoss: p.recoveryLoss,
    laterGain: p.laterGain,
    laterLoss: p.laterLoss,
  };
}
export function features(x: number[]) {
  const read = (name: (typeof names)[number]) => x[names.indexOf(name)];
  const g = region(x);
  return [
    1,
    ...regions.map((r) => Number(g === r)),
    read("paced"),
    read("due"),
    read("recentEndpoint"),
    Number(read("minutes") * 40 < 2 * maximum),
    Number(read("prior") > 0),
  ];
}
export function adjust(p: number, z: number) {
  if (!unit(p) || !Number.isFinite(z)) throw new Error("INVALID_TEAM_SCORE");
  if (p === 0 || p === 1) return p;
  return p / (p + (1 - p) * Math.exp(-z));
}
export function forecast(c: Calibration, values: number[], base: Risks): Risks {
  const result = {} as Risks;
  for (const k of events) {
    const z = c[k].reduce((a, v, i) => a + values[i] * v, 0);
    result[k] = adjust(base[k], z);
  }
  return result;
}
export function teamRule(
  model: Model,
  offsets: Offsets,
  calibration: Calibration,
): Rule {
  validate(calibration);
  return (input) => {
    const deny = { allow: false, rank: -1 };
    if (input.legacy.block) return deny;
    const g = region(input.x),
      limits = transported(model.limits[g], offsets[g]);
    const old = predict(input.x, model.models, offsets);
    // Keep the existing individual, pair and recovery vetoes. Compare the
    // two *team* event forecasts with the same numerical risk ceilings.
    if (old.pairLoss > limits.meeting || old.recoveryLoss > limits.recovery)
      return deny;
    const p = forecast(calibration, features(input.x), prior(old));
    if (p.access > limits.access || p.repeat > limits.repeat) return deny;
    return { allow: true, rank: partnerRank(input, p, p) };
  };
}
