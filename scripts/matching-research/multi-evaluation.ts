import assert from "node:assert/strict";
import { replay, type Snapshot } from "./dynamic";
import { outcomeWorld, samples } from "./multi-fixtures";
import { targets, type LanguageScorer } from "./multi-language";
import {
  fitOutcomes,
  offerInputs,
  perTarget,
  predictOffer,
  readinessInput,
  type CurrentEvidence,
  type Examples,
  type Model,
  type Scale,
} from "./multi-outcome";
import { metrics } from "./multi-statistics";
import { asOf } from "./preference-fixtures";
import { mean } from "./simulate";

type Pool = ReturnType<typeof outcomeWorld>;
type Offered = NonNullable<ReturnType<typeof offerInputs>>;
export function sample() {
  const rows: Examples = perTarget(() => []);
  const poolEnds = perTarget<number[]>(() => []);
  return { rows, offers: [] as Offered[], poolEnds };
}
type Sample = ReturnType<typeof sample>;

export function current(pool: Pool, s: Snapshot): CurrentEvidence {
  const notes = pool.visible[s.week];
  return {
    people: s.ids.map((i) => pool.w.profiles.people[i]),
    signals: s.ids.map((i) => pool.w.context[i]),
    notes: s.ids.map((i) => notes.members[i]),
    pair: (a, b) => notes.pair(s.ids[a], s.ids[b]),
    now: asOf + s.week * 168 * 3600000,
  };
}

// Collect labels retrospectively only on the common wait-reference policy.
// A completed member leaves the risk set and the final week is censored.
export function observe(
  sample: Sample,
  pool: Pool,
  decisions: Snapshot[],
  history: ReturnType<typeof replay>,
  score?: LanguageScorer,
) {
  const { rows, offers } = sample;
  for (const s of decisions) {
    const t = s.week;
    const e = current(pool, s);
    const next = pool.w.tape.weeks[t + 1];
    if (next)
      for (const [i, id] of s.ids.entries()) {
        if (history.completed[id] === t) continue;
        rows.readiness.push({
          ...readinessInput(e.signals[i], e.notes[i], score),
          label: next.reconfirmed.includes(id),
        });
      }
    const round = history.rounds[t];
    for (const { a, b } of round.selected) {
      const row = offerInputs(e, s.ids.indexOf(a), s.ids.indexOf(b), score);
      assert(row);
      assert(round.declined && round.noShow);
      const accepted = !round.declined.some((p) => p.a === a && p.b === b);
      const cancelled = round.cancelled.some((p) => p.a === a && p.b === b);
      offers.push(row);
      rows.acceptance.push({ ...row.acceptance, label: accepted });
      if (accepted)
        rows.cancellation.push({ ...row.cancellation, label: cancelled });
      rows.meeting.push({ ...row.meeting, label: history.completed[a] === t });
    }
  }
  // Retain a boundary even when this pool supplied no accepted offers.
  for (const t of targets) sample.poolEnds[t].push(rows[t].length);
}
export function referenceSample(split: keyof typeof samples, runs: number) {
  const data = sample();
  for (let i = 0; i < runs; i++) {
    const pool = outcomeWorld(split, i, "correlated", 5);
    const snapshots: Snapshot[] = [];
    const history = replay(
      pool.w.tape,
      5,
      (s) => {
        snapshots.push(s);
        return s.reference;
      },
      pool.resolve,
    );
    observe(data, pool, snapshots, history);
  }
  return data.rows;
}

export function trainModels() {
  const training = referenceSample("train", samples.train.pools);
  const calibration = referenceSample("calibration", samples.calibration.pools);
  const models = fitOutcomes(training, calibration);
  const describe = (rows: Examples) =>
    perTarget((t) => ({
      count: rows[t].length,
      positive: rows[t].filter((x) => x.label).length,
    }));
  const summary = {
    training: describe(training),
    calibration: describe(calibration),
    coefficients: models.map(({ name, heads }) => ({
      name,
      heads: perTarget((t) => ({
        weights: heads[t].weights,
        platt: heads[t].platt,
      })),
    })),
  };
  return {
    models,
    summary,
    baseRate: perTarget((t) => mean(training[t].map((r) => Number(r.label)))),
  };
}

// Pair losses on the same observations. The estimand is the difference per
// row, so center each pool's loss total by its own number of observed rows.
function pairedBrier(
  scored: { score: number; label: boolean }[],
  baselineLoss: number[],
  ends: number[],
) {
  assert.equal(scored.length, baselineLoss.length);
  let start = 0,
    total = 0;
  const pools = ends.map((end) => {
    assert(Number.isSafeInteger(end) && end >= start && end <= scored.length);
    let sum = 0;
    for (let i = start; i < end; i++) {
      const { score, label } = scored[i];
      sum += (score - Number(label)) ** 2 - baselineLoss[i];
    }
    const count = end - start;
    total += sum;
    start = end;
    return { sum, count };
  });
  assert.equal(start, scored.length);
  const delta = total / scored.length;
  const squared = pools.reduce((s, p) => s + (p.sum - delta * p.count) ** 2, 0);
  const n = pools.length;
  return {
    delta: Number(delta.toFixed(7)),
    se:
      n < 2
        ? null
        : Number(
            (Math.sqrt((n / (n - 1)) * squared) / scored.length).toFixed(7),
          ),
  };
}

export function validateModels(
  { models, baseRate }: ReturnType<typeof trainModels>,
  { rows, offers, poolEnds }: Sample,
) {
  const statistical = models.find((m) => m.name === "statistical");
  assert(statistical);
  for (const t of targets)
    assert.equal(poolEnds[t].length, poolEnds.readiness.length);
  const baselineLoss = perTarget((t) =>
    rows[t].map(
      (row) => (statistical.heads[t].calibrated(row) - Number(row.label)) ** 2,
    ),
  );
  function evaluate(model: Model, scale: Scale) {
    const { heads } = model;
    const comparison = perTarget((t) => {
      const scored = rows[t].map((row) => ({
        score: heads[t][scale](row),
        label: row.label,
      }));
      return {
        outcome: metrics(scored),
        difference: pairedBrier(scored, baselineLoss[t], poolEnds[t]),
      };
    });
    const outcomes = perTarget((t) => comparison[t].outcome);
    const brierMinusStatistical = perTarget((t) => comparison[t].difference);
    let aboveAcceptance = 0,
      aboveUncancelled = 0;
    const boundedMeeting = metrics(
      offers.map((row, i) => {
        const p = predictOffer(model, scale, row);
        if (p.meeting > p.acceptance) aboveAcceptance++;
        if (p.meeting > p.uncancelled) aboveUncancelled++;
        return { score: p.bounded, label: rows.meeting[i].label };
      }),
    );
    return {
      outcomes,
      aboveAcceptance,
      aboveUncancelled,
      boundedMeeting,
      brierMinusStatistical,
    };
  }
  return {
    constant: perTarget((t) =>
      metrics(rows[t].map(({ label }) => ({ score: baseRate[t], label }))),
    ),
    comparisons: models.map((model) => ({
      name: model.name,
      raw: evaluate(model, "raw"),
      calibrated: evaluate(model, "calibrated"),
    })),
  };
}
