import assert from "node:assert/strict";
import type { replay } from "./dynamic";
import { recoveryRounds, type Obligation } from "./recovery-obligations";

type History = ReturnType<typeof replay>;
type Contact = { id: number; week: number; opened: number };
const key = (r: Pick<Obligation, "id" | "opened">) => `${r.id}/${r.opened}`;
const by28 = (t: number, arrival: number) => t >= arrival && t < arrival + 4;
const delivery = (r: Obligation) =>
  r.status === "offered" ? (r.closed ?? Infinity) : Infinity;

// The clock audit verifies eligibility. Check the join to the replay here,
// including the case where a failed recovery opens the next claim that week.
function indexClaims(
  rows: Obligation[],
  h: History,
  members: Map<number, Obligation>,
) {
  assert.equal(h.first.length, h.completed.length);
  assert.equal(h.first.length, h.withdrawn.length);
  const index = new Map<string, Obligation>();
  const offers = h.rounds.map(
    (w) => new Set(w.selected.flatMap(({ a, b }) => [a, b])),
  );
  for (const r of rows) {
    const { id, opened, arrival, oneWindow, closed } = r;
    const previous = members.get(id);
    if (previous) {
      assert.equal(previous.arrival, arrival);
      assert.equal(previous.oneWindow, oneWindow);
    }
    members.set(id, r);
    assert(!index.has(key(r)));
    assert(Number.isInteger(id) && id >= 0 && id < h.first.length);
    assert(Number.isInteger(arrival) && arrival >= 0);
    assert(
      Number.isInteger(opened) && opened >= arrival && opened < offers.length,
    );
    assert.equal(r.due, opened + recoveryRounds);
    const end = closed ?? offers.length;
    assert.equal(closed === undefined, r.status === "open");
    assert(
      Number.isInteger(end) &&
        end > opened &&
        (closed === undefined || end < offers.length),
    );
    assert.equal(r.escalated, end > r.due);
    for (const n of [r.absent, r.noEdge, r.blocked])
      assert(Number.isInteger(n) && n >= 0);
    assert.equal(r.absent + r.noEdge + r.blocked, end - opened - 1);
    assert(h.completed[id] === -1 || h.completed[id] >= end);
    assert.equal(
      r.status === "withdrawn",
      h.withdrawn[id] !== -1 && h.withdrawn[id] <= end,
    );
    if (r.status === "withdrawn") assert.equal(h.withdrawn[id], end);
    assert.equal(offers[end]?.has(id) ?? false, r.status === "offered");
    index.set(key(r), r);
  }
  for (const { id, opened, closed } of rows) {
    for (let t = opened + 1; t < (closed ?? offers.length); t++) {
      assert(!offers[t].has(id) && !index.has(key({ id, opened: t })));
    }
  }
  return index;
}

function counts() {
  return {
    blocked: 0,
    baseDelivered: 0,
    baseOnTime: 0,
    baseDelivered28: 0,
    baseEscalated: 0,
    baseWithdrawn: 0,
    baseOpen: 0,
    baseOverdueOpen: 0,
    overdueCommon: 0,
    overdueContacted: 0,
    overdueDelivered: 0,
    overdueMet: 0,
    people: 0,
    baseOffered28: 0,
    trialOffered28: 0,
    gainedOffer28: 0,
    lostOffer28: 0,
    baseMet28: 0,
    trialMet28: 0,
    gainedMeeting28: 0,
    lostMeeting28: 0,
    common: 0,
    unmatched: 0,
    commonBaseDelivered: 0,
    commonBaseOnTime: 0,
    commonBaseDelivered28: 0,
    commonBaseEscalated: 0,
    trialDelivered: 0,
    trialOnTime: 0,
    trialDelivered28: 0,
    trialEscalated: 0,
    trialWithdrawn: 0,
    trialOpen: 0,
    earlier: 0,
    later: 0,
    addedDelivery: 0,
    missedDelivery: 0,
    addedOnTime: 0,
    missedOnTime: 0,
    addedDelivery28: 0,
    missedDelivery28: 0,
    contacted: 0,
    requests: 0,
    contactedPeople: 0,
    contactedMet28: 0,
    contactedDelivered: 0,
    contactedOnTime: 0,
    contactedDelivered28: 0,
    contactedEarlier: 0,
    contactedLater: 0,
    contactedAddedDelivery: 0,
    contactedMissedDelivery: 0,
  };
}

