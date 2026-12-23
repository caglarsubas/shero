import { caps, costs, workload, type Load } from "./async-renewal";
import type { LossScore } from "./async-risk";
import type { timingFixture } from "./async-timing";
import type { recoveryOutreach, Reply } from "./renewal";
import type { RosterWeek } from "./review-roster";
import {
  sharedRules,
  shifts,
  teamSize,
  type DeskTicket,
  type TeamWeek,
  type SharedRule,
} from "./shared-types";
import {
  allocate,
  closeReservation,
  modes,
  sweep,
  type Mode,
} from "./arrival-reservations";
import { release, type Coverage, type Release } from "./standby-schedule";
import { openingPlan, type Plan } from "./joint-allocation";
import { reserveReviews } from "./continuous-reservations";
import { sum } from "./simulate";

type Request = NonNullable<
  ReturnType<ReturnType<typeof recoveryOutreach>["prepareRequest"]>
>;
export type Pending = Request & {
  due: number;
  arrival: number;
  partnerArrival?: number;
  partnerLimited?: boolean;
  oneWindow: boolean;
};
export type Forecaster = (week: number, previousApprovals: number) => LossScore;
const heads = ["offer", "meeting", "access"] as const;
const weekMinutes = 7 * 24 * 60,
  cutoff = 48 * 60;

// Shift lengths constrain when work can be performed. A separate allocation
// of reviewer minutes constrains how much of that shift this team can use.
function checkAt(
  t: DeskTicket,
  shift: number,
  at: number,
  room: number,
  split: boolean,
) {
  if (t.sent === undefined || t.lapse === undefined || t.lapse <= at) return;
  const visible = t.events.filter((e) => e.at !== null && e.at <= at);
  if (visible.some((e) => e.answer === "decline")) return;
  const done = t.parts.flatMap((p) => p.ids);
  const ready = visible
    .filter((e) => e.answer === "confirm" && !done.includes(e.id))
    .map((e) => e.id);
  if (!ready.length) return;
  const remaining = t.events.length - done.length;
  const duration = done.length ? 3 : costs.verify;
  if (ready.length === remaining && room >= duration)
    return { ids: ready, duration };
  // A split case costs two minutes for the first confirmation and
  // three in a subsequent staffed shift, including a one-minute handoff.
  if (
    split &&
    t.kind === "coordinate" &&
    !done.length &&
    room >= 2 &&
    shift < shifts.length - 1
  )
    return { ids: ready.slice(0, 1), duration: 2 };
}

