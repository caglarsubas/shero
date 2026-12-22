import type { staffingWorld } from "./adaptive-fixtures";
import type { prepare } from "./benchmark-adaptive";
import { budgetGate } from "./budget-gate";
import type { predictor } from "./downstream-model";
import {
  recoveryObligations,
  type Obligation,
  type Obligations,
  type RecoveryClock,
} from "./recovery-obligations";
import {
  reviewReservation,
  type ReviewReservation,
  type Reservation,
} from "./review-reservation";
import { recoveryWitness } from "./recovery-witness";
import { reviewBudget, type Opening } from "./review-budget";
import { shiftExposure } from "./shift-protection";
import type { ShiftGate } from "./review-safeguards";

export const guaranteeRules = [
  "keepOptions",
  "individual",
  "reserveDue",
  "robustRecovery",
  "noExposure",
] as const;
export type Rule = (typeof guaranteeRules)[number] | "adaptiveBudget";
type Pool = ReturnType<typeof staffingWorld>;

// Only live obligations can displace an optional use of the saved slot.
// The week, staffed extension and cumulative scores are never overwritten.
export function individualGuard(
  rule: Rule,
  book: Obligations,
  budget: ReturnType<typeof reviewBudget>,
  score: (decide: (o: Opening) => boolean) => ShiftGate,
  reservation?: ReviewReservation,
) {
  if (reservation && rule !== "individual")
    throw new Error("INVALID_RESERVATION");
  if (rule !== "adaptiveBudget" && !guaranteeRules.includes(rule))
    throw new Error("INVALID_GUARANTEE");
  const redemptions: { id: number; week: number; exception: boolean }[] = [];
  const tally = {
    previews: 0,
    edge: 0,
    joint: 0,
    withdrawals: 0,
    isolated: 0,
    reserved: 0,
    dueAttempts: 0,
    dueBlocked: 0,
    dueServed: 0,
    certified: 0,
    protectedPeople: 0,
  };
  const gate: ShiftGate = (s, ordinary, extra, offered, credit) => {
    tally.previews++;
    const ordered = book.priority(s);
    const proof = recoveryWitness(
      s,
      ordinary,
      extra,
      ordered,
      rule === "robustRecovery",
    );
    if (!proof.allow && rule !== "adaptiveBudget") {
      tally[proof.reason]++;
      return false;
    }
    const due = ordered.filter((i) => book.deadline(s.ids[i]) <= s.week);
    if (reservation?.hold(s, ordinary, extra, credit)) {
      tally.reserved++;
      return false;
    }
    if (rule === "reserveDue" && due.length) {
      const taken = new Set(ordinary.flatMap((e) => [e.a, e.b]));
      const residual = new Set(
        s.edges
          .filter((e) => !taken.has(e.a) && !taken.has(e.b))
          .flatMap((e) => [e.a, e.b]),
      );
      // Do not spend an unrelated credit while an earlier urgent case
      // has a residual edge. It may still lack a legal staffed extension.
      const head = due.find((i) => residual.has(i));
      if (head !== undefined && head !== extra.a && head !== extra.b) {
        tally.reserved++;
        return false;
      }
    }
    const exposed = shiftExposure(s, ordinary, extra).affected.map(
      (i) => s.ids[i],
    );
    return score((o) => {
      if (
        o.week !== s.week ||
        o.affected.length !== exposed.length ||
        exposed.some((id, i) => o.affected[i] !== id) ||
        o.recipients[0]?.offered !== offered[extra.a] ||
        o.recipients[1]?.offered !== offered[extra.b] ||
        o.recipients[0]?.id !== s.ids[extra.a] ||
        o.recipients[1]?.id !== s.ids[extra.b]
      )
        throw new Error("RECOVERY_PREVIEW_MISMATCH");
      if (rule === "noExposure" && o.affected.length) {
        tally.isolated++;
        return false;
      }
      // A due or reserved later arrival in their first four rounds,
      // without affecting another person, can use the remaining budget.
      const target =
        rule === "adaptiveBudget" || rule === "keepOptions" || o.affected.length
          ? undefined
          : (reservation
              ? ordered.filter((i) => reservation.requests(s, i))
              : due
            )
              .map((i) => s.ids[i])
              .find((id) =>
                o.recipients.some(
                  (p) => p.id === id && p.arrival > 0 && s.week - p.arrival < 4,
                ),
              );
      const previous = budget.exceptions;
      const accepted = budget.decide(o, target);
      if (target !== undefined) {
        tally.dueAttempts++;
        if (accepted) {
          tally.dueServed++;
          redemptions.push({
            id: target,
            week: o.week,
            exception: budget.exceptions > previous,
          });
        } else tally.dueBlocked++;
      }
      if (accepted && proof.allow) {
        tally.certified++;
        tally.protectedPeople += proof.required.length;
      }
      return accepted;
    })(s, ordinary, extra, offered);
  };
  return { gate, tally, redemptions };
}

