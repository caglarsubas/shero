import assert from "node:assert/strict";
import { adjust } from "./arrival-risk";
import { served, horizons, type Horizon } from "./claimant-model";
import {
  applyPlatt,
  fitLogistic,
  fitPlatt,
  predictLogistic,
} from "./multi-statistics";
import {
  cells,
  design,
  direction,
  family,
  groups,
  predict,
  validate,
  type Group,
  type Input,
  type Model,
  type Component,
  type Offset,
} from "./paired-model";
import { sum } from "./simulate";
const round = (n: number) => Number(n.toFixed(6)) || 0;
export type Labelled = Input & {
  team: number;
  before: number | null;
  after: number | null;
};
export function label(r: Pick<Labelled, "before" | "after">, h: Horizon) {
  return Number(served(r.after, h)) - Number(served(r.before, h));
}
type RecordScore = { p: number; label: boolean };
export function offset(rows: RecordScore[]): Offset {
  const n = rows.length,
    positive = rows.filter((r) => r.label).length;
  if (!n) return { n, positive, shift: 0 };
  // Fixed slope, penalized intercept relative to the parent calibration.
  let lo = -12,
    hi = 12;
  for (let j = 0; j < 60; j++) {
    const mid = (lo + hi) / 2;
    const residual =
      positive -
      sum(rows.map((r) => adjust(r.p, mid))) -
      design.offsetPenalty * mid;
    if (residual > 0) lo = mid;
    else hi = mid;
  }
  return { n, positive, shift: (lo + hi) / 2 };
}
function includes(g: Group, row: Input) {
  return row.cell === g || family(row.cell) === g;
}
type Observation = {
  cell: Input["cell"];
  features: number[];
  label: boolean;
  h: Horizon;
};
function fitted(
  train: Observation[],
  calibration: Observation[],
  symmetric = false,
) {
  const observations = symmetric
    ? train.flatMap((r) => [
        r,
        { features: r.features.map((x) => -x), label: !r.label },
      ])
    : train;
  const weights = fitLogistic(
    observations,
    design.penalty * (symmetric ? 2 : 1),
  );
  const scores = calibration.map((r) => ({
    ...r,
    score: predictLogistic(weights, r.features),
  }));
  const platt = fitPlatt(scores);
  return { weights, platt, scores };
}
function calibrate(fit: ReturnType<typeof fitted>): Component {
  const { weights, scores } = fit;
  const platt = { ...fit.platt };
  const rows = scores.map((r) => ({ ...r, p: applyPlatt(platt, r.score) }));
  const offsets = {} as Component["offsets"];
  for (const g of ["flex", "single"] as const)
    offsets[g] = offset(rows.filter((r) => family(r.cell) === g));
  for (const cell of cells) {
    const parent = offsets[family(cell)];
    offsets[cell] = offset(
      rows
        .filter((r) => r.cell === cell)
        .map((r) => ({ p: adjust(r.p, parent.shift), label: r.label })),
    );
  }
  return { weights, platt, offsets };
}
export function fitBinary(
  train: Labelled[],
  calibration: Labelled[],
  h: Horizon,
  target: (r: Labelled) => boolean,
) {
  const observations = (rows: Labelled[]) =>
    rows.map((r) => ({ cell: r.cell, features: r.x, h, label: target(r) }));
  return calibrate(fitted(observations(train), observations(calibration)));
}
export function fitEffects(train: Labelled[], calibration: Labelled[]) {
  const change = {} as Model["change"];
  // A switch can change several deadlines. Borrow direction evidence across
  // them while retaining each deadline's own disagreement rate.
  const wins = (rows: Labelled[]) =>
    horizons.flatMap((h) =>
      rows
        .filter((r) => label(r, h) !== 0)
        .map((r) => ({
          cell: r.cell,
          features: direction(r, h),
          h,
          label: label(r, h) > 0,
        })),
    );
  const shared = fitted(wins(train), wins(calibration), true);
  for (const h of horizons) {
    change[h] = fitBinary(train, calibration, h, (r) => label(r, h) !== 0);
  }
  const model = { win: calibrate(shared), change };
  validate(model);
  return model;
}
export function evaluateEffects(model: Model, validation: Labelled[]) {
  const scored = validation.map((r) => ({
    ...r,
    pooled: predict(model, r, false),
    separate: predict(model, r),
  }));
  type Scored = (typeof scored)[number];
  function report(rows: Scored[], h: Horizon) {
    const n = rows.length,
      teams = new Set(rows.map((t) => t.team)).size;
    if (!n) return null;
    const mean = (f: (r: Scored) => number) => round(sum(rows.map(f)) / n);
    function estimate(e: number[]) {
      const cluster = new Map<number, number>();
      const bias = sum(e) / n;
      for (const [i, r] of rows.entries())
        cluster.set(r.team, (cluster.get(r.team) ?? 0) + e[i] - bias);
      const se =
        teams > 1
          ? round(
              Math.sqrt(
                (teams / (teams - 1)) *
                  sum([...cluster.values()].map((x) => x * x)),
              ) / n,
            )
          : null;
      return { average: round(bias), se };
    }
    function error(f: (r: Scored) => number) {
      const e = rows.map((r) => f(r) - label(r, h));
      const { average: bias, se } = estimate(e);
      return {
        predicted: mean(f),
        mse: round(sum(e.map((x) => x * x)) / n),
        bias,
        se,
      };
    }
    function mseChange(f: (r: Scored) => number) {
      return estimate(
        rows.map((r) => {
          const y = label(r, h);
          return (r.separate[h].difference - y) ** 2 - (f(r) - y) ** 2;
        }),
      );
    }
    function paired(kind: "separate" | "pooled") {
      const k = (r: Scored) => r[kind][h];
      return {
        ...error((r) => k(r).difference),
        gain: mean((r) => k(r).gain),
        loss: mean((r) => k(r).loss),
        brier: mean((r) => {
          const y = label(r, h),
            p = k(r);
          return (
            (p.gain - Number(y === 1)) ** 2 +
            (p.loss - Number(y === -1)) ** 2 +
            (p.tie - Number(y === 0)) ** 2
          );
        }),
      };
    }
    return {
      n,
      teams,
      gains: rows.filter((r) => label(r, h) === 1).length,
      losses: rows.filter((r) => label(r, h) === -1).length,
      observed: mean((r) => label(r, h)),
      zero: error(() => 0),
      marginal: error((r) => r.marginal[h]),
      pooled: paired("pooled"),
      separate: paired("separate"),
      mseChange: {
        vsMarginal: mseChange((r) => r.marginal[h]),
        vsPooled: mseChange((r) => r.pooled[h].difference),
        vsZero: mseChange(() => 0),
      },
    };
  }
  const same = (r: Scored, kind: "pooled" | "separate") =>
    horizons.every((k) => r[kind][k].difference >= 0);
  function summary(rows: Scored[]) {
    return Object.fromEntries(
      horizons.map((h) => [h, report(rows, h)]),
    ) as Record<Horizon, ReturnType<typeof report>>;
  }
  const checks = {
    all: scored,
    singleReplacement: scored.filter((r) => r.cell.endsWith("Single")),
    flexReplacement: scored.filter((r) => r.cell.endsWith("Flex")),
    admitted: scored.filter((r) => same(r, "separate")),
    singleAdmitted: scored.filter(
      (r) => family(r.cell) === "single" && same(r, "separate"),
    ),
    flexAdmitted: scored.filter(
      (r) => family(r.cell) === "flex" && same(r, "separate"),
    ),
    stackedAdmitted: scored.filter(
      (r) => same(r, "separate") && horizons.every((h) => r.marginal[h] >= 0),
    ),
    pooledAdmitted: scored.filter((r) => same(r, "pooled")),
    marginalAdmitted: scored.filter((r) =>
      horizons.every((h) => r.marginal[h] >= 0),
    ),
  };
  const output = {} as Record<
    Group | keyof typeof checks,
    ReturnType<typeof summary>
  >;
  for (const g of groups)
    output[g] = summary(scored.filter((r) => includes(g, r)));
  for (const g of Object.keys(checks) as (keyof typeof checks)[])
    output[g] = summary(checks[g]);
  assert.equal(output.all.four?.n, validation.length);
  return output;
}
