import { costs } from "./async-renewal";
import { shifts, type DeskTicket } from "./shared-types";

// A completed reply set releases a task. Reserve the next continuous
// four-minute slot on the current duty roster. Pending replies, future
// lapses and outcomes cannot change the queue ahead of their event time.
export function reserveReviews(
  tickets: DeskTicket[],
  minutes: number[],
  caps: number[],
  from = 0,
  until: number = shifts.length,
) {
  const ready = tickets
    .flatMap((t) => {
      if (
        t.sent === undefined ||
        t.parts.length > 0 ||
        t.events.length !== (t.kind === "coordinate" ? 2 : 1) ||
        t.events.some((e) => e.at === null || e.answer !== "confirm")
      )
        return [];
      return [{ t, at: Math.max(...t.events.map((e) => Number(e.at))) }];
    })
    .sort((a, b) => a.at - b.at);
  const duration = costs.verify;
  let carry = 0;
  for (const [shift, s] of shifts.entries()) {
    if (shift >= until) break;
    if (shift < from) {
      carry += caps[shift] - minutes[shift];
      continue;
    }
    let cursor: number = s.start + minutes[shift];
    const available = caps[shift] + carry;
    while (ready.length && minutes[shift] + duration <= available) {
      const { t, at } = ready[0];
      const start = Math.max(cursor, at),
        finish = start + duration;
      if (finish > s.end || finish >= 2880) break;
      ready.shift();
      if (t.lapse === undefined) throw new Error("MISSING_EXPIRY");
      // A cancellation before work starts releases the reservation.
      // Once started, verification is charged even if the window expires.
      if (t.lapse <= start) continue;
      t.parts.push({ shift, start, finish, ids: t.events.map((e) => e.id) });
      minutes[shift] += duration;
      cursor = finish;
    }
    carry = available - minutes[shift];
  }
}
