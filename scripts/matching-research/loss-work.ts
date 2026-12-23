import assert from "node:assert/strict";
import {
  minutes,
  permutation,
  teamsPerBlock,
  type Accounting,
} from "./continuous-workload";
import { round } from "./immediate-scores";
import { primary, modes } from "./loss-rule";
import type { Row, Policy } from "./loss-ledger";
import { measures, type Counts } from "./slot-references";
import { mask, timeline } from "./slot-work";
import { commonCosts, passes } from "./standby-work";
import { sum } from "./simulate";

export function funding(
  rows: Row[],
  arms: readonly Policy[],
  basis: Accounting = "outreach",
  priority = 0,
) {
  if (
    !rows.length ||
    rows.length % teamsPerBlock ||
    new Set(arms).size !== arms.length ||
    !arms.includes(primary) ||
    ![2, 8, 14].includes(arms.length) ||
    (basis !== "outreach" && arms.length !== 2)
  )
    throw Error("INVALID_LOSS_BLOCK");
  return Array.from({ length: rows.length / teamsPerBlock }, (_, j) => {
    const block = rows.slice(j * teamsPerBlock, (j + 1) * teamsPerBlock);
    const costs = block.map((t) =>
      arms.map((k) => minutes(t.results[k].counts, basis)),
    );
    assert(costs.every((t) => t.every((n) => n > 0)));
    const order = permutation(block[0].id, priority);
    const on =
      arms.length === 14 ? commonCosts(costs, order, 14) : mask(costs, order);
    const totals = arms.map((_, k) =>
      sum(costs.map((c, i) => (on[i] ? c[k] : 0))),
    );
    assert(totals.every((n) => n === totals[0]));
    return on;
  }).flat();
}
export function totals<T extends Record<string, number>>(xs: T[]): T {
  assert(xs.length);
  return Object.fromEntries(
    Object.keys(xs[0]).map((k) => [k, sum(xs.map((t) => t[k]))]),
  ) as T;
}
function detail(rows: Row[], k: Policy) {
  const funded = Object.fromEntries(
    measures.map((key) => [
      key,
      sum(rows.map((r) => r.results[k].counts[key])),
    ]),
  ) as Counts;
  const pos = (modes as readonly Policy[]).indexOf(k);
  const changes = pos < 0 ? [] : rows.flatMap((r) => r.decisions[pos] ?? []);
  if (pos >= 0) assert.equal(funded.swaps, changes.length);
  const effects = [
    "nonNominee",
    "delay",
    "harm",
    "immediate",
    "gain",
    "first",
    "future",
  ] as const;
  return {
    arm: k,
    funded,
    effects:
      pos < 0
        ? null
        : Object.fromEntries(
            effects.map((n) => [n, sum(changes.map((c) => c[n]))]),
          ),
  };
}
export function access(
  rows: Row[],
  on: boolean[],
  weeks: number,
  before: Policy,
  after: Policy,
) {
  const a = timeline(
    rows,
    on,
    weeks,
    (r) => r.results[before].first,
    (r) => r.results[after].first,
  );
  const { all, follow } = a;
  const losses = (t: typeof all) => t.delayed + t.missed;
  return {
    people: all.people,
    opportunities: all.opportunities,
    delayed: all.delayed,
    missed: all.missed,
    newOffers: a.newOffers,
    advanced: a.advanced,
    later: losses(a.later),
    single: losses(a.single),
    both: losses(a.both),
    tail: losses(a.tail),
    lossTeams: a.lossTeams,
    censored: a.censored,
    ...follow,
  };
}
export function compare(
  rows: Row[],
  arms: readonly Policy[],
  weeks: number,
  on: boolean[],
  basis: Accounting | "prospective" = "outreach",
) {
  assert(
    rows.length === on.length &&
      rows.length % teamsPerBlock === 0 &&
      arms.at(-1) === primary,
  );
  const funded = rows.filter((_, i) => on[i]);
  const results = arms.map((k) => detail(funded, k));
  const current = results[arms.length - 1].funded;
  const minutesSpent = results.map((r) =>
    minutes(r.funded, basis === "combined" ? "combined" : "outreach"),
  );
  if (basis !== "prospective")
    assert(minutesSpent.every((n) => n === minutesSpent[0]));
  const ordinary =
    basis === "combined"
      ? sum(
          rows.map((r, i) =>
            on[i] ? 0 : minutes(r.results.firstDispatch.counts, basis),
          ),
        )
      : 0;
  const comparisons = arms.slice(0, -1).map((k, index) => {
    const diff = Array.from({ length: rows.length / teamsPerBlock }, (_, j) => {
      let x = 0;
      for (let i = j * teamsPerBlock; i < (j + 1) * teamsPerBlock; i++)
        if (on[i]) {
          const a = rows[i].results;
          x += a[primary].counts.repeated - a[k].counts.repeated;
        }
      return x;
    });
    const n = diff.length,
      delta = sum(diff);
    assert.equal(delta, current.repeated - results[index].funded.repeated);
    const variance =
      n > 1
        ? round((n / (n - 1)) * sum(diff.map((v) => (v - delta / n) ** 2)))
        : null;
    return {
      reference: k,
      delta,
      changedBlocks: diff.filter((v) => v).length,
      variance,
      pass: funded.length > 0 && passes(current, results[index].funded),
      access: access(rows, on, weeks, k, primary),
    };
  });
  return {
    basis,
    feasible: funded.length > 0,
    teams: funded.length,
    fundedIds: funded.map((t) => t.id),
    minutes: basis === "prospective" ? null : minutesSpent[0] + ordinary,
    ordinary,
    results,
    comparisons,
  };
}
export type Match = ReturnType<typeof compare>;
export function sensitivity(
  rows: Row[],
  arms: readonly Policy[],
  initial: boolean[],
) {
  const teams = initial.filter(Boolean).length;
  const orders = Array.from({ length: 32 }, (_, i) => {
    const on = i ? funding(rows, arms, "outreach", i) : initial;
    const active = rows.filter((_, i) => on[i]);
    assert.equal(active.length, teams);
    return {
      replaced: on.filter((v, i) => v && !initial[i]).length,
      minutes: sum(active.map((r) => r.results[primary].counts.minutes)),
      repeats: arms.map((k) =>
        sum(active.map((r) => r.results[k].counts.repeated)),
      ),
    };
  });
  const gaps = arms.slice(0, -1).map((k) => {
    const ds = rows.map(
      (r) => r.results[k].counts.minutes - r.results[primary].counts.minutes,
    );
    return { arm: k, min: Math.min(...ds), max: Math.max(...ds) };
  });
  return { teams, orders, gaps };
}
