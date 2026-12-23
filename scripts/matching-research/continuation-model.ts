import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { horizons } from "./claimant-model";
import { settings } from "./claimant-sample";
import type { StreamDesign } from "./continuous-trial";
import type { State } from "./continuation-replay";
import { stages } from "./continuation-sample";
import { individualNames } from "./counterfactual-state";
import { predictLogistic, applyPlatt } from "./multi-statistics";
import {
  cells,
  design as pairedDesign,
  effect,
  estimate,
  features,
  predict,
  validate,
  validateComponent,
  type Model as Paired,
  type Cell,
  type Component,
  type Effect,
} from "./paired-model";
import { unit } from "./proposal-model";
import { design as previous, upperBound } from "./selective-model";
import { panels } from "./selective-panels";

export const phases = ["initial", "after"] as const;
export type Phase = (typeof phases)[number];
export const phase = (s: State): Phase =>
  s.history.team ? "after" : "initial";
export const targets = ["offer", "meeting", "opportunity"] as const;
export type Target = (typeof targets)[number];
export const design = {
  version: 1,
  synthetic: true,
  stages,
  previous: previous.version,
  pairedDesign,
  settings,
  conditions: settings.map((k) => {
    const { busy, pressure, activeWeeks } = panels[k];
    return { busy, pressure, activeWeeks };
  }),
  phases,
  targets,
  individualNames,
  history:
    "Count earlier declined substitutions by this reviewer team, pool and original claim. Exclude the current opening.",
  labels:
    "Flip one decision reached under frozen Experiment 26. Resume that policy on both branches.",
  gain: "Timely first offer or meeting by the fourth decision from the replacement's arrival. Also measure any offer in four decisions from the switch.",
  evidence:
    "Prior abstention, staffing, pressure, duration, pacing and both schedule groups must match. Count each exposed desk once per stratum.",
  pointLimit: previous.pointLimit,
  minTeams: previous.minTeams,
  upperLimit: previous.upperLimit,
  alpha: previous.alpha,
  minLift: 0.01,
  minEvents: 5,
  penalty: 6,
  historyNames: ["earlierTeam", "earlierPool", "earlierClaim", "weeksSince"],
} as const;
export type Binary = {
  n: number;
  positive: number;
  fitN: number;
  fitPositive: number;
} & (
  | { kind: "constant"; rate: number }
  | {
      kind: "logistic";
      weights: number[];
      calibration: Parameters<typeof applyPlatt>[0];
    }
);
export type Models = {
  recovery: Paired;
  immediate: Component;
  partner: Record<Target, { change: Binary; win: Binary }>;
};
export type Fit = Record<Phase, Models>;
export type Evidence = {
  teams: number;
  proposals: number;
  lossTeams: number;
  wins: number;
  harms: number;
  upper: number;
  lower: number;
};
export type Support = Record<string, Evidence>;
export type Model = { fit: Fit; support: Support };
export const file = new URL(
  "../../resources/docs/matching-research/continuation-fit.json",
  import.meta.url,
);
export const width =
  features.length + individualNames.length + design.historyNames.length;
export function vector(s: State) {
  const h = s.history;
  if (
    ![h.team, h.pool, h.claim, h.gap].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    ) ||
    h.team < h.pool ||
    h.pool < h.claim ||
    !!h.gap !== !!h.team ||
    s.partner.length !== individualNames.length ||
    !s.partner.every(unit) ||
    s.partner[individualNames.indexOf("partner")] !== 1 ||
    s.pair.x.length !== features.length ||
    !s.pair.x.every(Number.isFinite)
  )
    throw new Error("INVALID_CONTINUATION_STATE");
  return [
    ...s.pair.x,
    ...s.partner,
    Math.min(1, h.team / 4),
    Math.min(1, h.pool / 3),
    +!!h.claim,
    Math.min(1, h.gap / 26),
  ];
}
export function possible(s: State, k: Target) {
  if (k === "opportunity") return true;
  return (
    !!s.partner[individualNames.indexOf("within28")] &&
    (k === "meeting" || s.partner[individualNames.indexOf("priorOffers")] === 0)
  );
}
export function setting(d: StreamDesign) {
  const i = design.conditions.findIndex(
    (c) =>
      d.busy === c.busy &&
      d.pressure === c.pressure &&
      d.activeWeeks === c.activeWeeks,
  );
  if (i < 0) throw new Error("UNKNOWN_CONTINUATION_CONDITIONS");
  return settings[i];
}
export function cellKey(p: Phase, c: Cell, d: StreamDesign, pace: boolean) {
  if (!phases.includes(p) || !cells.includes(c) || typeof pace !== "boolean")
    throw new Error("INVALID_CONTINUATION_KEY");
  return [setting(d), pace ? "paced" : "unpaced", p, c].join("/");
}
export const keys = settings.flatMap((k) =>
  [true, false].flatMap((a) =>
    phases.flatMap((p) => cells.map((c) => cellKey(p, c, panels[k], a))),
  ),
);
function probability(head: Binary, x: number[]) {
  return head.kind === "constant"
    ? head.rate
    : applyPlatt(head.calibration, predictLogistic(head.weights, x));
}
export function forecast(fit: Fit, s: State) {
  const model = fit[phase(s)],
    x = vector(s);
  const partner = {} as Record<Target, Effect>;
  for (const k of targets) {
    const m = model.partner[k];
    partner[k] = possible(s, k)
      ? effect(probability(m.change, x), probability(m.win, x))
      : effect(0, 0);
  }
  return {
    scores: predict(model.recovery, s.pair),
    risk: estimate(model.immediate, x, s.pair.cell),
    partner,
  };
}
export type Forecast = ReturnType<typeof forecast>;
export const protects = (f: Forecast) =>
  horizons.every(
    (h) =>
      Number.isFinite(f.scores[h].difference) && f.scores[h].difference >= 0,
  );
