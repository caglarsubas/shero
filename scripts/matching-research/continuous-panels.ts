import assert from "node:assert/strict";
import { asyncAudit } from "./async-audit";
import { asyncService } from "./async-renewal";
import { timingFixture } from "./async-timing";
import { totals } from "./benchmark-adaptive";
import type { Trial } from "./benchmark-renewal";
import { streamImpact } from "./continuous-impact";
import { loadPaths, pathGate, type Paths } from "./continuous-risk";
import {
  runStream,
  setupStream,
  streamTeam,
  type StreamDesign,
  type StreamPolicy,
} from "./continuous-trial";
import { outreachAudit } from "./renewal-audit";
import { teamSize } from "./shared-types";
import { sum } from "./simulate";

const standard = {
  first: 160000,
  pools: 2048,
  activeWeeks: 26,
  busy: false,
  pressure: false,
};
export const panels = {
  standard,
  replication: { ...standard, first: 163000 },
  busy: { ...standard, first: 166000, busy: true },
  pressure: {
    ...standard,
    first: 169000,
    busy: true,
    pressure: true,
    pools: 1024,
  },
  stressReplication: {
    ...standard,
    first: 174000,
    pools: 4096,
    pressure: true,
    busy: true,
  },
  stressHoldout: {
    ...standard,
    first: 180000,
    pools: 4096,
    busy: true,
    pressure: true,
  },
  annual: { ...standard, first: 171000, activeWeeks: 52, pools: 1024 },
} as const;
export type Panel = keyof typeof panels;
export const policies = [
  "firstDispatch",
  "reserved",
  "balancedCap",
  "local",
  "singleShift",
  "together",
  "priority",
  "priorRisk",
  "unrestricted",
  "adaptive",
  "openAdaptive",
  "noRepeat",
  "trajectory",
  "protectedPath",
] as const;
type Original = (typeof policies)[number];
export type Policy = Original | "pressurePath";
export function panelPolicies(panel: Panel): readonly Policy[] {
  return panel === "stressHoldout" ? [...policies, "pressurePath"] : policies;
}
type Study = ReturnType<typeof setupStream>;
type Team = ReturnType<typeof streamTeam>;
type Row = ReturnType<typeof runStream>["rows"][number];

function extraDesk() {
  return {
    minutes: 0,
    reviewed: 0,
    unreviewed: 0,
    stale: 0,
    partial: 0,
    handoff: 0,
    blockedByTime: 0,
    blockedByRisk: 0,
    blockedByShield: 0,
    wait: 0,
    rollForward: 0,
  };
}
export function separate(
  team: Team,
  d: StreamDesign,
  setup: Study,
  name: "firstDispatch" | "reserved" | "balancedCap",
) {
  const desk = extraDesk();
  const rows = team.map((p): Row => {
    const members = p.world.pool.w.tape.arrival.length;
    const { activeWeeks } = d;
    let trial = p.base;
    if (name !== "firstDispatch") {
      const score = (week: number) => setup.initial(Math.min(6, week));
      const load = d.busy ? "busy" : "normal";
      const inbox = asyncService(
        name,
        p.roster,
        timingFixture(p.index, d.pressure ? "slow" : "standard", {
          weeks: p.roster.length,
          members,
        }),
        score,
        load,
        2880,
        activeWeeks,
      );
      trial = p.execute("protectCredit", inbox);
      const audit = asyncAudit(
        inbox,
        name,
        p.roster,
        load,
        2880,
        trial.contacts,
        score,
        { activeWeeks, members },
      );
      desk.minutes += audit.minutes;
      desk.reviewed += audit.reviewed;
      desk.unreviewed += audit.unreviewed + audit.closed;
      desk.stale += audit.stale;
      desk.blockedByTime += audit.workloadBlocked;
      desk.blockedByRisk += audit.riskBlocked;
      desk.wait += audit.totalWaitToReview;
    }
    const contact = outreachAudit(p.world, trial.contacts, trial.run.history);
    return {
      trial,
      contact,
      approvals: [],
      impact: streamImpact(
        p,
        activeWeeks,
        p.base.run.history,
        trial.run.history,
      ),
    };
  });
  return { rows, desk };
}

