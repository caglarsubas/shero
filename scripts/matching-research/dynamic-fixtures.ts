import type { Pair } from "./allocator";
import { draws, n, pool } from "./simulate";

export const dynamics = ["arrivals", "turnover", "contested"] as const;
export type Schedule = {
  continuous?: true;
  initialWaitHours: number[];
  arrival: number[];
  weeks: {
    edges: Pair[];
    withdrawals: number[];
    cancellations: number[];
    reconfirmed: number[];
  }[];
};

// IDs stay fixed even when the simulator reorders the active queue. Edges
// describe potential opportunities, including members who have yet to arrive.
export function schedule(
  index: number,
  scenario: (typeof dynamics)[number],
  singleWindow?: readonly boolean[],
  rolling = false,
): Schedule {
  // Rolling intake continues through week eight. Three follow-up rounds
  // give every arrival four fully observed weekly opportunities.
  const initial = rolling ? 12 : 24;
  const source = pool(index, rolling ? 11 : 8, singleWindow);
  const graphs = scenario === "contested" ? source.bottleneck : source.changing;
  const arrival = Array.from({ length: n }, (_, i) =>
    i < initial ? 0 : 1 + Math.floor((i - initial) / 4),
  );
  const initialWaitHours = arrival.map((week, i) =>
    week === 0 ? Math.floor(((initial - 1 - i) * 336) / initial) : 0,
  );
  const withdraw = draws("shero-withdrawals-v1", index);
  const cancel = draws("shero-cancellations-v1", index);
  const gone = new Set<number>();
  const weeks = graphs.map((graph, t) => {
    const edges = graph.map(({ a, b }) => ({ a, b }));
    const withdrawals: number[] = [];
    const cancellations: number[] = [];
    if (scenario !== "arrivals") {
      for (const [id, start] of arrival.entries()) {
        // Draw once per week and ID in each stream, independent of earlier
        // events, the opportunity graph and every allocation decision.
        const leaves = withdraw(100) < 5;
        const cancels = cancel(100) < 12;
        if (t < start || gone.has(id)) continue;
        if (t > start && leaves) {
          gone.add(id);
          withdrawals.push(id);
        } else if (cancels) cancellations.push(id);
      }
    }
    // Simulate a fresh weekly readiness decision for every remaining member.
    // Replay also removes those who already left under the chosen policy.
    const reconfirmed = arrival.flatMap((start, id) =>
      t >= start && !gone.has(id) ? [id] : [],
    );
    return { edges, withdrawals, cancellations, reconfirmed };
  });
  return { initialWaitHours, arrival, weeks };
}
