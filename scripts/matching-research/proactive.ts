import { weakerFit } from "./hybrid";
import { survivesWithdrawals } from "./opportunity";
import { byWait, maximum, waitReference, type Pair } from "./allocator";
import { riskBin, type Calibrator } from "./calibration";
import type { Snapshot } from "./dynamic";
import { reciprocal, type Member } from "./preferences";
import { protectedMatching } from "./protected";
import type { Signal } from "./uncertainty-fixtures";
import type { OpportunityRecord } from "./underserved";

export type PriorityRule = {
  threshold?: number;
  population?: "missed" | "outside" | "oneWindow" | "includingGaps";
};

// A missed week is an observed feasible opportunity that did not lead to
// an offer. Actual calendar age is already protected by the hybrid solver.
// Optional comparison includes ready weeks without any legal partner.
export function opportunityCredits(
  prior: readonly OpportunityRecord[],
  signals: readonly Signal[],
  { threshold = 2, population = "missed" }: PriorityRule = {},
) {
  if (
    !Number.isSafeInteger(threshold) ||
    threshold < 1 ||
    !["missed", "outside", "oneWindow", "includingGaps"].includes(population)
  )
    throw new Error("INVALID_PRIORITY_RULE");
  if (
    !Array.isArray(prior) ||
    !Array.isArray(signals) ||
    prior.length !== signals.length
  )
    throw new Error("INVALID_HISTORY");
  return Array.from(prior, (p, i) => {
    if (
      !p ||
      ![p.misses, p.outside, p.noOption].every(
        (v) => Number.isSafeInteger(v) && v >= 0,
      ) ||
      p.outside > p.misses ||
      !Number.isSafeInteger(p.misses + p.noOption) ||
      typeof signals[i]?.constrained !== "boolean"
    )
      throw new Error("INVALID_HISTORY");
    const count =
      population === "outside"
        ? p.outside
        : population === "includingGaps"
          ? p.misses + p.noOption
          : p.misses;
    if (
      count < threshold ||
      (population === "oneWindow" && !signals[i].constrained)
    )
      return 0;
    return Math.min(count, 100);
  });
}

export function proactiveMatching(
  s: Snapshot,
  members: Member[],
  now: number,
  signals: readonly Signal[],
  model: Calibrator,
  prior: readonly OpportunityRecord[],
  rule: PriorityRule = {},
  rankingCancellation?: readonly number[],
) {
  return protectedMatching(s, members, now, signals, model, {
    opportunity: opportunityCredits(prior, signals, rule),
    rankingCancellation,
  });
}

// Compare two fully constrained decisions on the same visible graph. A
// floating slot is useful only when it serves an extra repeat miss without
// taking an opportunity from another repeat miss. No outcomes are consulted.
export function reachesAnother(
  s: Snapshot,
  prior: readonly OpportunityRecord[],
  choose: (snapshot: Snapshot) => Pair[],
): boolean {
  if (s.capacity >= 5 || s.reference.length < s.capacity) return false;
  const targets = new Set(prior.flatMap((p, i) => (p.outside >= 2 ? [i] : [])));
  if (!targets.size) return false;
  const ids = (pairs: Pair[]) => new Set(pairs.flatMap(({ a, b }) => [a, b]));
  const capacity = s.capacity + 1;
  const { batch } = waitReference(s.ids.length, s.edges, capacity);
  if (batch.length !== capacity) return false;
  const before = ids(choose(s));
  const after = ids(choose({ ...s, capacity, reference: batch }));
  let added = false;
  for (const i of targets) {
    if (before.has(i) && !after.has(i)) return false;
    if (!before.has(i) && after.has(i)) added = true;
  }
  return added;
}

// Fixed, known planning horizon and identical total staffing for the timing
// comparison. Release remaining slots at the deadline even if unused.
export function floatingSlots(
  weeks: number,
  budget: number,
  reaches: (base: Snapshot) => boolean,
) {
  if (
    !Number.isSafeInteger(weeks) ||
    weeks < 1 ||
    !Number.isSafeInteger(budget) ||
    budget < 0 ||
    budget > weeks
  )
    throw new Error("INVALID_BUDGET");
  let next = 0,
    remaining = budget;
  return (s: Snapshot) => {
    if (s.week !== next || next >= weeks) throw new Error("INVALID_WEEK");
    const use = remaining > 0 && (remaining === weeks - next || reaches(s));
    if (use) remaining--;
    next++;
    return use;
  };
}

// Exploratory treatment of one transferred review slot. The full ordinary
// wait reference is still used for auditing. Keep the regular reference
// prefix, including every pairing, and allow a different final pair only
// when it brings in a repeat outsider. Keep credited and deferred
// places. The risk floor applies to single-window people.
export function targetedReview(
  s: Snapshot,
  members: Member[],
  now: number,
  signals: readonly Signal[],
  model: Calibrator,
  prior: readonly OpportunityRecord[],
  protectTwo = true,
): Pair[] {
  const ordinary = proactiveMatching(s, members, now, signals, model, prior);
  const n = s.ids.length;
  const { max, batch } = waitReference(n, s.edges, s.capacity);
  if (batch.length !== s.capacity || batch.length < 2 || s.deferred.length)
    return ordinary;
  const people = (pairs: Pair[]) =>
    new Set(pairs.flatMap(({ a, b }) => [a, b]));
  const reference = people(batch);
  const already = people(ordinary);
  // Do not displace someone whom the standard optimizer would bring in.
  if ([...already].some((i) => !reference.has(i))) return ordinary;
  const prefix = batch.slice(0, -1);
  const last = batch[batch.length - 1];
  const fixed = people(prefix);
  const residual = s.edges.filter((e) => !fixed.has(e.a) && !fixed.has(e.b));
  const risk = ({ a, b }: Pair) =>
    model.bins[riskBin(signals[a], signals[b])].probability;
  const pairFit = ({ a, b }: Pair) =>
    weakerFit(reciprocal(members[a], members[b], now));
  if (batch.some((e) => pairFit(e) === null)) return ordinary;
  const credit = (i: number) =>
    !reference.has(i) && prior[i].outside >= 2 ? prior[i].outside : 0;
  let best = ordinary,
    high = 0,
    value = -1;
  for (const e of [...residual].sort(byWait)) {
    const { a, b } = e;
    const score = credit(a) + credit(b);
    if (!score || score < high) continue;
    const f = pairFit(e);
    if (f === null) continue;
    const removed = [last.a, last.b].filter((i) => i !== a && i !== b);
    if (
      removed.some(
        (i) =>
          signals[i].constrained ||
          prior[i].misses >= 2 ||
          s.edges.filter((x) => x.a === i || x.b === i).length <= 1,
      )
    )
      continue;
    if (
      [last.a, last.b].some((i) => signals[i].constrained) &&
      risk(e) > risk(last)
    )
      continue;
    const rest = residual.filter(
      (x) => x.a !== a && x.b !== a && x.a !== b && x.b !== b,
    );
    if (
      maximum(n, rest) !== max - batch.length ||
      !survivesWithdrawals(n, rest, removed, protectTwo ? 2 : 0)
    )
      continue;
    const quality = ((1 - risk(e)) * (1 + f)) / 2;
    if (score > high || quality > value) {
      high = score;
      value = quality;
      best = [...prefix, { a, b }].sort(byWait);
    }
  }
  return best;
}
