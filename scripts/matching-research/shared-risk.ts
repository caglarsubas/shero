import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadRisk, riskBins, type LossScore } from "./async-risk";
import { seed } from "./simulate";

const validation = { first: 122000, pools: 4000, forced: true } as const;
export const sharedCohorts = {
  training: { first: 110000, pools: 12000, forced: true },
  validation,
  transfer: { ...validation, forced: false },
} as const;
export type RiskPath = {
  pool: number;
  proposals: number;
  steps: (LossScore & { week: number })[];
  loss: LossScore;
};

export const sharedRiskFile = new URL(
  "../../resources/docs/matching-research/shared-risk.json",
  import.meta.url,
);
const heads = ["offer", "meeting", "access"] as const;
const priorWeight = 64;
const design = {
  version: 1,
  synthetic: true,
  seed,
  cohorts: sharedCohorts,
  conditions: "standard",
  regime: "correlated",
  baseline: "firstDispatch",
  rule: "protectCredit",
  priorWeight,
} as const;
function mapHeads(f: (k: keyof LossScore) => number): LossScore {
  return { offer: f("offer"), meeting: f("meeting"), access: f("access") };
}

type Count = LossScore & { n: number };
function count(rows: LossScore[]): Count {
  return {
    n: rows.length,
    ...mapHeads((k) => rows.reduce((sum, r) => sum + r[k], 0)),
  };
}
function checkLoss(label: LossScore) {
  for (const k of heads) assert(label[k] === 0 || label[k] === 1);
  assert(label.access <= label.offer + label.meeting);
}
function checkPath(path: RiskPath) {
  assert(
    Number.isSafeInteger(path.proposals) &&
      path.proposals >= path.steps.length &&
      path.proposals <= 10,
  );
  let last = 0;
  for (const s of path.steps) {
    assert(Number.isInteger(s.week) && s.week > last && s.week <= 10);
    last = s.week;
    checkLoss(s);
    if (s.week === 10) assert(!s.offer && !s.meeting && !s.access);
  }
  checkLoss(path.loss);
  // A loss against no outreach has to cross at least one adjacent
  // intervention boundary, but a later intervention can reverse it.
  for (const k of heads)
    if (path.loss[k]) assert(path.steps.some((step) => step[k]));
  if (path.steps.length === 1)
    for (const k of heads) assert.equal(path.loss[k], path.steps[0][k]);
}

function score(training: Count, old: LossScore, terminal: boolean) {
  for (const k of ["n", ...heads] as const)
    assert(
      Number.isSafeInteger(training[k]) &&
        training[k] >= 0 &&
        training[k] <= training.n,
    );
  assert(training.access <= training.offer + training.meeting);
  if (terminal)
    assert(!training.offer && !training.meeting && !training.access);
  return mapHeads((k) =>
    terminal
      ? 0
      : (training[k] + priorWeight * old[k]) / (training.n + priorWeight),
  );
}

type Step = RiskPath["steps"][number] & { repeated: boolean };
function steps(paths: RiskPath[]): Step[] {
  return paths.flatMap((path) =>
    path.steps.map((s, i) => ({ ...s, repeated: i > 0 })),
  );
}

// Fix the bins and shrinkage weight before inspecting held-out outcomes.
// A stratum with no training activations falls back to the frozen
// single-activation estimate for its week.
export function fitSharedBins(training: RiskPath[]) {
  const old = loadRisk();
  training.forEach(checkPath);
  const rows = steps(training);
  return riskBins.map(([first, last]) => {
    const prior = old(first);
    function group(repeated: boolean) {
      const training = count(
        rows.filter(
          (s) => s.week >= first && s.week <= last && s.repeated === repeated,
        ),
      );
      return { training, score: score(training, prior, last === 10) };
    }
    return {
      first,
      last,
      old: prior,
      initial: group(false),
      repeated: group(true),
    };
  });
}
type Bins = ReturnType<typeof fitSharedBins>;
function lookup(bins: Bins, week: number) {
  if (!Number.isInteger(week) || week < 0 || week > 10)
    throw new Error("INVALID_WEEK");
  const b = bins.find((b) => week <= b.last);
  assert(b);
  return b;
}

type Prediction = { loss: LossScore; old: LossScore; recalibrated: LossScore };
export function riskAccuracy(rows: Prediction[]) {
  const events = count(rows.map((r) => r.loss));
  const n = events.n;
  assert(n > 0);
  const observed = mapHeads((k) => events[k] / n);
  function evaluate(model: "old" | "recalibrated") {
    const predicted = mapHeads(
      (k) => rows.reduce((sum, r) => sum + r[model][k], 0) / n,
    );
    const signedError = mapHeads((k) => predicted[k] - observed[k]);
    const brier = mapHeads(
      (k) =>
        rows.reduce((sum, r) => sum + (r[model][k] - r.loss[k]) ** 2, 0) / n,
    );
    return { predicted, signedError, brier };
  }
  return {
    events,
    observed,
    old: evaluate("old"),
    recalibrated: evaluate("recalibrated"),
  };
}

