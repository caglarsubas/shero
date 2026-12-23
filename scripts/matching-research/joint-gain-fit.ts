import assert from "node:assert/strict";
import { adjust } from "./arrival-risk";
import { keys, possible, vector, width } from "./continuation-model";
import type { Outcomes } from "./continuation-replay";
import { label, type Row } from "./continuation-fit";
import {
  design,
  heads,
  levels,
  path,
  forecast,
  reason,
  type Fit,
  type Head,
  type Binary,
  type Model,
  type Support,
  type Evidence,
} from "./joint-gain-model";
import {
  fitLogistic,
  fitPlatt,
  applyPlatt,
  predictLogistic,
} from "./multi-statistics";
import { fitEffects, offset } from "./paired-fit";
import { upperBound } from "./selective-model";

// Compare the same obligation in exact weeks, including a delay within
// a horizon where both partners would otherwise count as successes.
export function outcomes({ before, after, original, swap }: Outcomes) {
  const offer = Number(swap.offer) - Number(original.offer);
  const meeting = Number(swap.meeting) - Number(original.meeting);
  const improved = (offer > 0 || meeting > 0) && offer >= 0 && meeting >= 0;
  const immediate = before === 0 && after !== 0;
  const delay = before !== null && (after === null || after > before);
  const harm = delay || offer < 0 || meeting < 0;
  const unresolved = before === null && after === null;
  // Two right-censored paths give no verified claimant recovery.
  const gain = improved && after !== null && !delay;
  return {
    gain,
    immediate,
    delay,
    unresolved,
    improved,
    harm,
    remainingHarm: harm && !immediate,
  };
}
type Prepared = {
  row: Row;
  x: number[];
  groups: readonly string[];
  y: ReturnType<typeof outcomes>;
};
function prepare(r: Row): Prepared {
  const y = outcomes(r);
  assert(!y.gain || (!y.harm && possible(r, "meeting")));
  return { row: r, x: vector(r), groups: path(r.key), y };
}
function include(t: Prepared, h: Head) {
  if (h === "gain") return possible(t.row, "meeting");
  return !t.y.gain && (h === "immediate" || !t.y.immediate);
}
function binary(a: Prepared[], b: Prepared[], h: Head): Binary {
  const train = a.filter((t) => include(t, h));
  const calibration = b.filter((t) => include(t, h));
  const labelled = (t: Prepared) => ({ ...t, label: t.y[h] });
  return calibrated(train.map(labelled), calibration.map(labelled));
}
type Sample = { x: number[]; groups: readonly string[]; label: boolean };
export function calibrated(train: Sample[], calibration: Sample[]): Binary {
  const fitN = train.length,
    fitPositive = train.filter((t) => t.label).length,
    positives = calibration.filter((t) => t.label).length;
  const sparse =
    Math.min(
      fitPositive,
      fitN - fitPositive,
      positives,
      calibration.length - positives,
    ) < design.minEvents;
  const weights = sparse
    ? Array<number>(width + 1).fill(0)
    : fitLogistic(
        train.map((t) => ({ features: t.x, label: t.label })),
        design.penalty,
      );
  const scored = calibration.map((t) => ({
    groups: t.groups,
    score: predictLogistic(weights, t.x),
    label: t.label,
  }));
  const platt = sparse
    ? {
        slope: 0,
        intercept: Math.log((fitPositive + 0.5) / (fitN - fitPositive + 0.5)),
      }
    : fitPlatt(scored);
  const rows = scored.map((t) => ({ ...t, p: applyPlatt(platt, t.score) }));
  const offsets: Binary["offsets"] = {};
  // Fit residual intercepts against the already calibrated parent. The
  // shared penalty shrinks small groups and empty groups inherit the parent.
  for (let level = 0; level < 3; level++) {
    const groups = new Map<string, typeof rows>();
    for (const key of keys) groups.set(path(key)[level], []);
    for (const r of rows) {
      const group = groups.get(r.groups[level]);
      assert(group);
      group.push(r);
    }
    for (const [g, sample] of groups) {
      const fitted = offset(sample);
      offsets[g] = fitted;
      for (const t of sample) t.p = adjust(t.p, fitted.shift);
    }
  }
  return { sparse, fitN, fitPositive, weights, platt, offsets };
}
export function train(training: Row[], calibration: Row[]): Fit {
  const a = training.map(prepare),
    b = calibration.map(prepare);
  const recovery = fitEffects(training.map(label), calibration.map(label));
  const models = {} as Fit["heads"];
  for (const k of heads) models[k] = binary(a, b, k);
  const rates: Fit["rates"] = Object.fromEntries(
    levels.map((k) => [k, { n: 0, positive: 0 }]),
  );
  for (const t of a)
    if (include(t, "gain"))
      for (const k of t.groups) {
        rates[k].n++;
        rates[k].positive += +t.y.gain;
      }
  return { recovery, heads: models, rates };
}
export type Observation = {
  team: number;
  gain: boolean;
  immediate: boolean;
  harm: boolean;
};
export function evidence(rows: Observation[]): Evidence {
  const teams = new Map<
    number,
    { gain: boolean; harm: boolean; immediate: boolean }
  >();
  for (const t of rows) {
    assert(!t.immediate || t.harm);
    assert(!t.gain || !t.harm);
    const v = teams.get(t.team) ?? {
      gain: false,
      harm: false,
      immediate: false,
    };
    v.gain ||= t.gain;
    v.harm ||= t.harm;
    v.immediate ||= t.immediate;
    teams.set(t.team, v);
  }
  const list = [...teams.values()],
    harms = list.filter((v) => v.harm).length,
    wins = list.filter((v) => v.gain && !v.harm).length;
  return {
    proposals: rows.length,
    teams: teams.size,
    immediateTeams: list.filter((v) => v.immediate).length,
    harms,
    wins,
    upper: upperBound(teams.size, harms),
    lower: 1 - upperBound(wins + harms, harms),
  };
}
export function withEvidence(fit: Fit, rows: Row[]): Model {
  const groups = new Map(keys.map((k) => [k, [] as Observation[]]));
  for (const r of rows) {
    const f = forecast(fit, r, r.key);
    if (reason("estimates", f, possible(r, "meeting")) !== "accept") continue;
    const group = groups.get(r.key);
    assert(group);
    group.push({ team: r.team, ...outcomes(r) });
  }
  const support: Support = Object.fromEntries(
    [...groups].map(([key, group]) => [key, evidence(group)]),
  );
  return { fit, support };
}
