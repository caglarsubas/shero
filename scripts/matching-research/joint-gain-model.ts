import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adjust } from "./arrival-risk";
import { horizons } from "./claimant-model";
import {
  cellKey,
  design as earlier,
  keys,
  phase,
  phases,
  possible,
  vector,
  width,
} from "./continuation-model";
import type { State } from "./continuation-replay";
import type { StreamDesign } from "./continuous-trial";
import { stages } from "./joint-gain-sample";
import { predictLogistic, applyPlatt, type fitPlatt } from "./multi-statistics";
import {
  cells,
  design as pairedDesign,
  features,
  validate,
  predict,
  type Offset,
  type Model as Paired,
  type Scores,
} from "./paired-model";
import { unit } from "./proposal-model";
import { upperBound } from "./selective-model";

export const heads = ["gain", "immediate", "remainingHarm"] as const;
export type Head = (typeof heads)[number];
export const design = {
  version: 1,
  synthetic: true,
  stages,
  prior: "continuation",
  priorVersion: earlier.version,
  pairedDesign,
  conditions: earlier.conditions,
  allowance: "12 + 2 per active week or unpaced",
  heads,
  phases,
  individualNames: earlier.individualNames,
  history: earlier.historyNames,
  target:
    "Timely offer or meeting gained, neither lost, and verified recovery of this claim no later than on the original path.",
  adverse:
    "Any delay to the same claim or loss of a timely replacement offer or meeting.",
  hierarchy: [
    "earlier abstention",
    "earlier abstention and both schedules",
    "exact operating group",
  ],
  penalty: earlier.penalty,
  minEvents: earlier.minEvents,
  offsetPenalty: pairedDesign.offsetPenalty,
  minGain: 0.01,
  maxImmediate: earlier.pointLimit,
  maxHarm: 0.1,
  alpha: earlier.alpha,
  minTeams: earlier.minTeams,
  upperLimit: earlier.upperLimit,
  evidence:
    "Distinct teams in the exact group after prediction checks. Count any harm before any win.",
} as const;
export const file = new URL(
  "../../resources/docs/matching-research/joint-gain-fit.json",
  import.meta.url,
);

// Calibrations borrow strength. Evidence for approving a change never does.
export function path(key: string) {
  if (!keys.includes(key)) throw new Error("UNKNOWN_JOINT_GAIN_GROUP");
  const [, , p, c] = key.split("/");
  return [p, `${p}/${c}`, key] as const;
}
export const levels = [...new Set(keys.flatMap((k) => [...path(k)]))];
export type Binary = {
  sparse: boolean;
  fitN: number;
  fitPositive: number;
  weights: number[];
  platt: ReturnType<typeof fitPlatt>;
  offsets: Record<string, Offset>;
};
export type Rate = { n: number; positive: number };
export type Fit = {
  recovery: Paired;
  heads: Record<Head, Binary>;
  // Independent training-only comparators, restricted to open deadlines.
  rates: Record<string, Rate>;
};
export type Evidence = {
  proposals: number;
  teams: number;
  immediateTeams: number;
  harms: number;
  wins: number;
  upper: number;
  lower: number;
};
export type Support = Record<string, Evidence>;
export type Model = { fit: Fit; support: Support };
export type Forecast = {
  gain: number;
  immediate: number;
  harm: number;
  scores: Scores;
};
export function context(s: State, d: StreamDesign, pace: boolean) {
  const key = cellKey(phase(s), s.pair.cell, d, pace);
  for (const [k, v] of [
    ["annual", d.activeWeeks === 52],
    ["busy", d.busy],
    ["pressure", d.pressure],
    ["paced", pace],
  ] as const)
    if (s.pair.x[features.indexOf(k)] !== Number(v))
      throw new Error("INCONSISTENT_JOINT_GAIN_CONTEXT");
  const cell =
    cells[
      2 * s.pair.x[features.indexOf("claimLimited")] +
        s.pair.x[features.indexOf("difference.partnerLimited")]
    ];
  if (cell !== s.pair.cell) throw new Error("INCONSISTENT_JOINT_GAIN_SCHEDULE");
  return key;
}
export function probability(
  h: Binary,
  x: number[],
  levels: readonly string[],
  partial = true,
) {
  const p = applyPlatt(h.platt, predictLogistic(h.weights, x));
  return partial
    ? adjust(
        p,
        levels.reduce((v, g) => v + h.offsets[g].shift, 0),
      )
    : p;
}
export function forecast(
  fit: Fit,
  s: State,
  key: string,
  partial = true,
): Forecast {
  const x = vector(s),
    levels = path(key);
  if (levels[0] !== phase(s) || !key.endsWith(`/${s.pair.cell}`))
    throw new Error("INCONSISTENT_JOINT_GAIN_GROUP");
  const prob = (k: Head) => probability(fit.heads[k], x, levels, partial);
  // Model the joint event directly. Partition the remaining probability
  // so an immediate loss cannot be counted a second time as a later harm.
  const gain = possible(s, "meeting") ? prob("gain") : 0;
  const immediate = (1 - gain) * prob("immediate");
  const harm = immediate + (1 - gain - immediate) * prob("remainingHarm");
  return { gain, immediate, harm, scores: predict(fit.recovery, s.pair) };
}
export const reasons = [
  "hold",
  "closed",
  "gain",
  "immediate",
  "harm",
  "decline",
  "sparse",
  "unsafe",
  "unproven",
  "accept",
] as const;
export type Reason = (typeof reasons)[number];
export const variants = [
  "retain",
  "onlyGain",
  "bounded",
  "globalChecks",
  "estimates",
  "jointGain",
] as const;
export type Rule = (typeof variants)[number];
export function evidenceReason(e?: Evidence): Reason {
  if (!e || !Number.isSafeInteger(e.teams) || e.teams < design.minTeams)
    return "sparse";
  if (!unit(e.upper) || e.upper > design.upperLimit) return "unsafe";
  if (!unit(e.lower) || e.lower <= 0.5) return "unproven";
  return "accept";
}
export function reason(
  rule: Rule,
  f: Forecast,
  open: boolean,
  e?: Evidence,
): Reason {
  if (!variants.includes(rule)) throw new Error("INVALID_JOINT_GAIN_RULE");
  if (rule === "retain") return "hold";
  if (!open) return "closed";
  if (!unit(f.gain) || f.gain < design.minGain) return "gain";
  if (rule === "onlyGain") return "accept";
  if (!unit(f.immediate) || f.immediate > design.maxImmediate)
    return "immediate";
  if (
    !unit(f.harm) ||
    f.harm < f.immediate ||
    f.harm > design.maxHarm ||
    f.harm + f.gain > 1 + 1e-12
  )
    return "harm";
  if (rule === "bounded") return "accept";
  if (horizons.some((h) => !unit(f.scores[h].difference))) return "decline";
  return rule === "jointGain" ? evidenceReason(e) : "accept";
}
export function decide(
  rule: Rule,
  model: Model,
  d: StreamDesign,
  pace: boolean,
  s: State,
) {
  const key = context(s, d, pace);
  const f = forecast(model.fit, s, key, rule !== "globalChecks");
  const open = possible(s, "meeting");
  return {
    key,
    f,
    reason: reason(rule, f, open, model.support[key]),
    qualified: reason("estimates", f, open) === "accept",
  };
}
const nonnegative = (n: number) => Number.isSafeInteger(n) && n >= 0;
function validRate(r: Rate) {
  assert(nonnegative(r.n) && nonnegative(r.positive) && r.n >= r.positive);
}
const exact = (o: object, list: string[]) =>
  assert.deepEqual(Object.keys(o).sort(), [...list].sort());
