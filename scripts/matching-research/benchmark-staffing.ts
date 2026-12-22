import assert from "node:assert/strict";
import type { Pair } from "./allocator";
import { staffingWorld } from "./adaptive-fixtures";
import { auditOrdinary, prepare, strategy, totals } from "./benchmark-adaptive";
import { measureMulti } from "./benchmark-multi";
import { paired } from "./benchmark-preferences";
import {
  type replay,
  replayRounds,
  type ConfirmWindow,
  type PrepareWindow,
  type Snapshot,
  type Staffing,
} from "./dynamic";
import {
  reviewRoster,
  type Conditions,
  type RosterWeek,
} from "./review-roster";
import {
  reviewSafeguards,
  type Protection,
  type Release,
  type ShiftGate,
} from "./review-safeguards";
import type { Obligations } from "./recovery-obligations";
import type { ReviewReservation } from "./review-reservation";
import { reviewTiming } from "./review-timing";
import { shiftImpact } from "./shift-impact";
import { n, round, seed, sum } from "./simulate";
import type { Regime } from "./uncertainty-fixtures";

type Pool = ReturnType<typeof staffingWorld>;
type Study = ReturnType<typeof prepare>;
type Arm = Study["arms"][number] & { protection?: Protection; notice?: 1 | 2 };
type History = ReturnType<typeof replay>;
const fixed = "selectedGuard";
const trials = [
  { policy: "staffedOpening", protection: "feasible" },
  { policy: "retainPairs", protection: "anchored" },
  { policy: "jointOpening", protection: "jointOnly" },
  { policy: "protectedOpening", protection: "protected" },
  { policy: "resilientOpening", protection: "resilient" },
  { policy: "isolatedOpening", protection: "isolated" },
  { policy: "twoWeeksNotice", protection: "protected", notice: 2 },
] as const;

export function policies(
  study: Study,
  conditions: Conditions,
  full: boolean,
): Arm[] {
  const primary = study.arms.find((a) => a.policy === fixed);
  assert(primary);
  const controls = study.arms.filter(
    (a) =>
      // Only the fully staffed comparison can run the original schedules
      // that pre-spend later capacity or assume separately funded overtime.
      (conditions === "open" || !a.timing) &&
      (full ||
        [
          "preserveWait",
          "proactive",
          "stackFloor",
          fixed,
          "firstOpening",
          "adaptive",
          "adaptiveAccess",
        ].includes(a.policy)),
  );
  return [...controls, ...trials.map((t) => ({ ...primary, ...t }))];
}

