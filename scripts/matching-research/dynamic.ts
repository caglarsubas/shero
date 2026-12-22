// Offline event replay. Stable IDs belong to the tape. Only the eligibility
// snapshot, expressed in local wait order, reaches the selector.
import {
  byWait,
  validateGraph,
  validatePairs,
  waitReference,
  type Pair,
} from "./allocator";
import type { Schedule } from "./dynamic-fixtures";
import {
  prioritizedMaximum,
  coversTogether,
  survivesWithdrawal,
} from "./opportunity";
import { hybridForMembers, type HybridLimits } from "./hybrid";
import type { Member } from "./preferences";

export type Snapshot = {
  week: number;
  ids: number[];
  waits: number[];
  edges: Pair[];
  capacity: number;
  deferred: number[];
  reference: Pair[];
};

export type Round = {
  selected: Pair[];
  cancelled: Pair[];
  declined?: Pair[];
  noShow?: Pair[];
  displaced: number[];
  stranded: number[];
  jointlyMissed: number[];
  pendingWithoutEdge: number[];
  pendingStranded: number[];
  conflictWithReference: number[];
  vulnerableBatch: boolean;
  priorCoverageLost: number[];
  remainingCapacityLoss: number;
};

const idsOf = (edges: Pair[]) => new Set(edges.flatMap(({ a, b }) => [a, b]));
const canonical = (a: number, b: number): Pair =>
  a < b ? { a, b } : { a: b, b: a };

const residual = (edges: Pair[], used: Set<number>) =>
  edges.filter(({ a, b }) => !used.has(a) && !used.has(b));

// Independent of realized cancellations: both slots are occupied at decision
// time. Audit the existence of a single continuation, never reserve its edges.
function audit(s: Snapshot, selected: Pair[], max: number) {
  const before = idsOf(s.reference),
    chosen = idsOf(selected);
  const displaced = [...before]
    .filter((i) => !chosen.has(i))
    .sort((a, b) => a - b);
  const rest = residual(s.edges, chosen);
  const possible = idsOf(rest);
  const stranded = displaced.filter((i) => !possible.has(i));
  const pending = s.deferred.filter((i) => !before.has(i) && !chosen.has(i));
  // Priority must include even members selected now when establishing which
  // simultaneous opportunities were available before changing the reference.
  const earlier = s.deferred.filter((i) => !before.has(i));
  const kept = earlier.length
    ? idsOf(
        prioritizedMaximum(s.ids.length, residual(s.edges, before), earlier),
      )
    : new Set<number>();
  const required = pending.filter((id) => kept.has(id));
  const continuation = prioritizedMaximum(s.ids.length, rest, [
    ...displaced,
    ...required,
  ]);
  const covered = idsOf(continuation);
  const offered = idsOf(s.edges);
  const blocked = pending.filter((i) => offered.has(i) && !possible.has(i));
  const stable = (ids: number[]) => ids.map((i) => s.ids[i]);
  return {
    displaced: stable(displaced),
    stranded: stable(stranded),
    jointlyMissed: stable(displaced.filter((i) => !covered.has(i))),
    pendingWithoutEdge: stable(s.deferred.filter((i) => !offered.has(i))),
    pendingStranded: stable(blocked),
    conflictWithReference: stable(
      blocked.filter(
        (i) => !coversTogether(s.ids.length, s.edges, [...before, i]),
      ),
    ),
    vulnerableBatch:
      displaced.length > 0 &&
      !survivesWithdrawal(s.ids.length, rest, displaced),
    priorCoverageLost: stable(required.filter((i) => !covered.has(i))),
    remainingCapacityLoss: max - selected.length - continuation.length,
  };
}

// An optional extra slot must be decided before selection, using only this
// week's base snapshot. The audit then uses the actual staffed reference.
export type Staffing =
  | number
  | {
      base: number | readonly number[];
      addSlot: (base: Snapshot) => boolean;
    }
  | {
      base: number | readonly number[];
      adjust: (base: Snapshot) => -1 | 0 | 1;
    };

// A resolver is called only after selection, with stable IDs. Only a meeting
// closes both queues in a full-outcome replay. The earlier experiments keep
// their original two-state semantics.
export type OfferResult = "declined" | "cancelled" | "noShow" | "met";
// One additional, explicitly confirmed window for one pair in this
// round. IDs on the returned pair are stable, not queue positions.
export type ConfirmWindow = (
  original: Snapshot,
  available: (a: number, b: number) => boolean,
) => Pair | undefined;

// This view includes people temporarily absent from this week's queue.
// It contains neither future admissions nor already completed members.
export type PrepareWindow = (
  original: Snapshot,
  available: (a: number, b: number) => boolean,
  present: readonly number[],
) => void;