export const lowRisk = (f: Forecast) =>
  unit(f.risk) && f.risk <= design.pointLimit;
export function benefits(f: Forecast) {
  const { offer, meeting } = f.partner;
  return (
    unit(offer.difference) &&
    unit(meeting.difference) &&
    Math.max(offer.difference, meeting.difference) >= design.minLift
  );
}
export const qualifies = (f: Forecast) =>
  protects(f) && lowRisk(f) && benefits(f);
export const variants = [
  "unchanged",
  "recoveryOnly",
  "immediateCap",
  "partnerOnly",
  "pointChecks",
  "continuation",
] as const;
export type Rule = (typeof variants)[number];
export const reasons = [
  "hold",
  "decline",
  "risk",
  "gain",
  "sparse",
  "unsafe",
  "unproven",
  "accept",
] as const;
export type Reason = (typeof reasons)[number];
export function evidenceReason(e?: Evidence): Reason {
  if (!e || !Number.isSafeInteger(e.teams) || e.teams < design.minTeams)
    return "sparse";
  if (!unit(e.upper) || e.upper > design.upperLimit) return "unsafe";
  if (!unit(e.lower) || e.lower <= 0.5) return "unproven";
  return "accept";
}
export function reason(rule: Rule, f: Forecast, e?: Evidence): Reason {
  if (!variants.includes(rule)) throw new Error("INVALID_CONTINUATION_RULE");
  if (rule === "unchanged") return "hold";
  if (rule === "partnerOnly") return benefits(f) ? "accept" : "gain";
  if (!protects(f)) return "decline";
  if (rule === "recoveryOnly") return "accept";
  if (!lowRisk(f)) return "risk";
  if (rule === "immediateCap") return "accept";
  if (!benefits(f)) return "gain";
  return rule === "pointChecks" ? "accept" : evidenceReason(e);
}
export function decide(
  rule: Rule,
  model: Model,
  d: StreamDesign,
  pace: boolean,
  s: State,
) {
  const key = cellKey(phase(s), s.pair.cell, d, pace);
  const f = forecast(model.fit, s);
  return { key, f, reason: reason(rule, f, model.support[key]) };
}
export function validateModel(m: Model) {
  for (const p of phases) {
    const h = m.fit[p];
    validate(h.recovery);
    validateComponent(h.immediate, width);
    for (const g of cells) {
      assert.equal(
        h.immediate.offsets[g].n,
        h.recovery.change.now.offsets[g].n,
      );
      assert(
        h.immediate.offsets[g].positive <=
          h.recovery.change.now.offsets[g].positive,
      );
    }
    for (const k of targets) {
      const { change, win } = h.partner[k];
      assert.equal(change.positive, win.n);
      assert.equal(change.fitPositive, win.fitN);
      for (const b of [change, win]) {
        assert(
          [b.n, b.positive, b.fitN, b.fitPositive].every(
            (n) => Number.isSafeInteger(n) && n >= 0,
          ),
        );
        assert(b.positive <= b.n && b.fitPositive <= b.fitN);
        if (b.kind === "constant") {
          assert.equal(b.rate, (b.fitPositive + 0.5) / (b.fitN + 1));
        } else {
          assert.equal(b.kind, "logistic");
          assert.equal(b.weights.length, width + 1);
          assert(b.weights.every(Number.isFinite));
          applyPlatt(b.calibration, 0.5);
        }
      }
    }
  }
  assert.deepEqual(Object.keys(m.support).sort(), [...keys].sort());
  for (const e of Object.values(m.support)) {
    assert(
      [e.teams, e.proposals, e.lossTeams, e.wins, e.harms].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ),
    );
    assert(
      e.proposals >= e.teams &&
        !!e.teams === !!e.proposals &&
        e.wins + e.harms <= e.teams,
    );
    assert.equal(e.upper, upperBound(e.teams, e.lossTeams));
    assert.equal(e.lower, 1 - upperBound(e.wins + e.harms, e.harms));
  }
}
export function loadModel(): Model {
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(saved.design, design);
  validateModel(saved.model);
  return saved.model;
}
