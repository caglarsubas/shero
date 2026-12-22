import { byWait, validateGraph, type Pair } from "./allocator";
import type { Snapshot } from "./dynamic";
import { draws, n } from "./simulate";
import type { Signal } from "./uncertainty-fixtures";

export type Forecast = {
  survival: number[][];
  continuations: Pair[][];
};

const groups = 8;

// The previous hand-set estimate is also an out-of-sample comparator.
export function priorSurvival(a: Signal, b: Signal) {
  return (
    (a.constrained ? 0.82 : 0.95) *
    (b.constrained ? 0.82 : 0.95) *
    (a.group === b.group ? 0.95 : 0.95 ** 2)
  );
}

// This intentionally imperfect forecast has no access to the regime, realized
// events or next week's schedule. All output indices refer to today's queue.
export function forecast(
  s: Snapshot,
  signals: Signal[],
  index: number,
  drawCount = 48,
): Forecast {
  const { week, ids, edges, capacity } = s;
  if (!Number.isSafeInteger(index) || index < 0)
    throw new Error("INVALID_POOL_INDEX");
  if (!Number.isSafeInteger(drawCount) || drawCount < 1 || drawCount > 100_000)
    throw new Error("INVALID_DRAW_COUNT");
  if (
    !Number.isSafeInteger(week) ||
    week < 0 ||
    !Array.isArray(ids) ||
    new Set(ids).size !== ids.length ||
    !Array.isArray(edges)
  )
    throw new Error("INVALID_SNAPSHOT");
  validateGraph(ids.length, edges, capacity);
  if (!Array.isArray(signals) || signals.length !== ids.length)
    throw new Error("INVALID_SIGNALS");
  const nonRenewal = new Uint8Array(n);
  for (const [i, id] of ids.entries()) {
    if (!Number.isInteger(id) || id < 0 || id >= n)
      throw new Error("INVALID_SNAPSHOT");
    const signal = signals[i];
    if (
      !signal ||
      !Number.isInteger(signal.group) ||
      signal.group < 0 ||
      signal.group >= groups ||
      typeof signal.constrained !== "boolean"
    )
      throw new Error("INVALID_SIGNALS");
    nonRenewal[id] = signal.constrained ? 20 : 6;
  }

  // Probability a current offer survives cancellation. A group shock is
  // shared by its members, so a same-group offer faces it only once.
  const survival = signals.map((x, i) =>
    signals.map((y, j) => (i === j ? 0 : priorSurvival(x, y))),
  );

  // Draw in stable order even for absent people and groups. Taking a subset
  // of the pool then gives exactly the corresponding subset of every draw.
  const draw = draws(`shero-forecast-v1/${week}`, index);
  const graph = edges.map(({ a, b }) => ({ a, b })).sort(byWait);
  const groupReady = Array<boolean>(groups);
  const ready = Array<boolean>(n);
  const continuations = Array.from({ length: drawCount }, () => {
    for (let g = 0; g < groups; g++) {
      const withdraw = draw(100) < 3;
      const disrupt = draw(100) < 12;
      groupReady[g] = !withdraw && !disrupt;
    }
    for (let id = 0; id < n; id++) {
      const missed = draw(100) < nonRenewal[id];
      const withdraw = draw(100) < 2;
      // Drop all current incident edges on a redraw. The redraw alone
      // removes 1 - 0.75² = 43.75% of edges in expectation.
      const redraw = draw(100) < 25;
      ready[id] = !missed && !withdraw && !redraw;
    }
    const present = (i: number) =>
      ready[ids[i]] && groupReady[signals[i].group];
    const kept: Pair[] = [];
    for (const { a, b } of graph)
      if (present(a) && present(b)) kept.push({ a, b });
    return kept;
  });
  return { survival, continuations };
}
