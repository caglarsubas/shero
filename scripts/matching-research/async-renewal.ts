import type { LossScore } from "./async-risk";
import type { timingFixture } from "./async-timing";
import type { ContactService, Reply, Request } from "./renewal";
import type { RosterWeek } from "./review-roster";
import { sum } from "./simulate";

// Minutes allocated to outreach per pool, separate from ordinary matching.
// These are research settings, not Shero service levels.
export const workload = {
  normal: { full: 10, short: 7, rolling: 16 },
  busy: { full: 7, short: 5, rolling: 11 },
} as const;
export const costs = {
  case: 1,
  perPrompt: 2,
  verify: 4,
  rollingWeeks: 4,
} as const;
export const caps = {
  conservative: { offer: 0.05, meeting: 0.04, access: 0.06 },
  balanced: { offer: 0.12, meeting: 0.08, access: 0.15 },
  broad: { offer: 0.22, meeting: 0.15, access: 0.25 },
  terminal: { offer: 0, meeting: 0, access: 0 },
} as const;
export const asyncRules = {
  delayOnly: { staff: "unlimited", limit: null },
  bestEffort: { staff: "send", limit: null },
  reserved: { staff: "reserve", limit: null },
  broadCap: { staff: "reserve", limit: "broad" },
  balancedCap: { staff: "reserve", limit: "balanced" },
  conservativeCap: { staff: "reserve", limit: "conservative" },
  terminalOnly: { staff: "reserve", limit: "terminal" },
} as const;
export type AsyncRule = keyof typeof asyncRules;
export type Load = keyof typeof workload;
export type Cutoff = 1440 | 2880;
const heads = ["offer", "meeting", "access"] as const;
const weekMinutes = 7 * 24 * 60;
type ReplyEvent = { id: number; answer: Reply["answer"]; at: number | null };
type Ticket = {
  week: number;
  kind: Request["kind"];
  id: number;
  partner: number;
  send: number;
  budget: number;
  minutes: number;
  risk: LossScore;
  events: ReplyEvent[];
  result:
    | "risk"
    | "workload"
    | "incomplete"
    | "approved"
    | NonNullable<Request["withheld"]>;
  reviewed?: number;
  expires?: number;
};
const zero = (): LossScore => ({ offer: 0, meeting: 0, access: 0 });
// A reply can arrive at any minute. The outreach reviewer works 09–17
// Monday and Tuesday and runs a final 08–09 sweep on Wednesday.
export function finishReview(last: number, cutoff: Cutoff) {
  for (const [start, end] of [
    [0, 480],
    [1440, 1920],
    [2820, 2880],
  ]) {
    const finish = Math.max(start, last) + costs.verify;
    if (finish <= end && finish < cutoff) return finish;
  }
}
export function asyncService(
  policy: AsyncRule,
  roster: readonly RosterWeek[],
  timing: ReturnType<typeof timingFixture>,
  score: (week: number) => LossScore,
  load: Load = "normal",
  cutoff: Cutoff = 2880,
  outreachWeeks?: number,
) {
  if (
    !Object.hasOwn(asyncRules, policy) ||
    !Object.hasOwn(workload, load) ||
    ![1440, 2880].includes(cutoff) ||
    (outreachWeeks === undefined
      ? roster.length !== 11
      : !Number.isSafeInteger(outreachWeeks) ||
        outreachWeeks < 1 ||
        outreachWeeks > roster.length ||
        policy === "terminalOnly")
  )
    throw new Error("INVALID_ASYNC_DESIGN");
  const { staff, limit } = asyncRules[policy];
  const allocated = workload[load],
    spent = zero();
  const tickets: Ticket[] = [];
  const minutes = Array<number>(roster.length).fill(0);
  const declines = new Map<number, number>();
  function allowance(week: number) {
    const base = roster[week].base;
    if (base !== 2 && base !== 3) throw new Error("INVALID_STAFFING");
    if (staff === "unlimited") return Infinity;
    const prior = sum(
      minutes.slice(Math.max(0, week - costs.rollingWeeks + 1), week),
    );
    return Math.min(
      base === 3 ? allocated.full : allocated.short,
      allocated.rolling - prior,
    );
  }
  const stopped = (week: number, id: number) =>
    (declines.get(id) ?? Infinity) <= week * weekMinutes;
  const deliver: ContactService["deliver"] = (p, send) => {
    const { week, id, partner } = p;
    if (
      !Number.isInteger(week) ||
      week < 0 ||
      week >= roster.length ||
      week <= (tickets.at(-1)?.week ?? -1)
    )
      throw new Error("INVALID_WEEK");
    if (outreachWeeks !== undefined) {
      if (week >= outreachWeeks) return;
      const previous = tickets.filter(
        (t) => t.result === "approved" && week - t.week < 11,
      );
      for (const h of heads) spent[h] = sum(previous.map((t) => t.risk[h]));
    }
    const risk = { ...score(week) };
    if (
      heads.some((h) => !Number.isFinite(risk[h]) || risk[h] < 0 || risk[h] > 1)
    )
      throw new Error("INVALID_LOSS_SCORE");
    const budget = allowance(week);
    const ticket: Ticket = {
      week,
      kind: p.kind,
      id,
      partner,
      budget,
      risk,
      send: 0,
      minutes: 0,
      events: [],
      result: "risk",
    };
    tickets.push(ticket);
    // Check all three limits before requesting even the first reply.
    // No outstanding request spans two reviews. Failed meetings never refund risk.
    if (
      limit &&
      ((limit === "terminal" &&
        (week !== roster.length - 1 || heads.some((h) => risk[h] !== 0))) ||
        heads.some((h) => spent[h] + risk[h] > caps[limit][h] + 1e-12))
    )
      return;
    const setup = costs.case + costs.perPrompt * (p.kind === "renew" ? 1 : 2);
    if (setup + (staff === "reserve" ? costs.verify : 0) > budget) {
      ticket.result = "workload";
      return;
    }
    ticket.send = setup;
    ticket.minutes = minutes[week] = setup;
    const raw = send();
    if (
      raw.length !== (p.kind === "renew" ? 1 : 2) ||
      raw.some(
        (r, i) =>
          r.id !== (i ? partner : id) ||
          !["confirm", "decline", "silent"].includes(r.answer) ||
          (r.answer === "confirm"
            ? r.window === undefined ||
              !Number.isInteger(r.window) ||
              r.window <= 0 ||
              r.window >= 64 ||
              (r.window & (r.window - 1)) !== 0 ||
              !(r.window & p.windows)
            : r.window !== undefined) ||
          r.role !==
            (p.kind === "renew" ? "renew" : r.id === p.mover ? "move" : "keep"),
      )
    )
      throw new Error("INVALID_DELIVERY");
    const events = raw.map(({ id, answer }) => {
      const at = answer === "silent" ? null : timing.delay(week, id, setup);
      if (
        at !== null &&
        (!Number.isSafeInteger(at) || at < 1 || at > weekMinutes * 2 - setup)
      )
        throw new Error("INVALID_DELAY");
      return { id, answer, at: at === null ? null : setup + at };
    });
    ticket.events = events;
    // Event times are private to the simulator. The decision sees only
    // pre-cutoff replies. Late declines take effect when their event arrives.
    const replies = raw.map((r, i): Reply => {
      const at = events[i].at;
      if (at !== null && r.answer === "decline")
        declines.set(r.id, week * weekMinutes + at);
      return at !== null && at < cutoff
        ? r
        : { id: r.id, role: r.role, answer: "silent" };
    });
    if (replies.some((r) => r.answer !== "confirm")) {
      ticket.result = "incomplete";
      return { replies };
    }
    const last = Math.max(...events.map((e) => Number(e.at)));
    const reviewed = finishReview(last, cutoff);
    if (reviewed === undefined || setup + costs.verify > budget) {
      ticket.result = reviewed === undefined ? "closed" : "unreviewed";
      return { replies, withheld: ticket.result };
    }
    ticket.reviewed = reviewed;
    ticket.minutes = minutes[week] = setup + costs.verify;
    // A complete reply set is still provisional. Check both proposal
    // permissions again at the batch cutoff, including after review.
    const expires = Math.min(
      timing.lapse(week, id),
      timing.lapse(week, partner),
    );
    ticket.expires = expires;
    if (!(expires > cutoff)) {
      ticket.result = "stale";
      return { replies, withheld: ticket.result };
    }
    for (const h of heads) {
      const value = spent[h] + risk[h];
      spent[h] = limit ? Math.min(value, caps[limit][h]) : value;
    }
    ticket.result = "approved";
    return { replies };
  };
  return {
    deliver,
    stopped,
    tickets,
    report: () => ({ minutes: [...minutes], spent: { ...spent } }),
  };
}
export type AsyncService = ReturnType<typeof asyncService>;