// Post-replay only. Freeze the cohort in the baseline, never conditioning
// inclusion on a trial response, a repeated blockage or even a trial claim.
// Member outcomes include unmatched openings. Claim deltas require identical
// opening week and cause, and use that claim's own subsequent offer.
export function renewalImpact(
  baseRows: Obligation[],
  trialRows: Obligation[],
  baseHistory: History,
  trialHistory: History,
  contacts: readonly Contact[],
) {
  assert.equal(baseHistory.rounds.length, trialHistory.rounds.length);
  assert.equal(baseHistory.first.length, trialHistory.first.length);
  const members = new Map<number, Obligation>();
  const baseline = indexClaims(baseRows, baseHistory, members);
  const trial = indexClaims(trialRows, trialHistory, members);
  const requests = new Map<string, number>();
  const weeks = new Set<string>();
  for (const c of contacts) {
    assert(Number.isInteger(c.id) && Number.isInteger(c.opened));
    const r = trial.get(key(c));
    assert(
      r &&
        Number.isInteger(c.week) &&
        c.week > r.opened &&
        c.week < trialHistory.rounds.length,
    );
    // A request precedes selection, but follows withdrawal.
    assert(
      c.week <= delivery(r) &&
        (r.status !== "withdrawn" || c.week < Number(r.closed)),
    );
    const slot = `${c.id}/${c.week}`;
    assert(!weeks.has(slot));
    weeks.add(slot);
    requests.set(key(c), (requests.get(key(c)) ?? 0) + 1);
  }

  const all = counts(),
    later = counts(),
    both = counts();
  const seen = new Set<number>(),
    targeted = new Set<number>();
  for (const [k, b] of baseline) {
    if (!b.absent && !b.noEdge) continue;
    const { id, arrival } = b;
    // A stricter subset still had no recovery at the end of observation,
    // despite having passed the calendar deadline. One such claim per person.
    const overdue = b.status === "open" && b.escalated;
    const groups =
      arrival === 0 ? [all] : b.oneWindow ? [all, later, both] : [all, later];
    const r = trial.get(k);
    const x = delivery(b);
    const n = requests.get(k) ?? 0;
    const first = !seen.has(id);
    seen.add(id);
    const common = r && r.reason === b.reason;
    const firstTarget = common && n > 0 && !targeted.has(id);
    if (firstTarget) targeted.add(id);
    for (const c of groups) {
      c.blocked++;
      c.baseDelivered += Number(x !== Infinity);
      c.baseOnTime += Number(x <= b.due);
      c.baseDelivered28 += Number(by28(x, arrival));
      c.baseEscalated += Number(b.escalated);
      c.baseWithdrawn += Number(b.status === "withdrawn");
      c.baseOpen += Number(b.status === "open");
      c.baseOverdueOpen += Number(overdue);
      if (first) {
        const hadOffer = by28(baseHistory.first[id], arrival),
          hasOffer = by28(trialHistory.first[id], arrival);
        const baseMet = by28(baseHistory.completed[id], arrival),
          trialMet = by28(trialHistory.completed[id], arrival);
        c.people++;
        c.baseOffered28 += Number(hadOffer);
        c.trialOffered28 += Number(hasOffer);
        c.gainedOffer28 += Number(!hadOffer && hasOffer);
        c.lostOffer28 += Number(hadOffer && !hasOffer);
        c.baseMet28 += Number(baseMet);
        c.trialMet28 += Number(trialMet);
        c.gainedMeeting28 += Number(!baseMet && trialMet);
        c.lostMeeting28 += Number(baseMet && !trialMet);
      }
      if (!common) {
        c.unmatched++;
        continue;
      }
      const y = delivery(r);
      const added = x === Infinity && y !== Infinity,
        missed = x !== Infinity && y === Infinity;
      c.common++;
      if (overdue) {
        c.overdueCommon++;
        c.overdueContacted += Number(n > 0);
        c.overdueDelivered += Number(y !== Infinity);
        // Count a meeting only on this recovery offer. A later reopened
        // obligation cannot give the original offer credit for a meeting.
        c.overdueMet += Number(trialHistory.completed[id] === y);
      }
      c.commonBaseDelivered += Number(x !== Infinity);
      c.commonBaseOnTime += Number(x <= b.due);
      c.commonBaseDelivered28 += Number(by28(x, arrival));
      c.commonBaseEscalated += Number(b.escalated);
      c.trialDelivered += Number(y !== Infinity);
      c.trialOnTime += Number(y <= r.due);
      c.trialDelivered28 += Number(by28(y, arrival));
      c.trialEscalated += Number(r.escalated);
      c.trialWithdrawn += Number(r.status === "withdrawn");
      c.trialOpen += Number(r.status === "open");
      // Infinity sorts missing service after any delivery. Gained offers
      // therefore count as earlier, and lost offers count as later.
      c.earlier += Number(y < x);
      c.later += Number(y > x);
      c.addedDelivery += Number(added);
      c.missedDelivery += Number(missed);
      c.addedOnTime += Number(x > b.due && y <= r.due);
      c.missedOnTime += Number(x <= b.due && y > r.due);
      c.addedDelivery28 += Number(!by28(x, arrival) && by28(y, arrival));
      c.missedDelivery28 += Number(by28(x, arrival) && !by28(y, arrival));
      if (!n) continue;
      c.contacted++;
      c.requests += n;
      c.contactedDelivered += Number(y !== Infinity);
      c.contactedOnTime += Number(y <= r.due);
      c.contactedDelivered28 += Number(by28(y, arrival));
      c.contactedEarlier += Number(y < x);
      c.contactedLater += Number(y > x);
      c.contactedAddedDelivery += Number(added);
      c.contactedMissedDelivery += Number(missed);
      if (firstTarget) {
        c.contactedPeople++;
        c.contactedMet28 += Number(by28(trialHistory.completed[id], arrival));
      }
    }
  }
  return { all, later, both };
}
