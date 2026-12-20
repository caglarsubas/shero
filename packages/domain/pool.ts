import { graphStats } from "./graph";

// Calculate only from approved pool membership. Both staff views use this
// same oldest-first intake model, separate from the live pair shortlist.
type ReadyMember = { actor: string; id: string; waiting_since: Date };
type Edge = [string, string];

export function admittedMembers<T extends ReadyMember>(
  ordered: T[],
  served: Set<string>,
  seats: number,
) {
  return ordered.filter((p) => !served.has(p.id)).slice(0, seats);
}

function waits(
  people: ReadyMember[],
  graph: ReturnType<typeof graphStats>,
  now: Date,
) {
  const hours = people
    .map((p) => Math.max(0, (+now - +p.waiting_since) / 3600000))
    .sort((a, b) => a - b);
  const count = hours.length;
  const k = Math.floor(count / 2);
  return {
    count,
    zero: graph.degrees.filter((x) => x === 0).length,
    median_hours: count
      ? Math.floor((hours[k] + hours[count - 1 - k]) / 2)
      : null,
    longest_hours: count ? Math.floor(hours[count - 1]) : null,
    overdue: hours.filter((h) => h >= 14 * 24).length,
  };
}

// The weekly targets guide recruitment. None can widen a constraint,
// reserve a slot, or veto a suitable, reviewed pair.
export function supplyReport(
  ordered: ReadyMember[],
  eligible: Edge[],
  shareable: Edge[],
  served: Set<string>,
  remaining: number,
  suggested: number,
  now: Date,
) {
  const vertices = ordered.map((p) => p.actor);
  const full = graphStats(vertices, eligible);
  const explainable = graphStats(vertices, shareable);
  const seats = admittedMembers(ordered, served, 2 * remaining);
  const names = new Set(seats.map((p) => p.actor));
  const admitted = graphStats(
    [...names],
    eligible.filter(([a, b]) => names.has(a) && names.has(b)),
  );
  return {
    eligible: full,
    explainable,
    supply: {
      targets:
        full.median === null ||
        full.coverage === null ||
        full.zero_share === null
          ? null
          : {
              median: full.median >= 3,
              zero_share: full.zero_share <= 0.2,
              coverage: full.coverage >= 0.8,
            },
      full: waits(ordered, full, now),
      explainable: waits(ordered, explainable, now),
      admitted: {
        ...waits(seats, admitted, now),
        pairs: admitted.max_pairs,
        coverage: admitted.coverage,
      },
      batch: {
        remaining,
        pairs: suggested,
        coverage: full.ready ? (2 * suggested) / full.ready : null,
        unpaired: full.ready - 2 * suggested,
      },
    },
  };
}
