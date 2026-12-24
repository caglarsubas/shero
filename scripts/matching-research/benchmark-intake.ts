import assert from "node:assert/strict";
import { batches } from "./benchmark-slot-fit";
import { followUp } from "./continuous-trial";
import { minutesPerPair, teamsPerBlock } from "./continuous-workload";
import { loadModel, validate, type Model } from "./intake-model";
import { panels, resolve, type Branch } from "./intake-panels";
import { sources } from "./intake-rule";
import {
  aggregate,
  compare,
  comparisons,
  sensitivity,
  tally,
  type Pair,
} from "./intake-work";
import { totals } from "./loss-work";
import type { Panel } from "./screened-panels";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";

export async function generate(panel: Panel) {
  if (!Object.hasOwn(panels, panel)) throw Error("INVALID_INTAKE_PANEL");
  const p = panels[panel];
  return batches<Branch>("./intake-panels.ts", panel, p.first, p.pools, 512);
}
export function evaluate(panel: Panel, data: Branch[], m: Model) {
  validate(m);
  const d = panels[panel];
  assert(
    data.length * teamSize === d.pools && data.length % teamsPerBlock === 0,
  );
  const refs = sources();
  const rows = data.map((r, i) => {
    assert.equal(r.id, d.first + i * teamSize);
    return resolve(panel, r, m, refs);
  });
  const outcomes = (Object.keys(comparisons) as Pair[]).map((k) =>
    compare(rows, d.activeWeeks, k),
  );
  const orders = sensitivity(rows);
  assert(orders.every((t) => t.teams === outcomes[0].teams));
  assert.equal(orders[0].minutes, outcomes[0].minutes);
  const conditions = [...new Set(rows.map((r) => r.cell))]
    .sort()
    .map((cell) => {
      const included = new Set(outcomes[0].fundedIds);
      const g = rows.filter((r) => r.cell === cell && included.has(r.id));
      return {
        cell,
        teams: g.length,
        old: tally(g, "current"),
        next: tally(g, "conditional"),
      };
    });
  return {
    panel,
    ...d,
    teamsPerBlock,
    teamSize,
    minutesPerPair,
    followUp,
    trace: totals(rows.map((t) => t.trace)),
    outcomes,
    combined: compare(rows, d.activeWeeks, "guarded", "combined"),
    conditions,
    orders,
  };
}
export function combine(results: ReturnType<typeof evaluate>[]) {
  assert.deepEqual(
    results.map((r) => r.panel),
    Object.keys(panels),
  );
  const orders = results[0].orders.map((_, i) =>
    totals(results.map((r) => r.orders[i])),
  );
  const range = (xs: number[]) => [Math.min(...xs), Math.max(...xs)];
  const groups = results.flatMap((r) => r.conditions);
  const conditions = [...new Set(groups.map((g) => g.cell))]
    .sort()
    .map((cell) => {
      const g = groups.filter((r) => r.cell === cell);
      return {
        cell,
        teams: sum(g.map((t) => t.teams)),
        old: totals(g.map((t) => t.old)),
        next: totals(g.map((t) => t.next)),
      };
    });
  const outcomes = (Object.keys(comparisons) as Pair[]).map((k, i) => {
    const row = aggregate(results.map((p) => p.outcomes[i]));
    assert.equal(row.pair, k);
    return row;
  });
  assert.deepEqual(totals(conditions.map((t) => t.old)), outcomes[0].old);
  assert.deepEqual(totals(conditions.map((t) => t.next)), outcomes[0].next);
  return {
    trace: totals(results.map((t) => t.trace)),
    outcomes,
    combined: aggregate(results.map((t) => t.combined)),
    conditions,
    sensitivity: {
      orders: orders.length,
      teams: range(orders.map((t) => t.teams)),
      minutes: range(orders.map((t) => t.minutes)),
      repeatChange: range(orders.map((t) => t.repeatChange)),
    },
  };
}
export function report(results: ReturnType<typeof evaluate>[]) {
  return { comparisons, results, totals: combine(results) };
}
if (import.meta.main) {
  const m = loadModel(),
    results = [];
  for (const k of Object.keys(panels) as Panel[])
    results.push(evaluate(k, await generate(k), m));
  console.log(JSON.stringify(report(results), null, 2));
}
