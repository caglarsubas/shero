import { replay } from "./dynamic";
import {
  signals,
  uncertainSchedule,
  type Signal,
} from "./uncertainty-fixtures";

type Counts = { offered: number; cancelled: number };
export type Calibrator = {
  firstPool: number;
  runs: number;
  bins: (Counts & { probability: number })[];
};

// Disjoint training ranges for the pilot and the larger fit. Neither may
// overlap a validation pool, even when fitting a smaller sample.
function checkRange(firstPool: number, runs: number) {
  if (
    !Number.isSafeInteger(firstPool) ||
    !Number.isSafeInteger(runs) ||
    runs < 1 ||
    !(
      (firstPool >= 1000 && firstPool + runs <= 1400) ||
      (firstPool >= 4000 && firstPool + runs <= 8000)
    )
  )
    throw new Error("INVALID_TRAINING_RANGE");
}

function constrained(s: Signal) {
  if (
    !s ||
    !Number.isInteger(s.group) ||
    s.group < 0 ||
    s.group >= 8 ||
    typeof s.constrained !== "boolean"
  )
    throw new Error("INVALID_SIGNALS");
  return Number(s.constrained);
}

// Even bins span different groups. Odd bins have a shared group.
export function riskBin(a: Signal, b: Signal): number {
  return 2 * (constrained(a) + constrained(b)) + Number(a.group === b.group);
}

// Beta(1,1) posterior mean. Borrow all training offers for an unseen bin.
// If no offers were observed anywhere, the prior alone gives 1/2.
function estimate(bin: Counts, pooled: Counts) {
  const { offered, cancelled } = bin.offered ? bin : pooled;
  return (cancelled + 1) / (offered + 2);
}

function totals(bins: Counts[], runs: number): Counts {
  if (!Array.isArray(bins) || bins.length !== 6)
    throw new Error("INVALID_CALIBRATOR");
  let offered = 0,
    cancelled = 0;
  for (const bin of bins) {
    if (
      !bin ||
      !Number.isSafeInteger(bin.offered) ||
      !Number.isSafeInteger(bin.cancelled) ||
      bin.cancelled < 0 ||
      bin.cancelled > bin.offered
    )
      throw new Error("INVALID_CALIBRATOR");
    offered += bin.offered;
    cancelled += bin.cancelled;
  }
  if (offered > runs * 8 * 5) throw new Error("INVALID_CALIBRATOR");
  return { offered, cancelled };
}

export function fitCalibrator(firstPool = 4000, runs = 4000): Calibrator {
  checkRange(firstPool, runs);
  const counts = Array.from({ length: 6 }, () => ({
    offered: 0,
    cancelled: 0,
  }));
  for (let index = firstPool; index < firstPool + runs; index++) {
    const people = signals(index);
    const { rounds } = replay(
      uncertainSchedule(index, "correlated", true),
      5,
      (s) => s.reference,
    );
    // Count each offered pair once using replay's stable IDs. An offer
    // cancelled by both members still has just one observed outcome.
    for (const { selected, cancelled } of rounds) {
      for (const { a, b } of selected)
        counts[riskBin(people[a], people[b])].offered++;
      for (const { a, b } of cancelled)
        counts[riskBin(people[a], people[b])].cancelled++;
    }
  }
  const pooled = totals(counts, runs);
  const bins = counts.map((bin) => ({
    ...bin,
    probability: estimate(bin, pooled),
  }));
  return { firstPool, runs, bins };
}

export function validateCalibrator(model: Calibrator): void {
  if (!model) throw new Error("INVALID_CALIBRATOR");
  checkRange(model.firstPool, model.runs);
  const pooled = totals(model.bins, model.runs);
  for (const bin of model.bins)
    if (bin.probability !== estimate(bin, pooled))
      throw new Error("INVALID_CALIBRATOR");
}

export function cancellationProbability(
  model: Calibrator,
  a: Signal,
  b: Signal,
): number {
  validateCalibrator(model);
  return model.bins[riskBin(a, b)].probability;
}
