import { isDeepStrictEqual } from "node:util";
import type { Pair } from "./allocator";
import type { OfferResult, Snapshot } from "./dynamic";
import { survivesWithdrawals } from "./opportunity";
import { shiftExposure } from "./shift-protection";
import type { Credit } from "./review-timing";

export type Release = {
  week: number;
  recipients: number[];
  neighbors: number[];
};
// Optional Experiment 11 check. It can only decline an otherwise approved
// extension. All indices and the offer history refer to the current queue.
export type ShiftGate = (
  s: Snapshot,
  ordinary: Pair[],
  extra: Pair,
  offered: boolean[],
  credit?: Credit,
) => boolean;

export type Protection =
  | "feasible"
  | "anchored"
  | "jointOnly"
  | "protected"
  | "resilient"
  | "isolated";
const endpoints = (pairs: Pair[]) =>
  new Set(pairs.flatMap(({ a, b }) => [a, b]));
const includes = (pairs: Pair[], edge: Pair) =>
  pairs.some(({ a, b }) => edge.a === a && edge.b === b);
function keepsRoster(reference: Pair[], pairs: Pair[]) {
  const ids = endpoints(pairs);
  return (
    reference.length === pairs.length &&
    endpoints(reference).size === ids.size &&
    reference.every(({ a, b }) => ids.has(a) && ids.has(b))
  );
}

