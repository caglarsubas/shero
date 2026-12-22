// Offline optimizer over an already eligible, explainable, wait-ordered graph.
import {
  byWait,
  maximum,
  validateGraph,
  waitReference,
  type Pair,
} from "./allocator";
import {
  coversTogether,
  prioritizedMaximum,
  survivesWithdrawals,
} from "./opportunity";
import { reciprocal, type Member } from "./preferences";

export type FitEdge = Pair & { fit: number | null };
export type AccessGuard = {
  constrained: readonly boolean[];
  survival: readonly (readonly number[])[];
  mode: "people" | "group" | "individual";
};
export type HybridLimits = {
  maxDisplaced: number;
  protectAfterHours: number;
  // Protect the first N ranks in the input wait order if on the reference.
  protectFirst?: number;
  // Indices in THIS snapshot of people previously displaced by the optimizer.
  deferred?: readonly number[];
  // Joint preserves a simultaneous continuation for displaced members.
  // Priority also protects pending deferrals across rounds and favors returns.
  protection?: "joint" | "priority";
  // Also require the displaced group to retain joint access after any one exit.
  backup?: boolean;
  // A deterministic bound on exits and a separate sampled continuation test.
  withdrawalLimit?: number;
  scenarioGuard?: { graphs: Pair[][]; minFeasible: number };
  accessGuard?: AccessGuard;
  // Missed opportunity credits for the current wait-ordered snapshot.
  opportunity?: readonly number[];
};

export function weakerFit(
  result: ReturnType<typeof reciprocal>,
): number | null {
  const { scored, ab, ba } = result;
  return scored && ab?.coverage === 1 && ba?.coverage === 1
    ? Math.min(ab.lower, ba.lower)
    : null;
}

function earlier(left: Pair[], right: Pair[]) {
  for (const [i, edge] of left.entries()) {
    const order = byWait(edge, right[i]);
    if (order !== 0) return order < 0;
  }
  return false;
}
const indices = ({ a, b }: Pair) => [a, b];
const strip = ({ a, b }: Pair): Pair => ({ a, b });
const units = (fit: number) => Math.round(fit * 1_000_000);

// Every mode retains constrained members of the wait reference. Stronger
// modes also constrain partner changes, even when the roster stays the same.
function accessFloors(
  n: number,
  edges: Pair[],
  batch: Pair[],
  guard: AccessGuard,
) {
  if (
    !guard ||
    !["people", "group", "individual"].includes(guard.mode) ||
    !Array.isArray(guard.constrained) ||
    guard.constrained.length !== n ||
    Array.from(guard.constrained).some((c) => typeof c !== "boolean") ||
    !Array.isArray(guard.survival) ||
    guard.survival.length !== n ||
    Array.from(guard.survival).some(
      (row) => !Array.isArray(row) || row.length !== n,
    )
  )
    throw new Error("INVALID_ACCESS_GUARD");
  const { constrained, survival, mode } = guard;
  for (const { a, b } of edges) {
    const p = survival[a][b];
    if (!Number.isFinite(p) || p < 0 || p > 1 || p !== survival[b][a])
      throw new Error("INVALID_PROBABILITY");
  }
  const floor = Array<number>(n).fill(0);
  for (const { a, b } of batch) {
    if (constrained[a]) floor[a] = units(survival[a][b]);
    if (constrained[b]) floor[b] = units(survival[a][b]);
  }
  const total = floor.reduce((x, y) => x + y, 0);
  return {
    allows: ({ a, b }: Pair) =>
      mode !== "individual" ||
      units(survival[a][b]) >= Math.max(floor[a], floor[b]),
    covers: (pairs: Pair[]) =>
      mode !== "group" ||
      pairs.reduce(
        (sum, { a, b }) =>
          sum +
          units(survival[a][b]) *
            (Number(constrained[a]) + Number(constrained[b])),
        0,
      ) >= total,
  };
}

