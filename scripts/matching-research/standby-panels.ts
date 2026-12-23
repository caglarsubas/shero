import assert from "node:assert/strict";
import { configuration, decisionFor } from "./arrival-panels";
import { shared, recoveries } from "./continuous-panels";
import { streamTeam, type StreamDesign } from "./continuous-trial";
import { outcome } from "./proposal-panels";
import { proposalPolicy, type Observe } from "./proposal-state";
import type { StreamOptions } from "./shared-replay";
import type { Method } from "./joint-allocation";
import { lastOptions } from "./standby-schedule";
import { costs } from "./async-renewal";
import {
  teamSize,
  shifts,
  type DeskTicket,
  type TeamWeek,
} from "./shared-types";
import { sum } from "./simulate";
import type { StandbyEvent } from "./renewal";

const normal = {
  first: 350000,
  pools: 2048,
  activeWeeks: 26,
  busy: false,
  pressure: false,
};
export const panels = {
  standard: normal,
  replication: { ...normal, first: 353000 },
  busy: { ...normal, first: 356000, pools: 1024, busy: true },
  pressure: { ...normal, first: 359000, busy: true, pressure: true },
  annual: { ...normal, first: 362000, activeWeeks: 52 },
  annualPressure: {
    ...normal,
    first: 365000,
    pools: 1024,
    activeWeeks: 52,
    busy: true,
    pressure: true,
  },
} as const;
export type Panel = keyof typeof panels;
export const primary = "guarded";
export const references = [
  "deadlineReserve",
  "recalibrated",
  "dynamic",
] as const;
export const quartet = [...references, primary] as const;
export const arms = [
  "firstDispatch",
  ...references,
  "wednesday",
  "tuesday",
  "standby",
  "minimum",
  primary,
] as const;
export type Arm = (typeof arms)[number];
type Team = ReturnType<typeof streamTeam>;
type Decision = ReturnType<typeof decisionFor>;
type Fallback = StandbyEvent & { pool: number };

function operations(
  team: Team,
  d: StreamDesign,
  decision: Decision,
  events: Fallback[],
  protect: boolean,
) {
  const served = decision.rows.map(
    (r, i) => recoveries(r.trial, team[i].base).served,
  );
  const c = {
    minutesSent: 0,
    minutesReviewed: 0,
    limitedDemand: 0,
    limitedAffordable: 0,
    limitedFunded: 0,
    limitedApproved: 0,
    laterAffordable: 0,
    laterFunded: 0,
    jointDemand: 0,
    jointConflict: 0,
    jointShared: 0,
    alternativeNeeded: events.length,
    alternativeTested: 0,
    alternativeSubmitted: 0,
    alternativeSent: 0,
    alternativeApproved: 0,
    alternativeRecovered: 0,
    tuesdayReclaimed: 0,
    tuesdaySent: 0,
    tuesdayApproved: 0,
    tuesdayRecovered: 0,
    tuesdayMinutes: 0,
    finalReclaimed: 0,
    finalSent: 0,
    finalApproved: 0,
    finalRecovered: 0,
    finalMinutes: 0,
  };
  const credited = (t: DeskTicket) =>
    t.status === "approved" &&
    served[t.pool].some((r) => r.id === t.id && r.opened === t.opened);
  const log: TeamWeek[] = decision.weeks;
  for (const event of events) {
    const { week, pool, primary, alternate, accepted } = event;
    if (alternate !== undefined) {
      assert.notEqual(primary, alternate);
      c.alternativeTested++;
    }
    const t = log[week].tickets.find((t) => t.pool === pool);
    if (!accepted) {
      assert(!t);
      continue;
    }
    assert(t && alternate !== undefined && t.id === alternate);
    c.alternativeSubmitted++;
    c.alternativeSent += +(t.sent !== undefined);
    c.alternativeApproved += +(t.status === "approved");
    c.alternativeRecovered += +credited(t);
  }
  for (const w of log) {
    if (w.week >= d.activeWeeks) {
      assert(!w.releases && !w.tickets.length);
      continue;
    }
    const limited = (t: DeskTicket) =>
      [t.id, t.partner].some(
        (id) => team[t.pool].world.pool.w.context[id].constrained,
      );
    const timely = (t: DeskTicket) =>
      [t.id, t.partner].some((id) => {
        const start = team[t.pool].world.pool.w.tape.arrival[id];
        return start > 0 && w.week - start < 4;
      });
    const affordable = w.tickets.filter(
      (t) => t.reserve <= w.available && t.setup <= w.shiftCaps[0],
    );
    const funded = affordable.filter(
      (t) => t.sent !== undefined && t.sent < shifts[0].end,
    );
    const windows = affordable.filter(limited),
      later = affordable.filter(timely);
    c.limitedDemand += +w.tickets.some(limited);
    c.limitedAffordable += +(windows.length > 0);
    c.limitedFunded += +funded.some(limited);
    c.limitedApproved += +funded.some(
      (t) => limited(t) && t.status === "approved",
    );
    c.laterAffordable += +(later.length > 0);
    c.laterFunded += +funded.some(timely);
    let conflict = false;
    if (windows.length && later.length) {
      c.jointDemand++;
      conflict = !windows.some((a) =>
        later.some(
          (b) =>
            a === b ||
            (a.reserve + b.reserve <= w.available &&
              a.setup + b.setup <= w.shiftCaps[0]),
        ),
      );
      c.jointConflict += +conflict;
      c.jointShared += +funded.some((t) => limited(t) && timely(t));
    }
    if (protect) {
      assert(!windows.length || funded.some(limited));
      assert(!later.length || conflict || funded.some(timely));
    }
    if (!w.releases) c.finalReclaimed += w.reservation?.reclaimed ?? 0;
    for (const s of w.releases ?? [])
      c[s.shift === 1 ? "tuesdayReclaimed" : "finalReclaimed"] +=
        s.reclaimed.length * costs.verify;
    for (const t of w.tickets) {
      if (t.sent === undefined) continue;
      const checked = sum(t.parts.map((p) => p.finish - p.start));
      c.minutesSent += t.setup;
      c.minutesReviewed += checked;
      if (t.sent < shifts[1].start) continue;
      assert(t.week > t.due);
      const tue = t.sent < shifts[2].start;
      c[tue ? "tuesdaySent" : "finalSent"]++;
      c[tue ? "tuesdayApproved" : "finalApproved"] += +(
        t.status === "approved"
      );
      c[tue ? "tuesdayMinutes" : "finalMinutes"] += t.setup + checked;
      c[tue ? "tuesdayRecovered" : "finalRecovered"] += +credited(t);
    }
  }
  assert.equal(c.minutesSent + c.minutesReviewed, decision.desk.minutes);
  return c;
}

