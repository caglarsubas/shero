import assert from "node:assert/strict";
import { auditReservation, type ScheduleEvidence } from "./arrival-audit";
import { caps, costs, workload } from "./async-renewal";
import type { LossScore } from "./async-risk";
import { contactLimits, type Request } from "./renewal";
import type { RosterWeek } from "./review-roster";
import {
  sharedRules,
  shifts,
  teamSize,
  type DeskTicket,
  type ReviewPart,
  type SharedRule,
  type TeamWeek,
} from "./shared-types";
import { n, sum } from "./simulate";

const heads = ["offer", "meeting", "access"] as const;
const cutoff = 48 * 60;
const weekMinutes = 7 * 24 * 60;

const window = (m: number) => Number.isInteger(m) && m > 0 && m < 64;
const single = (m: number) => window(m) && !(m & (m - 1));
type History = Map<number, { last: number; count: number; stop: number }>;

function totals() {
  return {
    proposed: 0,
    riskBlocked: 0,
    workloadBlocked: 0,
    sent: 0,
    prompts: 0,
    minutes: 0,
    setupMinutes: 0,
    reviewMinutes: 0,
    handoffMinutes: 0,
    borrowed: 0,
    peakWeekly: 0,
    peakRolling: 0,
    reviewed: 0,
    crossShift: 0,
    partial: 0,
    approved: 0,
    stale: 0,
    unreviewed: 0,
    incomplete: 0,
    repeat: 0,
    coordSent: 0,
    coordApproved: 0,
    oneWindowSent: 0,
    oneWindowApproved: 0,
    laterSent: 0,
    laterApproved: 0,
    late: 0,
    lateYes: 0,
    lateDecline: 0,
    afterWeek: 0,
    timely: 0,
    timelyYes: 0,
    timelyDecline: 0,
    silent: 0,
    spentOffer: 0,
    spentMeeting: 0,
    spentAccess: 0,
    maxOffer: 0,
    maxMeeting: 0,
    maxAccess: 0,
  };
}
type Counts = ReturnType<typeof totals>;

// Join the private event log to the contact recorded by the planner. A late
// decline is invisible at cutoff but can rule out a later request.
function verifyContact(
  t: DeskTicket,
  c: Request,
  people: number[],
  history: History,
  counts: Counts,
) {
  assert(t.sent !== undefined && c && c.full === false);
  for (const key of [
    "week",
    "opened",
    "id",
    "partner",
    "kind",
    "windows",
    "mover",
  ] as const)
    assert.equal(c[key], t[key]);
  assert(!c.original.includes(c.id) && !c.original.includes(c.partner));
  assert.equal(t.events.length, people.length);
  assert.equal(c.replies.length, people.length);
  for (const [i, id] of people.entries()) {
    const event = t.events[i],
      reply = c.replies[i];
    const { at, answer } = event;
    assert.equal(event.id, id);
    assert.equal(reply.id, id);
    assert.equal(
      reply.role,
      t.kind === "renew" ? "renew" : id === t.mover ? "move" : "keep",
    );
    counts.prompts++;
    let stop = Infinity;
    if (at === null) {
      assert.equal(answer, "silent");
      counts.silent++;
    } else {
      assert(Number.isSafeInteger(at) && at > t.sent && at <= 2 * weekMinutes);
      assert(answer === "confirm" || answer === "decline");
      if (at >= cutoff) {
        counts.late++;
        counts.lateYes += Number(answer === "confirm");
        counts.lateDecline += Number(answer === "decline");
        counts.afterWeek += Number(at >= weekMinutes);
      } else {
        counts.timely++;
        counts.timelyYes += Number(answer === "confirm");
        counts.timelyDecline += Number(answer === "decline");
      }
      if (answer === "decline") stop = t.week * weekMinutes + at;
    }
    history.set(id, {
      last: t.week,
      count: (history.get(id)?.count ?? 0) + 1,
      stop,
    });
    assert.equal(reply.answer, at !== null && at < cutoff ? answer : "silent");
    if (reply.answer === "confirm")
      assert(
        reply.window !== undefined &&
          single(reply.window) &&
          reply.window & t.windows,
      );
    else assert.equal(reply.window, undefined);
  }
  const complete = c.replies.every((r) => r.answer === "confirm");
  assert.equal(c.confirmed, complete);
  return complete;
}

