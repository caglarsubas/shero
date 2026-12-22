import assert from "node:assert/strict";
import { cohorts, staffingWorld } from "./adaptive-fixtures";
import notes from "./adaptive-pilot/cases.json";
import type { Pair } from "./allocator";
import { pairOutcome } from "./multi-fixtures";
import { draws, n, potentialCalendar } from "./simulate";
import { disruptions, type Regime } from "./uncertainty-fixtures";

const catalog = new Map(notes.cases.map((c) => [c.id, c.state]));
const key = (a: number, b: number) => {
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    a < 0 ||
    b < 0 ||
    a >= n ||
    b >= n ||
    a === b
  )
    throw new Error("INVALID_PAIR");
  return n * Math.min(a, b) + Math.max(a, b);
};

// Only the simulator sees all eleven weeks. Compatibility alone grants no
// permission to contact, introduce, or use a person's unconfirmed calendar.
export function renewalWorld(index: number, regime: Regime) {
  if (!Number.isSafeInteger(index) || index < 0)
    throw new Error("INVALID_POOL_INDEX");
  if (!["independent", "correlated", "stress"].includes(regime))
    throw new Error("INVALID_REGIME");
  const source = staffingWorld(index, regime);
  const { context, profiles, tape } = source.w;
  const steps = tape.weeks.length;
  const { masks, possible: edges } = potentialCalendar(
    index,
    steps,
    context.map((p) => p.constrained),
  );
  const compatible: Pair[] = edges.map(({ a, b }) => ({ a, b }));
  const blocked = disruptions(index, regime, context, steps);
  const weeks = masks.map((mask, t) => {
    const slots = mask.map((value, id) => (blocked[t][id] ? 0 : value));
    const possible = compatible
      .filter(({ a, b }) => slots[a] && slots[b])
      .map(({ a, b }) => ({ a, b }));
    assert.deepEqual(
      possible.filter(({ a, b }) => (slots[a] & slots[b]) !== 0),
      tape.weeks[t].edges,
    );
    return { slots, possible };
  });

  // Previously nonoverlapping pairs have no assigned language or outcome
  // in the baseline. Key them by the pool, week and unordered stable IDs.
  // Lazy reads cannot shift the draws for another pair, week or policy.
  const extra = weeks.map(({ slots, possible }, t) => {
    const available = new Set(
      possible
        .filter(({ a, b }) => !(slots[a] & slots[b]))
        .map(({ a, b }) => key(a, b)),
    );
    const shocks = new Set(tape.weeks[t].cancellations);
    const language = (id: number) =>
      draws(`shero-renewal-v1/text/${t}/${id}`, index);
    return {
      note(a: number, b: number) {
        const id = key(a, b);
        if (!available.has(id)) return source.visible[t].pair(a, b);
        const draw = language(id);
        const mask = draw(8);
        const { styles } = cohorts.rolling;
        const state = catalog.get(`p${styles[draw(styles.length)]}-${mask}`);
        if (!state) throw new Error("MISSING_NOTE");
        return state;
      },
      offer(a: number, b: number) {
        const id = key(a, b);
        if (!available.has(id)) return source.resolve(t, a, b);
        const mask = language(id)(8);
        return pairOutcome(
          profiles.people,
          Math.min(a, b),
          Math.max(a, b),
          mask,
          draws(`shero-renewal-v1/offer/${t}/${id}`, index),
          shocks,
        );
      },
    };
  });
  const pool: ReturnType<typeof staffingWorld> = {
    w: source.w,
    visible: source.visible.map(({ members }, t) => ({
      members,
      pair: extra[t].note,
    })),
    resolve(t, a, b) {
      if (!Number.isInteger(t) || !extra[t]) throw new Error("MISSING_OFFER");
      return extra[t].offer(a, b);
    },
  };
  return { pool, compatible, weeks };
}
