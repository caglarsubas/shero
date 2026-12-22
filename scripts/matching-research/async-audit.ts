import assert from "node:assert/strict";
import {
  asyncRules,
  caps,
  costs,
  finishReview,
  workload,
  type AsyncRule,
  type AsyncService,
  type Cutoff,
  type Load,
} from "./async-renewal";
import type { LossScore } from "./async-risk";
import { contactLimits, type Request } from "./renewal";
import type { RosterWeek } from "./review-roster";
import { n, sum } from "./simulate";

const weekMinutes = 7 * 24 * 60;
const heads = ["offer", "meeting", "access"] as const;

const single = (x: number) =>
  Number.isInteger(x) && x > 0 && x < 64 && (x & (x - 1)) === 0;

// Post-replay only. Join the private event log to exactly the requests the
// planner saw. A blocked proposal spends neither minutes nor a contact.
export function asyncAudit(
  service: AsyncService | undefined,
  policy: AsyncRule | undefined,
  roster: readonly RosterWeek[],
  load: Load,
  cutoff: Cutoff,
  contacts: readonly Request[],
  score: (week: number) => LossScore,
  stream?: { activeWeeks: number; members: number },
) {
  const counts = {
    proposed: 0,
    riskBlocked: 0,
    workloadBlocked: 0,
    sent: 0,
    prompts: 0,
    minutes: 0,
    reviewed: 0,
    approved: 0,
    stale: 0,
    closed: 0,
    unreviewed: 0,
    incomplete: 0,
    late: 0,
    lateYes: 0,
    lateDecline: 0,
    afterWeek: 0,
    timely: 0,
    timelyYes: 0,
    timelyDecline: 0,
    silent: 0,
    totalDelay: 0,
    totalWaitToReview: 0,
    spentOffer: 0,
    spentMeeting: 0,
    spentAccess: 0,
    maxWeekly: 0,
    maxRolling: 0,
  };
  if (!service) {
    assert.equal(policy, undefined);
    return counts;
  }
  assert(policy && Object.hasOwn(asyncRules, policy));
  assert(Object.hasOwn(workload, load) && [1440, 2880].includes(cutoff));
  if (!stream) assert.equal(roster.length, 11);
  else assert(stream.activeWeeks <= roster.length && stream.activeWeeks >= 1);
  const validId = (id: number) =>
    Number.isInteger(id) && id >= 0 && id < (stream?.members ?? n);
  const { staff, limit } = asyncRules[policy];
  const allowed = workload[load];
  const minutes = Array<number>(roster.length).fill(0);
  const spent = { offer: 0, meeting: 0, access: 0 };
  const history = new Map<
    number,
    { last: number; count: number; stop: number }
  >();
  let previous = -1;
  for (const t of service.tickets) {
    const { week, id, partner, kind, events } = t;
    assert(Number.isInteger(week) && week > previous && week < roster.length);
    if (stream) {
      assert(week < stream.activeWeeks);
      const approved = service.tickets.filter(
        (x) => x.result === "approved" && x.week < week && x.week >= week - 10,
      );
      for (const h of heads) spent[h] = sum(approved.map((x) => x.risk[h]));
    }
    previous = week;
    assert(validId(id) && validId(partner) && id !== partner);
    assert(kind === "renew" || kind === "coordinate");
    const people = kind === "renew" ? [id] : [id, partner];
    for (const person of people) {
      const h = history.get(person);
      if (h)
        assert(
          week - h.last >= contactLimits.minGap &&
            h.count < contactLimits.perMember &&
            week * weekMinutes < h.stop,
        );
      assert(!service.stopped(week, person));
    }
    counts.proposed++;
    const risk = score(week);
    for (const h of heads)
      assert(Number.isFinite(risk[h]) && risk[h] >= 0 && risk[h] <= 1);
    assert.deepEqual(t.risk, risk);
    const denied: boolean =
      limit !== null &&
      ((limit === "terminal" &&
        (week !== roster.length - 1 || heads.some((h) => risk[h] !== 0))) ||
        heads.some((h) => spent[h] + risk[h] > caps[limit][h] + 1e-12));
    const base = roster[week].base;
    assert(base === 2 || base === 3);
    const prior = sum(
      minutes.slice(Math.max(0, week + 1 - costs.rollingWeeks), week),
    );
    const weekly = base === 3 ? allowed.full : allowed.short;
    const budget =
      staff === "unlimited"
        ? Infinity
        : Math.min(weekly, allowed.rolling - prior);
    assert.equal(t.budget, budget);
    const setup = costs.case + costs.perPrompt * people.length;
    if (denied || setup + (staff === "reserve" ? costs.verify : 0) > budget) {
      assert.equal(t.result, denied ? "risk" : "workload");
      if (denied) counts.riskBlocked++;
      else counts.workloadBlocked++;
      assert.equal(t.send, 0);
      assert.equal(t.minutes, 0);
      assert.equal(events.length, 0);
      assert.equal(t.reviewed, undefined);
      assert.equal(t.expires, undefined);
      continue;
    }
    const c = contacts[counts.sent++];
    assert(
      c &&
        c.week === week &&
        c.id === id &&
        c.partner === partner &&
        c.kind === kind,
    );
    assert(
      !c.full && Number.isInteger(c.opened) && c.opened >= 0 && c.opened < week,
    );
    assert(Number.isInteger(c.windows) && c.windows > 0 && c.windows < 64);
    if (kind === "coordinate")
      assert(single(c.windows) && (c.mover === id || c.mover === partner));
    else assert.equal(c.mover, undefined);
    assert.equal(t.send, setup);
    assert.equal(events.length, people.length);
    assert.equal(c.replies.length, people.length);
    let last = 0;
    for (const [i, person] of people.entries()) {
      const { answer, at } = events[i];
      const reply = c.replies[i];
      assert.equal(events[i].id, person);
      assert.equal(reply.id, person);
      assert.equal(
        reply.role,
        kind === "renew" ? "renew" : person === c.mover ? "move" : "keep",
      );
      counts.prompts++;
      let stop = Infinity;
      if (at === null) {
        assert.equal(answer, "silent");
        counts.silent++;
      } else {
        assert(Number.isSafeInteger(at) && at > setup && at <= 2 * weekMinutes);
        assert(answer === "confirm" || answer === "decline");
        counts.totalDelay += at - setup;
        if (at >= cutoff) {
          counts.late++;
          counts.lateYes += Number(answer === "confirm");
          counts.lateDecline += Number(answer === "decline");
          counts.afterWeek += Number(at >= weekMinutes);
        } else {
          last = Math.max(last, at);
          counts.timely++;
          counts.timelyYes += Number(answer === "confirm");
          counts.timelyDecline += Number(answer === "decline");
        }
        if (answer === "decline") {
          stop = week * weekMinutes + at;
          const next = Math.ceil(stop / weekMinutes);
          assert(
            !service.stopped(next - 1, person) && service.stopped(next, person),
          );
        }
      }
      history.set(person, {
        last: week,
        count: (history.get(person)?.count ?? 0) + 1,
        stop,
      });
      assert.equal(
        reply.answer,
        at !== null && at < cutoff ? answer : "silent",
      );
      if (reply.answer === "confirm")
        assert(
          reply.window !== undefined &&
            single(reply.window) &&
            reply.window & c.windows,
        );
      else assert.equal(reply.window, undefined);
    }
    const complete = c.replies.every((r) => r.answer === "confirm");
    assert.equal(c.confirmed, complete);
    const finish = complete ? finishReview(last, cutoff) : undefined;
    const reviewed = finish !== undefined && setup + costs.verify <= budget;
    assert.equal(t.reviewed, reviewed ? finish : undefined);
    if (reviewed) {
      assert(
        t.expires === Infinity ||
          (t.expires !== undefined &&
            Number.isSafeInteger(t.expires) &&
            t.expires > 0),
      );
      counts.reviewed++;
      counts.totalWaitToReview += finish - last;
    } else assert.equal(t.expires, undefined);
    const result = !complete
      ? "incomplete"
      : finish === undefined
        ? "closed"
        : !reviewed
          ? "unreviewed"
          : Number(t.expires) <= cutoff
            ? "stale"
            : "approved";
    assert.equal(t.result, result);
    assert.equal(
      c.withheld,
      result === "incomplete" || result === "approved" ? undefined : result,
    );
    counts[result]++;
    if (result === "approved")
      for (const h of heads)
        spent[h] = Math.min(
          limit ? caps[limit][h] : Infinity,
          spent[h] + risk[h],
        );
    const used = setup + (reviewed ? costs.verify : 0);
    assert.equal(t.minutes, used);
    assert(used <= budget);
    minutes[week] = used;
    counts.minutes += used;
    counts.maxWeekly = Math.max(counts.maxWeekly, used);
    counts.maxRolling = Math.max(counts.maxRolling, prior + used);
  }
  assert.equal(counts.sent, contacts.length);
  assert.deepEqual(service.report(), { minutes, spent });
  counts.spentOffer = spent.offer;
  counts.spentMeeting = spent.meeting;
  counts.spentAccess = spent.access;
  return counts;
}