// One controller per replay. No access to the comparator trajectory or to
// future availability. Pending claims follow stable IDs across readiness gaps.
export function reviewSafeguards(
  mode: Protection,
  select: (s: Snapshot) => Pair[],
  gate?: ShiftGate,
  priority?: (s: Snapshot) => number[],
  reserve?: (s: Snapshot, extra: Pair) => boolean,
) {
  const recovery =
    mode === "protected" || mode === "resilient" || mode === "isolated";
  if (!recovery && !["feasible", "anchored", "jointOnly"].includes(mode))
    throw new Error("INVALID_PROTECTION");
  // Post-replay diagnostic only. A changed batch in the feasibility control
  // cannot be attributed to a single additional pair, so it has no trace.
  const releases: Release[] = [];
  if (
    gate !== undefined &&
    (typeof gate !== "function" || mode !== "protected")
  )
    throw new Error("INVALID_GATE");
  const offered = new Set<number>();
  if (
    reserve !== undefined &&
    (typeof reserve !== "function" ||
      !priority ||
      !gate ||
      mode !== "protected")
  )
    throw new Error("INVALID_RESERVATION");
  let gateVetoes = 0;
  const pending = new Map<number, number>();
  const counts = {
    changedBatch: 0,
    capacity: 0,
    earlierClaims: 0,
    stranded: 0,
    joint: 0,
    repeatExposure: 0,
    fragile: 0,
    anyLoss: 0,
    releasedChangedBatch: 0,
    exposed: 0,
    strandedOnRelease: 0,
    jointLossOnRelease: 0,
    failedExtra: 0,
    claims: 0,
    reoffered: 0,
    weeksToReturn: 0,
    returnedByPriority: 0,
  };
  let next = 0;
  let preview:
    | {
        snapshot: Snapshot;
        pairs: Pair[];
        extra?: Pair;
        affected: number[];
        anchored?: { ordinary: Pair[]; proposed: Pair[] };
      }
    | undefined;
  let awaiting: Pair | undefined;
  const plan = (s: Snapshot) => {
    if (!recovery || (!pending.size && !priority)) return select(s);
    // Original deferrals precede these additional claims. Protect each
    // feasible continuation with the allocator's existing priority mechanism.
    const deferred = new Set(s.deferred);
    for (const id of pending.keys()) {
      const i = s.ids.indexOf(id);
      if (i >= 0) deferred.add(i);
    }
    // A live obligation on this week's wait reference becomes a required
    // endpoint. Others keep the optimizer's protected joint continuation.
    for (const i of priority?.(s) ?? []) deferred.add(i);
    return select({ ...s, deferred: [...deferred] });
  };
  const claim = (id: number, week: number) => {
    if (pending.has(id)) return;
    pending.set(id, week);
    counts.claims++;
  };
  function authorize(s: Snapshot, expanded: Snapshot, credit?: Credit) {
    if (
      s.week !== next ||
      preview ||
      awaiting ||
      expanded.week !== next ||
      expanded.capacity !== s.capacity + 1 ||
      !isDeepStrictEqual(
        { ...s, capacity: expanded.capacity, reference: expanded.reference },
        expanded,
        { skipPrototype: true },
      )
    )
      throw new Error("INVALID_PREVIEW");
    const ordinary = structuredClone(plan(structuredClone(s)));
    let pairs = structuredClone(plan(structuredClone(expanded)));
    if (ordinary.length !== s.capacity || pairs.length !== expanded.capacity)
      throw new Error("INCOMPLETE_PREVIEW");
    for (const batch of [ordinary, pairs]) {
      if (
        endpoints(batch).size !== 2 * batch.length ||
        batch.some((p) => !includes(s.edges, p))
      )
        throw new Error("INVALID_SELECTION");
    }
    let anchored: { ordinary: Pair[]; proposed: Pair[] } | undefined;
    // A named reservation may repair a partner reshuffle. Preserve the
    // entire ordinary selection AND the expanded reference roster. The
    // optimizer must already have chosen those same people, so the
    // residual graph is unchanged. The new pair gets its reference partner.
    const tail = expanded.reference.at(-1);
    if (
      reserve &&
      tail &&
      expanded.reference.length === expanded.capacity &&
      s.reference.every(
        (p, i) =>
          p.a === expanded.reference[i].a && p.b === expanded.reference[i].b,
      ) &&
      ordinary.some((p) => !includes(pairs, p)) &&
      keepsRoster(s.reference, ordinary) &&
      keepsRoster(expanded.reference, pairs)
    ) {
      const approved = reserve(structuredClone(s), { ...tail });
      if (typeof approved !== "boolean") throw new Error("INVALID_RESERVATION");
      if (approved) {
        anchored = { ordinary, proposed: pairs };
        pairs = [...ordinary, tail];
      }
    }
    const added = pairs.filter((p) => !includes(ordinary, p));
    if (added.length !== 1) {
      if (mode !== "feasible") {
        counts.changedBatch++;
        return false;
      }
      counts.releasedChangedBatch++;
      preview = { snapshot: structuredClone(expanded), pairs, affected: [] };
      return true;
    }
    const extra = added[0];
    const { affected, capacityLoss, stranded, jointLoss } = shiftExposure(
      s,
      ordinary,
      extra,
    );
    if (mode !== "feasible" && capacityLoss !== 0) {
      counts.capacity++;
      return false;
    }
    if (mode !== "feasible" && mode !== "anchored") {
      const served = endpoints(ordinary);
      // Do not extend a batch already carrying unserved deferrals or
      // displacing a reference member. Those claims take precedence.
      if (
        [...s.deferred, ...endpoints(s.reference)].some((i) => !served.has(i))
      ) {
        counts.earlierClaims++;
        return false;
      }
      if (stranded.length) {
        counts.stranded++;
        return false;
      }
      if (jointLoss.length) {
        counts.joint++;
        return false;
      }
      if (recovery && affected.some((i) => pending.has(s.ids[i]))) {
        counts.repeatExposure++;
        return false;
      }
      if (mode === "isolated" && affected.length) {
        counts.anyLoss++;
        return false;
      }
      if (mode === "resilient" && affected.length) {
        const taken = endpoints(pairs);
        const rest = s.edges.filter(
          ({ a, b }) => !taken.has(a) && !taken.has(b),
        );
        if (!survivesWithdrawals(s.ids.length, rest, affected, 2)) {
          counts.fragile++;
          return false;
        }
      }
    }
    if (gate) {
      const allow = gate(
        structuredClone(s),
        structuredClone(ordinary),
        { ...extra },
        s.ids.map((id) => offered.has(id)),
        credit,
      );
      if (typeof allow !== "boolean") throw new Error("INVALID_GATE");
      if (!allow) {
        gateVetoes++;
        return false;
      }
    }
    counts.exposed += affected.length;
    counts.strandedOnRelease += stranded.length;
    counts.jointLossOnRelease += jointLoss.length;
    preview = {
      snapshot: structuredClone(expanded),
      pairs,
      extra,
      affected,
      anchored,
    };
    return true;
  }
  function choose(s: Snapshot) {
    if (s.week !== next || awaiting) throw new Error("INVALID_WEEK");
    const approved = preview;
    if (
      approved &&
      !isDeepStrictEqual(s, approved.snapshot, { skipPrototype: true })
    )
      throw new Error("PREVIEW_MISMATCH");
    let pairs = structuredClone(plan(s));
    if (approved?.anchored) {
      const ordinary = plan({
        ...s,
        capacity: s.capacity - 1,
        reference: s.reference.slice(0, -1),
      });
      if (
        !isDeepStrictEqual(
          approved.anchored,
          { ordinary, proposed: pairs },
          { skipPrototype: true },
        )
      )
        throw new Error("PREVIEW_MISMATCH");
      pairs = [...ordinary, s.reference[s.capacity - 1]];
    }
    if (
      approved &&
      (pairs.length !== approved.pairs.length ||
        approved.pairs.some((p) => !includes(pairs, p)))
    )
      throw new Error("PREVIEW_MISMATCH");
    const served = endpoints(pairs);
    const original = recovery && pending.size ? endpoints(select(s)) : served;
    for (const i of served) {
      const id = s.ids[i];
      if (gate) offered.add(id);
      const since = pending.get(id);
      if (since === undefined) continue;
      counts.reoffered++;
      counts.weeksToReturn += next - since;
      if (!original.has(i)) counts.returnedByPriority++;
      pending.delete(id);
    }
    if (preview?.extra) {
      for (const i of preview.affected) claim(s.ids[i], next);
      const a = s.ids[preview.extra.a],
        b = s.ids[preview.extra.b];
      awaiting = { a: Math.min(a, b), b: Math.max(a, b) };
      releases.push({
        week: next,
        recipients: [a, b],
        neighbors: preview.affected.map((i) => s.ids[i]),
      });
    }
    preview = undefined;
    next++;
    return pairs;
  }
  // Only resolved, actually offered extra pairs can create retry claims.
  function observe(week: number, a: number, b: number, outcome: OfferResult) {
    if (week !== next - 1) throw new Error("INVALID_WEEK");
    if (!awaiting || awaiting.a !== a || awaiting.b !== b) return;
    awaiting = undefined;
    if (outcome !== "met") {
      counts.failedExtra++;
      claim(a, week);
      claim(b, week);
    }
  }
  // Exit dates are consulted only for reporting once the replay is complete.
  function summary(withdrawn: readonly number[]) {
    if (awaiting || preview) throw new Error("UNRESOLVED_REVIEW");
    const exited = [...pending.keys()].filter(
      (id) => withdrawn[id] >= 0,
    ).length;
    return { ...counts, exited, unresolved: pending.size - exited };
  }
  return {
    authorize,
    previewOrdinary: (s: Snapshot) => structuredClone(plan(structuredClone(s))),
    choose,
    observe,
    summary,
    releases,
    get gateVetoes() {
      return gateVetoes;
    },
  };
}
