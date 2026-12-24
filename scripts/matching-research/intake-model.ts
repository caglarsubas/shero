import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { settings } from "./claimant-sample";
import {
  cells,
  regimes,
  types,
  type Case,
  type Predictor,
} from "./intake-data";
import { stages } from "./intake-sample";
import { design as prior } from "./loss-model";
import { panels } from "./loss-references";
import { fitLogistic, predictLogistic } from "./multi-statistics";
import { unit } from "./proposal-model";
import type { Proof } from "./screened-model";
import { approval } from "./slot-model";
import { keys } from "./continuation-model";

export const design = {
  version: 1,
  synthetic: true,
  stages,
  cells,
  regimes,
  types,
  source: "Experiment 32 paired directional future loss on open comparisons",
  calibration:
    "All qualified and multi-open slots, one in four remaining single-open slots, inverse inclusion weighting",
  stress:
    "One and five admissions per pool after dispatch plus original intake",
  challenge:
    "All slots with two or more qualified alternatives in a separate variable-intake annual sample",
  penalty: 4,
  ceilings: prior.ceilings,
  minGain: prior.minGain,
  support:
    "At most one first passing decision per team. Require separate evidence for intake within every existing approval group.",
} as const;
export const file = new URL(
  "../../resources/docs/matching-research/intake-fit.json",
  import.meta.url,
);
export type Head = { risk: number[]; visible: number[] };
export type Fit = { pooled: Head; conditional: Head };
export type Model = { fit: Fit; support: Record<string, Proof> };

export function features(r: Predictor, conditional: boolean) {
  const { p, cell, kind, qualified, multiple } = r;
  assert(
    unit(p) &&
      cells.includes(cell) &&
      types.includes(kind) &&
      typeof multiple === "boolean" &&
      typeof qualified === "boolean",
  );
  const between = kind === "partners";
  assert(!between || multiple);
  const q = Math.max(1e-8, Math.min(1 - 1e-8, p));
  // A common slope preserves ordering within an exact covariate pattern.
  const common = [
    Math.log(q / (1 - q)),
    +between,
    +multiple,
    +qualified,
    +(qualified && between),
  ];
  if (!conditional) return common;
  const [panel, intake] = cell.split("/");
  const d = panels[panel as (typeof settings)[number]];
  const factors = [
    +d.busy,
    +d.pressure,
    +(d.activeWeeks === 52),
    +(intake === "variable"),
  ];
  // Ridge-shrunk deviations from shared staffing and intake effects.
  const indicators = cells.map((k) => +(k === cell));
  return [
    ...common,
    ...factors,
    ...factors.map((t) => t * +between),
    ...indicators,
    ...indicators.map((t) => t * +between),
  ];
}
function trainHead(rows: Case[], conditional: boolean, visible: boolean) {
  const examples = rows.flatMap((r) => {
    assert(
      [1, 4].includes(r.weight) &&
        [0, 1].includes(r.y) &&
        [0, 1].includes(r.actual) &&
        r.actual <= r.y,
    );
    if (visible && !r.y) return [];
    const x = {
      features: features(r, conditional),
      label: !!(visible ? r.actual : r.y),
    };
    return Array.from({ length: r.weight }, () => x);
  });
  if (!examples.some((t) => t.label) || !examples.some((t) => !t.label))
    throw Error("INSUFFICIENT_INTAKE_OUTCOMES");
  const b = fitLogistic(examples, design.penalty);
  // For a negative unconstrained slope the constrained solution is at zero.
  if (visible || b[1] >= 0) return b;
  const [intercept, ...rest] = fitLogistic(
    examples.map((t) => ({ ...t, features: t.features.slice(1) })),
    design.penalty,
  );
  return [intercept, 0, ...rest];
}
export function estimate(rows: Case[]): Fit {
  const head = (conditional: boolean) => ({
    risk: trainHead(rows, conditional, false),
    visible: trainHead(rows, conditional, true),
  });
  return { pooled: head(false), conditional: head(true) };
}
export function predict(f: Fit, r: Predictor, conditional = true) {
  const x = features(r, conditional);
  const head = conditional ? f.conditional : f.pooled;
  const risk = predictLogistic(head.risk, x);
  const actual = risk * predictLogistic(head.visible, x);
  assert(unit(risk) && unit(actual) && actual <= risk);
  return { risk, actual };
}
export function validate(model: Model) {
  for (const conditional of [true, false]) {
    const h = conditional ? model.fit.conditional : model.fit.pooled;
    const x = features(
      {
        cell: cells[0],
        kind: "partners",
        p: 0.01,
        multiple: true,
        qualified: false,
      },
      conditional,
    );
    assert(h.risk[1] >= 0);
    for (const beta of [h.risk, h.visible])
      assert(beta.length === x.length + 1 && beta.every(Number.isFinite));
  }
  for (const [key, t] of Object.entries(model.support)) {
    const [regime, count, role, size, ...context] = key.split("/").reverse();
    assert(
      regimes.some((v) => v === regime) &&
        ["choice", "alone"].includes(count) &&
        ["nominee", "alternative"].includes(role) &&
        ["one", "multiple"].includes(size),
    );
    if (size === "one") assert(count === "alone" && role === "nominee");
    const cell = context.reverse().join("/");
    assert(
      keys.includes(cell) &&
        cell.includes("/paced/") &&
        approval(t) !== "invalid",
    );
  }
}
export function loadModel(): Model {
  const x = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(x.design, design);
  validate(x.model);
  return x.model;
}
