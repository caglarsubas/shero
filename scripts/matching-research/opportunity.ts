import { maximumMatching } from "../../packages/domain/graph";
import { byWait, validateGraph, type Pair } from "./allocator";

function validatePriority(
  n: number,
  edges: Pair[],
  priority: readonly number[],
) {
  validateGraph(n, edges, 0);
  if (!Array.isArray(priority) || priority.length > n)
    throw new Error("INVALID_PRIORITY");
  const order = new Set<number>();
  for (const id of priority) {
    if (!Number.isInteger(id) || id < 0 || id >= n || order.has(id))
      throw new Error("INVALID_PRIORITY");
    order.add(id);
  }
  return order;
}

// Optimize coverage of people, not the order of edges. In the symmetric
// difference of two maximum matchings, paths have even length (an odd path
// would augment one matching). If another maximum covers the first missed
// priority while keeping earlier coverage, that person's path can only free
// someone later. The domain solver performs these exchanges in vertex order.
export function prioritizedMaximum(
  n: number,
  edges: Pair[],
  priority: readonly number[],
): Pair[] {
  const order = validatePriority(n, edges, priority);
  for (let i = 0; i < n; i++) order.add(i);
  return maximumMatching(
    Array.from(order, String),
    edges.map(({ a, b }) => [String(a), String(b)]),
  )
    .map(([x, y]) => ({ a: Math.min(+x, +y), b: Math.max(+x, +y) }))
    .sort(byWait);
}

// A maximum covering all required people has an all-ones priority prefix.
// It beats every maximum that misses any of them, regardless of their order.
export function coversTogether(
  n: number,
  edges: Pair[],
  required: readonly number[],
): boolean {
  const matching = prioritizedMaximum(n, edges, required);
  const covered = new Set(matching.flatMap(({ a, b }) => [a, b]));
  return required.every((id) => covered.has(id));
}

// Any matching covering the survivors can be augmented to the new maximum
// without uncovering them. The maximum may shrink after a withdrawal.
export function survivesWithdrawals(
  n: number,
  edges: Pair[],
  required: readonly number[],
  limit: number,
): boolean {
  if (!Number.isInteger(limit) || limit < 0 || limit > 3)
    throw new Error("INVALID_WITHDRAWAL_LIMIT");
  const targets = validatePriority(n, edges, required);
  if (!targets.size) return true;

  // Removing all of a person's neighbors would leave them isolated. For
  // two nonadjacent targets, both also need distinct surviving neighbors.
  // Adjacent targets can simply match together whenever both remain.
  const degree = Array<number>(n).fill(0);
  const neighbors = new Set<number>();
  for (const { a, b } of edges) {
    degree[a]++;
    degree[b]++;
    if (targets.size === 2) {
      if (targets.has(a)) neighbors.add(b);
      if (targets.has(b)) neighbors.add(a);
    }
  }
  if (required.some((id) => degree[id] <= limit)) return false;
  if (targets.size === 1) return true;
  if (targets.size === 2)
    return neighbors.has(required[0]) || neighbors.size >= limit + 2;

  // Any failing set of departures must remove at least one current partner
  // of a surviving target. Branch only on those partners, including targets
  // paired together. Find a fresh witness after each removal to allow rewiring.
  const partners: number[] = [];
  for (const { a, b } of prioritizedMaximum(n, edges, required)) {
    if (targets.has(a)) partners.push(b);
    if (targets.has(b)) partners.push(a);
  }
  if (partners.length !== targets.size) return false;
  if (!limit) return true;
  return partners.every((id) =>
    survivesWithdrawals(
      n,
      edges.filter((e) => e.a !== id && e.b !== id),
      required.filter((i) => i !== id),
      limit - 1,
    ),
  );
}

export function survivesWithdrawal(
  n: number,
  edges: Pair[],
  required: readonly number[],
) {
  return survivesWithdrawals(n, edges, required, 1);
}
