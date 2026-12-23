import assert from "node:assert/strict";
import { shared, separate, recoveries } from "./continuous-panels";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { personalRule } from "./counterfactual-policy";
import { system, outcome } from "./proposal-panels";
import { buildRule } from "./proposal-model";
import { proposalPolicy } from "./proposal-state";
import { teamSize, type TeamWeek, type DeskTicket } from "./shared-types";
import { sum } from "./simulate";
import { loadCalibration, teamRule } from "./arrival-risk";
import { timely, type Mode } from "./arrival-reservations";

const standard = {
  first: 320000,
  pools: 2048,
  activeWeeks: 26,
  busy: false,
  pressure: false,
};
export const panels = {
  standard,
  replication: { ...standard, first: 323000 },
  busy: { ...standard, first: 326000, pools: 1024, busy: true },
  pressure: { ...standard, first: 329000, busy: true, pressure: true },
  annual: { ...standard, first: 332000, activeWeeks: 52 },
  annualPressure: {
    ...standard,
    first: 335000,
    pools: 1024,
    activeWeeks: 52,
    busy: true,
    pressure: true,
  },
} as const;
export type Panel = keyof typeof panels;
export const arms = [
  "firstDispatch",
  "deadlineReserve",
  "recalibrated",
  "accessScreen",
  "accessDynamic",
  "priorDynamic",
  "teamOnly",
  "fixed",
  "final",
  "dynamic",
] as const;
export type Arm = (typeof arms)[number];
type Team = ReturnType<typeof streamTeam>;
export function configuration() {
  const base = system(),
    { model, offsets } = base;
  return {
    ...base,
    access: buildRule(model, "accessScreen"),
    previous: buildRule(model, "recalibrated", offsets),
    corrected: teamRule(model, offsets, loadCalibration()),
  };
}
const use = (t: DeskTicket) =>
  t.setup + sum(t.parts.map((p) => p.finish - p.start));
