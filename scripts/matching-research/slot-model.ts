import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { keys } from "./continuation-model";
import { applyPlatt, predictLogistic, type fitPlatt } from "./multi-statistics";
import { unit } from "./proposal-model";
import { authorize, design as previous, type Proof } from "./screened-model";
import { upperBound } from "./selective-model";
import { optionFeatures, localFeatures, type Option } from "./slot-replay";
import { stages } from "./slot-sample";
import { sum } from "./simulate";

export const heads = [
  "person",
  "actualGivenPerson",
  "outside",
  "futureGivenOutside",
  "otherHarm",
  "immediate",
  "safeGain",
] as const;
export type Head = (typeof heads)[number];
export const design = {
  synthetic: true,
  version: 1,
  stages,
  heads,
  optionFeatures,
  localFeatures,
  penalty: 4,
  prior: previous.version,
  pace: true,
  unit: "Funded claim at a fixed opening and dispatch time, compared with its original partner",
  population:
    "All comparable protected replacements for an unprotected first choice in an admitted claim",
  first: "Delay or miss by opening four versus retain on the identical path",
  stress: "Original tape and caps of one and five after the decision",
  maxMember: 0.01,
  maxFirst: previous.maxFirst,
  maxFuture: previous.maxFuture,
  maxImmediate: previous.maxImmediate,
  maxHarm: previous.maxHarm,
  minGain: previous.minGain,
  selection:
    "One evidence check per team, at first passing slot in dispatch order. Keep original after veto.",
} as const;
export const file = new URL(
  "../../resources/docs/matching-research/slot-fit.json",
  import.meta.url,
);
export type Binary = {
  weights: number[];
  platt: ReturnType<typeof fitPlatt>;
  n: number;
  positive: number;
  calibration: number;
  observed: number;
  mean: number;
};
export type Fit = Record<Head, Binary>;
export type Model = { fit: Fit; support: Record<string, Proof> };
export type Features = Omit<Option, "attempt">;
export function width(k: Head) {
  return (
    optionFeatures.length +
    (k === "person" || k === "actualGivenPerson" ? localFeatures.length : 0)
  );
}
function probability(model: Binary, x: number[]) {
  return applyPlatt(model.platt, predictLogistic(model.weights, x));
}
// The outside event covers every first loss without an individually
// scored person in this pool, including other pools and future admissions.
export function forecast(f: Fit, o: Features) {
  if (
    o.x.length !== optionFeatures.length ||
    new Set(o.people.map((p) => p.id)).size !== o.people.length
  )
    throw Error("INVALID_SLOT_FEATURES");
  const people = o.people.map(({ id, x }) => {
    const state = [...o.x, ...x];
    if (state.length !== width("person")) throw Error("INVALID_LOCAL_FEATURES");
    const robust = probability(f.person, state);
    return {
      id,
      robust,
      actual: robust * probability(f.actualGivenPerson, state),
    };
  });
  const peak = Math.max(0, ...people.map((p) => p.robust));
  const outside = probability(f.outside, o.x);
  const future = outside * probability(f.futureGivenOutside, o.x);
  // Sum marginal estimates without assuming independent losses. The sum
  // is a planning score. Estimated marginals cannot certify a probability bound.
  const first = Math.min(1, outside + sum(people.map((p) => p.robust)));
  const immediate = probability(f.immediate, o.x);
  const harm = Math.max(
    immediate,
    Math.min(1, first + probability(f.otherHarm, o.x)),
  );
  const gain = o.open ? probability(f.safeGain, o.x) : 0;
  return { people, peak, outside, future, first, immediate, harm, gain };
}
export type Forecast = ReturnType<typeof forecast>;
export function gate(p: Forecast) {
  if (
    ![p.peak, p.outside, p.future, p.first, p.immediate, p.harm, p.gain].every(
      unit,
    ) ||
    !p.people.every(
      (t) => unit(t.actual) && unit(t.robust) && t.actual <= t.robust,
    ) ||
    p.peak !== Math.max(0, ...p.people.map((t) => t.robust)) ||
    p.future > p.outside ||
    p.first !== Math.min(1, p.outside + sum(p.people.map((t) => t.robust))) ||
    p.first > p.harm ||
    p.immediate > p.harm
  )
    return "invalid";
  if (p.peak > design.maxMember) return "member";
  if (p.future > design.maxFuture) return "future";
  if (p.first > design.maxFirst) return "first";
  if (p.immediate > design.maxImmediate) return "immediate";
  if (p.harm > design.maxHarm) return "harm";
  if (p.gain < design.minGain) return "gain";
  return "pass";
}
export const modes = [
  "openBenefit",
  "openRisk",
  "nominee",
  "benefit",
  "risk",
  "points",
  "individual",
] as const;
export type Mode = (typeof modes)[number];
export function group(o: Features, n: number) {
  if (!keys.includes(o.key) || !Number.isSafeInteger(n) || n < 1)
    throw Error("INVALID_SLOT_GROUP");
  return [
    o.key,
    n > 1 ? "multiple" : "one",
    o.nominee ? "nominee" : "alternative",
  ].join("/");
}
export function approval(e?: Proof) {
  if (!e) return "sparse";
  const ints = [
    e.proposals,
    e.teams,
    e.immediateTeams,
    e.harms,
    e.wins,
    e.firstTeams,
    e.futureTeams,
  ];
  if (
    !ints.every((n) => Number.isSafeInteger(n) && n >= 0) ||
    e.proposals !== e.teams ||
    e.harms + e.wins > e.teams ||
    e.immediateTeams > e.harms ||
    e.futureTeams > e.firstTeams ||
    e.firstTeams > e.harms ||
    e.upper !== upperBound(e.teams, e.harms) ||
    e.lower !== 1 - upperBound(e.harms + e.wins, e.harms) ||
    e.firstUpper !== upperBound(e.teams, e.firstTeams)
  )
    return "invalid";
  return authorize(e);
}
export function rank<T extends Features>(fit: Fit, options: T[]) {
  if (
    !options.length ||
    options.filter((t) => t.nominee).length !== 1 ||
    options.some((t) => !Number.isSafeInteger(t.index) || t.index < 1) ||
    new Set(options.map((t) => t.index)).size !== options.length
  )
    throw Error("INVALID_SLOT_OPTIONS");
  return options.map((o) => {
    const p = forecast(fit, o);
    return {
      o,
      p,
      group: group(o, options.length),
      reason: o.qualified && o.open ? gate(p) : ("prior" as const),
    };
  });
}
export type Scored<T extends Features = Features> = ReturnType<
  typeof rank<T>
