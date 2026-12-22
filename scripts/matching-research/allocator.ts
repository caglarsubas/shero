// Fictional graphs only. Lower indices mean longer waits. Only supplied edges
// may be considered. There is no member lookup, consent check or release here.
import { graphStats } from "../../packages/domain/graph";

export type Pair = { a: number; b: number };
export type Edge = Pair & { ab: number; ba: number };
export type Score = "mean" | "minimum" | "product" | "harmonic";
export type Policy =
  | "batchWait"
  | "twoBatchWait"
  | "preserveWait"
  | "preserveFewest"
  | "preserveHarmonic"
  | "greedyHarmonic"
  | Score;

// All four return integer utility units from 0 to 10,000. They have no
// calibrated probability interpretation. Exactly zero is a known toy value.
export function score({ ab: x, ba: y }: Edge, method: Score) {
  switch (method) {
    case "mean":
      return 50 * (x + y);
    case "minimum":
      return 100 * Math.min(x, y);
    case "product":
      return x * y;
    case "harmonic":
      return x + y ? Math.round((200 * x * y) / (x + y)) : 0;
  }
}

export function byWait(x: Pair, y: Pair) {
  return x.a - y.a || x.b - y.b;
}

export function validateGraph(n: number, edges: Pair[], cap: number) {
  if (!Number.isInteger(n) || n < 0 || n > 40) throw new Error("POOL_SIZE");
  validatePairs(n, edges, cap);
}

// An event stream can contain many generations of stable IDs. Only
// the current, reindexed graph can enter the bounded matching solver.
export function validatePairs(n: number, edges: Pair[], cap: number) {
  if (!Number.isSafeInteger(n * n) || !Number.isInteger(n) || n < 0)
    throw new Error("POOL_SIZE");
  if (!Number.isInteger(cap) || cap < 0 || cap > 5) throw new Error("CAPACITY");
  const seen = new Set<number>();
  for (const { a, b } of edges) {
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      a < 0 ||
      b >= n ||
      a >= b ||
      seen.has(a * n + b)
    )
      throw new Error("INVALID_PAIR");
    seen.add(a * n + b);
  }
}

export function maximum(n: number, edges: Pair[]) {
  return graphStats(
    Array.from({ length: n }, (_, i) => String(i)),
    edges.map(({ a, b }) => [String(a), String(b)]),
  ).max_pairs;
}

// The batchWait branch reproduces the ordering and residual test of
// packages/db/pairing.ts shortlist on the same snapshot. Preserve policies
// test against the uncapped maximum while still returning only this batch.
function prefix<T extends Pair>(
  n: number,
  ordered: T[],
  count: number,
  target: number,
) {
  const chosen: T[] = [];
  let remaining = ordered;
  for (const edge of ordered) {
    if (chosen.length === count) break;
    if (!remaining.includes(edge)) continue;
    const { a, b } = edge;
    const rest = remaining.filter(
      (e) => e.a !== a && e.a !== b && e.b !== a && e.b !== b,
    );
    if (target > 1 && maximum(n, rest) < target - 1) continue;
    chosen.push(edge);
    remaining = rest;
    target--;
  }
  if (chosen.length !== count) throw new Error("INCOMPLETE_PREFIX");
  return chosen;
}

// Keep the original evidence on each edge without consulting it for order.
export function waitReference<T extends Pair>(
  n: number,
  edges: T[],
  cap: number,
) {
  validateGraph(n, edges, cap);
  const max = maximum(n, edges);
  return {
    max,
    batch: prefix(n, [...edges].sort(byWait), Math.min(cap, max), max),
  };
}

// Exact reference solver for a small staffed batch. Explore combinations in
// descending weight order. Even ignoring collisions, the next k weights bound
// the best possible completion. On ties keep the first optimal combination.
// Fail explicitly if enumeration becomes impractical on a pathological graph.
function weighted(n: number, ordered: Edge[], count: number, method: Score) {
  const weights = ordered.map((e) => score(e, method));
  const sums = [0];
  for (const w of weights) sums.push(sums[sums.length - 1] + w);
  const used = Array<boolean>(n).fill(false);
  let best = -1;
  let result: Edge[] = [];
  const trial: Edge[] = [];
  let visits = 0;
  function search(start: number, total: number) {
    if (++visits > 1_000_000) throw new Error("SEARCH_LIMIT");
    const k = count - trial.length;
    if (!k) {
      if (total > best) {
        result = [...trial];
        best = total;
      }
      return;
    }
    for (let i = start; i <= ordered.length - k; i++) {
      if (total + sums[i + k] - sums[i] <= best) break;
      const edge = ordered[i];
      const { a, b } = edge;
      if (used[a] || used[b]) continue;
      used[a] = used[b] = true;
      trial.push(edge);
      search(i + 1, total + weights[i]);
      trial.pop();
      used[a] = used[b] = false;
    }
  }
  search(0, 0);
  if (best < 0) throw new Error("NO_SOLUTION");
  return result;
}

export function allocate(
  n: number,
  edges: Edge[],
  cap: number,
  policy: Policy,
) {
  validateGraph(n, edges, cap);
  for (const { ab, ba } of edges)
    if (![ab, ba].every((v) => Number.isInteger(v) && v >= 0 && v <= 100))
      throw new Error("TOY_UTILITY");
  if (!cap || !edges.length) return [];
  const ordered = [...edges];
  const max = maximum(n, edges);
  const count = Math.min(cap, max);
  if (
    policy === "batchWait" ||
    policy === "twoBatchWait" ||
    policy === "preserveWait"
  ) {
    const target = {
      batchWait: count,
      twoBatchWait: Math.min(max, cap * 2),
      preserveWait: max,
    }[policy];
    return prefix(n, ordered.sort(byWait), count, target);
  }
  if (policy === "preserveFewest") {
    const degree = Array<number>(n).fill(0);
    for (const { a, b } of edges) {
      degree[a]++;
      degree[b]++;
    }
    const fewest = (e: Edge) => Math.min(degree[e.a], degree[e.b]);
    ordered.sort((x, y) => fewest(x) - fewest(y) || byWait(x, y));
    return prefix(n, ordered, count, max);
  }
  const method =
    policy === "greedyHarmonic" || policy === "preserveHarmonic"
      ? "harmonic"
      : policy;
  ordered.sort((x, y) => score(y, method) - score(x, method) || byWait(x, y));
  if (policy === "preserveHarmonic") return prefix(n, ordered, count, max);
  if (policy === "greedyHarmonic") {
    const used = new Set<number>();
    const chosen: Edge[] = [];
    for (const e of ordered) {
      if (used.has(e.a) || used.has(e.b)) continue;
      used.add(e.a).add(e.b);
      chosen.push(e);
      if (chosen.length === cap) break;
    }
    return chosen;
  }
  return weighted(n, ordered, count, method);
}
