import type { Pair } from "./allocator";
import type { ConfirmWindow, Snapshot } from "./dynamic";
import type { Obligation, Obligations } from "./recovery-obligations";
import type { renewalWorld } from "./renewal-fixtures";
import { draws } from "./simulate";

export const outreachRules = [
  "renewOnly",
  "coordinateOnly",
  "combined",
  "afterBlock",
  "protectCredit",
  "anyCapacity",
] as const;
export type OutreachRule = (typeof outreachRules)[number];
export const responseRates = {
  standard: { renew: 60, keep: 75, move: 50 },
  low: { renew: 30, keep: 40, move: 25 },
  silent: { renew: 0, keep: 0, move: 0 },
} as const;
export type Scenario = keyof typeof responseRates;
export const contactLimits = {
  optIn: 80,
  decline: 10,
  perMember: 2,
  minGap: 2,
} as const;
type Role = keyof typeof responseRates.standard;
type Response = "confirm" | "decline" | "silent";
export type Proposal = {
  week: number;
  opened: number;
  id: number;
  partner: number;
  kind: "renew" | "coordinate";
  // A private proposal for this round only. A renewal can select one of
  // the existing windows. Coordination asks for one specific alternative.
  windows: number;
  mover?: number;
};
export type StandbyEvent = {
  week: number;
  primary: number;
  alternate?: number;
  accepted: boolean;
};
export type Reply = {
  id: number;
  role: Role;
  answer: Response;
  window?: number;
};
export type Request = Proposal & {
  replies: Reply[];
  confirmed: boolean;
  withheld?: "stale" | "unreviewed" | "closed";
  original: number[];
  full: boolean;
};
// The inbox owns the event clock. The planner receives only the replies
// visible by this review. A late opt-out can still stop later reminders.
export type ContactService = {
  stopped: (week: number, id: number) => boolean;
  deliver: (
    proposal: Readonly<Proposal>,
    send: () => Reply[],
  ) => Pick<Request, "replies" | "withheld"> | undefined;
};
export type ResponseChannel = {
  optedIn: (id: number) => boolean;
  ask: (id: number, week: number, role: Role, windows: number) => Reply;
};

const singleBit = (mask: number) =>
  Number.isInteger(mask) && mask >= 1 && mask < 64 && (mask & (mask - 1)) === 0;
const firstBit = (mask: number) => mask & -mask;

