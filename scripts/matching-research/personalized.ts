import {
  allocate,
  byWait,
  maximum,
  validateGraph,
  type Pair,
  type Edge,
} from "./allocator";
import { reciprocal, type Member, type Fit } from "./preferences";

export type RatedPair = Pair & {
  lower: number;
  upper: number;
  scored: boolean;
};

// All indices refer to the same wait-ordered snapshot. Only an already
// admissible edge can enter. Holds, permissions and cards remain upstream.
export function selectPairs(n: number, edges: RatedPair[], cap: number) {
  validateGraph(n, edges, cap);
  for (const { lower, upper, scored } of edges)
    if (
      !Number.isFinite(lower) ||
      !Number.isFinite(upper) ||
      lower < 0 ||
      lower > upper ||
      upper > 1 ||
      typeof scored !== "boolean" ||
      (!scored && (lower !== 0 || upper !== 1))
    )
      throw new Error("INVALID_FIT");
  const chosen: RatedPair[] = [];
  let graph = [...edges].sort(byWait);
  let needed = maximum(n, graph);
  while (needed && chosen.length < cap) {
    const viable: RatedPair[] = [];
    const without = ({ a, b }: Pair) =>
      graph.filter((e) => e.a !== a && e.b !== a && e.a !== b && e.b !== b);
    // Fix the longest-waiting feasible person before comparing partners.
    // Restrict the choices to prefixes of some full maximum matching.
    for (const e of graph) {
      if (viable.length && e.a !== viable[0].a) break;
      if (needed === 1 || maximum(n, without(e)) >= needed - 1) viable.push(e);
    }
    // Pairwise sorting by overlapping intervals is not transitive. Eliminate
    // only choices strictly dominated even under their best possible fit.
    const floor = Math.max(
      0,
      ...viable.filter((e) => e.scored).map((e) => e.lower),
    );
    const next = viable.find((e) => !e.scored || e.upper + 1e-12 >= floor);
    if (!next) throw new Error("INCOMPLETE_PREFIX");
    chosen.push(next);
    graph = without(next);
    needed--;
  }
  return chosen;
}

// Freshly score each admissible edge. Return indices only, with no evidence,
// private weights or directional scores in the recommendation payload.
export function personalized(
  members: Member[],
  edges: Pair[],
  cap: number,
  now: number,
): Pair[] {
  validateGraph(members.length, edges, cap);
  if (new Set(members.map((m) => m.id)).size !== members.length)
    throw new Error("DUPLICATE_MEMBER");
  const rated = edges.map(({ a, b }) => {
    const { lower, upper, scored } = reciprocal(members[a], members[b], now);
    return { a, b, lower, upper, scored };
  });
  return selectPairs(members.length, rated, cap).map(({ a, b }) => ({ a, b }));
}

// A strict access control for research: freeze an existing suggestion batch's
// membership, then change only partners, before any review or reservation.
export function withinBatch(
  members: Member[],
  edges: Pair[],
  batch: Pair[],
  now: number,
  protectEachPerson = false,
): Pair[] {
  validateGraph(members.length, edges, batch.length);
  validateGraph(members.length, batch, batch.length);
  const roster = new Set(batch.flatMap(({ a, b }) => [a, b]));
  if (
    roster.size !== 2 * batch.length ||
    batch.some(({ a, b }) => !edges.some((e) => e.a === a && e.b === b))
  )
    throw new Error("INVALID_BATCH");
  const options = edges.filter(({ a, b }) => roster.has(a) && roster.has(b));
  if (protectEachPerson) return safeSwaps(members, options, batch, now);
  const chosen = personalized(members, options, batch.length, now);
  if (chosen.length !== batch.length) throw new Error("INCOMPLETE_BATCH");
  return chosen;
}

// Retain all original edges. A different partner is possible only if both
// directions are at least as good under every completion of the intervals.
// Among full re-pairings maximize the number of strict individual gains.
function safeSwaps(
  members: Member[],
  options: Pair[],
  batch: Pair[],
  now: number,
) {
  if (new Set(members.map((m) => m.id)).size !== members.length)
    throw new Error("DUPLICATE_MEMBER");
  const prior = new Map<number, Fit | null>();
  const permitted: Edge[] = [];
  for (const { a, b } of batch) {
    const { ab, ba } = reciprocal(members[a], members[b], now);
    prior.set(a, ab);
    prior.set(b, ba);
    permitted.push({ a, b, ab: 0, ba: 0 });
  }
  function gain(i: number, fit: Fit | null) {
    const original = prior.get(i);
    if (!original?.coverage || !fit?.coverage || fit.lower < original.upper)
      return null;
    return fit.lower > original.upper ? 100 : 0;
  }
  for (const { a, b } of options) {
    if (batch.some((e) => e.a === a && e.b === b)) continue;
    const proposed = reciprocal(members[a], members[b], now);
    const ab = gain(a, proposed.ab),
      ba = gain(b, proposed.ba);
    if (ab !== null && ba !== null) permitted.push({ a, b, ab, ba });
  }
  const best = allocate(members.length, permitted, batch.length, "mean");
  if (best.length !== batch.length) throw new Error("INCOMPLETE_BATCH");
  return (best.some((e) => e.ab + e.ba > 0) ? best : batch).map(({ a, b }) => ({
    a,
    b,
  }));
}
