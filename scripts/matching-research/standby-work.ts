import assert from "node:assert/strict";
import { success, deployment } from "./benchmark-proposal";
import { permutation, teamsPerBlock } from "./continuous-workload";
import {
  primary,
  references,
  quartet,
  type Row,
  type Result,
} from "./standby-panels";
import { sum } from "./simulate";

type Counts = Result["counts"];
export function passes(a: Counts, b: Counts) {
  return (
    success(a, b) &&
    a.limitedOffered >= b.limitedOffered &&
    a.limitedMet >= b.limitedMet &&
    a.limitedRepeated <= b.limitedRepeated &&
    a.bothOffered >= b.bothOffered &&
    a.bothMet >= b.bothMet &&
    a.bothRepeated <= b.bothRepeated
  );
}
export const criteria = {
  passes,
  extra: {
    limitedOffers: "limitedOffered",
    limitedMeetings: "limitedMet",
    bothOffers: "bothOffered",
    bothMeetings: "bothMet",
  },
} as const;

// Meet in the middle over three simultaneous signed cost differences.
// Enumerate at most 2^16 subsets per half. Maximizing the high bits of
// the mask resolves ties in the pre-drawn order, independently of results.
export function commonFour(costs: number[][], order: number[]) {
  const n = costs.length;
  if (
    !n ||
    n > 32 ||
    order.length !== n ||
    new Set(order).size !== n ||
    order.some((i) => !Number.isInteger(i) || i < 0 || i >= n) ||
    costs.some(
      (x) =>
        x.length !== 4 ||
        x.some((v) => !Number.isSafeInteger(v) || v < 0 || v > 116),
    )
  )
    throw new Error("INVALID_FOUR_WAY_COSTS");
  const width = 2 * n * 116 + 1;
  const items = order.flatMap((i, pos) => {
    const [a, b, c, d] = costs[i];
    if (!costs[i].every((v) => v > 0)) return [];
    return [
      {
        key: ((a - d) * width + (b - d)) * width + (c - d),
        bit: 2 ** (n - 1 - pos),
      },
    ];
  });
  const mid = Math.floor(items.length / 2);
  type Plan = { count: number; mask: number };
  const best = new Map<number, Plan>();
  function visit(
    from: number,
    until: number,
    accept: (key: number, count: number, mask: number) => void,
  ) {
    function walk(pos: number, key: number, count: number, mask: number) {
      if (pos === until) {
        accept(key, count, mask);
        return;
      }
      const item = items[pos];
      walk(pos + 1, key, count, mask);
      walk(pos + 1, key + item.key, count + 1, mask + item.bit);
    }
    walk(from, 0, 0, 0);
  }
  function improves(p: Plan, count: number, mask: number) {
    return count > p.count || (count === p.count && mask > p.mask);
  }
  visit(0, mid, (key, count, mask) => {
    const p = best.get(key);
    if (!p || improves(p, count, mask)) best.set(key, { count, mask });
  });
  let winner = { count: 0, mask: 0 };
  visit(mid, items.length, (key, count, mask) => {
    const other = best.get(-key);
    if (other && improves(winner, count + other.count, mask + other.mask))
      winner = { count: count + other.count, mask: mask + other.mask };
  });
  const selected = costs.map(() => false);
  order.forEach((i, pos) => {
    selected[i] = !!(winner.mask & (1 << (n - 1 - pos)));
  });
  assert.equal(selected.filter(Boolean).length, winner.count);
  const minutes = quartet.map((_, k) =>
    sum(costs.map((c, i) => (selected[i] ? c[k] : 0))),
  );
  assert(minutes.every((m) => m === minutes[0]));
  return selected;
}
export function identical(rows: Row[]) {
  assert(rows.length > 0 && rows.length % teamsPerBlock === 0);
  const eligible = rows.map((t) =>
    quartet.map((k) => {
      const r = t.paced.find((r) => r.arm === k);
      assert(r);
      return r;
    }),
  );
  const blocks = Array.from({ length: rows.length / teamsPerBlock }, (_, i) => {
    const start = i * teamsPerBlock,
      first = rows[start].first;
    const costs = eligible
      .slice(start, start + teamsPerBlock)
      .map((t) => t.map((r) => r.counts.minutes));
    const selected = commonFour(costs, permutation(first, 0));
    return {
      first,
      selected,
      minutes: sum(costs.map((c, j) => (selected[j] ? c[0] : 0))),
    };
  });
  const selected = blocks.flatMap((b) => b.selected);
  const treated = selected.filter(Boolean).length,
    minutes = sum(blocks.map((b) => b.minutes));
  if (!treated) return { feasible: false as const, treated, minutes };
  const summary = deployment(
    eligible.map((t, i) =>
      t.map((r) => (selected[i] ? r : { ...rows[i].paced[0], arm: r.arm })),
    ),
    primary,
    references,
    criteria,
  );
  for (const r of summary.results) {
    assert.equal(r.teamsWithWork, treated);
    assert.equal(r.counts.minutes, minutes);
  }
  return {
    feasible: true as const,
    treated,
    minutes,
    ...summary,
    blocks: blocks.map(({ first, minutes, selected }) => ({
      first,
      minutes,
      treated: selected.filter(Boolean).length,
    })),
  };
}