// Verify evidence as of each part's start, separately from whether the
// proposal survives the final cutoff. Return the actual minutes used.
function verifyParts(
  rule: (typeof sharedRules)[SharedRule],
  t: DeskTicket,
  people: number[],
  calendar: ReviewPart[][],
  counts: Counts,
  adaptive: boolean,
) {
  const { parts, lapse } = t;
  assert(
    lapse !== undefined &&
      (lapse === Infinity || (Number.isSafeInteger(lapse) && lapse > 0)),
  );
  const split = parts.length > 0 && parts[0].ids.length < people.length;
  if (split) assert(rule.split && t.kind === "coordinate" && parts.length <= 2);
  else assert(parts.length <= 1);
  if (split) assert(parts[0].shift < shifts.length - 1);
  const checked = new Set<number>();
  let minutes = 0;
  for (const [i, part] of parts.entries()) {
    const { shift, start, finish, ids } = part;
    assert(
      Number.isInteger(shift) && shifts[shift] && (rule.carry || shift === 0),
    );
    if (i) assert(shift > parts[i - 1].shift);
    assert(
      Number.isInteger(start) &&
        start >= (adaptive ? shifts[shift].start : shifts[shift].review),
    );
    assert(finish <= shifts[shift].end && finish < cutoff);
    assert.equal(finish - start, split ? 2 + i : costs.verify);
    assert.equal(ids.length, split ? 1 : people.length);
    assert(lapse > start);
    assert(
      !t.events.some(
        (e) => e.answer === "decline" && e.at !== null && e.at <= start,
      ),
    );
    for (const id of ids) {
      assert(!checked.has(id));
      const event = t.events.find((e) => e.id === id);
      assert(
        event &&
          event.answer === "confirm" &&
          event.at !== null &&
          event.at <= start,
      );
      checked.add(id);
    }
    calendar[shift].push(part);
    minutes += finish - start;
  }
  const verified = checked.size === people.length;
  counts.reviewed += Number(verified);
  counts.partial += Number(split && !verified);
  counts.crossShift += Number(split && verified);
  counts.handoffMinutes += Number(split && verified);
  counts.reviewMinutes += minutes;
  return { minutes, verified };
}

