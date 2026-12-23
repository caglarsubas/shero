import assert from "node:assert/strict";
import { keys } from "./continuation-model";
import type { Outcomes } from "./continuation-replay";
import { evidence, outcomes } from "./joint-gain-fit";
import { loses, type Impact } from "./screened-impact";
import {
  coherent,
  design,
  gate,
  groups,
  predict,
  targets,
  vector,
  type Fit,
  type Model,
  type Risk,
} from "./screened-model";
import { upperBound } from "./selective-model";
import { sum } from "./simulate";

export type Label = Outcomes & { access: Impact };
export function labels(actual: Label, low: Label, high: Label): Risk {
  const y = outcomes(actual);
  const all = [actual, low, high];
  const first = (t: Label) => loses(t.access.all);
  const robust = all.some(first);
  const unsafe = robust || all.some((t) => outcomes(t).harm);
  const v = {
    immediate: +y.immediate,
    harm: +y.harm,
    gain: +y.gain,
    first: +first(actual),
    future: +loses(actual.access.future),
    futureSingle: +loses(actual.access.futureSingle),
    low: +first(low),
    high: +first(high),
    robust: +robust,
    unsafe: +unsafe,
    safeGain: +(y.gain && !unsafe),
  };
  assert(coherent(v));
  return v;
}
export type Row = {
  team: number;
  key: string;
  prior: Pick<Risk, "gain" | "immediate" | "harm">;
  y: Risk;
  access: Impact;
  low: Impact;
  high: Impact;
};
export function estimate(rows: Row[]): Fit["cells"] {
  const cells: Fit["cells"] = {};
  for (const r of rows) {
    assert(coherent(r.y));
    for (const g of groups(r.key, r.prior.immediate)) {
      cells[g] ??= { n: 0, totals: vector(() => 0) };
      const c = cells[g];
      c.n++;
      for (const k of targets) c.totals[k] += r.y[k];
    }
  }
  return cells;
}
export function train(training: Row[], calibration: Row[]): Fit {
  assert(training.length && calibration.length);
  const cells = estimate(training);
  const scores = design.strengths.map(
    (strength) =>
      sum(
        calibration.map((r) => {
          const p = predict(
            { cells, strength, scores: [] },
            r.key,
            r.prior.immediate,
          );
          return sum(targets.map((k) => (p[k] - r.y[k]) ** 2)) / targets.length;
        }),
      ) / calibration.length,
  );
  const strength = design.strengths[scores.indexOf(Math.min(...scores))];
  return { cells: estimate([...training, ...calibration]), strength, scores };
}
export function proof(rows: Row[]) {
  const certified = evidence(
    rows.map(({ team, y }) => ({
      team,
      gain: !!y.safeGain,
      immediate: !!y.immediate,
      harm: !!y.unsafe,
    })),
  );
  const count = (k: "robust" | "future") =>
    new Set(rows.filter((r) => r.y[k]).map((r) => r.team)).size;
  const firstTeams = count("robust");
  return {
    ...certified,
    firstTeams,
    futureTeams: count("future"),
    firstUpper: upperBound(certified.teams, firstTeams),
  };
}
export function withEvidence(fit: Fit, rows: Row[]): Model {
  const eligible = rows.filter(
    (r) =>
      gate("screened", predict(fit, r.key, r.prior.immediate)) === "accept",
  );
  const support = Object.fromEntries(
    keys.map((k) => [k, proof(eligible.filter((r) => r.key === k))]),
  );
  return { fit, support };
}
