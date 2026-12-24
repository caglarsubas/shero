import assert from "node:assert/strict";
import { evidence } from "./joint-gain-fit";
import { upperBound } from "./selective-model";
import type { Proof } from "./screened-model";
import {
  approval,
  rank,
  best,
  type Fit as Prior,
  type Features,
} from "./slot-model";
import { validateInput, vectors } from "./loss-features";
import { verify, label } from "./loss-fit";
import {
  design,
  probabilities,
  validate,
  type Fit,
  type Model,
} from "./loss-model";
import type { Input, Sample, Observed } from "./loss-sample";
import { sum } from "./simulate";
import { unit } from "./proposal-model";
import { applyPlatt, predictLogistic } from "./multi-statistics";

export const modes = [
  "openGain",
  "openPeak",
  "openExisting",
  "openPaired",
  "priorPaired",
  "limits",
  "pairedLoss",
] as const;
export type Mode = (typeof modes)[number];
export const primary = "pairedLoss";
export function comparePair(fit: Fit, input: Input, a: number, b: number) {
  const x = vectors(input, a, b);
  const people = input.people.map((v) =>
    probabilities(fit.person, "person", x.person(v)),
  );
  const existing = probabilities(fit.existing, "existing", x.team);
  const future = probabilities(fit.future, "future", x.team);
  return { people, existing, future };
}
export type Comparison = ReturnType<typeof comparePair>;
// A directional risk is different from a subtraction of two marginal risks.
export function loss(p: Comparison, side: "left" | "right") {
  const risks = p.people.map((t) => t[side]);
  const peak = Math.max(0, ...risks),
    future = p.future[side];
  const existing = Math.max(p.existing[side], Math.min(1, sum(risks)));
  return { peak, existing, future, first: Math.min(1, existing + future) };
}
export type Limits = ReturnType<typeof loss> & {
  immediate: number;
  harm: number;
  gain: number;
};
export function gate(r: Limits) {
  if (
    !Object.values(r).every(unit) ||
    r.existing < r.peak ||
    r.first < Math.max(r.existing, r.future) ||
    r.harm < Math.max(r.first, r.immediate)
  )
    return "invalid";
  const c = design.ceilings;
  if (r.peak > c.member) return "member";
  if (r.future > c.future) return "future";
  if (r.first > c.first) return "first";
  if (r.immediate > c.immediate) return "immediate";
  if (r.harm > c.harm) return "harm";
  if (r.gain < design.minGain) return "gain";
  return "pass";
}
// Optional recalibration is restricted to the future-arrival probability.
// The original member forecasts, aggregation, ordering and gates are shared.
export function menu(
  fit: Fit,
  prior: Prior,
  input: Input,
  adjustFuture?: (a: number, b: number, p: number) => number,
) {
  validateInput(input);
  const old = rank(prior, input.options);
  const open = old.filter((t) => t.o.open),
    qualified = open.filter((t) => t.o.qualified);
  const cache = new Map<string, Comparison>();
  const pair = (a: number, b: number) => {
    const key = [a, b].join("/");
    let law = cache.get(key);
    if (!law) {
      law = comparePair(fit, input, a, b);
      cache.set(key, law);
    }
    return law;
  };
  function levels(o: Features, others: Features[]) {
    const choices = [
      0,
      ...others.map((t) => t.index).filter((t) => t !== o.index),
    ];
    const scores = choices.map((b) => {
      const raw = loss(pair(o.index, b), "left");
      if (!adjustFuture) return raw;
      const future = adjustFuture(o.index, b, raw.future);
      assert(unit(future));
      return { ...raw, future, first: Math.min(1, raw.existing + future) };
    });
    const max = (k: keyof (typeof scores)[number]) =>
      Math.max(...scores.map((v) => v[k]));
    const peak = max("peak"),
      future = max("future"),
      first = max("first"),
      existing = max("existing");
    const c = design.ceilings;
    return {
      peak,
      existing,
      future,
      first,
      score: Math.max(peak / c.member, future / c.future, first / c.first),
    };
  }
  function candidates(qualifiedOnly: boolean) {
    const pool = qualifiedOnly ? qualified : open;
    return pool.map((t) => {
      const r = levels(
        t.o,
        pool.map((s) => s.o),
      );
      const other = applyPlatt(
        prior.otherHarm.platt,
        predictLogistic(prior.otherHarm.weights, t.o.x),
      );
      const harm = Math.max(t.p.immediate, Math.min(1, r.first + other));
      const risk = {
        peak: r.peak,
        existing: r.existing,
        first: r.first,
        future: r.future,
        harm,
        immediate: t.p.immediate,
        gain: t.p.gain,
      };
      return {
        index: t.o.index,
        group: [t.group, pool.length >= 2 ? "choice" : "alone"].join("/"),
        score: r.score,
        risk,
        reason: gate(risk),
      };
    });
  }
  const tested = candidates(true),
    raw = open.length >= 2 ? candidates(false) : [];
  type Rated = (typeof tested)[number];
  const guarded = (a: Rated, b: Rated) =>
    a.score - b.score ||
    a.risk.first - b.risk.first ||
    b.risk.gain - a.risk.gain ||
    a.index - b.index;
  const existing = (a: Rated, b: Rated) =>
    a.risk.peak - b.risk.peak ||
    a.risk.existing - b.risk.existing ||
    b.risk.gain - a.risk.gain ||
    a.index - b.index;
  const earlier = (k: "openBenefit" | "openRisk") =>
    raw.find((t) => t.index === best(open, k)?.o.index);
  function recommend(k: Mode) {
    switch (k) {
      case "openGain":
        return earlier("openBenefit");
      case "openPeak":
        return earlier("openRisk");
      case "openExisting":
        return raw.slice().sort(existing)[0];
      case "openPaired":
        return raw.slice().sort(guarded)[0];
      case "priorPaired":
        return tested.slice().sort(guarded)[0];
      case "limits":
      case "pairedLoss":
        return tested.filter((t) => t.reason === "pass").sort(guarded)[0];
      default:
        throw Error("UNKNOWN_LOSS_RULE");
    }
  }
  return { recommend, tested, raw, pair };
}
export type Menu = ReturnType<typeof menu>;
// Stop at the first evidence check even if vetoed. No retries or chaining.
export function choose(slots: Menu[], m: Model, k: Mode) {
  for (const [i, s] of slots.entries()) {
    const option = s.recommend(k);
    if (!option) continue;
    if (k === primary && approval(m.support[option.group]) !== "accept")
      return null;
    return { i, ...option };
  }
  return null;
}
export function rule(m: Model, prior: Prior) {
  let used = false;
  return (input: Input) => {
    if (used) return 0;
    const candidate = menu(m.fit, prior, input).recommend(primary);
    if (!candidate) return 0;
    used = true;
    return approval(m.support[candidate.group]) === "accept"
      ? candidate.index
      : 0;
  };
}
type Certification = { team: number; slot: Observed; index: number };
export function certify(xs: Certification[]): Proof {
  assert(xs.length > 0 && new Set(xs.map((r) => r.team)).size === xs.length);
  let firstTeams = 0,
    futureTeams = 0;
  const base = evidence(
    xs.map(({ team, slot, index }) => {
      const y = slot.outcomes.find((o) => o.index === index)?.y;
      assert(y);
      firstTeams += y.robust;
      futureTeams += +label(slot, index, 0).future;
      return {
        team,
        harm: !!y.unsafe,
        immediate: !!y.immediate,
        gain: !!y.safeGain,
      };
    }),
  );
  const proof = {
    ...base,
    firstTeams,
    futureTeams,
    firstUpper: upperBound(xs.length, firstTeams),
  };
  assert(approval(proof) !== "invalid");
  return proof;
}
export function lock(fit: Fit, prior: Prior, rows: Sample[]): Model {
  verify("evidence", rows);
  const groups = new Map<string, Certification[]>();
  for (const r of rows)
    for (const slot of r.slots) {
      const candidate = menu(fit, prior, slot.input).recommend("limits");
      if (!candidate) continue;
      const { index, group } = candidate;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)?.push({ team: r.id, slot, index });
      break;
    }
  const model = {
    fit,
    support: Object.fromEntries([...groups].map(([k, x]) => [k, certify(x)])),
  };
  validate(model);
  return model;
}