export function shared(
  team: Team,
  d: StreamDesign,
  setup: Study,
  heads: ReturnType<typeof loadPaths>,
  name: Exclude<Policy, "reserved" | "balancedCap" | "firstDispatch">,
  controls?: Pick<
    StreamPolicy,
    | "allow"
    | "rank"
    | "record"
    | "paceBudget"
    | "opening"
    | "reservation"
    | "recovery"
  >,
) {
  const adaptive = [
    "adaptive",
    "openAdaptive",
    "noRepeat",
    "trajectory",
    "protectedPath",
    "pressurePath",
  ].includes(name);
  const usePath = [
    "trajectory",
    "noRepeat",
    "protectedPath",
    "pressurePath",
  ].includes(name);
  const { rows, audit, weeks, refused } = runStream(team, d, setup, {
    desk:
      name === "local" ||
      name === "singleShift" ||
      name === "priority" ||
      name === "priorRisk" ||
      name === "unrestricted"
        ? name
        : "together",
    adaptive,
    model:
      name === "priorRisk"
        ? "initial"
        : name === "unrestricted" || name === "openAdaptive" || usePath
          ? "none"
          : "repeated",
    gate: usePath
      ? pathGate(
          heads,
          d.activeWeeks,
          name === "noRepeat"
            ? "noRepeat"
            : name === "pressurePath"
              ? "pressure"
              : "full",
        )
      : undefined,
    shield: name === "protectedPath",
    ...controls,
  });
  let wait = 0,
    rollForward = 0;
  for (const week of weeks) {
    for (const t of week.tickets) {
      const last = t.parts.at(-1);
      if (last && t.parts.flatMap((p) => p.ids).length === t.events.length) {
        const duration =
          last.finish - Math.max(...t.events.map((x) => Number(x.at)));
        assert(duration >= 0);
        wait += duration;
      }
    }
    for (const [i, m] of week.minutes.entries())
      rollForward += Math.max(0, m - week.shiftCaps[i]);
  }
  return {
    rows,
    weeks,
    desk: {
      minutes: audit.minutes,
      reviewed: audit.reviewed,
      unreviewed: audit.unreviewed,
      stale: audit.stale,
      partial: audit.partial,
      handoff: audit.crossShift,
      blockedByTime: audit.workloadBlocked,
      blockedByRisk: audit.riskBlocked + refused.model,
      blockedByShield: refused.shield,
      wait,
      rollForward,
    },
  };
}
export function recoveries(trial: Trial, base: Trial) {
  const outstanding = base.rows.filter(
    (x) => x.status === "open" && x.escalated && (x.absent || x.noEdge),
  );
  const served = outstanding.filter((x) =>
    trial.rows.some(
      (r) =>
        r.id === x.id &&
        r.opened === x.opened &&
        r.reason === x.reason &&
        r.status === "offered",
    ),
  );
  return { outstanding, served };
}
export function overdue(trial: Trial, base: Trial) {
  const { outstanding, served } = recoveries(trial, base);
  return { outstanding: outstanding.length, recovered: served.length };
}
export function counts(
  team: Team,
  d: StreamDesign,
  run: ReturnType<typeof separate>,
) {
  const rows = run.rows.map(({ trial, contact, approvals, impact }, i) => {
    const p = team[i],
      { counts: c, access } = trial.run.row;
    const {
      all,
      later,
      oneWindow: one,
      both,
      afterEleven: late,
    } = impact.groups;
    const base = p.base;
    const blocked = new Set(
      base.rows
        .filter((x) => x.arrival < d.activeWeeks && (x.absent || x.noEdge))
        .map((x) => x.id),
    );
    const { arrival } = p.world.pool.w.tape;
    const by28 = [...blocked].filter((id) => {
      const w = trial.run.history.completed[id];
      return w >= arrival[id] && w < arrival[id] + 4;
    });
    const granted = trial.contacts.filter((x) => x.confirmed && !x.withheld);
    assert.equal(contact.offered, granted.length);
    assert.equal(
      access.omittedLater + access.omittedOneWindow + contact.omitted,
      0,
    );
    return {
      people: all.people,
      later: later.people,
      limited: one.people,
      both: both.people,
      afterEleven: late.people,
      followUpPeople: impact.tail.people,
      followUpMature: impact.tail.mature,
      followUpMissed: impact.tail.missed,
      followUpRepeated: impact.tail.repeated,
      followUpPartialRepeated: impact.tail.partialRepeated,
      followUpOfferLost: impact.tail.offerLost,
      followUpMeetingLost: impact.tail.meetingLost,
      followUpOfferGained: impact.tail.offerGained,
      followUpMeetingGained: impact.tail.meetingGained,
      blocked: blocked.size,
      blockedMet: by28.length,
      offered28: all.offered28,
      met28: all.met28,
      laterMet: later.met28,
      limitedMet: one.met28,
      bothMet: both.met28,
      afterElevenMet: late.met28,
      gains: all.gainMeeting,
      losses: all.lostMeeting,
      laterGained: later.gainMeeting,
      laterLost: later.lostMeeting,
      laterOfferLost: later.lostOffer,
      limitedLost: one.lostMeeting,
      limitedOfferLost: one.lostOffer,
      accessLoss: impact.loss.access,
      missingWeeks: all.missingWeeks,
      missingPeople: all.missingPeople,
      repeated: all.repeated,
      repeatPools: impact.loss.repeat,
      laterRepeated: later.repeated,
      limitedRepeated: one.repeated,
      bothRepeated: both.repeated,
      lateRepeated: late.repeated,
      unrecovered: all.unrecovered,
      ...overdue(trial, base),
      crossing: trial.rows.filter(
        (r) => r.opened < 11 && (r.closed ?? Infinity) >= 11,
      ).length,
      deliveredAfterEleven: trial.rows.filter(
        (r) =>
          r.opened < 11 && r.status === "offered" && Number(r.closed) >= 11,
      ).length,
      pairs: c.met,
      pairReviews: c.offered,
      points: c.points,
      cancelled: c.cancelled,
      prompts: contact.prompts,
      approved: contact.offered,
      approvalMet: contact.met,
      coordinated: contact.coordinateOffered,
      coordMet: contact.coordinateMet,
      repeatApprovals: Math.max(0, contact.offered - 1),
      lateApprovals: granted.filter((x) => x.week >= 11).length,
      repeatExposures: sum(approvals.map((a) => a.doubles.length)),
      fragileExposures: sum(approvals.map((a) => a.fragile.length)),
    };
  });
  return { ...totals(rows), ...run.desk };
}
export type Counts = ReturnType<typeof counts>;
// Keep only the checkpoints used by the model. Assess the policy's
// selected histories separately from the unrestricted validation cohort.
export const scoredPolicies = [
  "openAdaptive",
  "trajectory",
  "protectedPath",
] as const;
type Selected = Record<(typeof scoredPolicies)[number], Paths> & {
  pressurePath?: Paths;
};
export type TeamRow = {
  first: number;
  values: Record<Original, Counts> & { pressurePath?: Counts };
  selected: Selected;
};
export function panelShard(panel: Panel, first: number, pools: number) {
  const d = panels[panel];
  if (
    !Object.hasOwn(panels, panel) ||
    !Number.isSafeInteger(first) ||
    first % teamSize ||
    !Number.isSafeInteger(pools) ||
    pools <= 0 ||
    pools % teamSize ||
    first < d.first ||
    first + pools > d.first + d.pools
  )
    throw new Error("INVALID_PANEL_SHARD");
  const setup = setupStream(),
    heads = loadPaths(),
    results: TeamRow[] = [];
  for (let start = first; start < first + pools; start += teamSize) {
    const team = streamTeam(start, d, setup);
    const selected: Selected = {
      openAdaptive: [],
      trajectory: [],
      protectedPath: [],
    };
    const values = Object.fromEntries(
      panelPolicies(panel).map((name) => {
        const run =
          name === "firstDispatch" ||
          name === "reserved" ||
          name === "balancedCap"
            ? separate(team, d, setup, name)
            : shared(team, d, setup, heads, name);
        if (
          name === "openAdaptive" ||
          name === "trajectory" ||
          name === "protectedPath" ||
          name === "pressurePath"
        ) {
          selected[name] = run.rows.map((r, i) => ({
            index: start + i,
            activeWeeks: d.activeWeeks,
            busy: d.busy,
            pressure: d.pressure,
            loss: r.impact.loss,
            steps: r.approvals.map(({ week, prior, features }) => ({
              week,
              prior,
              features,
            })),
          }));
        }
        return [name, counts(team, d, run)];
      }),
    ) as TeamRow["values"];
    results.push({ first: start, values, selected });
  }
  return results;
}
if (import.meta.main)
  console.log(
    JSON.stringify(
      panelShard(
        process.argv[2] as Panel,
        Number(process.argv[3]),
        Number(process.argv[4]),
      ),
    ),
  );
