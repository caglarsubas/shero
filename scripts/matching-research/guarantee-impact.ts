import type { replay } from "./dynamic";
import { shiftImpact } from "./shift-impact";

type History = ReturnType<typeof replay>;

function empty() {
  return {
    entrants: 0,
    offered28: 0,
    met28: 0,
    gainedOffer: 0,
    lostOffer: 0,
    restoredOffer: 0,
    persistentLossOffer: 0,
    newLossOffer: 0,
    retainedGainOffer: 0,
    droppedGainOffer: 0,
    newGainOffer: 0,
    gainedMeeting: 0,
    lostMeeting: 0,
    restoredMeeting: 0,
    persistentLossMeeting: 0,
    newLossMeeting: 0,
    retainedGainMeeting: 0,
    droppedGainMeeting: 0,
    newGainMeeting: 0,
    missingOfferWeeks: 0,
    recoveredOfferWeeks: 0,
    missingPeople: 0,
    recoveredPeople: 0,
    missingOfferWeeks28: 0,
    recoveredOfferWeeks28: 0,
    missingPeople28: 0,
    recoveredPeople28: 0,
    completedPeople28: 0,
  };
}

// Only the budget's first actual shifted review defines the subgroup.
// Until then every pair and outcome must match the fixed path. That week
// must add exactly one pair and preserve the ordinary offers and outcomes.
function checkFirstShift(
  fixed: History,
  budget: History,
  first: number | undefined,
) {
  if (
    first !== undefined &&
    (!Number.isInteger(first) ||
      first < 0 ||
      first > 7 ||
      first >= fixed.rounds.length)
  )
    throw new Error("INVALID_RELEASE");
  for (const [t, round] of fixed.rounds.entries()) {
    const other = budget.rounds[t];
    if (other.selected.length !== round.selected.length + Number(t === first))
      throw new Error("INVALID_RELEASE");
    for (const { a, b } of round.selected) {
      for (const k of [
        "selected",
        "declined",
        "cancelled",
        "noShow",
      ] as const) {
        const includes = (r: typeof round) =>
          r[k]?.some((p) => p.a === a && p.b === b) ?? false;
        if (includes(round) !== includes(other))
          throw new Error("INVALID_RELEASE");
      }
    }
    if (t === first) break;
  }
}

// Comparisons are offline only. All three histories have already closed.
// Missing weeks are measured against the adaptive budget. A later trial-only
// offer replaces at most one earlier missing week for this same member.
// Common weeks already have an offer on both paths, even if partners differ.
export function guaranteeImpact(
  arrival: number[],
  oneWindow: boolean[],
  fixed: History,
  budget: History,
  trial: History,
  firstShift: number | undefined,
) {
  // Validate all dates against stable-ID round records, including withdrawals.
  shiftImpact(arrival, oneWindow, fixed, budget);
  shiftImpact(arrival, oneWindow, budget, trial);
  checkFirstShift(fixed, budget, firstShift);

  const diff = arrival.map(() => new Int8Array(budget.rounds.length));
  for (const [t, round] of budget.rounds.entries()) {
    for (const { a, b } of round.selected) {
      diff[a][t]--;
      diff[b][t]--;
    }
    for (const { a, b } of trial.rounds[t].selected) {
      diff[a][t]++;
      diff[b][t]++;
    }
  }
  const result = {
    all: empty(),
    later: empty(),
    oneWindow: empty(),
    both: empty(),
    finalIntake: empty(),
    afterShift: empty(),
  };
  for (const [id, start] of arrival.entries()) {
    const groups = [result.all];
    if (start > 0) groups.push(result.later);
    if (oneWindow[id]) groups.push(result.oneWindow);
    if (start > 0 && oneWindow[id]) groups.push(result.both);
    if (start >= 5) groups.push(result.finalIntake);
    if (firstShift !== undefined && start > firstShift)
      groups.push(result.afterShift);

    const end = start + 4;
    const met = trial.completed[id];
    let missing = 0,
      recovered = 0,
      missing28 = 0,
      recovered28 = 0;
    for (let t = start; t < diff[id].length; t++) {
      // Once someone has met, they no longer need later offers.
      if (met !== -1 && t > met) break;
      if (diff[id][t] < 0) {
        missing++;
        if (t < end) missing28++;
      } else if (diff[id][t] > 0 && recovered < missing) {
        recovered++;
        if (t < end) recovered28++;
      }
    }
    for (const g of groups) {
      g.entrants++;
      g.missingOfferWeeks += missing;
      g.recoveredOfferWeeks += recovered;
      g.missingPeople += Number(missing > 0);
      g.recoveredPeople += Number(recovered > 0);
      g.missingOfferWeeks28 += missing28;
      g.recoveredOfferWeeks28 += recovered28;
      g.missingPeople28 += Number(missing28 > 0);
      g.recoveredPeople28 += Number(recovered28 > 0);
      g.completedPeople28 += Number(missing28 > 0 && met >= start && met < end);
    }

    // The six disjoint changes from the fixed path distinguish recoveries
    // of a particular person's loss from gains for a different person.
    for (const kind of ["Offer", "Meeting"] as const) {
      const key = kind === "Offer" ? "first" : "completed";
      const within = (h: History) => h[key][id] >= start && h[key][id] < end;
      const base = within(fixed),
        prior = within(budget),
        now = within(trial);
      for (const g of groups) {
        if (now) g[kind === "Offer" ? "offered28" : "met28"]++;
        if (base) {
          if (!now) g[`lost${kind}`]++;
          if (!prior && now) g[`restored${kind}`]++;
          if (!prior && !now) g[`persistentLoss${kind}`]++;
          if (prior && !now) g[`newLoss${kind}`]++;
        } else {
          if (now) g[`gained${kind}`]++;
          if (prior && now) g[`retainedGain${kind}`]++;
          if (prior && !now) g[`droppedGain${kind}`]++;
          if (!prior && now) g[`newGain${kind}`]++;
        }
      }
    }
  }
  return result;
}
