import { waitReference, type Pair } from "./allocator";
import type { Snapshot, Staffing } from "./dynamic";
import type { OpportunityRecord } from "./underserved";

export type Timing = "firstOpening" | "access" | "reserve";
export type Pressure = {
  later: boolean;
  oneWindow: boolean;
  readiness: number;
};
type Review = {
  prior: OpportunityRecord[];
  people: Pressure[];
  choose: (s: Snapshot) => Pair[];
};
const endpoints = (pairs: Pair[]) =>
  new Set(pairs.flatMap(({ a, b }) => [a, b]));

// Compare the ordinary shortlist with one additional slot on today's graph.
// The caller supplies only current evidence and pre-decision history.
export function reachesPriority(
  s: Snapshot,
  expanded: Snapshot,
  review: Review,
) {
  const { people, prior, choose } = review;
  if (people.length !== s.ids.length || prior.length !== s.ids.length)
    throw new Error("INVALID_PRESSURE");
  const preview = (input: Snapshot) => {
    const batch = choose(structuredClone(input));
    if (
      !Array.isArray(batch) ||
      batch.length !== input.reference.length ||
      batch.some(
        (p) => !p || !input.edges.some((e) => e.a === p.a && e.b === p.b),
      )
    )
      throw new Error("INVALID_SELECTION");
    const used = endpoints(batch);
    if (used.size !== 2 * batch.length) throw new Error("INVALID_SELECTION");
    return used;
  };
  const keep = preview(s),
    next = preview(expanded);
  let added = false;
  for (const [i, p] of people.entries()) {
    if (
      !Number.isSafeInteger(prior[i]?.misses) ||
      prior[i].misses < 0 ||
      typeof p?.oneWindow !== "boolean" ||
      typeof p.later !== "boolean" ||
      !Number.isFinite(p.readiness) ||
      p.readiness < 0 ||
      p.readiness > 1
    )
      throw new Error("INVALID_PRESSURE");
    const repeat = prior[i].misses >= 2;
    if (!p.later && !p.oneWindow && !repeat) continue;
    if (keep.has(i) && !next.has(i)) return false;
    // A new place for a repeat miss, a member with one time window, or a
    // later arrival at risk of a gap or nearing the end of four weeks.
    if (
      !keep.has(i) &&
      next.has(i) &&
      (repeat || p.oneWindow || p.readiness < 0.5 || s.waits[i] >= 3 * 168)
    )
      added = true;
  }
  return added;
}

export type Transfer =
  "save" | "release" | "deadline" | "hold" | "reserved" | "steady";

// Two reviews are movable within an eight-week intake period. A credit can
// come only from a previously unusable slot. Always repay the balance by
// week eight, leaving any additional follow-up weeks on ordinary staffing.
// For Experiment 10 this is the unrestricted counterfactual. Of the new
// staffing constraints only ordinary absences and the 2–4 slot bounds apply.
export function adaptiveStaffing(
  timing: Timing,
  review: (s: Snapshot) => Review,
  base: number | readonly number[] = 3,
) {
  if (!["firstOpening", "access", "reserve"].includes(timing))
    throw new Error("INVALID_TIMING");
  const valid = (slots: number) => slots === 2 || slots === 3;
  if (
    typeof base === "number"
      ? !valid(base)
      : !Array.isArray(base) ||
        base.length < 8 ||
        Array.from(base).some((n) => !valid(n))
  )
    throw new Error("INVALID_STAFFING");
  const plan = typeof base === "number" ? base : Object.freeze([...base]);
  const log: Transfer[] = [];
  let balance = 0,
    saved = 0;
  const staffing: Staffing = {
    base: plan,
    adjust(s) {
      const expected = typeof plan === "number" ? plan : plan[s.week];
      if (
        s.week !== log.length ||
        expected === undefined ||
        s.capacity !== expected
      )
        throw new Error("INVALID_WEEK");
      const left = 8 - s.week;
      let action: Transfer = "steady";
      if (balance > 0 && left === balance) action = "deadline";
      else if (
        left > balance + 1 &&
        saved < 2 &&
        s.capacity >= 3 &&
        s.reference.length < s.capacity
      )
        action = "save";
      else if (balance > 0 && s.reference.length === s.capacity) {
        const capacity = s.capacity + 1;
        const { batch } = waitReference(s.ids.length, s.edges, capacity);
        if (batch.length === capacity) {
          if (timing === "reserve" && s.week < 5 && balance === 1)
            action = "reserved";
          else if (
            timing === "firstOpening" ||
            reachesPriority(s, { ...s, capacity, reference: batch }, review(s))
          )
            action = "release";
          else action = "hold";
        }
      }
      log.push(action);
      if (action === "save") {
        saved++;
        balance++;
        return -1;
      }
      if (action === "deadline" || action === "release") {
        balance--;
        return 1;
      }
      return 0;
    },
  };
  return { staffing, log };
}
