import assert from "node:assert/strict";
import { draws, sum } from "./simulate";

export const teamsPerBlock = 32;
// Sensitivity assumption from the fictional first-cohort staffing plan.
export const minutesPerPair = 15;
export type Accounting = "outreach" | "combined";
export function minutes(
  x: { minutes: number; pairReviews: number },
  basis: Accounting,
) {
  return (
    x.minutes + (basis === "combined" ? minutesPerPair * x.pairReviews : 0)
  );
}

// A signed subset sum. An active team can use fewer total minutes than
// ordinary service if an early meeting prevents later failed introductions.
// Each bit represents a feasible change in actual work versus no outreach.
function prefixes(costs: number[]) {
  const offset = -sum(costs.filter((x) => x < 0));
  const path = [1n << BigInt(offset)];
  for (const cost of costs) {
    const before = path[path.length - 1];
    path.push(before | (before << BigInt(cost)));
  }
  return { path, offset };
}

// Offline comparison only. Accept costs and a fixed permutation, never
// pass outcome counts to the matching procedure. A team either runs an
// entire policy or keeps ordinary service for the whole experiment.
export function matchWork(costs: number[][], order: number[]) {
  if (
    !order.length ||
    order.length > 64 ||
    new Set(order).size !== order.length ||
    order.some((v) => !Number.isInteger(v) || v < 0 || v >= order.length) ||
    costs.length < 2 ||
    costs.some(
      (x) =>
        x.length !== order.length ||
        x.some((v) => !Number.isSafeInteger(v) || Math.abs(v) > 100000),
    )
  )
    throw new Error("INVALID_COSTS");
  const plans = costs.map((row) => prefixes(order.map((i) => row[i])));
  const available = costs.map(sum);
  const upper = Math.min(...available);
  if (upper <= 0) throw new Error("NO_COMMON_WORK");
  let common = (1n << BigInt(upper + 1)) - 1n;
  for (const { path, offset } of plans)
    common &= path[order.length] >> BigInt(offset);
  const target = common.toString(2).length - 1;
  if (target <= 0) throw new Error("NO_COMMON_WORK");
  const selected = plans.map(({ path, offset }, k) => {
    const take = order.map(() => false);
    let remaining = target;
    for (let j = order.length - 1; j >= 0; j--) {
      const i = order[j],
        bit = remaining + offset;
      // Prefer the common pre-drawn team order, skipping later teams if
      // the same exact expenditure was feasible using earlier ones.
      if (((path[j] >> BigInt(bit)) & 1n) === 1n) continue;
      take[i] = true;
      remaining -= costs[k][i];
    }
    assert.equal(remaining, 0);
    assert.equal(sum(costs[k].filter((_, i) => take[i])), target);
    return take;
  });
  return { upper, target, selected };
}
export function permutation(first: number, replicate: number) {
  const draw = draws(`shero-workload-order/${replicate}`, first);
  const order = Array.from({ length: teamsPerBlock }, (_, i) => i);
  for (let i = order.length - 1; i >= 1; i--) {
    const j = draw(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
