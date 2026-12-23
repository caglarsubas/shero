import { costs } from "./async-renewal";
import { shifts, type DeskTicket } from "./shared-types";

export const modes = ["fixed", "final", "dynamic"] as const;
export type Mode = (typeof modes)[number];
export const sweep = shifts[2].start;
export const maximum = costs.case + 2 * costs.perPrompt + costs.verify;
export const minimum = maximum - costs.perPrompt;
export type Reservation = {
  mode: Mode;
  held: number;
  owner: number | null;
  guaranteed?: number | null;
  opening: number | null;
  closing: number | null;
  reclaimed: number;
  // Only the part of each overflow case actually financed by the hold.
  releasedEarly: number;
  releasedLate: number;
  expired: number[];
};
type Request = Pick<
  DeskTicket,
  | "pool"
  | "arrival"
  | "partnerArrival"
  | "partnerLimited"
  | "week"
  | "oneWindow"
  | "due"
  | "denials"
  | "reserve"
  | "setup"
>;
export function timely(t: Request) {
  const partner = t.partnerArrival;
  if (
    partner === undefined ||
    !Number.isSafeInteger(partner) ||
    partner < 0 ||
    partner > t.week
  )
    throw new Error("INVALID_PARTNER_ARRIVAL");
  return [t.arrival, partner].some((a) => a > 0 && t.week - a < 4);
}
function urgent(t: Request) {
  return [t.arrival, t.partnerArrival].some(
    (a) => a !== undefined && a > 0 && t.week - a === 3,
  );
}
function oldest(a: Request, b: Request) {
  return (
    a.due - b.due ||
    Number(b.oneWindow) - Number(a.oneWindow) ||
    b.denials - a.denials
  );
}

// All pools have frozen their proposals. Keep one full case, including
// verification, aside before allocating the remaining opening balance.
// Stable ties retain the shared desk's weekly rotation.
export function allocate(
  tickets: readonly Request[],
  available: number,
  first: number,
  mode: Mode,
  protect = false,
) {
  if (
    !modes.includes(mode) ||
    ![available, first].every((n) => Number.isSafeInteger(n) && n >= 0)
  )
    throw new Error("INVALID_RESERVATION");
  const cap = available < minimum ? 0 : Math.min(maximum, available);
  const priority = (a: Request, b: Request) =>
    Number(urgent(b)) - Number(urgent(a)) || oldest(a, b);
  const recent = tickets
    .filter((t) => timely(t) && t.reserve <= cap && t.setup <= first)
    .sort(priority);
  let owner: Request | undefined = recent[0],
    guarantee: Request | undefined;
  if (protect) {
    if (
      mode !== "dynamic" ||
      tickets.some((t) => typeof t.partnerLimited !== "boolean")
    )
      throw new Error("INVALID_ACCESS_FLOOR");
    const windows = tickets
      .filter(
        (t) =>
          (t.oneWindow || t.partnerLimited) &&
          t.reserve <= cap &&
          t.setup <= first,
      )
      .sort(priority);
    if (windows.length) {
      // Keep the highest-priority later arrival compatible with the
      // weekly minimum. One case can discharge both obligations.
      owner = undefined;
      guarantee = windows[0];
      for (const r of recent) {
        const other = windows.includes(r)
          ? r
          : windows.find(
              (w) =>
                w.reserve + r.reserve <= available &&
                w.setup + r.setup <= first,
            );
        if (other) {
          owner = r;
          guarantee = other;
          break;
        }
      }
    }
  }
  const protectedCases = [
    ...new Set([owner, guarantee].filter((t): t is Request => !!t)),
  ];
  const committed = protectedCases.reduce((n, t) => n + t.reserve, 0);
  const held = guarantee ? committed : cap;
  const log: Reservation = {
    mode,
    held,
    owner: owner?.pool ?? null,
    ...(protect && { guaranteed: guarantee?.pool ?? null }),
    opening: null,
    closing: null,
    reclaimed: 0,
    releasedEarly: 0,
    releasedLate: 0,
    expired: [],
  };
  const admitted = new Set<number>();
  let setup = 0,
    free = available - held;
  for (const t of protectedCases) {
    admitted.add(t.pool);
    setup += t.setup;
  }
  for (const t of tickets) {
    if (admitted.has(t.pool) || free < t.reserve || setup + t.setup > first)
      continue;
    admitted.add(t.pool);
    setup += t.setup;
    free -= t.reserve;
  }
  const idle = held - committed;
  if (mode === "dynamic" && idle > 0) {
    const next = tickets
      .filter(
        (t) =>
          !admitted.has(t.pool) &&
          t.week > t.due &&
          t.reserve <= free + idle &&
          t.setup + setup <= first,
      )
      .sort(oldest)[0];
    if (next) {
      log.opening = next.pool;
      log.releasedEarly = next.reserve - free;
      admitted.add(next.pool);
      free = 0;
    }
  }
  return { log, admitted, free, idle: idle - log.releasedEarly };
}

// At the final shift, a missing reply is still pending. A known decline
// or lapse frees *unspent* verification time. Never refund setup or work
// already done, even if a previously verified confirmation has expired.
export function released(t: DeskTicket, at: number = sweep) {
  if (t.sent === undefined || t.parts.length > 0) return 0;
  return Number(t.lapse) <= at ||
    t.events.some((e) => e.at !== null && e.at <= at && e.answer === "decline")
    ? costs.verify
    : 0;
}
export function closeReservation(
  tickets: readonly DeskTicket[],
  plan: ReturnType<typeof allocate>,
  expired: (t: DeskTicket) => boolean,
) {
  const { log, free, idle, admitted } = plan;
  if (log.mode === "fixed") return;
  const owner = tickets.find((t) => t.pool === log.owner);
  log.reclaimed = owner ? released(owner) : 0;
  const balance = idle + log.reclaimed;
  if (!balance) return;
  const queue = tickets
    .filter(
      (t) =>
        !admitted.has(t.pool) &&
        t.week > t.due &&
        t.reserve > free &&
        t.reserve <= free + balance,
    )
    .sort(oldest);
  for (const t of queue) {
    if (expired(t)) {
      log.expired.push(t.pool);
      continue;
    }
    log.closing = t.pool;
    log.releasedLate = t.reserve - free;
    return t;
  }
}