>[number];
export function best<T extends Features>(rows: Scored<T>[], mode: Mode) {
  if (!modes.includes(mode)) throw Error("INVALID_SLOT_RULE");
  const valid = rows.filter(
    (r) =>
      r.o.open &&
      (mode === "openBenefit" || mode === "openRisk" || r.o.qualified) &&
      (mode !== "nominee" || r.o.nominee) &&
      ((mode !== "individual" && mode !== "points") || r.reason === "pass"),
  );
  const gain = optionFeatures.indexOf("gain");
  return valid.sort(
    (a, b) =>
      (mode === "benefit" || mode === "openBenefit"
        ? b.o.x[gain] - a.o.x[gain]
        : a.p.peak - b.p.peak ||
          a.p.first - b.p.first ||
          b.p.gain - a.p.gain) || a.o.index - b.o.index,
  )[0];
}
export function rule(m: Model, mode: Mode) {
  let used = false;
  return (options: Features[]) => {
    if (used) return 0;
    const t = best(rank(m.fit, options), mode);
    if (!t) return 0;
    used = true;
    return mode === "individual" && approval(m.support[t.group]) !== "accept"
      ? 0
      : t.o.index;
  };
}
export function validate({ fit, support }: Model) {
  assert.deepEqual(Object.keys(fit), [...heads]);
  for (const k of heads) {
    const b = fit[k];
    assert(
      b.weights.length === width(k) + 1 && b.weights.every(Number.isFinite),
    );
    assert(
      [b.n, b.positive, b.calibration, b.observed].every(
        (n) => Number.isSafeInteger(n) && n > 0,
      ),
    );
    assert(
      (k === "futureGivenOutside"
        ? b.positive <= b.n && b.observed <= b.calibration
        : b.positive < b.n && b.observed < b.calibration) &&
        b.mean === b.positive / b.n,
    );
    assert(unit(applyPlatt(b.platt, 0.5)));
    if (
      k === "futureGivenOutside" &&
      (b.positive === b.n || b.observed === b.calibration)
    )
      assert(b.platt.slope === 0 && b.platt.intercept === 750);
  }
  for (const [k, v] of Object.entries(support)) {
    const [role, size, ...rest] = k.split("/").reverse();
    assert(
      keys.includes(rest.reverse().join("/")) &&
        ["one", "multiple"].includes(size) &&
        ["nominee", "alternative"].includes(role),
    );
    assert(size !== "one" || role === "nominee");
    assert(approval(v) !== "invalid");
  }
}
export function loadModel(): Model {
  const r = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(r.design, design);
  validate(r.model);
  return r.model;
}
