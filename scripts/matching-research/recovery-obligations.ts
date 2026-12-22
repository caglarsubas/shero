import { type Pair, validateGraph } from "./allocator";
import type { OfferResult, Snapshot } from "./dynamic";
import type { Release } from "./review-safeguards";

export type RecoveryReason =
  "miss" | "displaced" | "exposure" | "failedShift" | "cancelled" | "noShow";
export type MemberFacts = { arrival: number; oneWindow: boolean };
export type Obligation = MemberFacts & {
  id: number;
  opened: number;
  due: number;
  reason: RecoveryReason;
  status: "open" | "offered" | "withdrawn";
  closed?: number;
  shifted?: boolean;
  absent: number;
  noEdge: number;
  blocked: number;
  escalated: boolean;
};

export const recoveryRounds = 2;
export type RecoveryClock = "calendar" | "eligible";
const key = (a: number, b: number) => `${Math.min(a, b)}/${Math.max(a, b)}`;
const member = (id: number) => Number.isSafeInteger(id) && id >= 0;

// An obligation is one review for one person, regardless of the number
// of causes. Only committed selections, observed outcomes and exits mutate
// the ledger. Repeated optimizer previews must have no effect.
export function recoveryObligations(
  facts: (id: number) => MemberFacts,
  clock: RecoveryClock = "calendar",
) {
  if (clock !== "calendar" && clock !== "eligible")
    throw new Error("INVALID_RECOVERY_CLOCK");
  const live = new Map<number, Obligation>();
  const known = new Map<number, MemberFacts>();
  const records: Obligation[] = [];
  const offered = new Set<number>(),
    exited = new Set<number>();
  const awaiting = new Map<string, boolean>();
  let week = -1,
    committed = true;
  function begin(t: number, withdrawals: readonly number[]) {
    if (t !== week + 1 || !committed || awaiting.size)
      throw new Error("INVALID_WEEK");
    if (
      !Array.isArray(withdrawals) ||
      new Set(withdrawals).size !== withdrawals.length ||
      Array.from(withdrawals).some((id) => !member(id) || exited.has(id))
    )
      throw new Error("INVALID_WITHDRAWAL");
    week = t;
    committed = false;
    for (const id of withdrawals) {
      exited.add(id);
      const row = live.get(id);
      if (!row) continue;
      row.status = "withdrawn";
      row.closed = t;
      live.delete(id);
    }
  }
  function claim(id: number, reason: RecoveryReason) {
    if (live.has(id)) return;
    const knownMember = known.get(id);
    if (!knownMember) throw new Error("INVALID_RECOVERY_MEMBER");
    const { arrival, oneWindow } = knownMember;
    const row: Obligation = {
      id,
      arrival,
      oneWindow,
      opened: week,
      due: week + recoveryRounds,
      reason,
      status: "open",
      absent: 0,
      noEdge: 0,
      blocked: 0,
      escalated: false,
    };
    live.set(id, row);
    records.push(row);
  }
  // The calendar escalation in commit never pauses. In eligible mode
  // rank by the earliest possible due week given prior eligible misses.
  // Only a committed round with an incident edge can advance that count.
  function deadline(id: number) {
    const r = live.get(id);
    if (!r) return Infinity;
    const last = r.arrival + 3;
    const target =
      clock === "calendar" ? r.due : week + recoveryRounds - 1 - r.blocked;
    return last >= week ? Math.min(last, target) : target;
  }
  function active(id: number) {
    if (committed) throw new Error("INVALID_WEEK");
    const row = live.get(id);
    return row && { ...row };
  }
  function priority(s: Snapshot) {
    if (s.week !== week || committed) throw new Error("INVALID_WEEK");
    if (
      new Set(s.ids).size !== s.ids.length ||
      Array.from(s.ids).some((id) => !member(id) || exited.has(id))
    )
      throw new Error("INVALID_RECOVERY_MEMBER");
    return s.ids
      .flatMap((id, i) => (live.has(id) ? [i] : []))
      .sort((i, j) => {
        const a = s.ids[i],
          b = s.ids[j];
        return (
          deadline(a) - deadline(b) ||
          (clock === "eligible"
            ? Number(live.get(a)?.due) - Number(live.get(b)?.due)
            : 0) ||
          Number(live.get(b)?.oneWindow) - Number(live.get(a)?.oneWindow) ||
          i - j
        );
      });
  }
  function commit(s: Snapshot, pairs: Pair[], release?: Release) {
    priority(s);
    validateGraph(s.ids.length, s.edges, s.capacity);
    validateGraph(s.ids.length, s.reference, s.capacity);
    const current = s.ids.map((id) => {
      const data = known.get(id) ?? facts(id);
      if (
        !member(data?.arrival) ||
        data.arrival > week ||
        typeof data.oneWindow !== "boolean"
      )
        throw new Error("INVALID_RECOVERY_MEMBER");
      return { arrival: data.arrival, oneWindow: data.oneWindow };
    });
    const covered = new Set(pairs.flatMap((p) => [p.a, p.b]));
    const eligible = new Set(s.edges.flatMap((p) => [p.a, p.b]));
    const ref = new Set(s.reference.flatMap((p) => [p.a, p.b]));
    const recipients = release?.recipients ?? [],
      affected = release?.neighbors ?? [];
    const batch = pairs.map(({ a, b }) => key(s.ids[a], s.ids[b]));
    const extra = release && key(recipients[0], recipients[1]);
    if (
      ref.size !== s.reference.length * 2 ||
      s.reference.some(
        (p) => !s.edges.some((e) => e.a === p.a && e.b === p.b),
      ) ||
      covered.size !== pairs.length * 2 ||
      pairs.length > s.capacity ||
      pairs.some((p) => !s.edges.some((e) => p.a === e.a && p.b === e.b)) ||
      (release &&
        (release.week !== week ||
          recipients.length !== 2 ||
          !Array.from(recipients).every(member) ||
          !extra ||
          !batch.includes(extra) ||
          new Set(affected).size !== affected.length ||
          Array.from(affected).some(
            (id) => !s.ids.includes(id) || covered.has(s.ids.indexOf(id)),
          )))
    )
      throw new Error("INVALID_RECOVERY_BATCH");
    for (const [i, id] of s.ids.entries()) known.set(id, current[i]);
    for (const [id, row] of live) {
      const i = s.ids.indexOf(id);
      if (covered.has(i)) {
        row.status = "offered";
        row.closed = week;
        row.shifted = recipients.includes(id);
        live.delete(id);
        continue;
      }
      if (i < 0) row.absent++;
      else if (!eligible.has(i)) row.noEdge++;
      else row.blocked++;
      if (week >= row.due) row.escalated = true;
    }
    for (const i of covered) offered.add(s.ids[i]);
    for (const id of affected) claim(id, "exposure");
    for (const i of ref) if (!covered.has(i)) claim(s.ids[i], "displaced");
    for (const i of eligible)
      if (!covered.has(i) && !offered.has(s.ids[i])) claim(s.ids[i], "miss");
    for (const k of batch) awaiting.set(k, k === extra);
    committed = true;
  }
  function observe(t: number, a: number, b: number, outcome: OfferResult) {
    const k = key(a, b);
    if (
      !member(a) ||
      !member(b) ||
      t !== week ||
      !committed ||
      !awaiting.has(k) ||
      !["met", "declined", "cancelled", "noShow"].includes(outcome)
    )
      throw new Error("INVALID_RECOVERY_OUTCOME");
    const shifted = awaiting.get(k);
    awaiting.delete(k);
    if (outcome === "met") return;
    const reason = shifted
      ? "failedShift"
      : outcome === "cancelled" || outcome === "noShow"
        ? outcome
        : null;
    if (reason) {
      claim(a, reason);
      claim(b, reason);
    }
  }
  function report() {
    if (week < 0 || !committed || awaiting.size)
      throw new Error("UNRESOLVED_WEEK");
    return structuredClone(records);
  }
  return { begin, priority, deadline, active, commit, observe, report };
}
export type Obligations = ReturnType<typeof recoveryObligations>;
