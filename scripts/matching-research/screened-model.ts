import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { keys } from "./continuation-model";
import type { State } from "./continuation-replay";
import type { StreamDesign } from "./continuous-trial";
import {
  decide as earlier,
  design as previous,
  type Model as Prior,
} from "./immediate-model";
import {
  evidenceReason,
  path,
  validateSupport,
  type Evidence,
  type Reason,
} from "./joint-gain-model";
import { upperBound } from "./selective-model";
import { stages } from "./screened-sample";

export const targets = [
  "immediate",
  "harm",
  "gain",
  "first",
  "future",
  "futureSingle",
  "low",
  "high",
  "robust",
  "unsafe",
  "safeGain",
] as const;
export type Target = (typeof targets)[number];
export type Risk = Record<Target, number>;
export const vector = (get: (k: Target) => number) =>
  Object.fromEntries(targets.map((k) => [k, get(k)])) as Risk;
export const design = {
  version: 1,
  synthetic: true,
  stages,
  targets,
  prior: "fourWay",
  priorVersion: previous.version,
  selection:
    "Comparable nomination passing every frozen E29 forecast check before evidence",
  intake:
    "Independent team assignment to the usual cap or week-specific one/five caps, then two fixed suffixes after selection",
  loss: "A later first offer or miss by opening four for anyone across the team, including follow-up entrants with a complete window",
  robust: "Any first-offer loss on the original, thin or dense arrival tape",
  unsafe:
    "Any first-offer loss, claimant delay or loss of a timely replacement offer or meeting on any tape",
  safeGain:
    "Verified joint gain on the original tape without unsafe outcomes on any tape",
  groups: [
    "global",
    "earlier abstention",
    "and both schedules",
    "and operating conditions",
    "and forecast risk band",
  ],
  strengths: [2, 8, 32, 128, 512, 0], // zero disables local updates
  band: 0.025,
  maxImmediate: previous.maxImmediate,
  maxHarm: previous.maxHarm,
  minGain: previous.minGain,
  maxFirst: 0.05,
  maxFuture: 0.01,
  maxFirstUpper: 0.05,
  minTeams: previous.minTeams,
  alpha: previous.alpha,
  upperLimit: previous.upperLimit,
} as const;
export const file = new URL(
  "../../resources/docs/matching-research/screened-fit.json",
  import.meta.url,
);
export type Cell = { n: number; totals: Risk };
export type Fit = {
  cells: Record<string, Cell>;
  strength: number;
  scores: number[];
};
export type Proof = Evidence & {
  firstTeams: number;
  futureTeams: number;
  firstUpper: number;
};
export type Model = { fit: Fit; support: Record<string, Proof> };
export const variants = [
  "retain",
  "screenOnly",
  "postRisk",
  "firstGuard",
  "stressGuard",
  "screened",
] as const;
export type Rule = (typeof variants)[number];
export function groups(key: string, immediate: number) {
  if (!(immediate >= 0 && immediate <= design.maxImmediate))
    throw new Error("UNSCREENED_RISK");
  return [
    "all",
    ...path(key),
    key + (immediate <= design.band ? "/lower" : "/upper"),
  ];
}
// One mixture for the entire event vector. A half-count on a safe gain
// and a half-count on a joint failure keep subset and exclusion relations.
export function predict(
  fit: Fit,
  key: string,
  immediate: number,
  strength = fit.strength,
) {
  const [root, ...levels] = groups(key, immediate);
  const global = fit.cells[root];
  let q = vector((k) => (global.totals[k] + 0.5) / (global.n + 1));
  if (strength)
    for (const g of levels) {
      const c = fit.cells[g];
      if (c)
        q = vector((k) => (c.totals[k] + strength * q[k]) / (c.n + strength));
    }
  return q;
}
export function coherent(q: Risk, n = 1) {
  return (
    targets.every((k) => Number.isFinite(q[k]) && q[k] >= 0 && q[k] <= n) &&
    q.immediate <= q.harm &&
    q.harm <= q.unsafe &&
    q.futureSingle <= q.future &&
    q.future <= q.first &&
    Math.max(q.first, q.low, q.high) <= q.robust &&
    q.robust <= q.unsafe &&
    q.robust <= q.first + q.low + q.high + 1e-12 &&
    q.harm + q.gain <= n + 1e-12 &&
    q.safeGain <= q.gain &&
    q.safeGain + q.unsafe <= n + 1e-12
  );
}
export function authorize(e?: Proof): Reason {
  const base = evidenceReason(e);
  if (!e || base !== "accept") return base;
  if (
    e.firstTeams !== 0 ||
    e.futureTeams !== 0 ||
    e.firstUpper !== upperBound(e.teams, e.firstTeams) ||
    !(e.firstUpper <= design.maxFirstUpper)
  )
    return "unsafe";
  return "accept";
}
export function gate(rule: Rule, q: Risk): Reason {
  if (!variants.includes(rule)) throw new Error("INVALID_SCREENED_RULE");
  if (rule === "retain") return "hold";
  if (rule === "screenOnly") return "accept";
  if (!coherent(q)) return "decline";
  if (q.immediate > design.maxImmediate) return "immediate";
  if (q.harm > design.maxHarm) return "harm";
  if (q.gain < design.minGain) return "gain";
  if (rule === "postRisk") return "accept";
  if (q.first > design.maxFirst || q.future > design.maxFuture) return "harm";
  if (rule === "firstGuard") return "accept";
  if (q.robust > design.maxFirst || q.unsafe > design.maxHarm) return "harm";
  if (q.safeGain < design.minGain) return "gain";
  return "accept";
}
export function decide(
  rule: Rule,
  model: Model,
  prior: Prior,
  d: StreamDesign,
  pace: boolean,
  s: State,
) {
  const {
    key,
    f,
    reason,
    qualified: pass,
  } = earlier("fourWay", prior, d, pace, s);
  // The working policy never sees an arrival suffix or a replay label.
  const q = pass ? predict(model.fit, key, f.immediate) : null;
  const check = rule === "retain" ? "hold" : q ? gate(rule, q) : reason;
  const qualified = check === "accept";
  return {
    key,
    f: { ...f, q },
    qualified,
    reason:
      qualified && rule === "screened" ? authorize(model.support[key]) : check,
  };
}
export function validateModel({ fit, support }: Model) {
  validateSupport(support);
  for (const e of Object.values(support)) {
    assert([e.firstTeams, e.futureTeams].every(Number.isSafeInteger));
    assert(
      e.futureTeams >= 0 &&
        e.futureTeams <= e.firstTeams &&
        e.firstTeams <= e.harms,
    );
    assert.equal(e.firstUpper, upperBound(e.teams, e.firstTeams));
  }
  const { scores, cells } = fit;
  assert(
    scores.length === design.strengths.length &&
      scores.every((v) => v >= 0 && v <= 1),
  );
  assert.equal(
    fit.strength,
    design.strengths[scores.indexOf(Math.min(...scores))],
  );
  const children = new Map<string, Set<string>>();
  for (const k of keys)
    for (const i of [0, design.maxImmediate]) {
      const gs = groups(k, i);
      for (const [j, g] of gs.entries()) {
        if (!children.has(g)) children.set(g, new Set());
        if (j) {
          const parent = children.get(gs[j - 1]);
          assert(parent);
          parent.add(g);
        }
      }
    }
  assert(cells.all.n > 0);
  for (const [g, c] of Object.entries(cells)) {
    assert(Number.isSafeInteger(c.n) && c.n > 0 && coherent(c.totals, c.n));
    assert.deepEqual(Object.keys(c.totals), [...targets]);
    assert(Object.values(c.totals).every(Number.isSafeInteger));
    const sub = children.get(g);
    assert(sub);
    if (sub.size) {
      const parts = [...sub].map((k) => cells[k]).filter(Boolean);
      assert.equal(
        c.n,
        parts.reduce((n, x) => n + x.n, 0),
      );
      for (const k of targets)
        assert.equal(
          c.totals[k],
          parts.reduce((n, x) => n + x.totals[k], 0),
        );
    }
    if (g !== "all")
      assert([...children].some(([p, sub]) => sub.has(g) && cells[p]));
  }
}
export function loadModel(): Model {
  const s = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(s.design, design);
  validateModel(s.model);
  return s.model;
}
