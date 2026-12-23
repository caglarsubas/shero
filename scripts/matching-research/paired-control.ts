import assert from "node:assert/strict";
import type { PartnerGuard, Switch } from "./claimant-control";
import { horizons, served, type Model as Prior } from "./claimant-model";
import {
  cells,
  input,
  predict,
  type Scores,
  type Cell,
  type Model,
  type Input,
} from "./paired-model";

export const rules = ["pooledPair", "stacked", "paired"] as const;
export type Rule = (typeof rules)[number];
export function accept(
  rule: Rule,
  scores: Scores,
  marginal: Input["marginal"],
) {
  if (!rules.includes(rule)) throw new Error("INVALID_PAIR_RULE");
  return horizons.every(
    (k) =>
      scores[k].difference >= 0 && (rule !== "stacked" || marginal[k] >= 0),
  );
}
const fields = [
  "Checked",
  "Passed",
  "Selected",
  "ForecastGain",
  "ForecastLoss",
  "Gained",
  "Lost",
] as const;
export function emptyEffects() {
  const counts = {} as Record<`${Cell}${(typeof fields)[number]}`, number>;
  for (const c of cells) for (const f of fields) counts[`${c}${f}`] = 0;
  return counts;
}
type Scored = { cell: Cell; scores: Scores; allowed: boolean };
export function screening(rule: Rule, model: Model, prior: Prior) {
  const counts = emptyEffects();
  const screened = new Map<string, Scored>(),
    applied = new Map<Switch, Cell>();
  const key = (week: number, pool: number, index: number) =>
    [week, pool, index].join("/");
  const guard: PartnerGuard = {
    allow(m, index, week, read, before) {
      // Only a funded first choice defines a paired recovery decision.
      if (!before.some((b) => b.pool === m.pool)) return false;
      const id = key(week, m.pool, index);
      const entry = screened.get(id);
      if (entry) return entry.allowed;
      const option = (i: number) => ({
        x: read(week, m, i),
        rank: m.partners[i].rank,
      });
      const row = input({ base: option(0), other: option(index) }, prior);
      const { cell } = row;
      const scores = predict(model, row, rule !== "pooledPair");
      const allowed = accept(rule, scores, row.marginal);
      counts[`${cell}Checked`]++;
      counts[`${cell}Passed`] += +allowed;
      screened.set(id, { cell, scores, allowed });
      return allowed;
    },
    selected(change, index) {
      const entry = screened.get(key(change.week, change.pool, index));
      assert(entry?.allowed);
      const { cell, scores } = entry;
      counts[`${cell}Selected`]++;
      counts[`${cell}ForecastGain`] += scores.four.gain;
      counts[`${cell}ForecastLoss`] += scores.four.loss;
      applied.set(change, cell);
    },
  };
  // Only the evaluation replay receives realized original-claim outcomes.
  function outcome(
    change: Switch,
    before: number | null,
    after: number | null,
  ) {
    const cell = applied.get(change);
    assert(cell);
    applied.delete(change);
    const a = served(before, "four"),
      b = served(after, "four");
    counts[`${cell}Gained`] += +(!a && b);
    counts[`${cell}Lost`] += +(a && !b);
  }
  return { counts, guard, outcome };
}