export function guaranteeController(
  pool: Pool,
  study: ReturnType<typeof prepare>,
  predict: ReturnType<typeof predictor>,
  lossMax: number,
  rule: Rule,
  options: { clock?: RecoveryClock; reservation?: Reservation } = {},
) {
  if (rule !== "individual" && (options.reservation || options.clock))
    throw new Error("INVALID_GUARANTEE");
  const book = recoveryObligations(
    (id) => ({
      arrival: pool.w.tape.arrival[id],
      oneWindow: pool.w.context[id].constrained,
    }),
    options.clock,
  );
  const reservation =
    options.reservation && reviewReservation(book, options.reservation);
  const budget = reviewBudget("adaptiveBudget", lossMax);
  const { gate, tally, redemptions } = individualGuard(
    rule,
    book,
    budget,
    (decide) => budgetGate(pool, study, predict, decide),
    reservation,
  );
  return {
    gate,
    redemptions,
    book,
    reservation,
    enforce: rule !== "adaptiveBudget",
    summary: () => ({
      ...tally,
      exceptions: budget.exceptions,
      ...budget.summary(),
    }),
  };
}

export function service(rows: Obligation[]) {
  const people = new Set<number>();
  const late = new Set<number>();
  const counts = {
    opened: rows.length,
    people: 0,
    repeat: 0,
    delivered: 0,
    onTime: 0,
    late: 0,
    unresolved: 0,
    overdue: 0,
    withdrawn: 0,
    withdrawnLate: 0,
    escalated: 0,
    peopleEscalated: 0,
    wait: 0,
    shifted: 0,
    absent: 0,
    noEdge: 0,
    blocked: 0,
    eligibleBefore28: 0,
    deliveredBy28: 0,
  };
  for (const r of rows) {
    people.add(r.id);
    if (r.escalated) late.add(r.id);
    counts.escalated += Number(r.escalated);
    counts.absent += r.absent;
    counts.noEdge += r.noEdge;
    counts.blocked += r.blocked;
    const inside = r.opened < r.arrival + 3;
    counts.eligibleBefore28 += Number(inside);
    if (r.status === "offered" && r.closed !== undefined) {
      counts.delivered++;
      counts.wait += r.closed - r.opened;
      counts.shifted += Number(r.shifted);
      counts.deliveredBy28 += Number(inside && r.closed < r.arrival + 4);
      if (r.closed <= r.due) counts.onTime++;
      else counts.late++;
    } else if (r.status === "withdrawn") {
      counts.withdrawn++;
      counts.withdrawnLate += Number(r.escalated);
    } else {
      counts.unresolved++;
      counts.overdue += Number(r.escalated);
    }
  }
  counts.people = people.size;
  counts.peopleEscalated = late.size;
  counts.repeat = counts.opened - counts.people;
  return counts;
}
