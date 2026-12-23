import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  keys,
  phases,
  phase,
  possible,
  vector,
  type Phase,
} from "./continuation-model";
import type { State } from "./continuation-replay";
import type { StreamDesign } from "./continuous-trial";
import { stages } from "./immediate-sample";
import {
  design as earlier,
  context,
  probability,
  levels,
  path,
  reason,
  validateBinary,
  validateSupport,
  type Binary,
  type Support,
  type Forecast as PriorForecast,
} from "./joint-gain-model";
import { predict, validate, type Model as Paired } from "./paired-model";

export const states = [
  "both",
  "originalOnly",
  "replacementOnly",
  "neither",
] as const;
export type Outcome = (typeof states)[number];
export type Mass = Record<Outcome, number>;
export function byState<T>(fn: (k: Outcome) => T): Record<Outcome, T> {
  return {
    both: fn("both"),
    originalOnly: fn("originalOnly"),
    replacementOnly: fn("replacementOnly"),
    neither: fn("neither"),
  };
}
export const branches = [
  "any",
  "discordant",
  "replacementWins",
  "original",
  "replacement",
] as const;
export const endpoints = [
  "improved",
  "offer",
  "alsoMeeting",
  "otherHarm",
] as const;
export const design = {
  ...earlier,
  prior: "jointGain",
  priorVersion: earlier.version,
  stages,
  heads: {
    branches,
    endpoints,
    verifyNeither: "Verified on time given improvement and neither immediate",
  },
  states,
  timing:
    "Same obligation recovered this week under original and replacement respectively",
  joint:
    "Any immediate, then disagreement given any, then replacement wins given disagreement",
  comparator:
    "Product of separately fitted original and replacement immediate marginals",
  improvement:
    "Gain a timely offer or meeting without losing either, before checking the claimant",
} as const;
export const file = new URL(
  "../../resources/docs/matching-research/immediate-fit.json",
  import.meta.url,
);
export type Fit = {
  recovery: Paired;
  heads: Record<(typeof branches)[number], Binary>;
  partners: Record<Outcome, Record<(typeof endpoints)[number], Binary>>;
  verifyNeither: Binary;
  rates: Record<Phase, Mass>;
};
export type Model = { fit: Fit; support: Support };
export type Conditional = {
  improved: number;
  offer: number;
  meeting: number;
  gain: number;
  harm: number;
};
export type Forecast = PriorForecast &
  Conditional & { mass: Mass; conditional: Record<Outcome, Conditional> };