export function optimizeHybrid(
  waits: number[],
  edges: FitEdge[],
  capacity: number,
  limits: HybridLimits,
): Pair[] {
  const n = waits.length;
  const {
    maxDisplaced,
    protectAfterHours,
    protectFirst = 0,
    deferred = [],
    protection,
    backup = false,
    withdrawalLimit = backup ? 1 : 0,
    scenarioGuard,
    accessGuard,
    opportunity,
  } = limits;
  if (
    typeof backup !== "boolean" ||
    (backup && withdrawalLimit !== 1) ||
    !Number.isInteger(withdrawalLimit) ||
    withdrawalLimit < 0 ||
    withdrawalLimit > 3 ||
    ((withdrawalLimit > 0 || scenarioGuard !== undefined) && !protection) ||
    (protection !== undefined &&
      protection !== "joint" &&
      protection !== "priority") ||
    !Number.isInteger(maxDisplaced) ||
    maxDisplaced < 0 ||
    maxDisplaced > 10 ||
    !Number.isInteger(protectFirst) ||
    protectFirst < 0 ||
    protectFirst > n ||
    !Number.isSafeInteger(protectAfterHours) ||
    protectAfterHours < 0 ||
    (opportunity !== undefined &&
      (!Array.isArray(opportunity) ||
        opportunity.length !== n ||
        Array.from(opportunity).some(
          (c) => !Number.isInteger(c) || c < 0 || c > 100,
        ))) ||
    !Array.isArray(deferred) ||
    new Set(deferred).size !== deferred.length ||
    deferred.some((i) => !Number.isInteger(i) || i < 0 || i >= n)
  )
    throw new Error("INVALID_LIMITS");
  for (const [i, h] of waits.entries())
    if (!Number.isSafeInteger(h) || h < 0 || (i > 0 && h > waits[i - 1]))
      throw new Error("INVALID_WAIT");
  for (const { fit } of edges)
    if (fit !== null && (!Number.isFinite(fit) || fit < 0 || fit > 1))
      throw new Error("INVALID_FIT");

  const { max, batch } = waitReference(n, edges, capacity);
  const floors =
    accessGuard === undefined
      ? undefined
      : accessFloors(n, edges, batch, accessGuard);
  if (scenarioGuard !== undefined) {
    if (
      !scenarioGuard ||
      !Array.isArray(scenarioGuard.graphs) ||
      !scenarioGuard.graphs.length ||
      !Number.isInteger(scenarioGuard.minFeasible) ||
      scenarioGuard.minFeasible < 1 ||
      scenarioGuard.minFeasible > scenarioGuard.graphs.length
    )
      throw new Error("INVALID_SCENARIOS");
    const key = ({ a, b }: Pair) => n * a + b;
    const allowed = new Set(edges.map(key));
    for (const graph of scenarioGuard.graphs) {
      if (!Array.isArray(graph)) throw new Error("INVALID_SCENARIOS");
      validateGraph(n, graph, 0);
      if (graph.some((e) => !allowed.has(key(e))))
        throw new Error("INVALID_SCENARIOS");
    }
  }
  if (!batch.length) return [];
  const roster = new Set(batch.flatMap(indices));
  // An earlier deferral may lose its options between rounds. Preserve every
  // pending opportunity that can coexist with this round's actual reference.
  const pending =
    protection === "priority" ? deferred.filter((i) => !roster.has(i)) : [];
  const protectedIds = new Set(roster);
  if (pending.length) {
    const rest = edges.filter((e) => !roster.has(e.a) && !roster.has(e.b));
    const possible = new Set(
      prioritizedMaximum(n, rest, pending).flatMap(indices),
    );
    for (const id of pending) if (possible.has(id)) protectedIds.add(id);
  }
  // Credited reference members stay in every solution, so only outsiders
  // vary. One prior deferral outweighs all possible credits. A single credit
  // outweighs all fit. Even at ten endpoints the sums are safe integers.
  const deferral = 1 + (opportunity ? 2 * capacity * 100 : 0);
  const bonus = (i: number) => {
    if (roster.has(i)) return 0;
    const weight =
      (pending.includes(i) ? deferral : 0) + (opportunity?.[i] ?? 0);
    return weight * (capacity + 1) * units(1);
  };
  const degree = Array<number>(n).fill(0);
  for (const { a, b } of edges) {
    degree[a]++;
    degree[b]++;
  }
  const required = new Set(
    [...roster].filter(
      (i) =>
        i === batch[0].a ||
        accessGuard?.constrained[i] ||
        (opportunity?.[i] ?? 0) > 0 ||
        i < protectFirst ||
        waits[i] >= protectAfterHours ||
        degree[i] === 1 ||
        deferred.includes(i),
    ),
  );
  const budget = Math.min(maxDisplaced, roster.size - required.size);

  // Incomplete reference pairs are fixed constants in every solution.
  const trial: Pair[] = batch.filter((e) => e.fit === null);
  if (trial.length === batch.length) return batch.map(strip);
  const free = 0,
    paired = 1,
    skipped = 2;
  const state = Array<number>(n).fill(free);
  for (const { a, b } of trial) state[a] = state[b] = paired;
  const options = edges
    .flatMap(({ a, b, fit }) =>
      fit === null
        ? []
        : [
            {
              a,
              b,
              weight: units(fit) + bonus(a) + bonus(b),
              outsiders: Number(!roster.has(a)) + Number(!roster.has(b)),
            },
          ],
    )
    .filter(
      (e) =>
        e.outsiders <= budget &&
        !state[e.a] &&
        !state[e.b] &&
        (!floors || floors.allows(e)),
    )
    .sort((x, y) => y.weight - x.weight || byWait(x, y));
  const incident = Array.from({ length: n }, (_, i) =>
    options.filter((e) => e.a === i || e.b === i),
  );
  const priority = [...roster].sort(
    (a, b) =>
      Number(required.has(b)) - Number(required.has(a)) ||
      incident[a].length - incident[b].length ||
      a - b,
  );
  const byEntrants = [0, 1, 2].map((cost) =>
    options.filter((e) => e.outsiders === cost),
  );
  const outside = byEntrants[2];
  let best: Pair[] = batch;
  let bestValue = batch.reduce(
    (v, e) => v + (e.fit === null ? 0 : units(e.fit)),
    0,
  );
  let bestLost = 0,
    visits = 0;

  // Bound a completion by its best edges in each cost class. Ignore collisions
  // between future choices but respect the total displacement budget. Tied
  // prefixes are also the earliest possible edges at that optimistic score.
  function canImprove(
    slots: number,
    value: number,
    entrants: number,
    omitted: number,
  ) {
    const room = budget - entrants;
    const top = byEntrants.map((edges, cost) => {
      const choices: typeof options = [];
      const sums = [0];
      const limit =
        cost === 0 ? slots : Math.min(slots, Math.floor(room / cost));
      for (const edge of edges) {
        if (choices.length === limit) break;
        if (state[edge.a] || state[edge.b]) continue;
        choices.push(edge);
        sums.push(sums[choices.length - 1] + edge.weight);
      }
      return { choices, sums };
    });
    for (let two = 0; two < top[2].sums.length; two++) {
      for (
        let one = 0;
        one < top[1].sums.length && one + 2 * two <= room;
        one++
      ) {
        const zero = slots - one - two;
        const lost = entrants + one + 2 * two;
        if (zero < 0 || zero >= top[0].sums.length || lost < omitted) continue;
        const upper =
          value + top[0].sums[zero] + top[1].sums[one] + top[2].sums[two];
        if (upper > bestValue) return true;
        if (upper < bestValue || lost > bestLost) continue;
        if (lost < bestLost) return true;
        const earliest = [
          ...trial,
          ...top[0].choices.slice(0, zero),
          ...top[1].choices.slice(0, one),
          ...top[2].choices.slice(0, two),
        ].sort(byWait);
        if (earlier(earliest, best)) return true;
      }
    }
    return false;
  }

  // During a second search the reference is no longer a valid incumbent:
  // same-roster alternatives have the same residual as the reference.
  let needsNewRoster = false;
  // Decide each reference member once. Skipping someone excludes them from
  // this batch only. After those decisions fill any slots with outside pairs.
  function search(
    value: number,
    entrants: number,
    omitted: number,
    start: number,
  ) {
    if (++visits > 1_000_000) throw new Error("SEARCH_LIMIT");
    const slots = batch.length - trial.length;
    const pivot = priority.find((i) => state[i] === free);
    if (!slots) {
      if (needsNewRoster && !entrants) return;
      if (pivot !== undefined && required.has(pivot)) return;
      if (value < bestValue || (value === bestValue && entrants > bestLost))
        return;
      if (floors && !floors.covers(trial)) return;
      const sorted = [...trial].sort(byWait);
      if (
        value === bestValue &&
        entrants === bestLost &&
        !earlier(sorted, best)
      )
        return;
      // An unchanged roster leaves the same continuation as the reference.
      // Skipped vertices are still available in the residual matching.
      if (entrants) {
        const residual = edges.filter(
          (e) => state[e.a] !== paired && state[e.b] !== paired,
        );
        if (maximum(n, residual) !== max - batch.length) return;
        if (
          protection &&
          !coversTogether(
            n,
            residual,
            [...protectedIds].filter((i) => state[i] !== paired),
          )
        )
          return;
        const moved = [...roster].filter((i) => state[i] !== paired);
        if (
          withdrawalLimit &&
          !survivesWithdrawals(n, residual, moved, withdrawalLimit)
        )
          return;
        if (scenarioGuard) {
          // Missing readiness and missing partners both count as a failed
          // opportunity here. No new edge can appear in a forecast.
          const { graphs, minFeasible } = scenarioGuard;
          let needed = minFeasible;
          for (const [j, graph] of graphs.entries()) {
            const rest = graph.filter(
              (e) => state[e.a] !== paired && state[e.b] !== paired,
            );
            if (survivesWithdrawals(n, rest, moved, 0) && --needed === 0) break;
            if (graphs.length - j - 1 < needed) return;
          }
        }
      }
      best = sorted;
      bestValue = value;
      bestLost = entrants;
      return;
    }

    if (!canImprove(slots, value, entrants, omitted)) return;

    const choices = pivot === undefined ? outside : incident[pivot];
    for (let j = start; j < choices.length; j++) {
      const e = choices[j];
      if (state[e.a] || state[e.b] || entrants + e.outsiders > budget) continue;
      state[e.a] = state[e.b] = paired;
      trial.push(e);
      search(
        value + e.weight,
        entrants + e.outsiders,
        omitted,
        pivot === undefined ? j + 1 : 0,
      );
      trial.pop();
      state[e.a] = state[e.b] = free;
    }
    if (pivot !== undefined && !required.has(pivot) && omitted < budget) {
      state[pivot] = skipped;
      search(value, entrants, omitted + 1, 0);
      state[pivot] = free;
    }
  }
  search(0, 0, 0, 0);
  // A fixed reference edge can consume an earlier person's only partner
  // even though changing the roster would keep BOTH people coverable. Try
  // extending the protected set in deferral order. A failed search restores
  // the previous optimum. The same visit budget applies across all passes.
  for (const id of pending) {
    if (protectedIds.has(id)) continue;
    if (!coversTogether(n, edges, [...protectedIds, id])) continue;
    protectedIds.add(id);
    const previous = { best, bestValue, bestLost };
    needsNewRoster = true;
    bestValue = -1;
    search(0, 0, 0, 0);
    if (bestValue < 0) {
      protectedIds.delete(id);
      ({ best, bestValue, bestLost } = previous);
    }
  }
  return best.map(strip);
}

export function hybridForMembers(
  members: Member[],
  allowed: Pair[],
  capacity: number,
  now: number,
  waits: number[],
  limits: HybridLimits,
): Pair[] {
  validateGraph(members.length, allowed, capacity);
  if (waits.length !== members.length) throw new Error("INVALID_WAIT");
  if (!Number.isSafeInteger(now) || now < 0) throw new Error("INVALID_TIME");
  if (new Set(members.map((m) => m.id)).size !== members.length)
    throw new Error("DUPLICATE_MEMBER");
  const rated = allowed.map(({ a, b }) => ({
    a,
    b,
    fit: weakerFit(reciprocal(members[a], members[b], now)),
  }));
  return optimizeHybrid(waits, rated, capacity, limits);
}
