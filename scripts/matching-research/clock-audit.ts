import assert from "node:assert/strict";
import { validateGraph } from "./allocator";
import type { Round, Snapshot } from "./dynamic";
import { recoveryRounds, type Obligation } from "./recovery-obligations";

type Offers = Pick<Round, "selected">;

// Convert local eligibility indices to the stable IDs in the committed offers.
// An active member with several partners gets just one chance this round.
function indexWeek(s: Snapshot, { selected }: Offers) {
  validateGraph(s.ids.length, s.edges, s.capacity);
  const active = new Set(s.ids);
  assert(active.size === s.ids.length && selected.length <= s.capacity);
  for (const id of active) assert(Number.isSafeInteger(id) && id >= 0);
  const eligible = new Set<number>();
  for (const { a, b } of s.edges) {
    eligible.add(s.ids[a]);
    eligible.add(s.ids[b]);
  }
  const served = new Set<number>();
  for (const { a, b } of selected) {
    const i = s.ids.indexOf(a),
      j = s.ids.indexOf(b);
    assert(
      s.edges.some((e) => e.a === Math.min(i, j) && e.b === Math.max(i, j)),
    );
    served.add(a);
    served.add(b);
  }
  assert.equal(served.size, 2 * selected.length);
  return { active, eligible, served };
}

// A member may open another claim when a recovery offer fails, but there
// cannot be two claims for the same person opening in the same round.
function indexRows(rows: Obligation[]) {
  const indexed = new Map<string, Obligation>();
  for (const r of rows) {
    const key = `${r.id}/${r.opened}`;
    assert(!indexed.has(key));
    assert(Number.isSafeInteger(r.id) && r.id >= 0);
    assert(Number.isSafeInteger(r.arrival) && r.arrival >= 0);
    assert(Number.isSafeInteger(r.opened) && r.opened >= r.arrival);
    assert.equal(r.due, r.opened + recoveryRounds);
    assert(Number.isSafeInteger(r.blocked) && r.blocked >= 0);
    if (r.status === "open") assert.equal(r.closed, undefined);
    else {
      assert(r.status === "offered" || r.status === "withdrawn");
      assert(
        r.closed !== undefined &&
          Number.isSafeInteger(r.closed) &&
          r.closed > r.opened,
      );
      assert.equal(r.closed - r.opened - 1, r.absent + r.noEdge + r.blocked);
      assert.equal(r.escalated, r.closed > r.due);
    }
    indexed.set(key, r);
  }
  return indexed;
}

