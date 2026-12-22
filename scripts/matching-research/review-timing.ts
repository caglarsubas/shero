import { waitReference } from "./allocator";
import type { Snapshot } from "./dynamic";
import type { RosterWeek } from "./review-roster";

const lastIntake = 7;
const maxAge = 3;
const maxEarned = 2;

function emptyWeek() {
  return {
    saved: 0,
    released: 0,
    expired: 0,
    vetoed: 0,
    noStandby: 0,
    absentStandby: 0,
    noticeWait: 0,
    immovable: 0, // Idle slot blocked by staffing, within the earning window and cap.
    unusedDemand: 0, // An extra pair was feasible but no credit was outstanding.
    balance: 0,
  };
}
export type ReviewLog = ReturnType<typeof emptyWeek>;
export type Credit = { balance: number; expires: number };

// One controller per replay. Each credit records its original week, so
// rejected offers of extra staffing cannot renew the credit or reset its age.
export function reviewTiming(
  roster: readonly RosterWeek[],
  authorize: (
    ordinary: Snapshot,
    expanded: Snapshot,
    credit: Credit,
  ) => boolean,
  notice: 1 | 2 = 1,
) {
  if (notice !== 1 && notice !== 2) throw new Error("INVALID_NOTICE");
  if (typeof authorize !== "function") throw new Error("INVALID_AUTHORIZATION");
  if (!Array.isArray(roster) || !roster.length)
    throw new Error("INVALID_ROSTER");
  // The replay needs the base schedule upfront. Standby and mobility are
  // inspected only for the current intake week.
  const base: number[] = Array.from(roster, (row: RosterWeek) => {
    if (row?.base !== 2 && row?.base !== 3) throw new Error("INVALID_ROSTER");
    return row.base;
  });
  const log: ReviewLog[] = [];
  const credits: number[] = [];
  let earned = 0;
  const earningWindow = (week: number) =>
    earned < maxEarned && week + notice <= lastIntake;

  // Before optional outreach, would filling one place cost a future review?
  // This preview must not earn, expire or use a credit.
  function costsCredit(s: Snapshot) {
    return (
      earningWindow(s.week) &&
      s.capacity === 3 &&
      roster[s.week].movable &&
      s.reference.length === s.capacity - 1
    );
  }

  function adjust(s: Snapshot): -1 | 0 | 1 {
    const { week, capacity } = s;
    if (week !== log.length || week >= base.length || capacity !== base[week])
      throw new Error("INVALID_WEEK");
    const entry = emptyWeek();
    if (week > lastIntake) {
      log.push(entry);
      return 0;
    }
    const { movable, standby, available } = roster[week];
    if ([movable, standby, available].some((x) => typeof x !== "boolean"))
      throw new Error("INVALID_ROSTER");

    // Both references are prefixes of the same wait-ordered maximum.
    const { batch } = waitReference(s.ids.length, s.edges, capacity + 1);
    if (
      s.reference.length !== Math.min(capacity, batch.length) ||
      s.reference.some(({ a, b }, i) => a !== batch[i].a || b !== batch[i].b)
    )
      throw new Error("INVALID_REFERENCE");

    if (batch.length > capacity) {
      // Record one reason per week with an extra feasible disjoint pair.
      if (!credits.length) entry.unusedDemand = 1;
      else if (week - credits[0] < notice) entry.noticeWait = 1;
      else if (!standby) entry.noStandby = 1;
      else if (!available) entry.absentStandby = 1;
      else {
        const allowed = authorize(
          structuredClone(s),
          structuredClone({ ...s, capacity: capacity + 1, reference: batch }),
          {
            balance: credits.length,
            expires: Math.min(lastIntake, credits[0] + maxAge),
          },
        );
        if (typeof allowed !== "boolean")
          throw new Error("INVALID_AUTHORIZATION");
        if (allowed) {
          credits.shift();
          entry.released = 1;
        } else entry.vetoed = 1;
      }
    } else if (batch.length < capacity && earningWindow(week)) {
      if (capacity === 2 || !movable) entry.immovable = 1;
      else {
        credits.push(week);
        earned++;
        entry.saved = 1;
      }
    }

    // Age three and the intake deadline are both inclusive. A release or
    // a new deposit can share a week with the expiry of another credit.
    while (
      credits.length &&
      (week === lastIntake || week - credits[0] >= maxAge)
    ) {
      credits.shift();
      entry.expired++;
    }
    entry.balance = credits.length;
    log.push(entry);
    return entry.released ? 1 : entry.saved ? -1 : 0;
  }
  return { staffing: { base, adjust }, log, costsCredit };
}
