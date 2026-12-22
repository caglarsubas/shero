import { maximum, type Pair } from "./allocator";
import type { Snapshot } from "./dynamic";
import { shiftExposure } from "./shift-protection";

// Local queue order, captured before the decision. Offered refers only
// to earlier weeks, readiness to the current forecast of renewal.
export type OpportunitySignal = {
  arrival: number;
  oneWindow: boolean;
  readiness: number;
  offered: boolean;
};

export const featureNames = [
  "meeting",
  "remainingIntake",
  "endpointInWindow",
  "endpointLater",
  "endpointOneWindow",
  "endpointUnoffered",
  "endpointReadiness",
  "endpointJointReadiness",
  "endpointScarcity",
  "laterUnoffered",
  "laterDeadline",
  "laterOneWindow",
  "laterIsolated",
  "affectedNeighbors",
  "affectedLater",
  "affectedFragile",
  "residualCapacity",
  "competingClaims",
];

const probability = (p: number) => Number.isFinite(p) && p >= 0 && p <= 1;
// Four pairs or eight people fill the largest staffed week.
const pressure = (count: number, limit = 4) => Math.min(count / limit, 1);

export function shiftFeatures(
  s: Snapshot,
  ordinary: Pair[],
  extra: Pair,
  people: OpportunitySignal[],
  meeting: number,
): number[] {
  if (!Number.isInteger(s?.week) || s.week < 0 || s.week > 7)
    throw new Error("INVALID_WEEK");
  if (
    !Array.isArray(people) ||
    people.length !== s.ids?.length ||
    !probability(meeting)
  )
    throw new Error("INVALID_SIGNALS");
  for (const p of people) {
    if (
      !Number.isInteger(p?.arrival) ||
      p.arrival < 0 ||
      p.arrival > s.week ||
      !probability(p.readiness) ||
      typeof p.oneWindow !== "boolean" ||
      typeof p.offered !== "boolean"
    )
      throw new Error("INVALID_SIGNALS");
  }

  // A risk estimate applies only after the ordinary protection checks.
  const { affected, capacityLoss, stranded, jointLoss } = shiftExposure(
    s,
    ordinary,
    extra,
  );
  const taken = new Set(ordinary.flatMap(({ a, b }) => [a, b]));
  if (
    capacityLoss ||
    stranded.length ||
    jointLoss.length ||
    s.reference.some(({ a, b }) => !taken.has(a) || !taken.has(b)) ||
    s.deferred.some((i) => !taken.has(i))
  )
    throw new Error("UNPROTECTED_SHIFT");

  // Calculate scarcity for the proposed pair before the extra review.
  // Everyone else competes for the graph left after all offers.
  const recipients = [extra.a, extra.b];
  const before = people.map(() => 0);
  const after = people.map(() => 0);
  const remaining = s.edges.filter(({ a, b }) => {
    if (taken.has(a) || taken.has(b)) return false;
    before[a]++;
    before[b]++;
    if (recipients.includes(a) || recipients.includes(b)) return false;
    after[a]++;
    after[b]++;
    return true;
  });
  const age = (i: number) => s.week - people[i].arrival;
  const later = (i: number) => people[i].arrival > 0 && age(i) < 4;
  const unoffered = people.flatMap((p, i) =>
    later(i) && !p.offered && !taken.has(i) && !recipients.includes(i)
      ? [i]
      : [],
  );
  const [x, y] = recipients.map((i) => people[i]);
  return [
    meeting,
    (7 - s.week) / 7,
    recipients.filter((i) => age(i) < 4).length / 2,
    recipients.filter(later).length / 2,
    recipients.filter((i) => people[i].oneWindow).length / 2,
    recipients.filter((i) => !people[i].offered).length / 2,
    (x.readiness + y.readiness) / 2,
    x.readiness * y.readiness,
    (1 / before[extra.a] + 1 / before[extra.b]) / 2,
    pressure(unoffered.length, 8),
    pressure(unoffered.filter((i) => age(i) >= 2).length),
    pressure(unoffered.filter((i) => people[i].oneWindow).length),
    pressure(unoffered.filter((i) => after[i] === 0).length, 8),
    pressure(affected.length),
    pressure(affected.filter(later).length),
    pressure(affected.filter((i) => after[i] === 1).length),
    pressure(maximum(people.length, remaining)),
    pressure(people.filter((p, i) => p.offered && after[i] > 0).length, 8),
  ];
}
