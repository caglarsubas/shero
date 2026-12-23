import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adjust } from "./arrival-risk";
import { tolerance } from "./claimant-control";
import {
  chances,
  horizons,
  type Horizon,
  type Model as ClaimModel,
} from "./claimant-model";
import { featureNames, settings } from "./claimant-sample";
import { applyPlatt, predictLogistic, type fitPlatt } from "./multi-statistics";
import { comparable, stages, type Contrast } from "./paired-sample";
import { unit } from "./proposal-model";
import { seed } from "./simulate";

export const cells = [
  "flexFlex",
  "flexSingle",
  "singleFlex",
  "singleSingle",
] as const;
export type Cell = (typeof cells)[number];
export const groups = ["flex", "single", ...cells] as const;
export type Group = (typeof groups)[number];
export const family = (c: Cell) => (c.startsWith("single") ? "single" : "flex");
const shared = [
  "claimLimited",
  "claimAge",
  "claimDegree",
  "claimWait",
  "firstRecoveryWeek",
  "joint",
  "prior",
  "pressure",
  "busy",
  "annual",
  "paced",
  "minutes",
  "remaining",
  "ready",
  "freeSlots",
] as const;
const variable = [
  "partnerLimited",
  "partnerAge",
  "partnerDegree",
  "mutualFit",
  "fitKnown",
  "flexibleReply",
  "claimMoves",
  "partnerMoves",
  "recentEndpoint",
  "deadlineEndpoint",
  "priorBenefit",
  "priorAccess",
  "priorIndividual",
  "priorFutureRepeat",
  "priorFutureAccess",
] as const;
export const features = [
  ...shared,
  ...variable.map((k) => `difference.${k}`),
  "rankGap",
  ...horizons.flatMap((k) => [`mean.${k}`, `difference.${k}`]),
];
export const design = {
  seed,
  synthetic: true,
  version: 2,
  settings,
  stages,
  horizons,
  features,
  cells,
  groups,
  tolerance,
  penalty: 6,
  offsetPenalty: 3,
  target:
    "original funded claim closes by each horizon with the alternative versus the top partner",
  reference:
    "same first-choice schedule and history, change one eligible partner, resume first-choice policy",
  direction:
    "shared symmetric logistic fit on discordant deadlines with signed differences and ten times the horizon-specific marginal difference",
  calibration:
    "Platt then penalized offsets for claimant and claimant by replacement window groups. Pool discordant deadlines for direction.",
} as const;
export type Offset = { n: number; positive: number; shift: number };
export type Component = {
  weights: number[];
  platt: ReturnType<typeof fitPlatt>;
  offsets: Record<Group, Offset>;
};
export type Model = { change: Record<Horizon, Component>; win: Component };
export type Input = {
  x: number[];
  cell: Cell;
  marginal: Record<Horizon, number>;
};
export type Effect = {
  gain: number;
  loss: number;
  tie: number;
  difference: number;
};
export type Scores = Record<Horizon, Effect>;
export const file = new URL(
  "../../resources/docs/matching-research/paired-fit.json",
  import.meta.url,
);
export function loadModel(): Model {
  const data = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(data.design, design);
  validate(data.model);
  return data.model;
}
export function validateComponent(head: Component, width = features.length) {
  assert(
    head.weights.length === width + 1 && head.weights.every(Number.isFinite),
  );
  applyPlatt(head.platt, 0.5);
  for (const g of groups) {
    const { n, positive, shift } = head.offsets[g];
    assert(
      Number.isSafeInteger(n) &&
        Number.isSafeInteger(positive) &&
        positive >= 0 &&
        positive <= n &&
        Number.isFinite(shift) &&
        Math.abs(shift) <= 12,
    );
  }
  for (const parent of ["flex", "single"] as const)
    for (const key of ["n", "positive"] as const)
      assert.equal(
        head.offsets[parent][key],
        cells
          .filter((c) => family(c) === parent)
          .reduce((n, c) => n + head.offsets[c][key], 0),
      );
}
export function validate(model: Model) {
  validateComponent(model.win, variable.length + 2);
  for (const k of horizons) validateComponent(model.change[k]);
  for (const g of groups)
    assert.equal(
      model.win.offsets[g].n,
      horizons.reduce((n, h) => n + model.change[h].offsets[g].positive, 0),
    );
}
export function input({ base, other }: Contrast, model: ClaimModel): Input {
  const a = base.x,
    b = other.x;
  const read = (x: number[], name: (typeof featureNames)[number]) =>
    x[featureNames.indexOf(name)];
  if (
    !comparable(base.rank, other.rank) ||
    a.length !== featureNames.length ||
    b.length !== a.length ||
    !a.every(unit) ||
    !b.every(unit) ||
    shared.some((k) => read(a, k) !== read(b, k)) ||
    read(a, "partnerLimited") !== 0 ||
    ![0, 1].includes(read(a, "claimLimited")) ||
    ![0, 1].includes(read(b, "partnerLimited"))
  )
    throw new Error("INVALID_PAIRED_INPUT");
  const cell = cells[2 * read(a, "claimLimited") + read(b, "partnerLimited")];
  const prior = chances(model, a),
    candidate = chances(model, b);
  const marginal = {} as Input["marginal"];
  const x = [
    ...shared.map((k) => read(a, k)),
    ...variable.map((k) => read(b, k) - read(a, k)),
    (base.rank - other.rank) / tolerance,
  ];
  for (const k of horizons) {
    marginal[k] = candidate[k] - prior[k];
    x.push((candidate[k] + prior[k]) / 2, 10 * marginal[k]);
  }
  return { cell, x, marginal };
}
export function effect(change: number, win: number): Effect {
  if (!unit(change) || !unit(win))
    throw new Error("INVALID_PAIRED_PROBABILITIES");
  const gain = change * win,
    loss = change * (1 - win);
  return { gain, loss, tie: 1 - change, difference: gain - loss };
}
export const direction = (row: Input, h: Horizon) => [
  ...row.x.slice(shared.length, shared.length + variable.length + 1),
  10 * row.marginal[h],
];
export function estimate(
  m: Component,
  x: number[],
  cell: Cell,
  separate = true,
) {
  const p = applyPlatt(m.platt, predictLogistic(m.weights, x));
  if (!separate) return p;
  return adjust(p, m.offsets[family(cell)].shift + m.offsets[cell].shift);
}
export function predict(model: Model, row: Input, separate = true): Scores {
  if (!cells.includes(row.cell) || row.x.length !== features.length)
    throw new Error("INVALID_PAIRED_FEATURES");
  const scores = {} as Scores;
  for (const k of horizons)
    scores[k] = effect(
      estimate(model.change[k], row.x, row.cell, separate),
      estimate(model.win, direction(row, k), row.cell, separate),
    );
  return scores;
}
