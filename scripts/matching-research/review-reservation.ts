import type { Pair } from "./allocator";
import type { Snapshot } from "./dynamic";
import type { Obligations } from "./recovery-obligations";
import type { Credit } from "./review-timing";

export type Reservation =
  "reserve" | "dispatch" | "firstAvailable" | "firstDispatch";
export type Hold = {
  id: number;
  opened: number;
  week: number;
  expires: number;
};

// Requests are recomputed on the current graph. They never make absent
// members eligible or promise a particular partner on another day.
export function reviewReservation(book: Obligations, mode: Reservation) {
  if (
    !["reserve", "dispatch", "firstAvailable", "firstDispatch"].includes(mode)
  )
    throw new Error("INVALID_RESERVATION");
  const first = mode === "firstAvailable" || mode === "firstDispatch";
  const canHold = mode === "reserve" || mode === "firstAvailable";
  const holds: Hold[] = [];
  const anchors: number[] = [];
  function requests(s: Snapshot, i: number) {
    const id = s.ids[i],
      r = book.active(id);
    return (
      !!r &&
      r.arrival > 0 &&
      s.week < r.arrival + 4 &&
      (book.deadline(id) <= s.week || r.oneWindow || first)
    );
  }
  function anchor(s: Snapshot, extra: Pair) {
    if (!requests(s, extra.a) && !requests(s, extra.b)) return false;
    anchors.push(s.week);
    return true;
  }

  // Hold back the last movable credit once per pool, only if a live
  // claimant actually has an isolated partner outside ordinary service.
  // At expiry or with a second credit available, allow normal allocation.
  function hold(s: Snapshot, ordinary: Pair[], extra: Pair, credit?: Credit) {
    if (
      !canHold ||
      holds.length ||
      !credit ||
      credit.balance !== 1 ||
      credit.expires <= s.week ||
      requests(s, extra.a) ||
      requests(s, extra.b)
    )
      return false;
    const taken = new Set(ordinary.flatMap(({ a, b }) => [a, b]));
    const neighbors = s.ids.map(() => [] as number[]);
    for (const { a, b } of s.edges) {
      if (taken.has(a) || taken.has(b)) continue;
      neighbors[a].push(b);
      neighbors[b].push(a);
    }
    for (const i of book.priority(s)) {
      if (!requests(s, i) || neighbors[i].length !== 1) continue;
      const j = neighbors[i][0];
      if (neighbors[j].length !== 1 || j === extra.a || j === extra.b) continue;
      const id = s.ids[i];
      const obligation = book.active(id);
      if (!obligation) throw new Error("MISSING_OBLIGATION");
      holds.push({
        id,
        opened: obligation.opened,
        week: s.week,
        expires: credit.expires,
      });
      return true;
    }
    return false;
  }
  return { requests, anchor, hold, holds, anchors };
}
export type ReviewReservation = ReturnType<typeof reviewReservation>;