// Independent post-replay reconciliation of one team. Rolling minutes belong
// to the team, while risk, contact limits and prior approvals stay pool-local.
export function auditDesk(
  policy: SharedRule,
  weeks: TeamWeek[],
  rosters: RosterWeek[][],
  contacts: Request[][],
  score: (week: number, prior: number) => LossScore,
  stream?: {
    weeks: number;
    adaptive: boolean;
    sizes: number[];
    reservation?: ScheduleEvidence;
    pacing?: number;
  },
) {
  assert(
    Object.hasOwn(sharedRules, policy) &&
      weeks.length === (stream?.weeks ?? 11),
  );
  if (stream) {
    assert(
      stream.sizes.length === teamSize &&
        stream.sizes.every((x) => Number.isSafeInteger(x) && x > 0),
    );
    if (stream.pacing !== undefined)
      assert(
        Number.isSafeInteger(stream.pacing) &&
          stream.pacing > 0 &&
          stream.pacing <= stream.weeks,
      );
    if (stream.adaptive)
      assert(!sharedRules[policy].split && sharedRules[policy].carry);
  }
  assert.equal(rosters.length, teamSize);
  assert.equal(contacts.length, teamSize);
  for (const roster of rosters) assert.equal(roster.length, weeks.length);
  const rule = sharedRules[policy];
  const limit = rule.limit && caps[rule.limit];
  const counts = totals();
  const states = Array.from({ length: teamSize }, () => ({
    sent: 0,
    denials: 0,
    approved: 0,
    history: new Map() as History,
    spent: { offer: 0, meeting: 0, access: 0 },
  }));
  const used: number[] = [];
  const localUsed: number[][] = [];
  for (const [week, w] of weeks.entries()) {
    assert.equal(w.week, week);
    assert(Object.hasOwn(workload, w.load));
    const budget = workload[w.load];
    const own = rosters.map((r) => {
      const { base } = r[week];
      assert(base === 2 || base === 3);
      return base === 3 ? budget.full : budget.short;
    });
    const weekly = sum(own);
    const prior = sum(used.slice(1 - costs.rollingWeeks));
    const left =
      stream?.pacing === undefined
        ? Infinity
        : 12 + 2 * Math.min(week + 1, stream.pacing) - sum(used);
    const available = Math.min(weekly, teamSize * budget.rolling - prior, left);
    const first = Math.ceil(0.55 * weekly),
      second = Math.floor(0.3 * weekly);
    assert.equal(w.weekly, weekly);
    assert.equal(w.available, available);
    assert.deepEqual(w.shiftCaps, [first, second, weekly - first - second]);
    const proof = stream?.reservation;
    const plan =
      proof && week < proof.weeks ? auditReservation(w, proof) : undefined;
    if (!plan) assert.equal(w.joint, undefined);
    if (!plan || !proof?.recovery) assert.equal(w.releases, undefined);
    if (plan) assert(policy === "together" && stream?.adaptive);
    else assert.equal(w.reservation, undefined);
    const calendar: ReviewPart[][] = shifts.map(() => []);
    const poolMinutes = states.map(() => 0);
    const seen = new Set<number>();
    if (stream)
      for (const [pool, state] of states.entries()) {
        const recent = weeks
          .slice(Math.max(0, week - 10), week)
          .flatMap((x) =>
            x.tickets.filter((t) => t.pool === pool && t.status === "approved"),
          );
        for (const h of heads)
          state.spent[h] = sum(recent.map((t) => t.risk[h]));
      }
    let setup = 0,
      reserved = 0;
    for (const t of w.tickets) {
      const { pool, kind, id, partner } = t;
      assert(Number.isInteger(pool) && states[pool] && !seen.has(pool));
      seen.add(pool);
      assert.equal(t.week, week);
      const member = (v: number) =>
        Number.isInteger(v) && v >= 0 && v < (stream?.sizes[pool] ?? n);
      assert(member(id) && member(partner) && id !== partner);
      assert(Number.isInteger(t.opened) && t.opened >= 0 && t.opened < week);
      assert(
        Number.isInteger(t.arrival) && t.arrival >= 0 && t.arrival <= t.opened,
      );
      assert(typeof t.oneWindow === "boolean");
      assert(kind === "renew" || kind === "coordinate");
      assert(window(t.windows));
      const coord = kind === "coordinate";
      if (coord)
        assert(single(t.windows) && (t.mover === id || t.mover === partner));
      else assert.equal(t.mover, undefined);
      const people = coord ? [id, partner] : [id];
      const state = states[pool];
      assert.equal(t.denials, state.denials);
      for (const person of people) {
        const h = state.history.get(person);
        if (h)
          assert(
            h.count < contactLimits.perMember &&
              week - h.last >= contactLimits.minGap &&
              week * weekMinutes < h.stop,
          );
      }
      counts.proposed++;
      assert.equal(t.prior, state.approved);
      const risk = score(week, state.approved);
      for (const h of heads)
        assert(Number.isFinite(risk[h]) && risk[h] >= 0 && risk[h] <= 1);
      assert.deepEqual(t.risk, risk);
      const denied =
        limit && heads.some((h) => state.spent[h] + risk[h] > limit[h] + 1e-12);
      const send = costs.case + costs.perPrompt * people.length;
      const reserve = send + costs.verify + Number(rule.split && coord);
      assert.equal(t.setup, send);
      assert.equal(t.reserve, reserve);
      const monday = rule.carry ? setup + send : reserved + reserve;
      const priorLocal = sum(
        localUsed.slice(1 - costs.rollingWeeks).map((m) => m[pool]),
      );
      const localBlocked =
        policy === "local" &&
        (reserve > own[pool] || priorLocal + reserve > budget.rolling);
      if (
        denied ||
        localBlocked ||
        (plan
          ? !plan.dispatch.has(pool)
          : monday > first || reserved + reserve > available)
      ) {
        assert.equal(t.status, denied ? "risk" : "workload");
        if (denied) counts.riskBlocked++;
        else {
          counts.workloadBlocked++;
          state.denials++;
        }
        assert.equal(t.sent, undefined);
        assert.equal(t.lapse, undefined);
        assert.equal(t.events.length + t.parts.length, 0);
        continue;
      }
      setup += send;
      state.denials = 0;
      reserved += reserve;
      assert.equal(t.sent, plan ? plan.dispatch.get(pool) : setup);
      counts.sent++;
      counts.coordSent += Number(coord);
      counts.oneWindowSent += Number(t.oneWindow);
      counts.laterSent += Number(t.arrival > 0);
      const c = contacts[pool][state.sent++];
      const complete = verifyContact(t, c, people, state.history, counts);
      const { minutes, verified } = verifyParts(
        rule,
        t,
        people,
        calendar,
        counts,
        !!stream?.adaptive,
      );
      poolMinutes[pool] = send + minutes;
      assert(poolMinutes[pool] <= reserve);
      const status = !complete
        ? "incomplete"
        : Number(t.lapse) <= cutoff
          ? "stale"
          : !verified
            ? "unreviewed"
            : "approved";
      assert.equal(t.status, status);
      assert.equal(
        c.withheld,
        status === "incomplete" || status === "approved" ? undefined : status,
      );
      counts[status]++;
      if (status === "approved") {
        counts.repeat += Number(state.approved > 0);
        counts.coordApproved += Number(coord);
        counts.oneWindowApproved += Number(t.oneWindow);
        counts.laterApproved += Number(t.arrival > 0);
        state.approved++;
        for (const h of heads)
          state.spent[h] = Math.min(
            limit ? limit[h] : Infinity,
            state.spent[h] + risk[h],
          );
        if (stream) {
          counts.maxOffer = Math.max(counts.maxOffer, state.spent.offer);
          counts.maxMeeting = Math.max(counts.maxMeeting, state.spent.meeting);
          counts.maxAccess = Math.max(counts.maxAccess, state.spent.access);
          counts.spentOffer += risk.offer;
          counts.spentMeeting += risk.meeting;
          counts.spentAccess += risk.access;
        }
      }
    }
    let carried = 0;
    if (plan) {
      assert.equal(setup, plan.monday + plan.tuesday + plan.closing);
      reserved -= plan.reclaimed;
    }
    const actual = calendar.map((parts, shift) => {
      let minutes =
        shift === 0
          ? (plan?.monday ?? setup)
          : shift === 2
            ? (plan?.closing ?? 0)
            : (plan?.tuesday ?? 0);
      let end = shifts[shift].start + minutes;
      for (const part of parts.sort((a, b) => a.start - b.start)) {
        assert(part.start >= end);
        end = part.finish;
        minutes += part.finish - part.start;
      }
      assert(minutes <= w.shiftCaps[shift] + carried);
      if (stream?.adaptive) carried += w.shiftCaps[shift] - minutes;
      return minutes;
    });
    assert.deepEqual(w.minutes, actual);
    const total = sum(actual);
    assert.equal(total, sum(poolMinutes));
    assert(total <= reserved && reserved <= available);
    used.push(total);
    localUsed.push(poolMinutes);
    counts.minutes += total;
    counts.setupMinutes += setup;
    counts.borrowed += sum(
      poolMinutes.map((value, i) => Math.max(0, value - own[i])),
    );
    counts.peakWeekly = Math.max(counts.peakWeekly, total);
    counts.peakRolling = Math.max(counts.peakRolling, prior + total);
  }
  for (const [pool, state] of states.entries()) {
    assert.equal(state.sent, contacts[pool].length);
    const { offer, meeting, access } = state.spent;
    counts.maxOffer = Math.max(counts.maxOffer, offer);
    counts.maxMeeting = Math.max(counts.maxMeeting, meeting);
    counts.maxAccess = Math.max(counts.maxAccess, access);
    if (stream) continue;
    counts.spentOffer += offer;
    counts.spentMeeting += meeting;
    counts.spentAccess += access;
  }
  assert.equal(counts.minutes, counts.setupMinutes + counts.reviewMinutes);
  return counts;
}
