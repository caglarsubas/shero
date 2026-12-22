// Fresh follow-up to the initial downstream comparison. Estimate a random
// decision's expected outcomes exactly, using all possible first releases.
import assert from "node:assert/strict";
import { prepare, totals } from "./benchmark-adaptive";
import { loadFit } from "./benchmark-downstream";
import { paired } from "./benchmark-preferences";
import { simulate } from "./benchmark-staffing";
import { downstreamGate } from "./downstream";
import { cohorts } from "./downstream-cohorts";
import { downstreamImpact } from "./downstream-impact";
import { predictor } from "./downstream-model";
import { openingPaths, references } from "./downstream-sample";
import { lotteryWeights, matchProbability } from "./release-lottery";
import { shiftImpact } from "./shift-impact";
import { round, seed, sum } from "./simulate";

const rules = [
  "lateOnly",
  "downstream",
  "cautious",
  "lossOnly",
  "benefitOnly",
] as const;
type Rule = (typeof rules)[number];
type Path = ReturnType<typeof openingPaths>;
const first = 37000;
const pools = 2000;

// Every rule is capped at one release. Up to that point its information
// equals the no-shift queue. Stop at the first yes, before computing labels.
function decision(rule: Rule, path: Path, fit: ReturnType<typeof loadFit>) {
  const gate = downstreamGate(
    rule,
    fit.cut,
    predictor(fit.summary.heads),
    () => {
      throw new Error("UNEXPECTED_DRAW");
    },
  );
  return path.options.findIndex((o) => gate.decide(o.features, o.week));
}
function outcomes(p: Path, h: Path["baseline"], used: number) {
  const { all, later, both, finalIntake } = shiftImpact(
    p.pool.w.tape.arrival,
    p.pool.w.context.map((s) => s.constrained),
    p.baseline,
    h,
  );
  return {
    used,
    met28: all.met28,
    laterMet28: later.met28,
    laterOffered28: later.offered28,
    laterLostMeeting: later.lostMeeting,
    laterGainedMeeting: later.gainedMeeting,
    laterLostOffer: later.lostOffer,
    laterGainedOffer: later.gainedOffer,
    bothMet28: both.met28,
    finalMet28: finalIntake.met28,
  };
}
type Row = ReturnType<typeof outcomes>;
type Metric = keyof Row;
function map(f: (k: Metric) => number) {
  const keys: Metric[] = [
    "used",
    "met28",
    "laterMet28",
    "laterOffered28",
    "laterLostMeeting",
    "laterGainedMeeting",
    "laterLostOffer",
    "laterGainedOffer",
    "bothMet28",
    "finalMet28",
  ];
  return Object.fromEntries(keys.map((k) => [k, f(k)])) as Row;
}
const total = (rows: Row[]) => map((k) => round(sum(rows.map((r) => r[k]))));
function difference(a: Row[], b: Row[]) {
  const delta = (k: Metric) => paired(a.map((r, i) => r[k] - b[i][k]));
  return {
    reviews: delta("used"),
    met28: delta("met28"),
    laterMet28: delta("laterMet28"),
    laterLostMeeting: delta("laterLostMeeting"),
    laterLostOffer: delta("laterLostOffer"),
    laterOffered28: delta("laterOffered28"),
    finalMet28: delta("finalMet28"),
  };
}

export function releaseBenchmark() {
  const fit = loadFit(),
    study = prepare();
  const counts: number[] = [];
  const compare = rules.map((rule) => ({
    rule,
    uses: 0,
    trial: [] as Row[],
    audit: [] as ReturnType<typeof downstreamImpact>["later"][],
    random: [] as Row[],
  }));
  // Fix probabilities using opening counts and choices on selection pools
  // alone. Never estimate or adjust the probability on test pools.
  for (let i = 0; i < cohorts.selection.pools; i++) {
    const p = openingPaths(study, cohorts.selection.first + i);
    counts.push(p.options.length);
    for (const c of compare) c.uses += Number(decision(c.rule, p, fit) >= 0);
  }
  assert.equal(sum(counts), fit.selectionOpenings);
  const arms = compare.map((c) => ({
    ...c,
    probability: matchProbability(counts, c.uses),
  }));
  const fixed: Row[] = [],
    previous: Row[] = [];
  for (let i = first; i < first + pools; i++) {
    const p = openingPaths(study, i);
    const choices = arms.map((c) => decision(c.rule, p, fit));
    const base = outcomes(p, p.baseline, 0);
    const histories = p.options.map(({ week }) => p.branch(week));
    const branches = histories.map((h) => outcomes(p, h, 1));
    const prior = simulate(p.pool, p.roster, references(study).previous, study);
    assert(prior.releases);
    fixed.push(base);
    previous.push(outcomes(p, prior.history, prior.row.used));
    for (const [j, c] of arms.entries()) {
      c.trial.push(choices[j] === -1 ? base : branches[choices[j]]);
      const trial = choices[j] === -1 ? p.baseline : histories[choices[j]];
      const { later } = downstreamImpact(
        p.pool.w.tape.arrival,
        p.pool.w.context.map((x) => x.constrained),
        p.baseline,
        prior.history,
        trial,
        prior.releases,
      );
      c.audit.push(later);
      const weights = lotteryWeights(branches.length, c.probability);
      c.random.push(
        map(
          (k) =>
            base[k] * weights.none +
            sum(branches.map((b, t) => b[k] * weights.release[t])),
        ),
      );
    }
  }
  return {
    synthetic: true,
    seed,
    first,
    pools,
    selection: cohorts.selection,
    fixed: total(fixed),
    protectedOpening: total(previous),
    results: arms.map((c) => ({
      policy: c.rule,
      selectionUses: c.uses,
      probability: c.probability,
      counts: total(c.trial),
      laterVsProtected: totals(c.audit),
      expectedRandom: total(c.random),
      vsRandom: difference(c.trial, c.random),
      vsProtected: difference(c.trial, previous),
    })),
  };
}
if (import.meta.main) console.log(JSON.stringify(releaseBenchmark(), null, 2));