export function validateSupport(support: Support) {
  exact(support, keys);
  for (const [k, e] of Object.entries(support)) {
    assert(keys.includes(k));
    assert(
      [e.teams, e.proposals, e.immediateTeams, e.harms, e.wins].every(
        nonnegative,
      ),
    );
    assert(
      e.proposals >= e.teams &&
        !!e.teams === !!e.proposals &&
        e.wins + e.harms <= e.teams &&
        e.immediateTeams <= e.harms,
    );
    assert.equal(e.upper, upperBound(e.teams, e.harms));
    assert.equal(e.lower, 1 - upperBound(e.wins + e.harms, e.harms));
  }
}
export function validateBinary(b: Binary) {
  assert(b.weights.length === width + 1 && b.weights.every(Number.isFinite));
  validRate({ n: b.fitN, positive: b.fitPositive });
  const positives = phases.reduce((n, p) => n + b.offsets[p].positive, 0),
    calibration = phases.reduce((n, p) => n + b.offsets[p].n, 0);
  assert.equal(
    b.sparse,
    Math.min(
      b.fitPositive,
      b.fitN - b.fitPositive,
      positives,
      calibration - positives,
    ) < design.minEvents,
  );
  if (b.sparse) {
    assert(b.weights.every((x) => x === 0) && b.platt.slope === 0);
    assert.equal(
      b.platt.intercept,
      Math.log((b.fitPositive + 0.5) / (b.fitN - b.fitPositive + 0.5)),
    );
  }
  applyPlatt(b.platt, 0.5);
  exact(b.offsets, levels);
  for (const v of Object.values(b.offsets)) {
    validRate(v);
    assert(Number.isFinite(v.shift) && Math.abs(v.shift) <= 12);
    if (v.n === 0) assert.equal(v.shift, 0);
  }
}
export function validateModel(m: Model) {
  validateSupport(m.support);
  validate(m.fit.recovery);
  exact(m.fit.rates, levels);
  for (const r of Object.values(m.fit.rates)) validRate(r);
  for (const k of heads) validateBinary(m.fit.heads[k]);
  for (const g of levels) {
    const { gain, immediate, remainingHarm } = m.fit.heads;
    assert(
      gain.offsets[g].n <= immediate.offsets[g].n + gain.offsets[g].positive,
    );
    assert.equal(
      remainingHarm.offsets[g].n,
      immediate.offsets[g].n - immediate.offsets[g].positive,
    );
    if (keys.includes(g)) continue;
    const children = keys.filter((k) => path(k).includes(g));
    for (const a of [m.fit.rates, ...heads.map((h) => m.fit.heads[h].offsets)])
      for (const k of ["n", "positive"] as const)
        assert.equal(
          a[g][k],
          children.reduce((n, c) => n + a[c][k], 0),
        );
  }
  const { gain, immediate, remainingHarm } = m.fit.heads;
  for (const k of ["n", "positive"] as const)
    assert.equal(
      gain[k === "n" ? "fitN" : "fitPositive"],
      phases.reduce((n, p) => n + m.fit.rates[p][k], 0),
    );
  assert.equal(remainingHarm.fitN, immediate.fitN - immediate.fitPositive);
}
export function loadModel(): Model {
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(saved.design, design);
  validateModel(saved.model);
  return saved.model;
}
