import { byWait, validateGraph, waitReference, type Pair } from "./allocator";
import { selectPairs, type RatedPair } from "./personalized";
import {
  reciprocal,
  current,
  type Fit,
  type Member,
  type Topic,
  type Answer,
} from "./preferences";

export const policies = [
  "wait",
  "interval",
  "observed50",
  "observed75",
  "separated50",
  "separated75",
  "fitAndCoverage",
] as const;
export type Policy = (typeof policies)[number];
export type Rule = { minimum: number; fit: number; points: boolean };
export const rules: Record<Exclude<Policy, "wait">, Rule> = {
  interval: { minimum: 0, fit: 0, points: false },
  observed50: { minimum: 0.5, fit: 0, points: true },
  observed75: { minimum: 0.75, fit: 0, points: true },
  separated50: { minimum: 0.5, fit: 0, points: false },
  separated75: { minimum: 0.75, fit: 0, points: false },
  fitAndCoverage: { minimum: 0.5, fit: 0.25, points: true },
};
export type Bounds = ReturnType<typeof reciprocal>;
export type Candidate = Pair & { bounds: Bounds };
export function candidates(
  members: Member[],
  edges: Pair[],
  now: number,
): Candidate[] {
  if (new Set(members.map((m) => m.id)).size !== members.length)
    throw new Error("DUPLICATE_MEMBER");
  validateGraph(members.length, edges, 0);
  return edges.map(({ a, b }) => ({
    a,
    b,
    bounds: reciprocal(members[a], members[b], now),
  }));
}
function observed(x: Fit | null, r: Rule) {
  if (!x?.coverage || x.coverage + 1e-12 < r.minimum) return null;
  const v = Math.min(1, x.lower / x.coverage);
  return v + 1e-12 < r.fit ? null : v;
}
export function rating(e: Candidate, r: Rule) {
  const { a, b, bounds } = e;
  const left = observed(bounds.ab, r),
    right = observed(bounds.ba, r);
  let value: RatedPair;
  if (left === null || right === null || !bounds.scored)
    value = { a, b, lower: 0, upper: 1, scored: false };
  else if (r.points) {
    const p = left + right === 0 ? 0 : (2 * left * right) / (left + right);
    value = { a, b, lower: p, upper: p, scored: true };
  } else
    value = { a, b, lower: bounds.lower, upper: bounds.upper, scored: true };
  return { value, left, right };
}
export function compare(a: RatedPair, b: RatedPair) {
  if (!a.scored || !b.scored) return 0;
  return a.lower > b.upper + 1e-12 ? 1 : b.lower > a.upper + 1e-12 ? -1 : 0;
}
export function choose(
  n: number,
  options: Candidate[],
  cap: number,
  k: Policy,
): Pair[] {
  if (!policies.includes(k)) throw new Error("INVALID_OPTIONAL_RULE");
  const batch =
    k === "wait"
      ? waitReference(n, options, cap).batch
      : selectPairs(
          n,
          options.map((e) => rating(e, rules[k]).value),
          cap,
        );
  return batch.map(({ a, b }) => ({ a, b }));
}

// Independent, fictional permission checks for the review-boundary experiment.
// Hard requirements and an authorized reason are evaluated before optional fit.
type Requirement = { owner: number; topic: Topic; accept: Answer };
export type Review = Pair & {
  allowed: boolean;
  reason: boolean;
  firm?: Requirement[];
};
export function review(
  members: Member[],
  graph: Review[],
  when: number,
  k: Policy,
  cap: number,
) {
  validateGraph(members.length, graph, cap);
  const edges = graph
    .filter(
      ({ a, b, allowed, reason, firm }) =>
        allowed &&
        reason &&
        (firm ?? []).every(({ owner, topic, accept }) => {
          if (owner !== a && owner !== b) return false;
          const f = members[owner === a ? b : a].facts[topic];
          return !!f && current(f, when) && f.value === accept;
        }),
    )
    .map(({ a, b }) => ({ a, b }))
    .sort(byWait);
  const options = candidates(members, edges, when);
  return { edges, batch: choose(members.length, options, cap, k) };
}
// A preview is never an input to a final selection. Recheck every permission,
// hard constraint and ranking at the actual review boundary.
export function finalize(
  preview: ReturnType<typeof review>,
  members: Member[],
  graph: Review[],
  when: number,
  k: Policy,
  cap: number,
) {
  const fresh = review(members, graph, when, k, cap);
  return {
    ...fresh,
    changed: JSON.stringify(fresh) !== JSON.stringify(preview),
  };
}