export function sharedDesk(
  policy: SharedRule,
  load: Load,
  clocks: ReturnType<typeof timingFixture>[],
  score: Forecaster,
  stream?: {
    weeks: number;
    adaptive: boolean;
    pacing?: number;
    reservation?: { mode: Mode; weeks: number; recovery?: Coverage };
  },
) {
  if (
    !Object.hasOwn(sharedRules, policy) ||
    !Object.hasOwn(workload, load) ||
    clocks.length !== teamSize
  )
    throw new Error("INVALID_TEAM");
  if (
    stream &&
    (!Number.isSafeInteger(stream.weeks) ||
      stream.weeks < 1 ||
      (stream.reservation !== undefined &&
        (!stream.adaptive ||
          policy !== "together" ||
          !modes.includes(stream.reservation.mode) ||
          (stream.reservation.recovery !== undefined &&
            (stream.reservation.mode !== "dynamic" ||
              ![1, 2].includes(stream.reservation.recovery.firstSweep) ||
              typeof stream.reservation.recovery.minimum !== "boolean")) ||
          !Number.isSafeInteger(stream.reservation.weeks) ||
          stream.reservation.weeks < 1 ||
          stream.reservation.weeks > stream.weeks)) ||
      (stream.pacing !== undefined &&
        (!Number.isSafeInteger(stream.pacing) ||
          stream.pacing < 1 ||
          stream.pacing > stream.weeks)) ||
      (stream.adaptive &&
        (sharedRules[policy].split || !sharedRules[policy].carry)))
  )
    throw new Error("INVALID_STREAM_DESK");
  const rule = sharedRules[policy],
    limit = rule.limit && caps[rule.limit],
    allocation = workload[load];
  const state = clocks.map(() => ({
    spent: { offer: 0, meeting: 0, access: 0 },
    prior: 0,
    usage: Array<number>(stream?.weeks ?? 11).fill(0),
    denials: 0,
    stops: new Map<number, number>(),
  }));
  const weeks: TeamWeek[] = [];
  function stopped(pool: number, week: number, id: number) {
    return (state[pool].stops.get(id) ?? Infinity) <= week * weekMinutes;
  }
  // This week's roster, prior workload and denial counters are known
  // before candidate selection. No current request or reply is visible.
  function opening(week: number, staff: readonly RosterWeek[]) {
    if (week !== weeks.length || staff.length !== teamSize)
      throw new Error("INVALID_OPENING");
    const weekly = sum(
      staff.map((s) => {
        if (s.base !== 2 && s.base !== 3) throw new Error("INVALID_ROSTER");
        return s.base === 3 ? allocation.full : allocation.short;
      }),
    );
    const previous = sum(
      weeks.slice(1 - costs.rollingWeeks).map((w) => sum(w.minutes)),
    );
    // Optional whole-run allowance fixed before observing demand.
    // Unspent minutes accrue but cannot override a weekly/rolling cap.
    const remaining =
      stream?.pacing === undefined
        ? Infinity
        : 12 +
          2 * Math.min(week + 1, stream.pacing) -
          sum(weeks.map((w) => sum(w.minutes)));
    const available = Math.min(
      remaining,
      weekly,
      teamSize * allocation.rolling - previous,
    );
    return { week, weekly, available, denials: state.map((x) => x.denials) };
  }
  function schedule(
    week: number,
    staff: readonly RosterWeek[],
    cases: readonly (Pending | undefined)[],
    joint?: Plan,
  ) {
    if (
      week !== weeks.length ||
      week >= (stream?.weeks ?? 11) ||
      staff.length !== teamSize ||
      cases.length !== teamSize
    )
      throw new Error("INVALID_TEAM_WEEK");
    if (stream && week >= 11) {
      for (const t of weeks[week - 11].tickets)
        if (t.status === "approved")
          for (const h of heads)
            state[t.pool].spent[h] = Math.max(
              0,
              state[t.pool].spent[h] - t.risk[h],
            );
    }
    const { weekly, available } = opening(week, staff);
    const first = Math.ceil(weekly * 0.55),
      second = Math.floor(weekly * 0.3);
    const shiftCaps = [first, second, weekly - first - second],
      minutes = [0, 0, 0];
    const tickets: DeskTicket[] = [];
    for (const [pool, x] of cases.entries()) {
      if (!x) continue;
      const { proposal: p, due, arrival, oneWindow } = x;
      if (
        p.week !== week ||
        p.opened >= week ||
        arrival > p.opened ||
        p.partner === p.id
      )
        throw new Error("INVALID_TEAM_REQUEST");
      const { prior, denials } = state[pool],
        risk = { ...score(week, prior) };
      if (
        heads.some(
          (h) => !Number.isFinite(risk[h]) || risk[h] < 0 || risk[h] > 1,
        )
      )
        throw new Error("INVALID_LOSS_SCORE");
      const setup = costs.case + costs.perPrompt * (p.kind === "renew" ? 1 : 2);
      tickets.push({
        ...p,
        pool,
        due,
        arrival,
        ...(stream?.reservation && { partnerArrival: x.partnerArrival }),
        ...(stream?.reservation?.recovery && {
          partnerLimited: x.partnerLimited,
        }),
        oneWindow,
        prior,
        denials,
        risk,
        setup,
        reserve:
          setup + costs.verify + Number(rule.split && p.kind === "coordinate"),
        events: [],
        parts: [],
        status: "risk",
      });
    }
    // Rotate ties between pools. Give precedence to pools previously
    // refused for lack of staffing, without resetting a member's wait.
    const turn = (t: DeskTicket) =>
      (t.pool - (week % teamSize) + teamSize) % teamSize;
    const allowed = (t: DeskTicket) =>
      !limit ||
      heads.every(
        (h) => state[t.pool].spent[h] + t.risk[h] <= limit[h] + 1e-12,
      );
    tickets.sort(
      (a, b) =>
        b.denials - a.denials ||
        Number(b.arrival + 3 === week) - Number(a.arrival + 3 === week) ||
        a.due - b.due ||
        Number(b.oneWindow) - Number(a.oneWindow) ||
        turn(a) - turn(b),
    );
    if (rule.priority) {
      const i = tickets.findIndex((t) => t.kind === "coordinate" && allowed(t));
      if (i > 0) tickets.unshift(...tickets.splice(i, 1));
    }
    const protection = stream?.reservation;
    const method =
      protection && week < protection.weeks
        ? protection.recovery?.joint
        : undefined;
    if (method !== joint?.method || (joint && !protection?.recovery?.minimum))
      throw new Error("INVALID_JOINT_PLAN");
    const plan = joint
      ? openingPlan(joint, week)
      : protection && week < protection.weeks
        ? allocate(
            tickets,
            available,
            first,
            protection.mode,
            protection.recovery?.minimum,
          )
        : undefined;
    if (plan) {
      if (!tickets.every(allowed)) throw new Error("UNSCREENED_RESERVATION");
      const order = [...plan.admitted];
      const priority = (t: DeskTicket) =>
        plan.admitted.has(t.pool) ? order.indexOf(t.pool) : teamSize;
      tickets.sort((a, b) => priority(a) - priority(b));
    }
    // Opening admissions finish before any reply time is sampled.
    let reserved = 0;
    for (const t of tickets) {
      if (!allowed(t)) continue;
      const own = staff[t.pool].base === 3 ? allocation.full : allocation.short;
      const previousLocal = sum(
        state[t.pool].usage.slice(
          Math.max(0, week + 1 - costs.rollingWeeks),
          week,
        ),
      );
      if (
        (plan && !plan.admitted.has(t.pool)) ||
        (policy === "local" &&
          (t.reserve > own ||
            previousLocal + t.reserve > allocation.rolling)) ||
        reserved + t.reserve > available ||
        minutes[0] + t.setup > first ||
        (!rule.carry && reserved + t.reserve > first)
      ) {
        state[t.pool].denials++;
        t.status = "workload";
        continue;
      }
      state[t.pool].denials = 0;
      reserved += t.reserve;
      minutes[0] += t.setup;
      t.sent = minutes[0];
      t.status = "incomplete";
    }
    const raw = new Map<number, Reply[]>();
    function send(t: DeskTicket) {
      const { pool, sent } = t;
      if (sent === undefined) return;
      const x = cases[pool];
      if (!x) throw new Error("MISSING_REQUEST");
      const clock = clocks[pool],
        replies = x.dispatch();
      raw.set(pool, replies);
      t.events = replies.map(({ id, answer }) => {
        const at =
          answer === "silent" ? null : sent + clock.delay(week, id, sent);
        if (
          at !== null &&
          (!Number.isSafeInteger(at) || at <= sent || at > weekMinutes * 2)
        )
          throw new Error("INVALID_DELAY");
        if (answer === "decline" && at !== null)
          state[pool].stops.set(id, weekMinutes * week + at);
        return { id, answer, at };
      });
      t.lapse = Math.min(clock.lapse(week, t.id), clock.lapse(week, t.partner));
    }
    for (const t of tickets) send(t);
    const recovery = plan && protection?.recovery;
    const releases: Release[] = [];
    if (recovery) {
      reserveReviews(tickets, minutes, shiftCaps, 0, recovery.firstSweep);
      for (let shift: 1 | 2 = recovery.firstSweep; ; shift = 2) {
        const room = sum(shiftCaps.slice(0, shift + 1)) - sum(minutes);
        const { next, log } = release(
          tickets,
          available,
          shift,
          room,
          releases,
          (t, at) =>
            [t.id, t.partner].some(
              (id) => clocks[t.pool].lapse(week, id) <= at,
            ),
        );
        releases.push(log);
        reserved -= log.reclaimed.length * costs.verify;
        if (reserved + log.free !== available)
          throw new Error("INVALID_RECLAIM");
        if (next) {
          state[next.pool].denials = 0;
          reserved += next.reserve;
          minutes[shift] += next.setup;
          next.sent = shifts[shift].start + next.setup;
          next.status = "incomplete";
          send(next);
        }
        reserveReviews(tickets, minutes, shiftCaps, shift, shift + 1);
        if (shift === 2) break;
      }
    } else if (plan) {
      reserveReviews(tickets, minutes, shiftCaps, 0, 2);
      const next = closeReservation(tickets, plan, (t) => {
        const clock = clocks[t.pool];
        return (
          clock.lapse(week, t.id) <= sweep ||
          clock.lapse(week, t.partner) <= sweep
        );
      });
      reserved -= plan.log.reclaimed;
      if (next) {
        if (next.status !== "workload" || reserved + next.reserve > available)
          throw new Error("INVALID_OVERFLOW");
        state[next.pool].denials = 0;
        reserved += next.reserve;
        minutes[2] += next.setup;
        next.sent = sweep + next.setup;
        next.status = "incomplete";
        send(next);
      }
      reserveReviews(tickets, minutes, shiftCaps, 2);
    } else if (stream?.adaptive) reserveReviews(tickets, minutes, shiftCaps);
    else
      for (const [i, s] of shifts.entries()) {
        if (i && !rule.carry) break;
        let cursor: number = s.review;
        // Finish cases already handed off first. All remaining ties use the
        // admission order. No task can occupy the reviewer concurrently.
        const ordered = [...tickets].sort(
          (a, b) => b.parts.length - a.parts.length,
        );
        for (const t of ordered) {
          const room = Math.min(
            shiftCaps[i] - minutes[i],
            s.end - cursor,
            cutoff - 1 - cursor,
          );
          const part = checkAt(t, i, cursor, room, rule.split);
          if (!part) continue;
          const finish = cursor + part.duration;
          t.parts.push({ shift: i, start: cursor, finish, ids: part.ids });
          cursor = finish;
          minutes[i] += part.duration;
        }
      }
    if (sum(minutes) > reserved) throw new Error("OVERBOOKED_TEAM");
    for (const t of tickets)
      if (t.sent !== undefined)
        state[t.pool].usage[week] =
          t.setup + sum(t.parts.map((p) => p.finish - p.start));
    weeks.push({
      week,
      load,
      weekly,
      available,
      shiftCaps,
      minutes,
      tickets,
      ...(plan && { reservation: plan.log }),
      ...(recovery && { releases }),
      ...(joint && { joint }),
    });
    return cases.map((x, pool) => {
      if (!x) return undefined;
      const t = tickets.find((t) => t.pool === pool),
        answers = raw.get(pool);
      if (!t || !answers) return x.finish(undefined);
      const replies = answers.map((r, i): Reply => {
        const at = t.events[i].at;
        return at !== null && at < cutoff
          ? r
          : { id: r.id, role: r.role, answer: "silent" };
      });
      if (replies.some((r) => r.answer !== "confirm"))
        return x.finish({ replies });
      if (
        !(Number(t.lapse) > cutoff) ||
        t.parts.flatMap((p) => p.ids).length !== answers.length
      ) {
        t.status = Number(t.lapse) > cutoff ? "unreviewed" : "stale";
        return x.finish({ replies, withheld: t.status });
      }
      const pair = x.finish({ replies });
      if (!pair) throw new Error("UNCONFIRMED_TEAM_OFFER");
      t.status = "approved";
      const current = state[pool];
      current.prior++;
      for (const h of heads)
        current.spent[h] = Math.min(
          limit ? limit[h] : Infinity,
          current.spent[h] + t.risk[h],
        );
      return pair;
    });
  }
  return { stopped, schedule, weeks, opening };
}

export type DeskOpening = ReturnType<ReturnType<typeof sharedDesk>["opening"]>;