// Shared reviewers collect this week's proposals from every pool before
// any pool allocates its introductions or observes outcomes.
export function* replayRounds(
  schedule: Schedule,
  staffing: Staffing,
  choose: (s: Snapshot) => Pair[],
  resolve?: (week: number, a: number, b: number) => OfferResult,
  onWeek?: (week: number, withdrawals: readonly number[]) => void,
  confirm?: ConfirmWindow,
  prepare?: PrepareWindow,
) {
  const { arrival, initialWaitHours, weeks } = schedule;
  const n = arrival.length;
  const validate = schedule.continuous ? validatePairs : validateGraph;
  const key = ({ a, b }: Pair) => n * a + b;
  const basePlan = typeof staffing === "number" ? staffing : staffing.base;
  const plan =
    typeof basePlan === "number"
      ? weeks.map(() => basePlan)
      : Array.from(basePlan);
  if (plan.length !== weeks.length) throw new Error("INVALID_STAFFING");
  for (const slots of plan) {
    validate(n, [], slots);
    if (
      typeof staffing !== "number" &&
      (slots >= 5 ||
        ("adjust" in staffing
          ? slots < 1 || typeof staffing.adjust !== "function"
          : typeof staffing.addSlot !== "function"))
    )
      throw new Error("INVALID_STAFFING");
  }
  if (initialWaitHours.length !== n || !weeks.length)
    throw new Error("INVALID_SCHEDULE");
  for (const [i, t] of arrival.entries())
    if (
      !Number.isInteger(t) ||
      t < 0 ||
      t >= weeks.length ||
      !Number.isSafeInteger(initialWaitHours[i]) ||
      initialWaitHours[i] < 0
    )
      throw new Error("INVALID_SCHEDULE");
  const first = Array<number>(n).fill(-1),
    completed = Array<number>(n).fill(-1),
    withdrawn = Array<number>(n).fill(-1);
  const gone = new Set<number>(),
    excluded = new Set<number>(),
    deferred = new Set<number>();
  const rounds: Round[] = [];
  for (const [week, events] of weeks.entries()) {
    const base = plan[week];
    validate(n, events.edges, base);
    function checkEvent(ids: number[]) {
      if (!Array.isArray(ids) || new Set(ids).size !== ids.length)
        throw new Error("INVALID_EVENT");
      for (const id of ids)
        if (
          !Number.isInteger(id) ||
          id < 0 ||
          id >= n ||
          arrival[id] > week ||
          gone.has(id)
        )
          throw new Error("INVALID_EVENT");
    }
    checkEvent(events.withdrawals);
    for (const id of events.withdrawals) {
      gone.add(id);
      deferred.delete(id);
      if (completed[id] === -1) withdrawn[id] = week;
    }
    checkEvent(events.reconfirmed);
    checkEvent(events.cancellations);
    onWeek?.(week, [...events.withdrawals]);
    const hours = (id: number) =>
      initialWaitHours[id] + (week - arrival[id]) * 168;
    const queue = (extra?: Pair) => {
      const ordinary = new Set(events.reconfirmed);
      const renewed = extra ? new Set(ordinary) : ordinary;
      if (extra) {
        renewed.add(extra.a);
        renewed.add(extra.b);
      }
      const ids = [...renewed]
        .filter((i) => completed[i] === -1)
        .sort((a, b) => hours(b) - hours(a) || a - b);
      const local = new Map(ids.map((id, index) => [id, index]));
      const edges: Pair[] = [];
      for (const e of events.edges) {
        // The renewal covers only the proposed opportunity. Do not enable
        // every latent edge for a person who was absent at the cutoff.
        if (extra && (!ordinary.has(e.a) || !ordinary.has(e.b))) continue;
        const a = local.get(e.a),
          b = local.get(e.b);
        if (a !== undefined && b !== undefined && !excluded.has(key(e)))
          edges.push(canonical(a, b));
      }
      if (extra) {
        const a = local.get(extra.a),
          b = local.get(extra.b);
        if (a === undefined || b === undefined)
          throw new Error("INVALID_RENEWAL");
        edges.push(canonical(a, b));
      }
      edges.sort(byWait);
      const { max, batch: reference } = waitReference(ids.length, edges, base);
      const pending = [...deferred].flatMap((id) => {
        const i = local.get(id);
        return i === undefined ? [] : [i];
      });
      const snapshot = {
        week,
        ids,
        waits: ids.map(hours),
        edges,
        capacity: base,
        deferred: pending,
        reference,
      };
      return { snapshot, max };
    };
    let { snapshot, max } = queue();
    if (confirm) {
      // Retaining this view cannot reveal later withdrawals or outcomes.
      const current = new Set(
        arrival.flatMap((start, i) =>
          start <= week && completed[i] === -1 && !gone.has(i) ? [i] : [],
        ),
      );
      const failed = new Set(excluded);
      const available = (a: number, b: number) =>
        a !== b &&
        current.has(a) &&
        current.has(b) &&
        !failed.has(key(canonical(a, b)));
      if (prepare) {
        prepare(structuredClone(snapshot), available, [...current]);
        yield week;
      }
      const extra = confirm(structuredClone(snapshot), available);
      if (extra !== undefined) {
        const { a, b } = extra;
        const busy = new Set(
          snapshot.edges.flatMap((e) => [snapshot.ids[e.a], snapshot.ids[e.b]]),
        );
        if (
          !available(a, b) ||
          busy.has(a) ||
          busy.has(b) ||
          (!snapshot.ids.includes(a) && !snapshot.ids.includes(b))
        )
          throw new Error("INVALID_RENEWAL");
        ({ snapshot, max } = queue(extra));
      }
    }
    const { ids, edges, reference } = snapshot;
    if (typeof staffing !== "number") {
      const view = structuredClone(snapshot);
      let change: number;
      if ("adjust" in staffing) {
        change = staffing.adjust(view);
        // Only an otherwise idle slot may leave this week's budget.
        if (
          ![-1, 0, 1].includes(change) ||
          (change < 0 && reference.length >= base)
        )
          throw new Error("INVALID_STAFFING");
      } else {
        const extra = staffing.addSlot(view);
        if (typeof extra !== "boolean") throw new Error("INVALID_STAFFING");
        change = Number(extra);
      }
      if (change) {
        snapshot.capacity += change;
        snapshot.reference = waitReference(
          ids.length,
          edges,
          snapshot.capacity,
        ).batch;
      }
    }
    const { capacity } = snapshot;
    // A selector may neither edit the eligibility graph nor look ahead.
    const selected = choose(structuredClone(snapshot));
    validateGraph(ids.length, selected, capacity);
    const allowed = new Set(edges.map(key));
    if (
      selected.length > capacity ||
      idsOf(selected).size !== 2 * selected.length ||
      selected.some((e) => !allowed.has(key(e)))
    )
      throw new Error("INVALID_SELECTION");
    const auditResult = audit(snapshot, selected, max);
    for (const id of auditResult.displaced) deferred.add(id);
    const offered = selected
      .map(({ a, b }) => canonical(ids[a], ids[b]))
      .sort(byWait);
    const cancelled: Pair[] = [];
    const declined: Pair[] = [],
      noShow: Pair[] = [];
    const shocks = new Set(events.cancellations);
    for (const e of offered) {
      const { a, b } = e;
      if (first[a] === -1) first[a] = week;
      if (first[b] === -1) first[b] = week;
      const result = resolve
        ? resolve(week, a, b)
        : shocks.has(a) || shocks.has(b)
          ? "cancelled"
          : "met";
      if (result !== "met") {
        if (result === "cancelled") cancelled.push(e);
        else if (result === "declined") declined.push(e);
        else if (result === "noShow") noShow.push(e);
        else throw new Error("INVALID_OFFER_RESULT");
        excluded.add(key(e));
      } else {
        completed[a] = completed[b] = week;
        deferred.delete(a);
        deferred.delete(b);
      }
    }
    rounds.push({
      selected: offered,
      cancelled,
      ...(resolve ? { declined, noShow } : {}),
      ...auditResult,
    });
  }
  return { first, completed, withdrawn, rounds };
}

export function replay(
  schedule: Schedule,
  staffing: Staffing,
  choose: (s: Snapshot) => Pair[],
  resolve?: (week: number, a: number, b: number) => OfferResult,
  onWeek?: (week: number, withdrawals: readonly number[]) => void,
  confirm?: ConfirmWindow,
) {
  const result = replayRounds(
    schedule,
    staffing,
    choose,
    resolve,
    onWeek,
    confirm,
  ).next();
  if (!result.done) throw new Error("UNEXPECTED_REVIEW_PAUSE");
  return result.value;
}

// The caller supplies current member records in the snapshot's local order.
// No future movement, cancellation flags or synthetic outcome labels enter.
export function dynamicMatching(
  snapshot: Snapshot,
  members: Member[],
  now: number,
  limits: Omit<HybridLimits, "deferred" | "protection"> = {
    maxDisplaced: 2,
    protectAfterHours: 336,
  },
) {
  const { edges, capacity, waits, deferred } = snapshot;
  return hybridForMembers(members, edges, capacity, now, waits, {
    ...limits,
    protection: "priority",
    deferred,
  });
}
