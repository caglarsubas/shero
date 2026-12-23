import assert from "node:assert/strict";
import { collect, join } from "./benchmark-slot";
import type { Panel } from "./screened-panels";
import { sum } from "./simulate";
import { active, type Row } from "./slot-panels";
import { panels } from "./slot-references";
import { fixed, primary, result } from "./slot-work";

// Sensitivity only. Reuse identical trajectories and alter just the
// pre-drawn priority for ties among maximum-cardinality funding masks.
export function sensitivity(rows: Row[], n = 32) {
  const gap = active.slice(0, -1).map((k) => {
    const ds = rows.map(
      (r) => result(r, k).counts.minutes - result(r, primary).counts.minutes,
    );
    return { arm: k, min: Math.min(...ds), max: Math.max(...ds) };
  });
  const initial = fixed(rows, active);
  const teams = initial.filter(Boolean).length;
  const orders = Array.from({ length: n }, (_, i) => {
    const on = i === 0 ? initial : fixed(rows, active, "outreach", i);
    const chosen = rows.filter((_, j) => on[j]);
    assert.equal(chosen.length, teams);
    const minutes = sum(chosen.map((t) => result(t, primary).counts.minutes));
    const repeats = active.map((k) =>
      sum(chosen.map((t) => result(t, k).counts.repeated)),
    );
    return {
      minutes,
      replaced: on.filter((t, j) => t && !initial[j]).length,
      repeats,
    };
  });
  return { teams, gap, orders };
}
export type Sensitivity = ReturnType<typeof sensitivity>;
export function pool(studies: (Sensitivity & { panel: Panel })[]) {
  assert.deepEqual(
    studies.map((p) => p.panel),
    Object.keys(panels),
  );
  assert(studies.every((t) => t.orders.length === 32));
  const totals = studies[0].orders.map((_, i) => {
    const summaries = studies.map((t) => t.orders[i]);
    const repeats = active.map((_, j) =>
      sum(summaries.map((t) => t.repeats[j])),
    );
    return {
      minutes: sum(summaries.map((t) => t.minutes)),
      replaced: sum(summaries.map((t) => t.replaced)),
      repeats,
    };
  });
  const range = (values: number[]) => [
    Math.min(...values),
    Math.max(...values),
  ];
  return {
    arms: active,
    teams: sum(studies.map((p) => p.teams)),
    minutes: range(totals.map((t) => t.minutes)),
    replaced: range(totals.map((t) => t.replaced)),
    delta: active
      .slice(0, -1)
      .map((_, j) =>
        range(totals.map((t) => t.repeats[active.length - 1] - t.repeats[j])),
      ),
    panels: studies,
  };
}
if (import.meta.main) {
  const runs = [];
  for (const panel of Object.keys(panels) as Panel[]) {
    const { previous, controls } = await collect(panel);
    runs.push({ panel, ...sensitivity(join(panel, previous, controls).rows) });
  }
  console.log(JSON.stringify(pool(runs), null, 2));
}
