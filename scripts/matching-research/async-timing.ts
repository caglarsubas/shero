import { draws, n } from "./simulate";

export type Pace = "standard" | "slow" | "expired";

const hour = 60;
const day = 24 * hour;

// Illustrative time spent in hours when the member tends to respond.
// Each band is uniform in minutes, inclusive of its lower bound.
function responseMinutes(draw: ReturnType<typeof draws>) {
  const band = draw(100);
  if (band < 26) return 1 + draw(59);
  if (band < 57) return hour + draw(4 * hour);
  if (band < 74) return 5 * hour + draw(7 * hour);
  if (band < 90) return 12 * hour + draw(18 * hour);
  if (band < 98) return 30 * hour + draw(35 * hour);
  return 65 * hour + draw(45 * hour);
}

// Monday 09:00 is one hour into either response window. Pause the
// response clock outside 08:00–18:00 weekdays or 08:00–22:00 daily.
function elapsed(minutes: number, weekdays: boolean, expired: boolean) {
  const window = (weekdays ? 10 : 14) * hour;
  // The expiry control adds two full response days to the slow case.
  const active = hour + minutes + (expired ? 2 * window : 0);
  const days = Math.floor(active / window);
  const weekend = weekdays ? 2 * Math.floor(days / 5) : 0;
  return (days + weekend) * day + (active % window) - hour;
}

// Synthetic sensitivity assumptions only. The event simulator looks up
// these potential times after a request. They never change ordinary edges.
export function timingFixture(
  index: number,
  pace: Pace,
  bounds = { weeks: 11, members: n },
) {
  if (
    !Number.isSafeInteger(bounds.weeks) ||
    bounds.weeks < 1 ||
    !Number.isSafeInteger(bounds.members) ||
    bounds.members < 1
  )
    throw new Error("INVALID_TIMING_BOUNDS");
  if (!Number.isSafeInteger(index) || index < 0)
    throw new Error("INVALID_POOL_INDEX");
  if (pace !== "standard" && pace !== "slow" && pace !== "expired")
    throw new Error("INVALID_PACE");
  const stream = (key: string) => draws(`shero-async-timing-v1/${key}`, index);
  function slowdown(week: number, id: number) {
    if (!Number.isInteger(week) || week < 0 || week >= bounds.weeks)
      throw new Error("INVALID_WEEK");
    if (!Number.isInteger(id) || id < 0 || id >= bounds.members)
      throw new Error("INVALID_MEMBER");
    return stream(`shared/${week}`)(100) < 15;
  }

  return {
    delay(week: number, id: number, sent = 0) {
      const tuesday = sent >= day && sent < day + 8 * hour;
      const final = sent >= 47 * hour && sent < 48 * hour;
      if (
        !Number.isSafeInteger(sent) ||
        sent < 0 ||
        (sent >= 8 * hour && !tuesday && !final)
      )
        throw new Error("INVALID_DISPATCH_TIME");
      const shared = slowdown(week, id);
      const person = stream(`member/${id}`);
      const weekdays = person(100) < 40;
      const speed = person(100);
      const tenths = speed < 25 ? 6 : speed < 75 ? 10 : 18;
      const base = responseMinutes(stream(`reply/${week}/${id}`));
      const minutes = Math.ceil(
        (base * tenths * (shared ? 2.5 : 1) * (pace === "standard" ? 1 : 2.5)) /
          10,
      );
      // A full calendar day advances the response clock only by the
      // member's available hours. Wednesday starts at 08:00, an hour
      // before Monday's opening time. Keep the original weekly cutoff.
      const days = final ? 2 : tuesday ? 1 : 0;
      const active = sent - days * (day - (weekdays ? 10 : 14) * hour);
      // The two-week contact history is indexed from opening, even
      // for a request sent Wednesday. Censor long replies at that boundary.
      return Math.min(
        14 * day - sent,
        300 * hour,
        elapsed(active + minutes, weekdays, pace === "expired") - sent,
      );
    },
    lapse(week: number, id: number) {
      // Only the extra window can lapse. The same pool-week slowdown
      // elevates the chance of losing it from 2.5% to 12% (3.925% overall).
      const threshold = slowdown(week, id) ? 120 : 25;
      const draw = stream(`lapse/${week}/${id}`);
      return draw(1000) < threshold ? 1 + draw(48 * hour - 1) : Infinity;
    },
  };
}