// Distinguish reserved capacity, actual work, and reference claims served.
// A reallocation is a funding decision, not evidence of an offer.
export function accounting(
  weeks: TeamWeek[],
  team: Team,
  d: StreamDesign,
  decision: Parameters<typeof outcome>[2],
) {
  const c = {
    available: 0,
    unused: 0,
    sent: 0,
    timelySent: 0,
    timelyApproved: 0,
    overdueSent: 0,
    overdueApproved: 0,
    held: 0,
    heldUsed: 0,
    heldIdle: 0,
    protectedCases: 0,
    protectedApproved: 0,
    reclaimed: 0,
    expiredStandby: 0,
    earlyCases: 0,
    earlyMinutes: 0,
    earlyReleased: 0,
    earlyApproved: 0,
    earlyRecovered: 0,
    lateCases: 0,
    lateMinutes: 0,
    lateReleased: 0,
    lateApproved: 0,
    lateRecovered: 0,
  };
  const served = decision.rows.map(
    (r, i) => recoveries(r.trial, team[i].base).served,
  );
  for (const w of weeks) {
    const log = w.reservation;
    if (w.week >= d.activeWeeks) {
      assert(!log && !w.tickets.length && !sum(w.minutes));
      continue;
    }
    c.available += w.available;
    c.unused += w.available - sum(w.minutes);
    if (log) {
      c.held += log.held;
      c.reclaimed += log.reclaimed;
      c.expiredStandby += log.expired.length;
      c.earlyReleased += log.releasedEarly;
      c.lateReleased += log.releasedLate;
    }
    for (const t of w.tickets) {
      if (t.sent === undefined) continue;
      const approved = Number(t.status === "approved");
      const recent = timely({
        ...t,
        partnerArrival: team[t.pool].world.pool.w.tape.arrival[t.partner],
      });
      c.sent++;
      if (recent) {
        c.timelySent++;
        c.timelyApproved += approved;
      }
      if (t.due < t.week) {
        c.overdueSent++;
        c.overdueApproved += approved;
      }
      if (!log) continue;
      if (log.owner === t.pool) {
        assert(recent);
        c.protectedCases++;
        c.protectedApproved += approved;
        c.heldUsed += use(t);
      }
      for (const phase of ["early", "late"] as const) {
        if ((phase === "early" ? log.opening : log.closing) !== t.pool)
          continue;
        assert(t.week > t.due);
        const spent = use(t),
          released = phase === "early" ? log.releasedEarly : log.releasedLate;
        c[phase === "early" ? "earlyCases" : "lateCases"]++;
        c[phase === "early" ? "earlyMinutes" : "lateMinutes"] += spent;
        c[phase === "early" ? "earlyApproved" : "lateApproved"] += approved;
        // Charge the ordinary portion of the budget first.
        c.heldUsed += Math.max(0, spent - (t.reserve - released));
        if (
          approved &&
          served[t.pool].some((r) => r.id === t.id && r.opened === t.opened)
        )
          c[phase === "early" ? "earlyRecovered" : "lateRecovered"]++;
      }
    }
  }
  c.heldIdle = c.held - c.heldUsed;
  assert(c.heldIdle >= 0 && c.heldUsed <= decision.desk.minutes);
  assert.equal(c.available - c.unused, decision.desk.minutes);
  return c;
}
export function decisionFor(
  team: Team,
  d: StreamDesign,
  arm: Arm,
  pace: boolean,
  config: ReturnType<typeof configuration>,
) {
  const { setup, heads, instrument, access, previous, corrected } = config;
  if (arm === "firstDispatch")
    return { ...separate(team, d, setup, arm), weeks: [] };
  const reservation: Mode | undefined =
    arm === "fixed" || arm === "final"
      ? arm
      : arm === "dynamic" || arm === "accessDynamic" || arm === "priorDynamic"
        ? "dynamic"
        : undefined;
  const rule =
    arm === "accessScreen" || arm === "accessDynamic"
      ? access
      : arm === "recalibrated" || arm === "priorDynamic"
        ? previous
        : corrected;
  const controls =
    arm === "deadlineReserve"
      ? personalRule(team, d, instrument, arm).controls
      : proposalPolicy(team, d, instrument, pace, rule);
  return shared(team, d, setup, heads, "openAdaptive", {
    ...controls,
    paceBudget: pace,
    reservation,
  });
}
export function run(
  team: Team,
  d: StreamDesign,
  arm: Arm,
  pace: boolean,
  config: ReturnType<typeof configuration>,
) {
  const decision = decisionFor(team, d, arm, pace, config);
  const summary = outcome(team, d, decision, pace);
  return {
    arm,
    counts: {
      ...summary.counts,
      ...accounting(decision.weeks, team, d, decision),
    },
    changes: summary.changes,
  };
}
export type Result = ReturnType<typeof run>;
export type Row = { first: number; raw: Result[]; paced: Result[] };
export function simulate(panel: Panel, first: number, size: number) {
  const d = panels[panel];
  if (
    !Object.hasOwn(panels, panel) ||
    !Number.isSafeInteger(first) ||
    first % teamSize ||
    !Number.isSafeInteger(size) ||
    size % teamSize ||
    size <= 0 ||
    first < d.first ||
    first + size > d.first + d.pools
  )
    throw new Error("INVALID_ARRIVAL_SAMPLE");
  const config = configuration(),
    teams: Row[] = [];
  for (let i = first; i < first + size; i += teamSize) {
    const team = streamTeam(i, d, config.setup);
    const raw = arms.map((a) => run(team, d, a, false, config));
    const paced = arms.map((a, k) =>
      k ? run(team, d, a, true, config) : raw[0],
    );
    teams.push({ first: i, raw, paced });
  }
  return teams;
}
if (import.meta.main) {
  console.log(
    JSON.stringify(
      simulate(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
}
