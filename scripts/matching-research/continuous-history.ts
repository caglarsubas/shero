import assert from "node:assert/strict";
import type { Pair } from "./allocator";
import type { Snapshot } from "./dynamic";
import type { Pending } from "./shared-desk";

export const featureNames = [
  "elapsed",
  "plannedWeeks",
  "priorApprovals",
  "repeatApproval",
  "sinceLast",
  "age",
  "oneWindow",
  "coordinate",
  "partnerOneWindow",
  "ready",
  "recentMisses",
  "missedTwice",
  "exposed",
  "repeatExposure",
  "endpointMisses",
  "recentPairs",
  "deadline",
  "pressure",
  "busy",
] as const;
export type Checkpoint = {
  week: number;
  prior: number;
  features: number[];
  exposed: number[];
  doubles: number[];
  fragile: number[];
};
const scaled = (x: number, k: number) => Math.min(x / k, 1);

// Prior edges are evidence of a missed opportunity, never permission
// to pair someone this week. A later real offer clears pending exposure.
export function streamHistory(
  limited: (id: number) => boolean,
  busy: boolean,
  pressure: boolean,
  activeWeeks: number,
) {
  const misses = new Map<number, number>(),
    neighbors = new Map<number, Set<number>>();
  const exposed = new Set<number>();
  const approvals: Checkpoint[] = [];
  let next = 0,
    last = -1,
    totalPairs = 0,
    pending: Checkpoint | undefined;
  function preview(
    s: Snapshot,
    request: Pick<Pending, "proposal" | "arrival" | "oneWindow" | "due">,
    available: (a: number, b: number) => boolean,
    remember = true,
  ): Checkpoint {
    if (s.week !== next || pending) throw new Error("INVALID_CHECKPOINT");
    const { id, partner, kind } = request.proposal;
    const endpoints = [id, partner];
    const affected = [...neighbors].flatMap(([person, list]) =>
      !endpoints.includes(person) &&
      endpoints.some((other) => list.has(other) && available(other, person))
        ? [person]
        : [],
    );
    const doubles = affected.filter((i) => exposed.has(i));
    const waiting = [...misses].filter(
      ([i]) => available(id, i) || available(partner, i),
    );
    const prior = approvals.length;
    const features = [
      scaled(next, 52),
      scaled(activeWeeks, 52),
      scaled(prior, 4),
      Number(prior > 0),
      last < 0 ? 1 : scaled(next - last, 11),
      scaled(next - request.arrival, 12),
      Number(request.oneWindow),
      Number(kind === "coordinate"),
      Number(limited(partner)),
      scaled(s.ids.length, 24),
      scaled(waiting.length, 12),
      scaled(waiting.filter(([, v]) => v >= 2).length, 6),
      scaled(affected.length, 6),
      Number(doubles.length > 0),
      scaled((misses.get(id) ?? 0) + (misses.get(partner) ?? 0), 6),
      scaled(totalPairs, 60),
      Number(request.due <= next),
      Number(pressure),
      Number(busy),
    ];
    assert.equal(features.length, featureNames.length);
    const fragile = affected.filter(
      (i) => limited(i) || (misses.get(i) ?? 0) >= 2,
    );
    const checkpoint = {
      week: next,
      prior,
      features,
      exposed: affected,
      doubles,
      fragile,
    };
    if (remember) pending = checkpoint;
    return checkpoint;
  }
  function commit(s: Snapshot, selected: Pair[], approved: Pair | undefined) {
    if (s.week !== next) throw new Error("INVALID_WEEK");
    const offered = new Set(selected.flatMap((e) => [s.ids[e.a], s.ids[e.b]]));
    if (approved) {
      assert(
        pending &&
          selected.some(
            (e) =>
              [s.ids[e.a], s.ids[e.b]].includes(approved.a) &&
              [s.ids[e.a], s.ids[e.b]].includes(approved.b),
          ),
      );
      approvals.push(pending);
      last = next;
      for (const id of pending.exposed) if (!offered.has(id)) exposed.add(id);
    }
    for (const id of offered) {
      misses.delete(id);
      neighbors.delete(id);
      exposed.delete(id);
    }
    const missed = new Set<number>();
    for (const { a, b } of s.edges) {
      for (const [id, partner] of [
        [s.ids[a], s.ids[b]],
        [s.ids[b], s.ids[a]],
      ]) {
        if (offered.has(id)) continue;
        const list = neighbors.get(id) ?? new Set<number>();
        list.add(partner);
        neighbors.set(id, list);
        missed.add(id);
      }
    }
    for (const id of missed) misses.set(id, (misses.get(id) ?? 0) + 1);
    totalPairs += selected.length;
    pending = undefined;
    next++;
  }
  return { preview, commit, approvals };
}