export function joint(a: number, d: number, w: number): Mass {
  return {
    both: a * (1 - d),
    originalOnly: a * d * (1 - w),
    replacementOnly: a * d * w,
    neither: 1 - a,
  };
}
export function product(o: number, r: number): Mass {
  return {
    both: o * r,
    originalOnly: o * (1 - r),
    replacementOnly: (1 - o) * r,
    neither: (1 - o) * (1 - r),
  };
}
export function mixture(mass: Mass, conditional: Forecast["conditional"]) {
  const mean = (k: keyof Conditional) =>
    states.reduce((v, i) => v + mass[i] * conditional[i][k], 0);
  return {
    improved: mean("improved"),
    offer: mean("offer"),
    meeting: mean("meeting"),
    gain: mean("gain"),
    harm: mean("harm"),
  };
}
export type Mode = "joint" | "independent" | "global";
export function forecast(
  fit: Fit,
  s: State,
  key: string,
  mode: Mode = "joint",
): Forecast {
  const x = vector(s),
    groups = path(key);
  if (groups[0] !== phase(s) || !key.endsWith(`/${s.pair.cell}`))
    throw new Error("INCONSISTENT_IMMEDIATE_GROUP");
  const p = (b: Binary) => probability(b, x, groups, mode !== "global");
  const h = fit.heads;
  const mass =
    mode === "independent"
      ? product(p(h.original), p(h.replacement))
      : joint(p(h.any), p(h.discordant), p(h.replacementWins));
  // No realized state is available to the policy. Score all four, including
  // branches where a replacement benefits but the original claimant loses.
  const conditional = byState((k) => {
    const b = fit.partners[k];
    const improved = possible(s, "meeting") ? p(b.improved) : 0;
    const offer = possible(s, "offer") ? improved * p(b.offer) : 0;
    const meeting = improved - offer + offer * p(b.alsoMeeting);
    const gain =
      k === "originalOnly"
        ? 0
        : k === "neither"
          ? improved * p(fit.verifyNeither)
          : improved;
    const harm = k === "originalOnly" ? 1 : (1 - gain) * p(b.otherHarm);
    return { improved, offer, meeting, gain, harm };
  });
  const scores = predict(fit.recovery, s.pair);
  const { replacementOnly: gain, originalOnly: loss } = mass;
  scores.now = {
    gain,
    loss,
    tie: mass.both + mass.neither,
    difference: gain - loss,
  };
  return {
    mass,
    conditional,
    ...mixture(mass, conditional),
    immediate: loss,
    scores,
  };
}
export const variants = [
  "retain",
  "onlyGain",
  "bounded",
  "globalChecks",
  "independent",
  "estimates",
  "fourWay",
] as const;
export type Rule = (typeof variants)[number];
export function decide(
  rule: Rule,
  model: Model,
  d: StreamDesign,
  pace: boolean,
  s: State,
) {
  const key = context(s, d, pace);
  const f = forecast(
    model.fit,
    s,
    key,
    rule === "independent"
      ? "independent"
      : rule === "globalChecks"
        ? "global"
        : "joint",
  );
  const open = possible(s, "meeting");
  const gate =
    rule === "fourWay"
      ? "jointGain"
      : rule === "independent"
        ? "estimates"
        : rule;
  return {
    key,
    f,
    reason: reason(gate, f, open, model.support[key]),
    qualified: reason("estimates", f, open) === "accept",
  };
}
function exact(o: object, a: readonly string[]) {
  assert.deepEqual(Object.keys(o).sort(), [...a].sort());
}
export function validateModel({ fit, support }: Model) {
  validateSupport(support);
  validate(fit.recovery);
  exact(fit.heads, branches);
  exact(fit.partners, states);
  exact(fit.rates, phases);
  for (const k of states) exact(fit.partners[k], endpoints);
  const all = [
    ...Object.values(fit.heads),
    fit.verifyNeither,
    ...states.flatMap((k) => Object.values(fit.partners[k])),
  ];
  for (const b of all) {
    validateBinary(b);
    for (const g of levels) {
      if (keys.includes(g)) continue;
      const children = keys.filter((k) => path(k).includes(g));
      for (const field of ["n", "positive"] as const)
        assert.equal(
          b.offsets[g][field],
          children.reduce((n, c) => n + b.offsets[c][field], 0),
        );
    }
  }
  for (const q of phases) {
    exact(fit.rates[q], states);
    for (const n of Object.values(fit.rates[q]))
      assert(Number.isSafeInteger(n) && n >= 0);
  }
  // Check the nested denominators on both the fit and calibration sets.
  for (const g of [null, ...levels]) {
    const n = (b: Binary) => (g === null ? b.fitN : b.offsets[g].n);
    const y = (b: Binary) =>
      g === null ? b.fitPositive : b.offsets[g].positive;
    const h = fit.heads;
    assert.equal(n(h.discordant), y(h.any));
    assert.equal(n(h.replacementWins), y(h.discordant));
    const sizes = {
      neither: n(h.any) - y(h.any),
      both: y(h.any) - y(h.discordant),
      replacementOnly: y(h.replacementWins),
      originalOnly: y(h.discordant) - y(h.replacementWins),
    };
    for (const b of [h.original, h.replacement]) assert.equal(n(b), n(h.any));
    assert.equal(y(h.original), sizes.both + sizes.originalOnly);
    assert.equal(y(h.replacement), sizes.both + sizes.replacementOnly);
    assert.equal(n(fit.verifyNeither), y(fit.partners.neither.improved));
    for (const k of states) {
      if (g === null)
        assert.equal(
          sizes[k],
          phases.reduce((v, q) => v + fit.rates[q][k], 0),
        );
      const b = fit.partners[k];
      assert(n(b.improved) <= sizes[k] && n(b.offer) <= y(b.improved));
      assert.equal(n(b.alsoMeeting), y(b.offer));
      const wins =
        k === "originalOnly"
          ? 0
          : k === "neither"
            ? y(fit.verifyNeither)
            : y(b.improved);
      assert.equal(n(b.otherHarm), k === "originalOnly" ? 0 : sizes[k] - wins);
    }
  }
}
export function loadModel(): Model {
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(saved.design, design);
  validateModel(saved.model);
  return saved.model;
}
