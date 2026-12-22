import { type Pair, validateGraph } from "./allocator";
import type { replay } from "./dynamic";

type History = ReturnType<typeof replay>;

// Round records use stable IDs even when the local queue changes order.
// Reconstruct first offers and meetings to catch misaligned outcome arrays.
function offerWeeks(arrival: number[], history: History) {
  const n = arrival.length;
  const { rounds, first, completed, withdrawn } = history;
  const key = ({ a, b }: Pair) => a * n + b;
  const used = new Set<number>();
  const offers = arrival.map(() => new Set<number>());
  const met = arrival.map(() => -1);
  for (const dates of [first, completed, withdrawn])
    if (!Array.isArray(dates) || dates.length !== n)
      throw new Error("INVALID_HISTORY");
  for (const [id, exit] of withdrawn.entries())
    if (
      exit !== -1 &&
      (!Number.isInteger(exit) || exit < arrival[id] || exit >= rounds.length)
    )
      throw new Error("INVALID_HISTORY");

  for (const [week, round] of rounds.entries()) {
    const { selected, cancelled, declined = [], noShow = [] } = round;
    if (
      ![selected, cancelled, declined, noShow].every(Array.isArray) ||
      selected.length > 5
    )
      throw new Error("INVALID_HISTORY");
    const failures = [...cancelled, ...declined, ...noShow];
    validateGraph(n, selected, 5);
    validateGraph(n, failures, 5);
    const failed = new Set(failures.map(key));
    for (const pair of selected) {
      const k = key(pair);
      if (used.has(k)) throw new Error("INVALID_HISTORY");
      used.add(k);
      const meeting = !failed.delete(k);
      for (const id of [pair.a, pair.b]) {
        if (
          week < arrival[id] ||
          (withdrawn[id] !== -1 && week >= withdrawn[id]) ||
          met[id] !== -1 ||
          offers[id].has(week)
        )
          throw new Error("INVALID_HISTORY");
        offers[id].add(week);
        if (meeting) met[id] = week;
      }
    }
    if (failed.size) throw new Error("INVALID_HISTORY");
  }
  for (const [id, weeks] of offers.entries())
    if (
      first[id] !== (weeks.values().next().value ?? -1) ||
      completed[id] !== met[id] ||
      (met[id] !== -1 && withdrawn[id] !== -1)
    )
      throw new Error("INVALID_HISTORY");
  return offers;
}

function empty() {
  return {
    entrants: 0,
    offered28: 0,
    met28: 0,
    gainedOffer: 0,
    lostOffer: 0,
    gainedMeeting: 0,
    lostMeeting: 0,
    delayedOffer: 0,
    recoveredOffer: 0,
    recoveredMeeting: 0,
    missingOfferWeeks: 0,
    missingPeople: 0,
    restoredPeople: 0,
  };
}

// Descriptive paired simulation counts. All entrants, including withdrawals,
// remain in their overlapping groups. Recovery is observed through replay end.
export function shiftImpact(
  arrival: number[],
  oneWindow: boolean[],
  baseline: History,
  trial: History,
) {
  if (
    !Array.isArray(arrival) ||
    !Array.isArray(oneWindow) ||
    arrival.length !== oneWindow.length ||
    Array.from(oneWindow).some((one) => typeof one !== "boolean")
  )
    throw new Error("INVALID_COHORT");
  if (
    !Array.isArray(baseline?.rounds) ||
    !Array.isArray(trial?.rounds) ||
    baseline.rounds.length !== trial.rounds.length ||
    !trial.rounds.length ||
    Array.from(arrival).some(
      (start) =>
        !Number.isInteger(start) ||
        start < 0 ||
        start + 4 > trial.rounds.length,
    )
  )
    throw new Error("INVALID_HORIZON");

  const before = offerWeeks(arrival, baseline);
  const after = offerWeeks(arrival, trial);
  const result = {
    all: empty(),
    later: empty(),
    oneWindow: empty(),
    both: empty(),
    finalIntake: empty(),
  };
  for (const [id, start] of arrival.entries()) {
    const inside = (week: number) => week >= start && week < start + 4;
    const offered = inside(trial.first[id]);
    const met = inside(trial.completed[id]);
    const hadOffer = inside(baseline.first[id]);
    const hadMeeting = inside(baseline.completed[id]);
    const lostOffer = hadOffer && !offered;
    const lostMeeting = hadMeeting && !met;

    // Comparing person-weeks counts same-week partner changes as retained.
    // A failed offer keeps someone eligible for later comparisons.
    let missing = 0,
      earliest = Infinity;
    for (const week of before[id]) {
      if (after[id].has(week)) continue;
      if (trial.completed[id] !== -1 && trial.completed[id] < week) continue;
      missing++;
      earliest = Math.min(earliest, week);
    }
    const restored =
      missing > 0 && [...after[id]].some((week) => week > earliest);
    const groups = [result.all];
    if (start > 0) groups.push(result.later);
    if (oneWindow[id]) groups.push(result.oneWindow);
    if (start > 0 && oneWindow[id]) groups.push(result.both);
    if (start >= 5) groups.push(result.finalIntake);
    for (const g of groups) {
      g.entrants++;
      g.offered28 += Number(offered);
      g.met28 += Number(met);
      g.gainedOffer += Number(!hadOffer && offered);
      g.lostOffer += Number(lostOffer);
      g.gainedMeeting += Number(!hadMeeting && met);
      g.lostMeeting += Number(lostMeeting);
      g.delayedOffer += Number(
        hadOffer && offered && trial.first[id] > baseline.first[id],
      );
      g.recoveredOffer += Number(lostOffer && trial.first[id] >= start + 4);
      g.recoveredMeeting += Number(
        lostMeeting && trial.completed[id] >= start + 4,
      );
      g.missingOfferWeeks += missing;
      g.missingPeople += Number(missing > 0);
      g.restoredPeople += Number(restored);
    }
  }
  return result;
}
