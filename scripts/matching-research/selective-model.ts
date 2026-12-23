import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { horizons } from "./claimant-model";
import {
  cells,
  design as pairedDesign,
  estimate,
  groups,
  predict,
  validate,
  validateComponent,
  type Cell,
  type Component,
  type Input,
  type Model as Paired,
  type Scores,
} from "./paired-model";
import { unit } from "./proposal-model";
import { stages } from "./selective-sample";

export const rules = [
  "nominee",
  "selectedNet",
  "lossCap",
  "selective",
] as const;
export type Rule = (typeof rules)[number];
export const design = {
  version: 1,
  synthetic: true,
  stages,
  previousDesign: pairedDesign,
  proposal:
    "funded replacement selected by the comparable-benefit joint optimizer before recovery scoring",
  immediate:
    "original claim offered in the decision week with the first partner only",
  evidence:
    "one trial per reviewer team with at least one point-qualified nomination in this schedule cell, any immediate loss is a failure",
  extension:
    "fixed additional cohort, replay only nominations passing both frozen point tests",
  pointLimit: 0.05,
  minTeams: 30,
  upperLimit: 0.1,
  alpha: 0.05,
} as const;
export type Evidence = {
  teams: number;
  lossTeams: number;
  nominations: number;
  losses: number;
  upper: number;
};
export type Support = Record<Cell, Evidence>;
export type Fit = { recovery: Paired; immediate: Component };
export type Model = Fit & { support: Support };
export type Forecast = { scores: Scores; risk: number; cell: Cell };
export const file = new URL(
  "../../resources/docs/matching-research/selective-fit.json",
  import.meta.url,
);

// Invert the lower binomial tail in log space. With no eligible teams,
// even zero observed losses says nothing about the upper endpoint.
export function upperBound(teams: number, lossTeams: number) {
  if (
    !Number.isSafeInteger(teams) ||
    !Number.isSafeInteger(lossTeams) ||
    lossTeams < 0 ||
    lossTeams > teams
  )
    throw new Error("INVALID_TEAM_SUPPORT");
  if (lossTeams === teams) return 1;
  if (lossTeams === 0) return -Math.expm1(Math.log(design.alpha) / teams);
  const target = Math.log(design.alpha);
  let lo = 0,
    hi = 1;
  for (let j = 0; j < 52; j++) {
    const p = (lo + hi) / 2;
    const odds = Math.log(p) - Math.log1p(-p);
    let term = teams * Math.log1p(-p),
      total = term;
    for (let i = 1; i <= lossTeams; i++) {
      term += Math.log((teams - i + 1) / i) + odds;
      total =
        Math.max(total, term) + Math.log1p(Math.exp(-Math.abs(total - term)));
    }
    if (total > target) lo = p;
    else hi = p;
  }
  return hi;
}
export function validateModel(model: Model) {
  validate(model.recovery);
  validateComponent(model.immediate);
  for (const g of groups) {
    const { n, positive } = model.immediate.offsets[g];
    assert.equal(n, model.recovery.change.now.offsets[g].n);
    assert(positive <= model.recovery.change.now.offsets[g].positive);
  }
  for (const cell of cells) {
    const { teams, lossTeams, nominations, losses, upper } =
      model.support[cell];
    assert.equal(upper, upperBound(teams, lossTeams));
    assert(
      Number.isSafeInteger(nominations) &&
        Number.isSafeInteger(losses) &&
        teams <= nominations &&
        lossTeams <= losses &&
        losses <= nominations &&
        teams - lossTeams <= nominations - losses,
    );
    assert(
      (losses === 0) === (lossTeams === 0) &&
        (teams === 0) === (nominations === 0),
    );
  }
}
export function loadModel(): Model {
  const saved = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(saved.design, design);
  validateModel(saved.model);
  return saved.model;
}
export function forecast(model: Fit, row: Input): Forecast {
  return {
    cell: row.cell,
    scores: predict(model.recovery, row),
    risk: estimate(model.immediate, row.x, row.cell),
  };
}
export const nonnegative = (f: Forecast) =>
  horizons.every(
    (h) =>
      Number.isFinite(f.scores[h].difference) && f.scores[h].difference >= 0,
  );
export const lowRisk = (f: Forecast) =>
  unit(f.risk) && f.risk <= design.pointLimit;
export function qualifies(model: Fit, row: Input) {
  const f = forecast(model, row);
  return nonnegative(f) && lowRisk(f);
}
export function reason(rule: Rule, f: Forecast, support: Support) {
  if (!rules.includes(rule)) throw new Error("INVALID_SELECTIVE_RULE");
  if (rule === "nominee") return "accept";
  if (!nonnegative(f)) return "decline";
  if (rule === "selectedNet") return "accept";
  if (!lowRisk(f)) return "risk";
  if (rule === "lossCap") return "accept";
  const e = support[f.cell];
  if (!e || !Number.isSafeInteger(e.teams) || e.teams < design.minTeams)
    return "sparse";
  if (!unit(e.upper) || e.upper > design.upperLimit) return "uncertain";
  return "accept";
}