export function* simulateRounds(
  pool: Pool,
  roster: RosterWeek[],
  arm: Arm,
  study: Study,
  gate?: ShiftGate,
  recovery?: {
    book: Obligations;
    enforce: boolean;
    reservation?: ReviewReservation;
    confirm?: ConfirmWindow;
    prepare?: PrepareWindow;
    protectCredit?: boolean;
    committed?: (s: Snapshot, pairs: Pair[]) => void;
  },
) {
  if (gate || recovery) assert.equal(arm.protection, "protected");
  const base = roster.map((r) => r.base);
  const {
    ledger,
    select,
    staffing: legacy,
    log,
  } = strategy(pool, arm, study, base);
  const safeguard =
    arm.protection &&
    reviewSafeguards(
      arm.protection,
      select,
      gate,
      recovery?.enforce ? recovery.book.priority : undefined,
      recovery?.reservation?.anchor,
    );
  const timing =
    safeguard && reviewTiming(roster, safeguard.authorize, arm.notice);
  const staffing: Staffing =
    timing?.staffing ??
    (arm.timing || arm.transfer ? legacy : { base, addSlot: () => false });
  const decisions: Snapshot[] = [];
  let preserved: number[][] | undefined;
  const history = yield* replayRounds(
    pool.w.tape,
    staffing,
    (s) => {
      decisions.push(s);
      const selected = safeguard ? safeguard.choose(s) : select(s);
      if (preserved) {
        for (const [i, j] of preserved)
          assert(
            selected.some(
              ({ a, b }) =>
                (s.ids[a] === i && s.ids[b] === j) ||
                (s.ids[a] === j && s.ids[b] === i),
            ),
            "RENEWAL_REPLACED_ORDINARY_PAIR",
          );
        preserved = undefined;
      }
      if (recovery) {
        if (recovery.enforce) {
          const pending = new Set(recovery.book.priority(s));
          const taken = new Set(selected.flatMap((p) => [p.a, p.b]));
          for (const { a, b } of s.reference)
            for (const i of [a, b]) if (pending.has(i)) assert(taken.has(i));
        }
        const last = safeguard?.releases.at(-1);
        recovery.book.commit(
          s,
          selected,
          last?.week === s.week ? last : undefined,
        );
      }
      ledger.record(s, selected);
      recovery?.committed?.(s, selected);
      return selected;
    },
    (week, a, b) => {
      const result = pool.resolve(week, a, b);
      safeguard?.observe(week, a, b, result);
      recovery?.book.observe(week, a, b, result);
      return result;
    },
    recovery?.book.begin,
    recovery?.confirm &&
      ((s, available) => {
        if (recovery.protectCredit && timing?.costsCredit(s)) return;
        const pair = recovery.confirm?.(s, available);
        if (pair && s.reference.length < s.capacity) {
          assert(safeguard);
          preserved = safeguard
            .previewOrdinary(s)
            .map(({ a, b }) => [s.ids[a], s.ids[b]]);
          preserved.push([pair.a, pair.b]);
        }
        return pair;
      }),
    recovery?.prepare &&
      ((s, available, present) => {
        if (recovery.protectCredit && timing?.costsCredit(s)) return;
        recovery.prepare?.(s, available, present);
      }),
  );
  const schedule = decisions.map((s) => s.capacity);
  const held = timing?.log;
  function summarizeTiming(rows: NonNullable<typeof held>) {
    const { balance: balanceWeeks, ...events } = totals(rows);
    return { ...events, balanceWeeks };
  }
  const transfers = held && summarizeTiming(held);
  const protection = safeguard?.summary(history.withdrawn);
  const used = history.rounds.filter(
    (r, t) => r.selected.length > base[t],
  ).length;
  if (held && transfers && protection) {
    assert.equal(held.length, base.length);
    assert.equal(held.at(-1)?.balance, 0);
    assert.equal(transfers.saved, transfers.released + transfers.expired);
    assert.equal(transfers.released, used);
    assert.equal(
      protection.claims,
      protection.reoffered + protection.exited + protection.unresolved,
    );
    assert.equal(
      transfers.vetoed,
      protection.changedBatch +
        protection.capacity +
        protection.earlierClaims +
        protection.stranded +
        protection.joint +
        protection.repeatExposure +
        protection.fragile +
        protection.anyLoss +
        (safeguard?.gateVetoes ?? 0),
    );
    for (const [t, x] of held.entries()) {
      assert.equal(schedule[t], base[t] - x.saved + x.released);
      if (x.saved)
        assert(roster[t].movable && decisions[t].reference.length < base[t]);
      if (x.released) assert(roster[t].standby && roster[t].available);
    }
    if (arm.protection !== "feasible")
      assert.equal(protection.releasedChangedBatch, 0);
    if (arm.protection !== "feasible" && arm.protection !== "anchored")
      assert.equal(
        protection.strandedOnRelease + protection.jointLossOnRelease,
        0,
      );
  }
  assert.deepEqual(schedule.slice(8), base.slice(8));
  const counts = measureMulti(pool, arm, study.guard, 3, decisions, history, {
    ordinary: base,
    budget:
      sum(base) + (arm.timing === "added" ? 2 : 0) - (transfers?.expired ?? 0),
  });
  const access = auditOrdinary(
    pool,
    decisions,
    history,
    study.guard,
    arm.protectArrivals ? arm.model : undefined,
    study.score,
    base,
  );
  if (arm.protectArrivals && !arm.timing)
    assert.equal(
      counts.lateOmitted +
        access.omittedLater +
        access.omittedOneWindow +
        access.higherHistoricalRisk +
        access.higherCancellation +
        access.lowerMeeting,
      0,
    );
  return {
    history,
    decisions,
    releases: safeguard?.releases,
    gateVetoes: safeguard?.gateVetoes ?? 0,
    row: {
      counts,
      access,
      schedule,
      used,
      timing: transfers,
      protection,
      unrestricted: arm.transfer
        ? {
            saved: log.filter((e) => e === "save").length,
            released: log.filter((e) => e === "release").length,
            deadline: log.filter((e) => e === "deadline").length,
          }
        : undefined,
    },
  };
}

export function simulate(...args: Parameters<typeof simulateRounds>) {
  const step = simulateRounds(...args).next();
  if (!step.done) throw new Error("UNEXPECTED_REVIEW_PAUSE");
  return step.value;
}

type Impact = ReturnType<typeof shiftImpact>;
type Row = ReturnType<typeof simulate>["row"] & { impact: Impact };
const groups = ["all", "later", "oneWindow", "both", "finalIntake"] as const;

