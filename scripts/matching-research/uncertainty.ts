// Offline only. Forecast probabilities are ex ante experimental assumptions.
// Eligibility, exposure priority and consent are never estimated by the model.
import { validateGraph, type Pair } from "./allocator";
import type { Snapshot } from "./dynamic";
import type { Forecast } from "./forecast";
import {
  optimizeHybrid,
  weakerFit,
  type AccessGuard,
  type FitEdge,
} from "./hybrid";
import { reciprocal, type Member } from "./preferences";

export type UncertaintyOptions = {
  withdrawalLimit?: number;
  minContinuationShare?: number;
  protectFirst?: number;
  // Compare pure reciprocal agreement against cancellation-adjusted utility.
  objective?: "balanced" | "fit" | "expectedFit";
};
type MatchingOptions = UncertaintyOptions & {
  accessGuard?: AccessGuard;
  opportunity?: readonly number[];
};
function utility(
  fit: number | null,
  survival: number,
  objective: NonNullable<UncertaintyOptions["objective"]>,
) {
  if (fit === null || objective === "fit") return fit;
  // An uncancelled opportunity and its weaker-side fit have equal weight.
  return survival * (objective === "expectedFit" ? fit : (1 + fit) / 2);
}

export function uncertaintyMatching(
  snapshot: Snapshot,
  members: Member[],
  now: number,
  prediction: Forecast,
  options: MatchingOptions = {},
): Pair[] {
  const { edges, waits, capacity, deferred } = snapshot;
  const n = members.length;
  validateGraph(n, edges, capacity);
  if (!Number.isSafeInteger(now) || now < 0) throw new Error("INVALID_TIME");
  if (
    waits.length !== n ||
    snapshot.ids.length !== n ||
    new Set(snapshot.ids).size !== n ||
    snapshot.ids.some((id) => !Number.isInteger(id) || id < 0 || id >= 40)
  )
    throw new Error("INVALID_SNAPSHOT");
  if (new Set(members.map((m) => m.id)).size !== n)
    throw new Error("DUPLICATE_MEMBER");
  const fits = edges.map(({ a, b }) => ({
    a,
    b,
    fit: weakerFit(reciprocal(members[a], members[b], now)),
  }));
  return optimizeUncertain(
    waits,
    fits,
    capacity,
    deferred,
    prediction,
    options,
  );
}

// minShare may be represented just above its decimal value, e.g. 0.07 * 100.
function threshold(minShare: number, count: number) {
  const nearest = Math.floor(minShare * count);
  return nearest / count >= minShare ? nearest : nearest + 1;
}

export function optimizeUncertain(
  waits: number[],
  edges: FitEdge[],
  capacity: number,
  deferred: readonly number[],
  prediction: Forecast,
  options: MatchingOptions = {},
): Pair[] {
  const n = waits.length;
  validateGraph(n, edges, capacity);
  const {
    withdrawalLimit = 2,
    minContinuationShare = 0.25,
    protectFirst = 0,
    objective = "balanced",
  } = options;
  if (
    !Number.isFinite(minContinuationShare) ||
    minContinuationShare < 0 ||
    minContinuationShare > 1 ||
    !Number.isInteger(protectFirst) ||
    protectFirst < 0 ||
    protectFirst > 40 ||
    !["balanced", "fit", "expectedFit"].includes(objective)
  )
    throw new Error("INVALID_OPTIONS");
  const { survival, continuations } = prediction;
  if (
    !Array.isArray(survival) ||
    survival.length !== n ||
    survival.some((row) => !Array.isArray(row) || row.length !== n) ||
    !Array.isArray(continuations)
  )
    throw new Error("INVALID_FORECAST");
  const rated = edges.map(({ a, b, fit }) => {
    const p = survival[a][b];
    if (!Number.isFinite(p) || p < 0 || p > 1 || p !== survival[b][a])
      throw new Error("INVALID_PROBABILITY");
    if (fit !== null && (!Number.isFinite(fit) || fit < 0 || fit > 1))
      throw new Error("INVALID_FIT");
    return { a, b, fit: utility(fit, p, objective) };
  });
  return optimizeHybrid(waits, rated, capacity, {
    maxDisplaced: 2,
    protectAfterHours: 336,
    protectFirst: Math.min(protectFirst, n),
    deferred,
    protection: "priority",
    withdrawalLimit,
    accessGuard: options.accessGuard,
    opportunity: options.opportunity,
    scenarioGuard:
      minContinuationShare > 0
        ? {
            graphs: continuations,
            minFeasible: threshold(minContinuationShare, continuations.length),
          }
        : undefined,
  });
}
