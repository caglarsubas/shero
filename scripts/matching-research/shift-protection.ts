import { validateGraph, type Pair } from "./allocator";
import type { Snapshot } from "./dynamic";
import { prioritizedMaximum } from "./opportunity";

const endpoints = (pairs: Pair[]) =>
  new Set(pairs.flatMap(({ a, b }) => [a, b]));

// All indices are local to the ordinary wait queue. Keep the actual ordinary
// offers fixed and measure the additional slot's effect on those left waiting.
export function shiftExposure(s: Snapshot, ordinary: Pair[], extra: Pair) {
  if (
    !Array.isArray(s?.ids) ||
    !Array.isArray(s.edges) ||
    !Array.isArray(s.reference) ||
    !Array.isArray(ordinary) ||
    ordinary.length !== s.reference.length ||
    ordinary.length !== s.capacity
  )
    throw new Error("INVALID_SELECTION");
  const n = s.ids.length;
  validateGraph(n, s.edges, s.capacity);
  const proposed = [...ordinary, extra];
  if (
    proposed.some(
      (p) => !p || !s.edges.some((e) => e.a === p.a && e.b === p.b),
    ) ||
    endpoints(proposed).size !== 2 * proposed.length
  )
    throw new Error("INVALID_SELECTION");

  const taken = endpoints(ordinary);
  const before = s.edges.filter(({ a, b }) => !taken.has(a) && !taken.has(b));
  const neighbors = new Set<number>();
  const used = (i: number) => i === extra.a || i === extra.b;
  const after: Pair[] = [];
  for (const edge of before) {
    const { a, b } = edge;
    if (!used(a) && !used(b)) after.push(edge);
    else if (!used(a)) neighbors.add(a);
    else if (!used(b)) neighbors.add(b);
  }
  const affected = [...neighbors].sort((a, b) => a - b);
  const remaining = endpoints(after);
  const stranded = affected.filter((i) => !remaining.has(i));

  // A group may lack simultaneous coverage even before the extra offer.
  // Preserve only the affected people covered in one wait-prioritized maximum.
  const original = prioritizedMaximum(n, before, affected);
  const possible = endpoints(original);
  const required = affected.filter((i) => possible.has(i));
  const continuation = prioritizedMaximum(n, after, required);
  const retained = endpoints(continuation);
  return {
    affected,
    stranded,
    jointLoss: required.filter((i) => !retained.has(i)),
    capacityLoss: original.length - 1 - continuation.length,
  };
}