function compare(pool: Pool, fixed: History, trial: History) {
  return shiftImpact(
    pool.w.tape.arrival,
    pool.w.context.map((p) => p.constrained),
    fixed,
    trial,
  );
}

// Identify original losses avoided and new losses caused relative to fixed
// staffing. The arms are fully resolved before making any comparisons.
function overlap(
  pool: Pool,
  reference: History,
  unguarded: History,
  guarded: History,
) {
  const loss = {
    avoided: 0,
    persisted: 0,
    newLoss: 0,
    retainedGain: 0,
    forgoneGain: 0,
    newGain: 0,
  };
  for (const [i, t] of pool.w.tape.arrival.entries()) {
    const met = (h: History) => h.completed[i] >= t && h.completed[i] < t + 4;
    const a = met(unguarded),
      b = met(guarded);
    if (met(reference)) {
      if (!a && !b) loss.persisted++;
      if (!a && b) loss.avoided++;
      if (a && !b) loss.newLoss++;
    } else {
      if (a && b) loss.retainedGain++;
      if (a && !b) loss.forgoneGain++;
      if (!a && b) loss.newGain++;
    }
  }
  return loss;
}

// Use only actual shifted offers, and classify by the first recorded role
// inside the member's outcome window. This describes links, not causality.
export function traceImpact(
  arrival: number[],
  fixed: History,
  trial: History,
  releases: Release[],
) {
  const out = {
    neighborEvents: 0,
    neighborReoffered: 0,
    neighborExited: 0,
    neighborUnresolved: 0,
    lostNeighbor: 0,
    lostRecipient: 0,
    lostOther: 0,
  };
  for (const { week, neighbors } of releases) {
    for (const id of neighbors) {
      out.neighborEvents++;
      if (
        trial.rounds
          .slice(week + 1)
          .some((r) => r.selected.some((p) => p.a === id || p.b === id))
      )
        out.neighborReoffered++;
      else if (trial.withdrawn[id] > week) out.neighborExited++;
      else out.neighborUnresolved++;
    }
  }
  for (const [id, t] of arrival.entries()) {
    const met = (h: History) => h.completed[id] >= t && h.completed[id] < t + 4;
    if (!met(fixed) || met(trial)) continue;
    const first = releases.find(
      (r) =>
        r.week >= t &&
        r.week < t + 4 &&
        (r.neighbors.includes(id) || r.recipients.includes(id)),
    );
    if (!first) out.lostOther++;
    else if (first.neighbors.includes(id)) out.lostNeighbor++;
    else out.lostRecipient++;
  }
  return out;
}

function required<T>(value: T | undefined): T {
  assert(value !== undefined);
  return value;
}

