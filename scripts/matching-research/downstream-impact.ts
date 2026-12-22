import type { replay } from "./dynamic";
import type { Release } from "./review-safeguards";
import { shiftImpact } from "./shift-impact";

type History = ReturnType<typeof replay>;

function empty() {
  return {
    entrants: 0,
    afterReleaseEntrants: 0,
    previousLostOffer: 0,
    avoidedOffer: 0,
    persistedOffer: 0,
    newLossOffer: 0,
    newLossOfferPresent: 0,
    newLossOfferAfterRelease: 0,
    retainedGainOffer: 0,
    forgoneGainOffer: 0,
    newGainOffer: 0,
    retainedGainOfferAfterRelease: 0,
    forgoneGainOfferAfterRelease: 0,
    newGainOfferAfterRelease: 0,
    previousLostOfferAfterRelease: 0,
    previousLostOfferPresent: 0,
    avoidedOfferAfterRelease: 0,
    avoidedOfferPresent: 0,
    previousLostOfferOnRelease: 0,
    previousLostOfferDownstream: 0,
    avoidedOfferOnRelease: 0,
    avoidedOfferDownstream: 0,
    previousLostMeeting: 0,
    avoidedMeeting: 0,
    persistedMeeting: 0,
    newLossMeeting: 0,
    newLossMeetingPresent: 0,
    newLossMeetingAfterRelease: 0,
    retainedGainMeeting: 0,
    forgoneGainMeeting: 0,
    newGainMeeting: 0,
    retainedGainMeetingAfterRelease: 0,
    forgoneGainMeetingAfterRelease: 0,
    newGainMeetingAfterRelease: 0,
    previousLostMeetingAfterRelease: 0,
    previousLostMeetingPresent: 0,
    avoidedMeetingAfterRelease: 0,
    avoidedMeetingPresent: 0,
    previousLostMeetingOnRelease: 0,
    previousLostMeetingDownstream: 0,
    avoidedMeetingOnRelease: 0,
    avoidedMeetingDownstream: 0,
  };
}

// The first release is common to every trial comparison for a given pool.
// It belongs to the previous protected policy. Subsequent shifts may differ.
function firstRelease(
  arrival: number[],
  fixed: History,
  previous: History,
  releases: Release[],
) {
  if (!Array.isArray(releases)) throw new Error("INVALID_RELEASE");
  let last = -1;
  for (const r of releases) {
    if (
      !Number.isInteger(r?.week) ||
      r.week <= last ||
      r.week >= previous.rounds.length ||
      !Array.isArray(r.recipients) ||
      r.recipients.length !== 2 ||
      !Array.isArray(r.neighbors) ||
      new Set(r.neighbors).size !== r.neighbors.length
    )
      throw new Error("INVALID_RELEASE");
    const { selected } = previous.rounds[r.week];
    const [i, j] = r.recipients;
    if (
      !selected.some(({ a, b }) => (a === i && b === j) || (a === j && b === i))
    )
      throw new Error("INVALID_RELEASE");
    // At the first release the ordinary offers are still common to
    // both paths. Subsequent releases see a potentially different queue.
    if (last === -1) {
      const ordinary = selected.filter(({ a, b }) => a !== i && b !== i);
      const expected = fixed.rounds[r.week].selected;
      if (
        ordinary.length !== expected.length ||
        ordinary.some(
          ({ a, b }) => !expected.some((p) => p.a === a && p.b === b),
        )
      )
        throw new Error("INVALID_RELEASE");
    }
    for (const id of r.neighbors) {
      if (
        !Number.isInteger(id) ||
        id < 0 ||
        id >= arrival.length ||
        arrival[id] > r.week ||
        selected.some(({ a, b }) => a === id || b === id) ||
        (previous.completed[id] !== -1 && previous.completed[id] <= r.week) ||
        (previous.withdrawn[id] !== -1 && previous.withdrawn[id] <= r.week)
      )
        throw new Error("INVALID_RELEASE");
    }
    last = r.week;
  }
  return releases[0]?.week ?? Infinity;
}

// Record the first difference in a person's offers, including a partner
// substitution without a lost shortlist place. Comparisons use stable IDs.
function firstChanges(fixed: History, previous: History, first: number) {
  const changes = fixed.first.map(() => Infinity);
  for (const [t, round] of fixed.rounds.entries()) {
    const before = round.selected;
    const after = previous.rounds[t].selected;
    for (const [batch, other] of [
      [before, after],
      [after, before],
    ]) {
      for (const { a, b } of batch) {
        if (other.some((p) => p.a === a && p.b === b)) continue;
        if (t < first) throw new Error("INVALID_RELEASE");
        if (changes[a] === Infinity) changes[a] = t;
        if (changes[b] === Infinity) changes[b] = t;
      }
    }
  }
  return changes;
}

// Offline, three-way comparison. The two splits of previous losses answer
// different questions. Was the member present when the first extra pair was
// offered? Did their own first offer difference begin then or a later week?
// Neither timing comparison identifies which action caused the loss.
export function downstreamImpact(
  arrival: number[],
  oneWindow: boolean[],
  fixed: History,
  previous: History,
  trial: History,
  releases: Release[],
) {
  // Reuse the replay audit's full horizon and event consistency checks.
  shiftImpact(arrival, oneWindow, fixed, previous);
  shiftImpact(arrival, oneWindow, fixed, trial);
  const first = firstRelease(arrival, fixed, previous, releases);
  const changes = firstChanges(fixed, previous, first);
  const result = {
    all: empty(),
    later: empty(),
    oneWindow: empty(),
    both: empty(),
    finalIntake: empty(),
  };
  for (const [id, start] of arrival.entries()) {
    const groups = [result.all];
    if (start > 0) groups.push(result.later);
    if (oneWindow[id]) groups.push(result.oneWindow);
    if (start > 0 && oneWindow[id]) groups.push(result.both);
    if (start >= 5) groups.push(result.finalIntake);

    // With no previous release, first is Infinity and everyone is in
    // the Present group, including people affected only under the trial.
    const entry = start > first ? "AfterRelease" : "Present";
    const divergence = changes[id] === first ? "OnRelease" : "Downstream";
    for (const group of groups) {
      group.entrants++;
      group.afterReleaseEntrants += Number(start > first);
    }
    for (const kind of ["Offer", "Meeting"] as const) {
      const key = kind === "Offer" ? "first" : "completed";
      const within = (history: History) => {
        const t = history[key][id];
        return start <= t && t < start + 4;
      };
      const base = within(fixed),
        old = within(previous),
        now = within(trial);
      if (base && !old && changes[id] >= start + 4)
        throw new Error("INCONSISTENT_LOSS");
      for (const g of groups) {
        if (base && !old) {
          g[`previousLost${kind}`]++;
          g[`previousLost${kind}${entry}`]++;
          g[`previousLost${kind}${divergence}`]++;
          if (now) {
            g[`avoided${kind}`]++;
            g[`avoided${kind}${entry}`]++;
            g[`avoided${kind}${divergence}`]++;
          } else g[`persisted${kind}`]++;
        } else if (base && !now) {
          g[`newLoss${kind}`]++;
          g[`newLoss${kind}${entry}`]++;
        } else if (!base && (old || now)) {
          const gain = !old ? "newGain" : now ? "retainedGain" : "forgoneGain";
          g[`${gain}${kind}`]++;
          if (start > first) g[`${gain}${kind}AfterRelease`]++;
        }
      }
    }
  }
  return result;
}
