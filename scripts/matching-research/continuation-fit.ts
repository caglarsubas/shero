import assert from "node:assert/strict";
import { fitEffects, fitBinary, type Labelled } from "./paired-fit";
import { fitLogistic, predictLogistic, fitPlatt } from "./multi-statistics";
import { upperBound } from "./selective-model";
import { lostNow } from "./selective-fit";
import {
  design,
  phase,
  phases,
  targets,
  keys,
  possible,
  vector,
  qualifies,
  forecast,
  type Binary,
  type Target,
  type Fit,
  type Support,
  type Evidence,
} from "./continuation-model";
import type { Example } from "./continuation-sample";
export type Row = Example & { team: number; key: string };
export const delta = (r: Example, k: Target) =>
  Number(r.swap[k]) - Number(r.original[k]);
export function label(r: Row): Labelled {
  return { ...r.pair, before: r.before, after: r.after, team: r.team };
}
// Sparse direction labels are common. With too few events or non-events
// to calibrate a slope, use the training-only Jeffreys-smoothed rate.
export function binary(
  train: Row[],
  calibrate: Row[],
  y: (r: Row) => boolean,
): Binary {
  const positive = calibrate.filter(y).length,
    fitPositive = train.filter(y).length;
  const counts = {
    n: calibrate.length,
    positive,
    fitN: train.length,
    fitPositive,
  };
  if (
    Math.min(
      fitPositive,
      train.length - fitPositive,
      positive,
      calibrate.length - positive,
    ) < design.minEvents
  )
    return {
      ...counts,
      kind: "constant",
      rate: (fitPositive + 0.5) / (train.length + 1),
    };
  const weights = fitLogistic(
    train.map((r) => ({ features: vector(r), label: y(r) })),
    design.penalty,
  );
  const calibration = fitPlatt(
    calibrate.map((r) => ({
      score: predictLogistic(weights, vector(r)),
      label: y(r),
    })),
  );
  return { ...counts, kind: "logistic", weights, calibration };
}
export function train(rows: Row[], calibration: Row[]): Fit {
  const fit = {} as Fit;
  for (const p of phases) {
    const a = rows.filter((r) => phase(r) === p),
      b = calibration.filter((r) => phase(r) === p);
    assert(a.length && b.length);
    const recovery = fitEffects(a.map(label), b.map(label));
    const augmented = (r: Row) => ({ ...label(r), x: vector(r) });
    const immediate = fitBinary(
      a.map(augmented),
      b.map(augmented),
      "now",
      lostNow,
    );
    const partner = {} as Fit[typeof p]["partner"];
    for (const k of targets) {
      const changed = (r: Row) => delta(r, k) !== 0;
      const ta = a.filter((r) => possible(r, k)),
        ca = b.filter((r) => possible(r, k));
      partner[k] = {
        change: binary(ta, ca, changed),
        win: binary(
          ta.filter(changed),
          ca.filter(changed),
          (r) => delta(r, k) > 0,
        ),
      };
    }
    fit[p] = { recovery, immediate, partner };
  }
  return fit;
}
export type Observation = {
  team: number;
  lost: boolean;
  offer: number;
  meeting: number;
};
export const observation = (r: Row): Observation => ({
  team: r.team,
  lost: lostNow(label(r)),
  offer: delta(r, "offer"),
  meeting: delta(r, "meeting"),
});
export function evidence(rows: Observation[]): Evidence {
  const flags = new Map<
    number,
    { loss: boolean; win: boolean; harm: boolean }
  >();
  for (const r of rows) {
    const team = flags.get(r.team) ?? { loss: false, win: false, harm: false };
    team.loss ||= r.lost;
    team.win ||= r.offer > 0 || r.meeting > 0;
    team.harm ||= r.offer < 0 || r.meeting < 0;
    flags.set(r.team, team);
  }
  // Any adverse replacement effect overrides gains in the same team.
  // Ties provide no directional evidence for the exact sign test.
  const all = [...flags.values()],
    teams = all.length,
    lossTeams = all.filter((t) => t.loss).length;
  const wins = all.filter((t) => t.win && !t.harm).length,
    harms = all.filter((t) => t.harm).length;
  return {
    teams,
    proposals: rows.length,
    lossTeams,
    wins,
    harms,
    upper: upperBound(teams, lossTeams),
    lower: 1 - upperBound(wins + harms, harms),
  };
}
export function support(rows: Row[]): Support {
  const groups = new Map(keys.map((k) => [k, [] as Observation[]]));
  for (const r of rows) {
    const list = groups.get(r.key);
    assert(list);
    list.push(observation(r));
  }
  return Object.fromEntries([...groups].map(([k, rs]) => [k, evidence(rs)]));
}
export function withEvidence(fit: Fit, rows: Row[]) {
  const qualified = rows.filter((r) => qualifies(forecast(fit, r)));
  return { fit, support: support(qualified) };
}
