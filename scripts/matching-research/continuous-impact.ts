import assert from "node:assert/strict";
import type { replay } from "./dynamic";
import type { Assignment } from "./shared-replay";

type History = ReturnType<typeof replay>;
export const trajectoryHeads = [
  "offer",
  "meeting",
  "access",
  "repeat",
] as const;
export type LossHead = (typeof trajectoryHeads)[number];
export type Scores = Record<LossHead, number>;

function dates(history: History) {
  const offers = history.first.map(() => new Set<number>());
  for (const [week, r] of history.rounds.entries())
    for (const { a, b } of r.selected)
      for (const id of [a, b]) {
        assert(!offers[id].has(week));
        offers[id].add(week);
      }
  return offers;
}
function empty() {
  return {
    people: 0,
    offered28: 0,
    met28: 0,
    gainMeeting: 0,
    lostMeeting: 0,
    gainOffer: 0,
    lostOffer: 0,
    missingWeeks: 0,
    missingPeople: 0,
    repeated: 0,
    unrecovered: 0,
  };
}
// Include every enrolled person through the intervention period. Follow
// even a last-week arrival for four weeks. Nobody exits a denominator
// because they declined, were never ready again or withdrew.
export function streamImpact(
  assignment: Assignment,
  activeWeeks: number,
  baseline: History,
  trial: History,
) {
  const { tape, context } = assignment.world.pool.w;
  const length = tape.weeks.length;
  if (
    !Number.isSafeInteger(activeWeeks) ||
    activeWeeks < 1 ||
    activeWeeks + 3 > length ||
    [baseline, trial].some(
      (h) =>
        h.rounds.length !== length || h.first.length !== tape.arrival.length,
    )
  )
    throw new Error("INVALID_HORIZON");
  const before = dates(baseline),
    after = dates(trial);
  const groups = {
    all: empty(),
    later: empty(),
    oneWindow: empty(),
    both: empty(),
    afterEleven: empty(),
  };
  // Entrants after outreach closes can still be affected. Audit them
  // separately, keeping incomplete 28-day windows out of deadline rates.
  const tail = {
    people: 0,
    mature: 0,
    missed: 0,
    repeated: 0,
    partialRepeated: 0,
    offerLost: 0,
    meetingLost: 0,
    offerGained: 0,
    meetingGained: 0,
  };
  let witness:
    { id: number; lost: number[]; received: number[]; met: number } | undefined;
  for (const [id, arrival] of tape.arrival.entries()) {
    const by28 = (t: number) => t >= arrival && t < arrival + 4;
    const losses = [...before[id]].filter(
      (t) =>
        !after[id].has(t) &&
        (trial.completed[id] === -1 || trial.completed[id] > t),
    );
    const first = by28(trial.first[id]),
      met = by28(trial.completed[id]),
      had = by28(baseline.first[id]),
      was = by28(baseline.completed[id]);
    const repeated = losses.length >= 2;
    if (arrival >= activeWeeks) {
      tail.people++;
      tail.missed += Number(losses.length > 0);
      tail.repeated += Number(repeated);
      if (arrival + 4 <= length) {
        tail.mature++;
        tail.offerLost += Number(had && !first);
        tail.meetingLost += Number(was && !met);
        tail.offerGained += Number(!had && first);
        tail.meetingGained += Number(!was && met);
      } else tail.partialRepeated += Number(repeated);
      continue;
    }
    if (repeated && !witness)
      witness = {
        id,
        lost: losses,
        received: [...after[id]],
        met: trial.completed[id],
      };
    const one = context[id].constrained;
    const include = [groups.all];
    if (arrival > 0) include.push(groups.later);
    if (one) include.push(groups.oneWindow);
    if (one && arrival > 0) include.push(groups.both);
    if (arrival >= 11) include.push(groups.afterEleven);
    for (const g of include) {
      g.people++;
      g.offered28 += Number(first);
      g.met28 += Number(met);
      g.gainMeeting += Number(!was && met);
      g.lostMeeting += Number(was && !met);
      g.gainOffer += Number(!had && first);
      g.lostOffer += Number(had && !first);
      g.missingWeeks += losses.length;
      g.missingPeople += Number(losses.length > 0);
      g.repeated += Number(repeated);
      g.unrecovered += Number(
        repeated && ![...after[id]].some((t) => t > losses[losses.length - 1]),
      );
    }
  }
  const { all, later, oneWindow } = groups;
  const loss: Scores = {
    offer: Number(all.lostOffer > 0),
    meeting: Number(all.lostMeeting > 0),
    access: Number(
      later.lostOffer +
        later.lostMeeting +
        oneWindow.lostOffer +
        oneWindow.lostMeeting >
        0,
    ),
    repeat: Number(all.repeated > 0),
  };
  return { groups, loss, witness, tail };
}
