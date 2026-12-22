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
    gainedMeeting: 0,
    lostMeeting: 0,
    forgoneGainOffer: 0,
    recoveredGainOffer: 0,
    freshGainOffer: 0,
    restoredPersistentLossOffer: 0,
    restoredNewLossOffer: 0,
    droppedRetainedGainOffer: 0,
    droppedNewGainOffer: 0,
    reintroducedLossOffer: 0,
    newLossOffer: 0,
    gainedVsLossOnlyOffer: 0,
    lostVsLossOnlyOffer: 0,
    netVsLossOnlyOffer: 0,
    forgoneGainMeeting: 0,
    recoveredGainMeeting: 0,
    freshGainMeeting: 0,
    restoredPersistentLossMeeting: 0,
    restoredNewLossMeeting: 0,
    droppedRetainedGainMeeting: 0,
    droppedNewGainMeeting: 0,
    reintroducedLossMeeting: 0,
    newLossMeeting: 0,
    gainedVsLossOnlyMeeting: 0,
    lostVsLossOnlyMeeting: 0,
    netVsLossOnlyMeeting: 0,
  };
}

// The prior protected opening must extend the fixed batch by one, with
// identical offers up to then. Keep this boundary even if the trial waits.
function checkAnchor(
  fixed: History,
  previous: History,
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
    const prior = previous.rounds[t];
    if (prior.selected.length !== round.selected.length + Number(t === first))
      throw new Error("INVALID_RELEASE");
    for (const { a, b } of round.selected) {
      for (const key of [
        "selected",
        "cancelled",
        "declined",
        "noShow",
      ] as const) {
        const hasPair = (r: typeof round) =>
          r[key]?.some((p) => p.a === a && p.b === b) ?? false;
        if (hasPair(round) !== hasPair(prior))
          throw new Error("INVALID_RELEASE");
      }
    }
    if (t === first) break;
  }
}

// Offline only. Assess the same member's outcome within their own first
// four rounds on all four paths. A gain for someone else is not a recovery.
export function recoveryImpact(
  arrival: number[],
  oneWindow: boolean[],
  fixed: History,
  previous: History,
  lossOnly: History,
  trial: History,
  firstRelease: number | undefined,
) {
  // Validate every history against its own stable-ID offer and meeting log.
  shiftImpact(arrival, oneWindow, fixed, previous);
  shiftImpact(arrival, oneWindow, lossOnly, trial);
  if (fixed.rounds.length !== trial.rounds.length)
    throw new Error("INVALID_HORIZON");
  checkAnchor(fixed, previous, firstRelease);
  const result = {
    all: empty(),
    later: empty(),
    oneWindow: empty(),
    both: empty(),
    finalIntake: empty(),
    afterRelease: empty(),
  };
  for (const [id, start] of arrival.entries()) {
    const groups = [result.all];
    if (start > 0) groups.push(result.later);
    if (oneWindow[id]) groups.push(result.oneWindow);
    if (start > 0 && oneWindow[id]) groups.push(result.both);
    if (start >= 5) groups.push(result.finalIntake);
    if (firstRelease !== undefined && start > firstRelease)
      groups.push(result.afterRelease);
    for (const g of groups) g.entrants++;

    for (const kind of ["Offer", "Meeting"] as const) {
      const key = kind === "Offer" ? "first" : "completed";
      const within = (h: History) =>
        h[key][id] >= start && h[key][id] < start + 4;
      const base = within(fixed),
        prior = within(previous),
        guarded = within(lossOnly),
        now = within(trial);
      for (const g of groups) {
        if (now) g[kind === "Offer" ? "offered28" : "met28"]++;
        if (!base && now) g[`gained${kind}`]++;
        if (base && !now) g[`lost${kind}`]++;
        if (!base && prior && !guarded) g[`forgoneGain${kind}`]++;
        if (guarded === now) continue;

        // Each change relative to lossOnly belongs to exactly one cell,
        // determined by the fixed and protected-opening outcomes.
        if (now) {
          g[`gainedVsLossOnly${kind}`]++;
          g[`netVsLossOnly${kind}`]++;
          if (base) {
            if (prior) g[`restoredNewLoss${kind}`]++;
            else g[`restoredPersistentLoss${kind}`]++;
          } else if (prior) g[`recoveredGain${kind}`]++;
          else g[`freshGain${kind}`]++;
        } else {
          g[`lostVsLossOnly${kind}`]++;
          g[`netVsLossOnly${kind}`]--;
          if (base) {
            if (prior) g[`newLoss${kind}`]++;
            else g[`reintroducedLoss${kind}`]++;
          } else if (prior) g[`droppedRetainedGain${kind}`]++;
          else g[`droppedNewGain${kind}`]++;
        }
      }
    }
  }
  return result;
}
