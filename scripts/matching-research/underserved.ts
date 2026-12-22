import { validateGraph, waitReference, type Pair } from "./allocator";
import type { Snapshot } from "./dynamic";

export type OpportunityRecord = {
  misses: number;
  outside: number;
  noOption: number;
};

const initial: OpportunityRecord = { misses: 0, outside: 0, noOption: 0 };
const key = ({ a, b }: Pair) => 40 * a + b;
const endpoints = (pairs: Pair[]) =>
  new Set(pairs.flatMap(({ a, b }) => [a, b]));

function distinctIndices(ids: number[], limit: number) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) return false;
  for (const id of ids)
    if (!Number.isInteger(id) || id < 0 || id >= limit) return false;
  return true;
}

// One instance per replay. Keep only counts by stable ID. A readiness gap
// does not create a miss, and the fate of an offer never enters this history.
export class OpportunityHistory {
  constructor(private readonly memberCount = 40) {
    if (!Number.isSafeInteger(memberCount) || memberCount < 0)
      throw new Error("INVALID_POOL");
  }
  #nextWeek = 0;
  #history = new Map<number, OpportunityRecord>();

  prior(s: Snapshot): OpportunityRecord[] {
    if (!s || s.week !== this.#nextWeek) throw new Error("INVALID_WEEK");
    if (!distinctIndices(s.ids, this.memberCount) || s.ids.length > 40)
      throw new Error("INVALID_SNAPSHOT");
    // Do not inspect today's edges or reference to report past observations.
    return s.ids.map((id) => ({ ...(this.#history.get(id) ?? initial) }));
  }

  record(s: Snapshot, selected: Pair[]): void {
    const rows = this.prior(s);
    const n = s.ids.length;
    if (
      !Array.isArray(s.waits) ||
      s.waits.length !== n ||
      !distinctIndices(s.deferred, n) ||
      !Array.isArray(s.edges) ||
      !Array.isArray(s.reference)
    )
      throw new Error("INVALID_SNAPSHOT");
    for (const [i, hours] of s.waits.entries())
      if (
        !Number.isSafeInteger(hours) ||
        hours < 0 ||
        (i > 0 && hours > s.waits[i - 1])
      )
        throw new Error("INVALID_WAIT");
    const { batch } = waitReference(n, s.edges, s.capacity);
    validateGraph(n, s.reference, s.capacity);
    const reference = new Set(s.reference.map(key));
    if (
      reference.size !== batch.length ||
      batch.some((e) => !reference.has(key(e)))
    )
      throw new Error("INVALID_REFERENCE");
    if (!Array.isArray(selected) || selected.length > s.capacity)
      throw new Error("INVALID_SELECTION");
    validateGraph(n, selected, s.capacity);
    const offered = endpoints(selected);
    const allowed = new Set(s.edges.map(key));
    if (
      offered.size !== 2 * selected.length ||
      selected.some((e) => !allowed.has(key(e)))
    )
      throw new Error("INVALID_SELECTION");

    // Commit only after the whole decision has passed validation. An offer
    // resets both histories even when the two people return next week.
    const eligible = endpoints(s.edges);
    const covered = endpoints(batch);
    for (const [i, id] of s.ids.entries()) {
      if (offered.has(i)) {
        this.#history.delete(id);
        continue;
      }
      const row = rows[i];
      if (eligible.has(i)) {
        row.misses++;
        if (!covered.has(i)) row.outside++;
      } else row.noOption++;
      this.#history.set(id, row);
    }
    this.#nextWeek++;
  }
}