// Build this once per completed trajectory and reuse it for each subgroup.
// The opening round never counts. A withdrawal happens before selection.
export function clockAuditor(decisions: Snapshot[], rounds: Offers[]) {
  assert.equal(decisions.length, rounds.length);
  const weeks = decisions.map((s, i) => {
    assert.equal(s.week, i);
    return indexWeek(s, rounds[i]);
  });
  return (rows: Obligation[]) => {
    const counts = {
      opened: rows.length,
      delivered: 0,
      shifted: 0,
      withdrawn: 0,
      unresolved: 0,
      calendarOnTime: 0,
      calendarLate: 0,
      calendarOverdue: 0,
      calendarWithdrawnLate: 0,
      calendarEscalated: 0,
      calendarPending: 0,
      eligibleOnTime: 0,
      eligibleLate: 0,
      eligibleOverdue: 0,
      eligibleWithdrawnLate: 0,
      eligibleEscalated: 0,
      eligiblePending: 0,
      noChance: 0,
      oneChance: 0,
      calendarLateButEligibleOnTime: 0,
      calendarEscalatedNoChance: 0,
      calendarEscalatedOneChance: 0,
      eligibleRounds: 0,
      elapsedToOffer: 0,
      absent: 0,
      noEdge: 0,
      blocked: 0,
    };
    const claims = indexRows(rows);
    for (const r of claims.values()) {
      const { id, opened, closed, due } = r;
      assert(weeks[opened]?.eligible.has(id));
      assert.equal(
        weeks[opened].served.has(id),
        r.reason === "cancelled" ||
          r.reason === "noShow" ||
          r.reason === "failedShift",
      );
      const end = closed ?? weeks.length;
      if (closed !== undefined) assert(closed < weeks.length);
      let absent = 0,
        noEdge = 0,
        blocked = 0,
        byDeadline = 0;
      for (let t = opened + 1; t < end; t++) {
        const w = weeks[t];
        // An overlapping opening would count the same future offer twice.
        assert(!claims.has(`${id}/${t}`));
        assert(!w.served.has(id));
        if (!w.active.has(id)) absent++;
        else if (!w.eligible.has(id)) noEdge++;
        else {
          blocked++;
          if (t <= due) byDeadline++;
        }
      }
      assert.equal(r.absent, absent);
      assert.equal(r.noEdge, noEdge);
      assert.equal(r.blocked, blocked);
      counts.absent += absent;
      counts.noEdge += noEdge;
      counts.blocked += blocked;
      const calendarMiss = end > due;
      // Two unserved eligible rounds exhaust the target. A delivery on
      // the second chance has only one earlier miss and remains timely.
      const eligibleMiss = blocked >= recoveryRounds;
      assert.equal(r.escalated, calendarMiss);
      if (calendarMiss) {
        counts.calendarEscalated++;
        counts.calendarEscalatedNoChance += Number(byDeadline === 0);
        counts.calendarEscalatedOneChance += Number(byDeadline === 1);
      }
      if (eligibleMiss) counts.eligibleEscalated++;
      if (r.status === "offered") {
        assert(weeks[end].served.has(id));
        counts.delivered++;
        counts.shifted += Number(r.shifted === true);
        counts.elapsedToOffer += end - opened;
        if (calendarMiss) counts.calendarLate++;
        else counts.calendarOnTime++;
        if (eligibleMiss) counts.eligibleLate++;
        else counts.eligibleOnTime++;
        counts.calendarLateButEligibleOnTime += Number(
          calendarMiss && !eligibleMiss,
        );
      } else if (r.status === "withdrawn") {
        for (let t = end; t < weeks.length; t++)
          assert(!weeks[t].active.has(id));
        counts.withdrawn++;
        counts.calendarWithdrawnLate += Number(calendarMiss);
        counts.eligibleWithdrawnLate += Number(eligibleMiss);
      } else {
        counts.unresolved++;
        if (calendarMiss) counts.calendarOverdue++;
        else counts.calendarPending++;
        if (eligibleMiss) counts.eligibleOverdue++;
        else counts.eligiblePending++;
        counts.noChance += Number(blocked === 0);
        counts.oneChance += Number(blocked === 1);
      }
    }
    counts.eligibleRounds = counts.blocked + counts.delivered;
    return counts;
  };
}

export function clockAudit(
  rows: Obligation[],
  decisions: Snapshot[],
  rounds: Offers[],
) {
  return clockAuditor(decisions, rounds)(rows);
}

const offer = (r: Obligation) =>
  r.status === "offered" && r.closed !== undefined ? r.closed : Infinity;

// Compare previously audited ledgers. Changed eligibility can move an
// identical delivery inside or outside the target without changing its date.
export function commonClocks(base: Obligation[], trial: Obligation[]) {
  const counts = {
    common: 0,
    earlier: 0,
    later: 0,
    addedDelivery: 0,
    missedDelivery: 0,
    addedCalendarOnTime: 0,
    missedCalendarOnTime: 0,
    addedEligibleOnTime: 0,
    missedEligibleOnTime: 0,
    eligibleGainWithoutEarlierOffer: 0,
    eligibleLossWithoutLaterOffer: 0,
  };
  const candidate = indexRows(trial);
  for (const [key, b] of indexRows(base)) {
    const r = candidate.get(key);
    if (!r || r.reason !== b.reason) continue;
    assert.equal(r.arrival, b.arrival);
    assert.equal(r.oneWindow, b.oneWindow);
    counts.common++;
    const x = offer(b),
      y = offer(r);
    counts.earlier += Number(y < x);
    counts.later += Number(y > x);
    counts.addedDelivery += Number(x === Infinity && y !== Infinity);
    counts.missedDelivery += Number(x !== Infinity && y === Infinity);
    counts.addedCalendarOnTime += Number(x > b.due && y <= r.due);
    counts.missedCalendarOnTime += Number(x <= b.due && y > r.due);
    const prior = x !== Infinity && b.blocked < recoveryRounds;
    const now = y !== Infinity && r.blocked < recoveryRounds;
    if (now && !prior) {
      counts.addedEligibleOnTime++;
      counts.eligibleGainWithoutEarlierOffer += Number(y >= x);
    }
    if (prior && !now) {
      counts.missedEligibleOnTime++;
      counts.eligibleLossWithoutLaterOffer += Number(y <= x);
    }
  }
  return counts;
}
