// Only the synthetic event generator knows the meanings of the case IDs.
// Estimators get the sentences, confirmed evidence and schedule signals.
import { world } from "./benchmark-uncertainty";
import type { OfferResult } from "./dynamic";
import corpus from "./multi-pilot/cases.json";
import { pointsFor } from "./preference-fixtures";
import { draws, n } from "./simulate";
import type { Regime } from "./uncertainty-fixtures";

export const samples = {
  train: { first: 12000, pools: 400, styles: [0, 1] },
  calibration: { first: 13000, pools: 300, styles: [2, 3] },
  test: { first: 14000, pools: 400, styles: [4, 5] },
} as const;
type Split = keyof typeof samples;
const catalog = new Map(corpus.cases.map((c) => [c.id, c.state]));
const key = (a: number, b: number) => Math.min(a, b) * n + Math.max(a, b);

// Both ordinary and newly coordinated pairs use the same outcome law.
// Consume all four draws even if one person declines.
export function pairOutcome(
  people: ReturnType<typeof world>["profiles"]["people"],
  a: number,
  b: number,
  mask: number,
  draw: ReturnType<typeof draws>,
  shocks: ReadonlySet<number>,
): OfferResult {
  const affinity = (i: number, j: number) =>
    48 + (38 * pointsFor(people[i], people[j])) / 100 + (mask & 4 ? -17 : 10);
  const firstYes = draw(1000) < Math.round(10 * affinity(a, b));
  const secondYes = draw(1000) < Math.round(10 * affinity(b, a));
  const conflict = draw(100) < (mask & 2 ? 29 : 3);
  const noShow = draw(100) < (mask & 1 ? 38 : 7);
  if (!firstYes || !secondYes) return "declined";
  if (conflict || shocks.has(a) || shocks.has(b)) return "cancelled";
  return noShow ? "noShow" : "met";
}

export function outcomeWorld(
  split: Split,
  offset: number,
  regime: Regime,
  capacity: number,
  placebo = false,
) {
  const { first, pools, styles } = samples[split];
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= pools)
    throw new Error("INVALID_POOL");
  const index = first + offset;
  return generateOutcomes(
    world(index, regime, capacity, true),
    index,
    styles,
    catalog,
    placebo,
  );
}

export function generateOutcomes(
  w: ReturnType<typeof world>,
  index: number,
  styles: readonly number[],
  catalog: ReadonlyMap<string, string>,
  placebo = false,
) {
  if (!styles.length) throw new Error("MISSING_STYLES");
  const {
    profiles: { people },
    tape,
  } = w;
  const notes = draws("shero-multi-v1/text", index);
  const control = draws("shero-multi-v1/control", index);
  const renewal = draws("shero-multi-v1/return", index);
  const outcomes = draws("shero-multi-v1/offer", index);
  const text = (prefix: string, code: number, size: number) => {
    const variant = placebo ? control(size) : code;
    const state = catalog.get(
      `${prefix}${styles[notes(styles.length)]}-${variant}`,
    );
    if (!state) throw new Error("MISSING_NOTE");
    return state;
  };
  const intents = tape.weeks.map(() => people.map(() => notes(3)));
  const events: Map<number, OfferResult>[] = [];
  const visible = tape.weeks.map((week, t) => {
    // Entry always requires fresh confirmation. Later returns require both
    // the underlying calendar renewal and a further check of intent.
    const returns = people.map(() => renewal(100));
    week.reconfirmed = week.reconfirmed.filter(
      (id) =>
        tape.arrival[id] === t ||
        returns[id] < [99, 78, 35][intents[t - 1][id]],
    );
    const members = intents[t].map((code) => text("r", code, 3));
    const pairs = new Map<number, string>();
    const results = new Map<number, OfferResult>();
    events.push(results);
    const shocks = new Set(week.cancellations);
    // Assign potential outcomes to every available edge before running
    // any strategy. Each edge consumes all four draws even on a decline.
    for (const { a, b } of week.edges) {
      const mask = notes(8);
      pairs.set(key(a, b), text("p", mask, 8));
      results.set(key(a, b), pairOutcome(people, a, b, mask, outcomes, shocks));
    }
    return {
      members,
      pair(a: number, b: number) {
        const note = pairs.get(key(a, b));
        if (!note) throw new Error("MISSING_PAIR_NOTE");
        return note;
      },
    };
  });
  const resolve = (t: number, a: number, b: number) => {
    const event = events[t]?.get(key(a, b));
    if (!event) throw new Error("MISSING_OFFER");
    return event;
  };
  return { w, visible, resolve };
}
