import assert from "node:assert/strict";
import { horizons, type Horizon } from "./claimant-model";
import { fitEffects, fitBinary, label, type Labelled } from "./paired-fit";
import {
  cells,
  family,
  groups,
  predict,
  type Model as Paired,
  type Group,
} from "./paired-model";
import {
  forecast,
  lowRisk,
  nonnegative,
  reason,
  upperBound,
  validateModel,
  type Fit,
  type Model,
  type Support,
} from "./selective-model";
import { sum } from "./simulate";

export const lostNow = (r: Labelled) => label(r, "now") === -1;
export function train(rows: Labelled[], calibration: Labelled[]): Fit {
  return {
    recovery: fitEffects(rows, calibration),
    immediate: fitBinary(rows, calibration, "now", lostNow),
  };
}
// A team can provide multiple observations but counts just once per
// schedule cell. One or more immediate losses make it a loss team.
export function support(
  rows: { cell: Labelled["cell"]; team: number; lost: boolean }[],
): Support {
  const evidence = {} as Support;
  for (const c of cells) {
    const same = rows.filter((r) => r.cell === c),
      losses = same.filter((r) => r.lost);
    const teams = new Set(same.map((r) => r.team)).size,
      lossTeams = new Set(losses.map((r) => r.team)).size;
    evidence[c] = {
      teams,
      lossTeams,
      nominations: same.length,
      losses: losses.length,
      upper: upperBound(teams, lossTeams),
    };
  }
  return evidence;
}
export function withEvidence(fit: Fit, evidence: Labelled[]): Model {
  const passed = evidence.filter((r) => {
    const f = forecast(fit, r);
    return nonnegative(f) && lowRisk(f);
  });
  const model = {
    ...fit,
    support: support(
      passed.map((r) => ({ cell: r.cell, team: r.team, lost: lostNow(r) })),
    ),
  };
  validateModel(model);
  return model;
}
const round = (n: number) => Number(n.toFixed(6)) || 0;
export function assess(
  model: Model,
  old: Paired,
  rows: Labelled[],
  prevalence: number,
) {
  const scored = rows.map((r) => {
    const f = forecast(model, r);
    return {
      ...r,
      f,
      old: predict(old, r),
      decision: reason("selective", f, model.support),
    };
  });
  type Scored = (typeof scored)[number];
  function report(sample: Scored[]) {
    const n = sample.length;
    if (!n) return null;
    const teams = new Set(sample.map((r) => r.team)).size;
    const average = (fn: (r: Scored) => number) =>
      round(sum(sample.map(fn)) / n);
    function estimate(fn: (r: Scored) => number) {
      const v = sample.map(fn),
        mean = sum(v) / n;
      const cluster = new Map<number, number>();
      sample.forEach((r, i) => {
        cluster.set(r.team, (cluster.get(r.team) ?? 0) + v[i] - mean);
      });
      const se =
        teams < 2
          ? null
          : round(
              Math.sqrt(
                (teams / (teams - 1)) *
                  sum([...cluster.values()].map((c) => c * c)),
              ) / n,
            );
      return { mean: round(mean), se };
    }
    const brier = (r: Scored, p: number) => (p - Number(lostNow(r))) ** 2;
    function risk(fn: (r: Scored) => number) {
      return {
        predicted: average(fn),
        brier: average((r) => brier(r, fn(r))),
        bias: estimate((r) => fn(r) - Number(lostNow(r))),
      };
    }
    function recovery(h: Horizon) {
      const y = (r: Scored) => label(r, h);
      const error = (fn: (r: Scored) => number) =>
        average((r) => (fn(r) - y(r)) ** 2);
      return {
        gains: sample.filter((r) => y(r) === 1).length,
        losses: sample.filter((r) => y(r) === -1).length,
        observed: average(y),
        predicted: average((r) => r.f.scores[h].difference),
        marginalMSE: error((r) => r.marginal[h]),
        pairedMSE: error((r) => r.old[h].difference),
        selectedMSE: error((r) => r.f.scores[h].difference),
      };
    }
    return {
      n,
      teams,
      observedLoss: average((r) => Number(lostNow(r))),
      constant: risk(() => prevalence),
      paired: risk((r) => r.old.now.loss),
      refitIndirect: risk((r) => r.f.scores.now.loss),
      direct: risk((r) => r.f.risk),
      changeVsPaired: estimate(
        (r) => brier(r, r.f.risk) - brier(r, r.old.now.loss),
      ),
      changeVsIndirect: estimate(
        (r) => brier(r, r.f.risk) - brier(r, r.f.scores.now.loss),
      ),
      recovery: Object.fromEntries(
        horizons.map((h) => [h, recovery(h)]),
      ) as Record<Horizon, ReturnType<typeof recovery>>,
    };
  }
  const checks = {
    all: scored,
    net: scored.filter((r) => nonnegative(r.f)),
    low: scored.filter((r) => lowRisk(r.f)),
    qualified: scored.filter((r) => nonnegative(r.f) && lowRisk(r.f)),
    accepted: scored.filter((r) => r.decision === "accept"),
    sparse: scored.filter((r) => r.decision === "sparse"),
    uncertain: scored.filter((r) => r.decision === "uncertain"),
    high: scored.filter((r) => r.decision === "risk"),
    declined: scored.filter((r) => r.decision === "decline"),
    priorRule: scored.filter((r) =>
      horizons.every((h) => r.old[h].difference >= 0),
    ),
  };
  const output = {} as Record<
    Group | keyof typeof checks,
    ReturnType<typeof report>
  >;
  for (const g of groups)
    output[g] = report(
      scored.filter((r) => r.cell === g || family(r.cell) === g),
    );
  for (const key of Object.keys(checks) as (keyof typeof checks)[])
    output[key] = report(checks[key]);
  assert.equal(output.all?.n, rows.length);
  return output;
}