// Encode each change relative to ordinary service for this same team.
// Count both sides of each swap, including members joining after intake.
function access(team: Team, d: StreamDesign, decision: Decision) {
  const changes = {
    limitedOffers: [] as number[],
    limitedMeetings: [] as number[],
    bothOffers: [] as number[],
    bothMeetings: [] as number[],
  };
  let bothOffered = 0;
  for (const [i, p] of team.entries()) {
    const before = p.base.run.history,
      after = decision.rows[i].trial.run.history;
    const { context, tape } = p.world.pool.w;
    for (const [id, arrival] of tape.arrival.entries()) {
      if (arrival >= d.activeWeeks || !context[id].constrained) continue;
      const by28 = (w: number) => Number(w >= arrival && w < arrival + 4);
      if (arrival) bothOffered += by28(after.first[id]);
      const key = id * teamSize + i + 1;
      for (const k of ["first", "completed"] as const) {
        const diff = by28(after[k][id]) - by28(before[k][id]);
        if (!diff) continue;
        changes[k === "first" ? "limitedOffers" : "limitedMeetings"].push(
          diff * key,
        );
        if (arrival)
          changes[k === "first" ? "bothOffers" : "bothMeetings"].push(
            diff * key,
          );
      }
    }
  }
  return { changes, bothOffered };
}
export function replayPolicy(
  team: Team,
  d: StreamDesign,
  arm: Arm,
  pace: boolean,
  config: ReturnType<typeof configuration>,
  joint?: Method,
  controls?: {
    observe: Observe;
    planner: NonNullable<StreamOptions["recovery"]>["planner"];
  },
) {
  if (controls && joint !== "joint") throw new Error("INVALID_PLANNER");
  if (joint && arm !== primary) throw new Error("INVALID_STANDBY_BASE");
  const events: Fallback[] = [];
  const minimum = arm === "minimum" || arm === primary;
  const standby = minimum || arm === "standby";
  let optionVetoes = 0;
  function allocate() {
    if (
      arm === "firstDispatch" ||
      arm === "deadlineReserve" ||
      arm === "recalibrated" ||
      arm === "dynamic"
    )
      return decisionFor(team, d, arm, pace, config);
    const { setup, heads, instrument, corrected } = config;
    const policy = proposalPolicy(
      team,
      d,
      instrument,
      pace,
      corrected,
      controls?.observe,
      arm === primary
        ? (s, selected) => {
            if (!lastOptions(s).length) return true;
            assert(!selected); // Vetoed previews cannot become submitted requests.
            optionVetoes++;
            return false;
          }
        : undefined,
    );
    return shared(team, d, setup, heads, "openAdaptive", {
      ...policy,
      reservation: "dynamic",
      recovery: {
        joint,
        planner: controls?.planner,
        firstSweep: arm === "wednesday" ? 2 : 1,
        minimum,
        standby: standby ? (pool, e) => events.push({ pool, ...e }) : undefined,
      },
    });
  }
  const decision = allocate(),
    summary = outcome(team, d, decision, pace);
  const windows = access(team, d, decision);
  return {
    decision,
    result: {
      arm,
      counts: {
        ...summary.counts,
        bothOffered: windows.bothOffered,
        optionVetoes,
        ...operations(team, d, decision, events, minimum && !joint),
      },
      changes: { ...summary.changes, ...windows.changes },
    },
  };
}
export function run(
  team: Team,
  d: StreamDesign,
  arm: Arm,
  pace: boolean,
  config: ReturnType<typeof configuration>,
) {
  return replayPolicy(team, d, arm, pace, config).result;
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
    size <= 0 ||
    size % teamSize ||
    first < d.first ||
    first + size > d.first + d.pools
  )
    throw new Error("INVALID_STANDBY_SAMPLE");
  const config = configuration(),
    rows: Row[] = [];
  for (let i = first; i < first + size; i += teamSize) {
    const team = streamTeam(i, d, config.setup);
    const paced = arms.map((a) => run(team, d, a, true, config));
    const raw = [
      paced[0],
      ...quartet.map((a) => run(team, d, a, false, config)),
    ];
    rows.push({ first: i, raw, paced });
  }
  return rows;
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      simulate(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