export function evaluateStaffing(
  study: Study,
  conditions: Conditions,
  regime: Regime,
  first: number,
  runs: number,
  full = false,
) {
  const arms = policies(study, conditions, full);
  const histories = arms.map((arm) => ({
    arm,
    rows: [] as Row[],
    overlap: [] as ReturnType<typeof overlap>[],
    trace: [] as ReturnType<typeof traceImpact>[],
  }));
  const rosters: RosterWeek[][] = [];
  for (let i = first; i < first + runs; i++) {
    const pool = staffingWorld(i, regime);
    const roster = reviewRoster(i, pool.w.tape.weeks.length, conditions);
    rosters.push(roster);
    const outcomes = arms.map((a) => simulate(pool, roster, a, study));
    const get = (name: string) =>
      outcomes[arms.findIndex((a) => a.policy === name)].history;
    const baseline = get(fixed);
    for (const [j, h] of histories.entries()) {
      const { history, row, releases } = outcomes[j];
      const impact = compare(pool, baseline, history);
      assert.equal(impact.all.met28, row.counts.met28);
      assert.equal(impact.all.offered28, row.counts.offered28);
      assert.equal(impact.oneWindow.met28, row.counts.oneWindow28);
      h.rows.push({ ...row, impact });
      if (h.arm.protection) {
        assert(releases && row.protection);
        assert.equal(
          releases.length + row.protection.releasedChangedBatch,
          row.used,
        );
        h.overlap.push(overlap(pool, baseline, get("staffedOpening"), history));
        h.trace.push(
          traceImpact(pool.w.tape.arrival, baseline, history, releases),
        );
      }
    }
  }
  function find(name: string) {
    const h = histories.find((h) => h.arm.policy === name);
    assert(h);
    return h.rows;
  }
  const baseline = find(fixed);
  const results = histories.map(({ arm, rows, overlap, trace }) => {
    const counts = totals(rows.map((r) => r.counts));
    const byGroup = Object.fromEntries(
      groups.map((g) => {
        const group = totals(rows.map((r) => r.impact[g]));
        const delta = paired(
          rows.map((r, i) => r.impact[g].met28 - baseline[i].impact[g].met28),
        );
        return [g, { ...group, minusFixed: delta }];
      }),
    ) as Record<
      keyof Impact,
      Impact["all"] & { minusFixed: ReturnType<typeof paired> }
    >;
    const { higherCancellation, lowerMeeting, ...common } = totals(
      rows.map((r) => r.access),
    );
    const {
      oneWindowChanged,
      higherCancellation: higher,
      lowerMeeting: lower,
      ...outcomes
    } = counts;
    return {
      policy: arm.policy,
      counts: outcomes,
      fitPerMeeting: counts.met ? round(counts.points / counts.met) : null,
      access: {
        ...common,
        ...(arm.protectArrivals ? { higherCancellation, lowerMeeting } : {}),
      },
      ...(arm.model
        ? {
            staffedForecast: {
              oneWindowChanged,
              higherCancellation: higher,
              lowerMeeting: lower,
            },
          }
        : {}),
      weeklySlots: rows[0].schedule.map((_, i) =>
        sum(rows.map((r) => r.schedule[i])),
      ),
      usedExtra: sum(rows.map((r) => r.used)),
      ...(arm.transfer
        ? { unrestricted: totals(rows.map((r) => required(r.unrestricted))) }
        : {}),
      ...(arm.protection
        ? {
            timing: totals(rows.map((r) => required(r.timing))),
            protection: totals(rows.map((r) => required(r.protection))),
            vsStaffedOpening: totals(overlap),
            trace: totals(trace),
          }
        : {}),
      byGroup,
    };
  });
  const contrasts = [
    ["staffedOpening", fixed],
    ["staffedOpening", "firstOpening"],
    ["protectedOpening", fixed],
    ["protectedOpening", "stackFloor"],
    ["protectedOpening", "staffedOpening"],
    ["protectedOpening", "jointOpening"],
    ["protectedOpening", "adaptiveAccess"],
    ["protectedOpening", "adaptive"],
    ["resilientOpening", "protectedOpening"],
    ["isolatedOpening", "protectedOpening"],
    ["twoWeeksNotice", "protectedOpening"],
  ].map(([policy, reference]) => {
    const a = find(policy),
      b = find(reference);
    const difference = (f: (r: Row) => number) =>
      paired(a.map((r, i) => f(r) - f(b[i])));
    return {
      policy,
      reference,
      met28: difference((r) => r.counts.met28),
      meetings: difference((r) => r.counts.met),
      offered28: difference((r) => r.counts.offered28),
      lostMeeting: difference((r) => r.impact.all.lostMeeting),
      later28: difference((r) => r.impact.later.met28),
      oneWindow28: difference((r) => r.impact.oneWindow.met28),
      both28: difference((r) => r.impact.both.met28),
      finalIntake28: difference((r) => r.impact.finalIntake.met28),
    };
  });
  const weeks = rosters[0].length;
  const intake = rosters.flatMap((r) => r.slice(0, 8));
  return {
    first,
    runs,
    conditions,
    regime,
    weeks,
    allocations: runs * results.length * weeks,
    roster: {
      planned: 3 * runs * weeks,
      staffed: sum(rosters.flat().map((x) => x.base)),
      weeklyBase: rosters[0].map((_, t) => sum(rosters.map((r) => r[t].base))),
      movable: intake.filter((r) => r.movable).length,
      standby: intake.filter((r) => r.standby).length,
      available: intake.filter((r) => r.available).length,
    },
    results,
    contrasts,
  };
}

export function staffingBenchmark(runs = 200) {
  if (!Number.isSafeInteger(runs) || runs < 2 || runs > 200)
    throw new Error("INVALID_RUNS");
  const study = prepare();
  return {
    synthetic: true,
    version: 1,
    seed,
    members: n,
    selection: study.decisions,
    standard: evaluateStaffing(
      study,
      "standard",
      "correlated",
      20000,
      runs * 2,
      true,
    ),
    open: evaluateStaffing(study, "open", "correlated", 20000, runs, true),
    tight: evaluateStaffing(study, "tight", "correlated", 20000, runs * 2),
    stress: evaluateStaffing(study, "standard", "stress", 21000, runs),
    confirmation: evaluateStaffing(
      study,
      "standard",
      "correlated",
      22000,
      runs,
    ),
  };
}
if (import.meta.main) console.log(JSON.stringify(staffingBenchmark(), null, 2));
