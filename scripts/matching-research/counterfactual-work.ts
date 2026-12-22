import assert from "node:assert/strict";
import { teamsPerBlock } from "./continuous-workload";
import { sum } from "./simulate";

// For a pair of policies, keep the largest set of identical teams whose
// total difference in actual minutes is zero. Each row of the table stores
// attainable signed differences by the number of teams kept. A tied solution
// favors earlier teams in the supplied order. No outcomes enter the search.
export function commonTeams(difference: number[], order: number[]) {
  if (
    !difference.length ||
    difference.length > teamsPerBlock ||
    order.length !== difference.length ||
    new Set(order).size !== order.length ||
    order.some(
      (i) => !Number.isInteger(i) || i < 0 || i >= difference.length,
    ) ||
    difference.some((x) => !Number.isSafeInteger(x) || Math.abs(x) > 100000)
  )
    throw new Error("INVALID_TEAM_COSTS");
  const offset = -sum(difference.filter((v) => v < 0));
  const path = [[1n << BigInt(offset)]];
  for (const i of order) {
    const prior = path[path.length - 1],
      shift = BigInt(difference[i]);
    path.push(
      Array.from(
        { length: prior.length + 1 },
        (_, k) => (prior[k] ?? 0n) | ((prior[k - 1] ?? 0n) << shift),
      ),
    );
  }
  const possible = (n: number, k: number, delta: number) =>
    (((path[n][k] ?? 0n) >> BigInt(delta + offset)) & 1n) === 1n;
  let count = order.length;
  while (!possible(order.length, count, 0)) count--;
  const chosen = order.map(() => false);
  let need = count,
    remaining = 0;
  for (let j = order.length - 1; j >= 0; j--) {
    if (possible(j, need, remaining)) continue;
    const i = order[j];
    chosen[i] = true;
    need--;
    remaining -= difference[i];
  }
  assert.equal(need, 0);
  assert.equal(remaining, 0);
  return chosen;
}