export function evaluateSharedRisk(bins: Bins, paths: RiskPath[]) {
  const initial: Prediction[] = [],
    repeated: Prediction[] = [],
    all: Prediction[] = [],
    multiple: Prediction[] = [],
    active: Prediction[] = [];
  let proposals = 0;
  for (const path of paths) {
    checkPath(path);
    proposals += path.proposals;
    const estimates = path.steps.map((s, i) => {
      const b = lookup(bins, s.week);
      const p = {
        loss: s,
        old: b.old,
        recalibrated: i === 0 ? b.initial.score : b.repeated.score,
      };
      (i === 0 ? initial : repeated).push(p);
      return p;
    });
    // Compare the additive ledger with actual trajectory outcomes.
    // No independence assumption or guarantee of a probability bound.
    function charge(model: "old" | "recalibrated") {
      return mapHeads((k) =>
        Math.min(
          1,
          estimates.reduce((sum, r) => sum + r[model][k], 0),
        ),
      );
    }
    const forecast = {
      loss: path.loss,
      old: charge("old"),
      recalibrated: charge("recalibrated"),
    };
    all.push(forecast);
    if (estimates.length) active.push(forecast);
    if (estimates.length > 1) multiple.push(forecast);
  }
  return {
    pools: paths.length,
    proposals,
    activations: {
      initial: riskAccuracy(initial),
      repeated: riskAccuracy(repeated),
      all: riskAccuracy([...initial, ...repeated]),
    },
    trajectories: {
      all: riskAccuracy(all),
      active: riskAccuracy(active),
      multiple: riskAccuracy(multiple),
    },
  };
}
type Samples = Record<keyof typeof sharedCohorts, RiskPath[]>;
export function sharedRiskReport(samples: Samples) {
  for (const split of ["training", "validation", "transfer"] as const) {
    const cohort = sharedCohorts[split];
    assert.equal(samples[split].length, cohort.pools);
    for (const [i, path] of samples[split].entries())
      assert.equal(path.pool, cohort.first + i);
  }
  const bins = fitSharedBins(samples.training);
  const validation = steps(samples.validation),
    transfer = steps(samples.transfer);
  return {
    ...design,
    notes: [
      "Each step compares neighboring activation prefixes with no subsequent outreach. Loss means any member loses an offer or meeting by day 28 for that outcome. Access covers either loss among later arrivals or members with one window.",
      "Signed error is predicted minus observed. The first and repeated groups share a pool, so activation outcomes are dependent.",
      "The trajectory comparison uses cumulative scores clipped to one against no outreach. Later decisions may reverse earlier losses. These scores do not bound individual or trajectory risk.",
      "Transfer uses ordinary synthetic response rates on the same held-out pools as forced validation. It is a sensitivity analysis.",
    ],
    bins: bins.map((b) => {
      function group(repeated: boolean) {
        const tally = (rows: Step[]) =>
          count(
            rows.filter(
              (s) =>
                s.week >= b.first &&
                s.week <= b.last &&
                s.repeated === repeated,
            ),
          );
        return {
          ...(repeated ? b.repeated : b.initial),
          validation: tally(validation),
          transfer: tally(transfer),
        };
      }
      return { ...b, initial: group(false), repeated: group(true) };
    }),
    training: evaluateSharedRisk(bins, samples.training),
    validation: evaluateSharedRisk(bins, samples.validation),
    transfer: evaluateSharedRisk(bins, samples.transfer),
  };
}

export function loadSharedRisk() {
  const data: ReturnType<typeof sharedRiskReport> = JSON.parse(
    readFileSync(sharedRiskFile, "utf8"),
  );
  for (const k of Object.keys(design) as (keyof typeof design)[])
    assert.deepEqual(data[k], design[k]);
  assert.deepEqual(
    data.bins.map((b) => [b.first, b.last]),
    riskBins,
  );
  const old = loadRisk();
  for (const b of data.bins) {
    assert.deepEqual(b.old, old(b.first));
    for (const group of [b.initial, b.repeated])
      assert.deepEqual(
        group.score,
        score(group.training, b.old, b.last === 10),
      );
  }
  return (week: number, previousApprovals: number): LossScore => {
    if (!Number.isSafeInteger(previousApprovals) || previousApprovals < 0)
      throw new Error("INVALID_APPROVAL_COUNT");
    const bin = lookup(data.bins, week);
    return { ...(previousApprovals ? bin.repeated : bin.initial).score };
  };
}
