import assert from "node:assert/strict";
import { permutation, teamsPerBlock } from "./continuous-workload";
import { deployment } from "./benchmark-proposal";
import type { Row, Arm } from "./arrival-panels";
import { sum } from "./simulate";

export const references = ["deadlineReserve", "recalibrated"] as const;
export const primary = "dynamic";
export const trio = [...references, primary] as const;
type Work = [number, number, number];

// Two simultaneous signed subset sums. Keep the most teams with positive
// work on all three paths and identical aggregate minutes. Neither the
// assignment procedure nor the tie break has access to outcome counts.
export function commonThree(costs: Work[], order: number[]) {
  const n = costs.length;
  if (
    !n ||
    n > teamsPerBlock ||
    n > 32 ||
    order.length !== n ||
    new Set(order).size !== n ||
    order.some((i) => !Number.isInteger(i) || i < 0 || i >= n) ||
    costs.some(
      (row) =>
        row.length !== 3 ||
        row.some((v) => !Number.isSafeInteger(v) || v < 0 || v > 116),
    )
  )
    throw new Error("INVALID_THREE_WAY_COSTS");
  const choices = order
    .filter((i) => costs[i].every((v) => v > 0))
    .map((i) => {
      const [a, b, c] = costs[i];
      return { i, x: a - c, y: b - c };
    });
  const width = 2 * n * 116 + 1;
  let states = new Map([[0, { x: 0, y: 0, mask: 0, count: 0 }]]);
  let lowerX = sum(choices.map((t) => Math.min(0, t.x))),
    upperX = sum(choices.map((t) => Math.max(0, t.x)));
  let lowerY = sum(choices.map((t) => Math.min(0, t.y))),
    upperY = sum(choices.map((t) => Math.max(0, t.y)));
  for (const { i, x, y } of choices.reverse()) {
    lowerX -= Math.min(x, 0);
    upperX -= Math.max(x, 0);
    lowerY -= Math.min(y, 0);
    upperY -= Math.max(y, 0);
    const next: typeof states = new Map();
    for (const s of states.values()) {
      for (const take of [0, 1]) {
        const dx = s.x + take * x,
          dy = s.y + take * y;
        if (-dx < lowerX || -dx > upperX || -dy < lowerY || -dy > upperY)
          continue;
        const key = dx * width + dy,
          prev = next.get(key),
          count = s.count + take;
        if (!prev || count > prev.count || (take && count === prev.count))
          next.set(key, { x: dx, y: dy, count, mask: s.mask | (take << i) });
      }
    }
    states = next;
  }
  const best = states.get(0);
  assert(best);
  const chosen = costs.map((_, i) => !!(best.mask & (1 << i)));
  assert.equal(chosen.filter(Boolean).length, best.count);
  const totals = [0, 1, 2].map((k) =>
    sum(costs.map((t, i) => (chosen[i] ? t[k] : 0))),
  );
  assert(totals.every((v) => v === totals[0]));
  return chosen;
}
function arm(t: Row, name: Arm) {
  const r = t.paced.find((r) => r.arm === name);
  assert(r);
  return r;
}
export function identical(rows: Row[]) {
  assert(rows.length % teamsPerBlock === 0);
  const blocks = Array.from({ length: rows.length / teamsPerBlock }, (_, i) => {
    const g = rows.slice(i * teamsPerBlock, (i + 1) * teamsPerBlock);
    const costs = g.map(
      (t) => trio.map((k) => arm(t, k).counts.minutes) as Work,
    );
    const selected = commonThree(costs, permutation(g[0].first, 0));
    return {
      first: g[0].first,
      selected,
      minutes: sum(costs.map((c, j) => (selected[j] ? c[0] : 0))),
    };
  });
  const selected = blocks.flatMap((b) => b.selected);
  const treated = selected.filter(Boolean).length,
    minutes = sum(blocks.map((t) => t.minutes));
  if (!treated) return { feasible: false as const, treated, minutes };
  const result = deployment(
    rows.map((t, i) =>
      trio.map((k) => (selected[i] ? arm(t, k) : { ...t.paced[0], arm: k })),
    ),
    primary,
    references,
  );
  for (const r of result.results) {
    assert.equal(r.teamsWithWork, treated);
    assert.equal(r.counts.minutes, minutes);
  }
  return {
    feasible: true as const,
    treated,
    minutes,
    ...result,
    blocks: blocks.map(({ first, selected, minutes }) => ({
      first,
      minutes,
      treated: selected.filter(Boolean).length,
    })),
  };
}