// The planner can see only active people's current windows. A reminder
// must be chosen before the absent member supplies a response.
export function recoveryOutreach(
  rule: OutreachRule,
  book: Obligations,
  compatible: readonly Pair[],
  activeWindows: (week: number, id: number) => number,
  channel: ResponseChannel,
  service?: ContactService,
) {
  if (!outreachRules.includes(rule)) throw new Error("INVALID_OUTREACH");
  const neighbors = new Map<number, Set<number>>();
  for (const { a, b } of compatible) {
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      const list = neighbors.get(x) ?? new Set<number>();
      list.add(y);
      neighbors.set(x, list);
    }
  }
  const contacts: Request[] = [];
  const history = new Map<
    number,
    { last: number; count: number; stopped: boolean }
  >();
  let lastWeek = -1;
  function canAsk(id: number, t: number) {
    const prior = history.get(id);
    return (
      channel.optedIn(id) === true &&
      !service?.stopped(t, id) &&
      (!prior ||
        (!prior.stopped &&
          prior.count < contactLimits.perMember &&
          t - prior.last >= contactLimits.minGap))
    );
  }
  function ask(id: number, t: number, role: Role, windows: number) {
    if (!canAsk(id, t)) throw new Error("CONTACT_LIMIT");
    const r = channel.ask(id, t, role, windows);
    if (
      r?.id !== id ||
      r.role !== role ||
      !["confirm", "silent", "decline"].includes(r.answer) ||
      (r.answer === "confirm"
        ? r.window === undefined ||
          !singleBit(r.window) ||
          !(r.window & windows)
        : r.window !== undefined)
    )
      throw new Error("INVALID_RESPONSE");
    return { ...r };
  }
  function propose(
    s: Snapshot,
    available: Parameters<ConfirmWindow>[1],
    rank?: (p: Readonly<Proposal>) => number,
    standby?: (e: StandbyEvent) => void,
  ): Proposal | undefined {
    const week = s.week;
    const busy = new Set(s.edges.flatMap((e) => [s.ids[e.a], s.ids[e.b]]));
    const free = s.ids.filter((id) => !busy.has(id));
    const active = new Set(s.ids);
    const ready = new Map<number, number>();
    for (const id of free) {
      const mask = activeWindows(week, id);
      if (!Number.isInteger(mask) || mask < 0 || mask >= 64)
        throw new Error("INVALID_WINDOWS");
      ready.set(id, mask);
    }
    const claims: Obligation[] = [];
    for (const id of neighbors.keys()) {
      const r = book.active(id);
      if (!r || busy.has(id) || !canAsk(id, week)) continue;
      if (rule === "afterBlock" && !r.absent && !r.noEdge) continue;
      claims.push(r);
    }
    // Prefer a last chance within day 28, then the oldest deadline.
    // Limited schedules and two simultaneous recoveries break ties.
    claims.sort(
      (a, b) =>
        Number(week === b.arrival + 3) - Number(week === a.arrival + 3) ||
        a.due - b.due ||
        Number(b.oneWindow) - Number(a.oneWindow) ||
        a.id - b.id,
    );
    free.sort((a, b) => Number(!!book.active(b)) - Number(!!book.active(a)));
    let primary: number | undefined;
    for (const { id, opened } of claims) {
      const renewing = !active.has(id);
      if (renewing ? rule === "coordinateOnly" : rule === "renewOnly") continue;
      // Optional ranking only compares permitted alternatives for this
      // same claimant. No reply is requested while exploring them.
      const choices: Proposal[] = [];
      for (const partner of free) {
        const windows = ready.get(partner);
        if (
          !windows ||
          !neighbors.get(id)?.has(partner) ||
          !available(id, partner)
        )
          continue;
        if (renewing) {
          choices.push({ id, partner, opened, week, windows, kind: "renew" });
          if (!rank) break;
          continue;
        }
        const mine = ready.get(id);
        if (!mine || mine & windows || !canAsk(partner, week)) continue;
        // Never ask someone with one window to add a new one.
        if (singleBit(mine) && singleBit(windows)) continue;
        const mover = singleBit(mine) ? partner : id;
        choices.push({
          id,
          partner,
          opened,
          week,
          kind: "coordinate",
          mover,
          windows: firstBit(mover === id ? windows : mine),
        });
        if (!rank) break;
      }
      if (!choices.length) continue;
      if (!rank || (!standby && choices.length === 1)) return choices[0];
      let best = choices[0],
        score = -Infinity;
      for (const candidate of choices) {
        const value = rank({ ...candidate });
        if (!Number.isFinite(value)) throw new Error("INVALID_RENEWAL_RANK");
        if (value > score) {
          best = candidate;
          score = value;
        }
      }
      // Preview only. A negative rank vetoes this partner. When every
      // alternative is vetoed, screen at most one other viable claimant
      // in the existing order. No contact or claim is consumed here.
      if (standby) {
        if (primary !== undefined) {
          standby({ week, primary, alternate: id, accepted: score >= 0 });
          return score >= 0 ? best : undefined;
        }
        if (score < 0) {
          primary = id;
          continue;
        }
      }
      return best;
    }
    if (primary !== undefined) standby?.({ week, primary, accepted: false });
  }
  function begin(
    s: Snapshot,
    available: Parameters<ConfirmWindow>[1],
    rank?: (p: Readonly<Proposal>) => number,
    standby?: (e: StandbyEvent) => void,
  ) {
    if (standby && !rank) throw new Error("MISSING_STANDBY_SCREEN");
    if (s.week <= lastWeek) throw new Error("INVALID_WEEK");
    book.priority(s);
    lastWeek = s.week;
    const full = s.reference.length === s.capacity;
    if (full && rule !== "anyCapacity") return;
    return propose(s, available, rank, standby);
  }
  function bind(s: Snapshot, p: Proposal) {
    const full = s.reference.length === s.capacity;
    const { id, partner, week, windows, mover } = p;
    const send = () =>
      p.kind === "renew"
        ? [ask(id, week, "renew", windows)]
        : [id, partner].map((i) =>
            ask(i, week, i === mover ? "move" : "keep", windows),
          );
    // A delivery service may suppress a late reply, but it cannot create,
    // redirect or upgrade one, or send a proposal twice.
    let closed = false;
    const sent: Reply[] = [];
    const dispatch = () => {
      if (closed || week !== lastWeek) throw new Error("EXPIRED_REQUEST");
      if (sent.length) throw new Error("DUPLICATE_DISPATCH");
      sent.push(...send());
      return sent.map((r) => ({ ...r }));
    };
    const finish = (delivered: ReturnType<ContactService["deliver"]>) => {
      if (closed || week !== lastWeek) throw new Error("EXPIRED_REQUEST");
      closed = true;
      if (!delivered) {
        if (sent.length) throw new Error("INVALID_DELIVERY");
        return;
      }
      const { replies, withheld } = delivered;
      if (
        !sent.length ||
        replies.length !== sent.length ||
        replies.some(
          (r, i) =>
            r.id !== sent[i].id ||
            r.role !== sent[i].role ||
            (r.answer === "silent"
              ? r.window !== undefined
              : r.answer !== sent[i].answer || r.window !== sent[i].window),
        )
      )
        throw new Error("INVALID_DELIVERY");
      for (const r of replies)
        history.set(r.id, {
          last: week,
          count: (history.get(r.id)?.count ?? 0) + 1,
          stopped: r.answer === "decline",
        });
      const confirmed = replies.every((r) => r.answer === "confirm");
      contacts.push({
        ...p,
        replies,
        confirmed,
        ...(withheld && { withheld }),
        full,
        original: s.reference.flatMap((e) => [s.ids[e.a], s.ids[e.b]]),
      });
      if (confirmed && !withheld)
        return { a: Math.min(id, partner), b: Math.max(id, partner) };
    };
    return { proposal: { ...p }, dispatch, finish };
  }
  function prepare(...args: Parameters<typeof begin>) {
    const p = begin(...args);
    if (p) return bind(args[0], p);
  }
  // Keep the pool's first permitted claimant fixed. No partner is
  // contacted until the whole team has made a single binding choice.
  function alternatives(
    s: Snapshot,
    available: Parameters<ConfirmWindow>[1],
    rank: (p: Readonly<Proposal>) => number,
    standby: (e: StandbyEvent) => void,
  ) {
    const options: { proposal: Proposal; rank: number }[] = [];
    const primary = begin(
      s,
      available,
      (p) => {
        const value = rank({ ...p });
        if (value >= 0) options.push({ proposal: { ...p }, rank: value });
        return value;
      },
      standby,
    );
    if (!primary) return;
    options.sort((a, b) => b.rank - a.rank);
    if (
      options[0]?.proposal.partner !== primary.partner ||
      options.some(
        ({ proposal: p }) =>
          p.id !== primary.id ||
          p.opened !== primary.opened ||
          p.kind !== primary.kind,
      )
    )
      throw new Error("INCONSISTENT_CLAIM");
    let bound = false;
    return {
      choices: options.map(({ proposal, rank }) => ({
        proposal: { ...proposal },
        rank,
      })),
      select(index: number) {
        if (bound || lastWeek !== s.week) throw new Error("EXPIRED_MENU");
        if (!Number.isSafeInteger(index) || !options[index])
          throw new Error("INVALID_PARTNER_CHOICE");
        bound = true;
        return bind(s, options[index].proposal);
      },
    };
  }
  const confirm: ConfirmWindow = (s, available) => {
    const queued = prepare(s, available);
    if (!queued) return;
    return queued.finish(
      service
        ? service.deliver(queued.proposal, queued.dispatch)
        : { replies: queued.dispatch() },
    );
  };
  return {
    confirm,
    prepareRequest: prepare,
    alternatives,
    contacts,
    protectCredit: rule === "protectCredit",
  };
}

type World = ReturnType<typeof renewalWorld>;
// Response probabilities are sensitivity assumptions, independent of future
// availability, acceptance, cancellation and actual meeting outcomes.
export function syntheticChannel(
  index: number,
  scenario: Scenario,
  world: World,
): ResponseChannel {
  if (!Object.hasOwn(responseRates, scenario))
    throw new Error("INVALID_RESPONSE_SCENARIO");
  const opt = draws("shero-renewal-v1/opt-in", index);
  const opted = world.pool.w.context.map(() => opt(100) < contactLimits.optIn);
  return {
    optedIn: (id) => opted[id],
    ask(id, week, role, windows) {
      const mask = world.weeks[week].slots[id];
      const roll = draws(`shero-renewal-v1/reply/${week}/${id}`, index)(100);
      if (roll < contactLimits.decline) return { id, role, answer: "decline" };
      const options =
        role === "move"
          ? singleBit(mask) || !mask
            ? 0
            : windows
          : windows & mask;
      if (
        !options ||
        roll >= contactLimits.decline + responseRates[scenario][role]
      )
        return { id, role, answer: "silent" };
      return { id, role, answer: "confirm", window: firstBit(options) };
    },
  };
}
